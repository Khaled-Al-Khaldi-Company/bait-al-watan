import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/prisma';

const header = z.object({
  requestId: z.string().uuid(),
  description: z.string().trim().min(1).max(300),
}).strict();

const entryFields = header.extend({
  projectId: z.string().min(1).max(100),
  currency: z.enum(['EGP', 'USD', 'SAR']),
  stageId: z.string().min(1).max(100).optional(),
  amount: z.string().regex(/^\d{1,13}(\.\d{1,2})?$/).refine(value => minorUnits(value) > BigInt(0)),
});
export const ledgerInput = z.discriminatedUnion('kind', [
  entryFields.extend({ kind: z.literal('OPENING') }),
  entryFields.extend({ kind: z.literal('CONTRIBUTION'), memberId: z.string().min(1).max(100) }),
  entryFields.extend({ kind: z.literal('ASSESSMENT') }),
  entryFields.extend({ kind: z.literal('SETTLEMENT') }),
  entryFields.extend({ kind: z.literal('EXPENSE') }),
  entryFields.extend({ kind: z.literal('SALE_RECEIPT') }),
  entryFields.extend({ kind: z.literal('TRANSFER'), targetProjectId: z.string().min(1).max(100) }),
  header.extend({ kind: z.literal('REVERSAL'), entryId: z.string().min(1).max(100) }),
]);

type Input = z.infer<typeof ledgerInput>;
type Tx = Prisma.TransactionClient;
const accountCode = {
  wallet: 'WALLET',
  opening: 'OPENING_BALANCE',
  property: 'PROPERTY_COST',
  payable: 'AUTHORITY_PAYABLE',
  expense: 'PROJECT_EXPENSE',
  sale: 'SALE_COLLECTION',
};

export class LedgerError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

function minorUnits(amount: string) {
  const [whole, fraction = ''] = amount.split('.');
  return BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, '0'));
}

function account(tx: Tx, projectId: string, currency: string, code: string) {
  return tx.ledgerAccount.upsert({
    where: { projectId_currency_code: { projectId, currency, code } },
    create: { projectId, currency, code },
    update: {},
  });
}

async function balance(tx: Tx, id: string) {
  const [debits, credits] = await Promise.all([
    tx.journalEntry.aggregate({ where: { debitId: id }, _sum: { amountMinor: true } }),
    tx.journalEntry.aggregate({ where: { creditId: id }, _sum: { amountMinor: true } }),
  ]);
  return (debits._sum.amountMinor ?? BigInt(0)) - (credits._sum.amountMinor ?? BigInt(0));
}

export async function getLedger() {
  return prisma.$transaction(async tx => {
    const accounts = await tx.ledgerAccount.findMany({
      where: { code: accountCode.wallet },
      include: { project: { select: { name: true } } },
      orderBy: [{ projectId: 'asc' }, { currency: 'asc' }],
    });
    const entries = await tx.journalEntry.findMany({
      orderBy: [{ postedAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true, kind: true, description: true, currency: true, amountMinor: true,
        postedAt: true, reversesId: true, reversal: { select: { id: true } },
        debit: { select: { code: true, project: { select: { name: true } } } },
        credit: { select: { code: true, project: { select: { name: true } } } },
      },
    });
    return {
      wallets: await Promise.all(accounts.map(async wallet => ({
        id: wallet.id, projectId: wallet.projectId, project: wallet.project.name,
        currency: wallet.currency, balanceMinor: String(await balance(tx, wallet.id)),
      }))),
      entries: entries.map(entry => ({ ...entry, amountMinor: String(entry.amountMinor) })),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

async function chooseAccounts(tx: Tx, input: Exclude<Input, { kind: 'REVERSAL' }>) {
  const { projectId, currency } = input;
  const project = await tx.project.findUnique({ where: { id: projectId }, select: { id: true } });
  if (!project) throw new LedgerError('المشروع غير موجود', 404);

  const get = (code: string, id = projectId) => account(tx, id, currency, code);
  switch (input.kind) {
    case 'OPENING': {
      const wallet = await get(accountCode.wallet);
      const history = await tx.journalEntry.count({ where: { OR: [{ debitId: wallet.id }, { creditId: wallet.id }] } });
      if (history) throw new LedgerError('رصيد البداية يُسجل قبل أول حركة في المحفظة', 409);
      return [wallet, await get(accountCode.opening)] as const;
    }
    case 'CONTRIBUTION': {
      const participant = await tx.projectParticipation.findUnique({
        where: { projectId_userId: { projectId, userId: input.memberId } },
      });
      if (!participant) throw new LedgerError('الشريك غير مسجل في المشروع', 404);
      return [await get(accountCode.wallet), await get(`MEMBER:${input.memberId}`)] as const;
    }
    case 'ASSESSMENT':
      return [await get(accountCode.property), await get(accountCode.payable)] as const;
    case 'SETTLEMENT':
      return [await get(accountCode.payable), await get(accountCode.wallet)] as const;
    case 'EXPENSE':
      return [await get(accountCode.expense), await get(accountCode.wallet)] as const;
    case 'SALE_RECEIPT':
      return [await get(accountCode.wallet), await get(accountCode.sale)] as const;
    case 'TRANSFER': {
      if (input.targetProjectId === projectId) throw new LedgerError('اختر مشروعين مختلفين');
      const target = await tx.project.findUnique({ where: { id: input.targetProjectId }, select: { id: true } });
      if (!target) throw new LedgerError('المشروع المستلم غير موجود', 404);
      return [await get(accountCode.wallet, target.id), await get(accountCode.wallet)] as const;
    }
  }
}

async function stagePayable(tx: Tx, stageId: string) {
  const totals = await tx.journalEntry.groupBy({
    by: ['kind'],
    where: { stageId, kind: { in: ['ASSESSMENT', 'SETTLEMENT'] }, reversesId: null, reversal: null },
    _sum: { amountMinor: true },
  });
  return totals.reduce((sum, total) =>
    sum + (total.kind === 'ASSESSMENT' ? BigInt(1) : -BigInt(1)) * (total._sum.amountMinor ?? BigInt(0)), BigInt(0));
}

async function post(tx: Tx, input: Input, actorId: string, fingerprint: string) {
  const existing = await tx.journalEntry.findUnique({ where: { requestId: input.requestId } });
  if (existing) {
    if (existing.actorId !== actorId || existing.fingerprint !== fingerprint) {
      throw new LedgerError('مرجع الطلب مستخدم لحركة أخرى', 409);
    }
    return existing;
  }

  const original = input.kind === 'REVERSAL'
    ? await tx.journalEntry.findUnique({
      where: { id: input.entryId },
      include: { debit: true, credit: true, reversal: { select: { id: true } } },
    }) : null;
  if (input.kind === 'REVERSAL' && !original) throw new LedgerError('القيد غير موجود', 404);
  if (original && (original.reversesId || original.reversal)) throw new LedgerError('هذا القيد لا يقبل عكسًا إضافيًا', 409);
  if (original?.kind === 'ASSESSMENT' && original.stageId
    && await stagePayable(tx, original.stageId) < original.amountMinor) {
    throw new LedgerError('اعكس سداد هذه المرحلة قبل عكس إثبات المستحق', 409);
  }


  if (input.kind !== 'REVERSAL') {
    if (input.kind === 'SALE_RECEIPT' && !input.stageId) {
      throw new LedgerError('اختر مرحلة بيع لتسجيل متحصلات البيع');
    }
    if (input.stageId) {
      const stage = await tx.projectStage.findFirst({
        where: { id: input.stageId, projectId: input.projectId, currency: input.currency },
        select: { kind: true },
      });
      if (!stage || !['EXPENSE', 'ASSESSMENT', 'SETTLEMENT', 'SALE_RECEIPT'].includes(input.kind)
        || (input.kind === 'SALE_RECEIPT' && stage.kind !== 'SALE')) {
        throw new LedgerError('المرحلة لا تطابق المشروع أو العملة أو نوع الحركة');
      }
      if (input.kind === 'SETTLEMENT' && await stagePayable(tx, input.stageId) < minorUnits(input.amount)) {
        throw new LedgerError('المبلغ يتجاوز الرصيد المستحق لهذه المرحلة', 409);
      }
    }
  }

  const [debit, credit] = input.kind === 'REVERSAL'
    ? [original!.credit, original!.debit]
    : await chooseAccounts(tx, input);
  const amountMinor = input.kind === 'REVERSAL' ? original!.amountMinor : minorUnits(input.amount);
  if (credit.code === accountCode.wallet && await balance(tx, credit.id) < amountMinor) {
    throw new LedgerError('رصيد المحفظة غير كافٍ', 409);
  }
  if (debit.code === accountCode.payable && -(await balance(tx, debit.id)) < amountMinor) {
    throw new LedgerError('المبلغ يتجاوز المستحق المسجل', 409);
  }

  return tx.journalEntry.create({ data: {
    requestId: input.requestId, fingerprint, actorId, kind: input.kind,
    currency: debit.currency, description: input.description, amountMinor,
    debitId: debit.id, creditId: credit.id, reversesId: original?.id,
    stageId: input.kind === 'REVERSAL' ? original?.stageId : input.stageId,
  } });
}

export async function postLedgerEntry(input: Input, actorId: string) {
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  for (let attempt = 0; ; attempt++) {
    try {
      const entry = await prisma.$transaction(tx => post(tx, input, actorId, fingerprint), {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
      return { id: entry.id, amountMinor: String(entry.amountMinor), currency: entry.currency };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !['P2034', 'P2002'].includes(error.code)) throw error;
      if (attempt === 3) throw new LedgerError('تعذر الترحيل بسبب حركة متزامنة. أعد المحاولة بنفس المرجع.', 409);
    }
  }
}
