import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';

const zero = BigInt(0);
const sum = (items: readonly bigint[]) => items.reduce((total, item) => total + item, zero);

export async function getPortfolioReport(projectId?: string) {
  return prisma.$transaction(async tx => {
    const projects = await tx.project.findMany({
      select: { id: true, name: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    const selected = projectId ? projects.find(project => project.id === projectId) : undefined;
    if (projectId && !selected) return null;
    const scope = selected ? { projectId: selected.id } : {};
    const [accounts, stages, obligations] = await Promise.all([
      tx.ledgerAccount.findMany({
        where: { ...scope, code: { in: ['WALLET', 'AUTHORITY_PAYABLE','PROPERTY_COST','PROJECT_EXPENSE'] } },
        select: { id: true, code: true, currency: true, projectId: true, project: { select: { name: true } } },
        orderBy: [{ project: { name: 'asc' } }, { currency: 'asc' }],
      }),
      tx.projectStage.findMany({
        where: scope, orderBy: [{ project: { name: 'asc' } }, { createdAt: 'asc' }],
        select: {
          id: true, name: true, kind: true, status: true, budgetMinor: true, currency: true, targetDate: true,
          project: { select: { id: true, name: true } },
          _count: { select: { files: true } },
          entries: {
            where: { reversesId: null, reversal: null, kind: { in: ['ASSESSMENT', 'SETTLEMENT', 'EXPENSE', 'SALE_RECEIPT'] } },
            select: { kind: true, amountMinor: true },
          },
        },
      }),
      tx.obligation.findMany({
        where: { ...scope, status: { not: 'COMPLETED' } },
        orderBy: [{ dueDate: 'asc' }, { id: 'asc' }],
        select: { projectId: true, id: true, title: true, type: true, dueDate: true, status: true, amount: true, project: { select: { name: true } } },
      }),
    ]);
    const ids = accounts.map(account => account.id);
    const [debit, credit] = await Promise.all([
      tx.journalEntry.groupBy({ by: ['debitId'], where: { debitId: { in: ids } }, _sum: { amountMinor: true }, _count: true }),
      tx.journalEntry.groupBy({ by: ['creditId'], where: { creditId: { in: ids } }, _sum: { amountMinor: true }, _count: true }),
    ]);
    const debits = new Map(debit.map(row => [row.debitId, row]));
    const credits = new Map(credit.map(row => [row.creditId, row]));
    const activeAccounts = accounts.flatMap(account => {
      const incoming = debits.get(account.id);
      const outgoing = credits.get(account.id);
      if (!incoming?._count && !outgoing?._count) return [];
      const debitTotal = incoming?._sum.amountMinor ?? zero;
      const creditTotal = outgoing?._sum.amountMinor ?? zero;
      return [{ ...account, debitTotal, creditTotal, balance: debitTotal - creditTotal }];
    });
    const wallets = activeAccounts.filter(account => account.code === 'WALLET');
    const payables = activeAccounts.filter(account => account.code === 'AUTHORITY_PAYABLE');
    const totals = Array.from(new Set(activeAccounts.map(account => account.currency))).sort().map(currency => ({
      currency,
      wallet: sum(wallets.filter(row => row.currency === currency).map(row => row.balance)),
      cost: sum(activeAccounts.filter(a=>a.currency===currency&&a.code==='PROPERTY_COST').map(a=>a.balance)),
      expense: sum(activeAccounts.filter(a=>a.currency===currency&&a.code==='PROJECT_EXPENSE').map(a=>a.balance)),
      payable: sum(payables.filter(row => row.currency === currency).map(row => -row.balance)),
    }));
    return {
      projects, selected, wallets, payables, totals, obligations,
      stages: stages.map(({ entries, ...stage }) => {
        const total = (...kinds: string[]) => sum(entries.filter(entry => kinds.includes(entry.kind)).map(entry => entry.amountMinor));
        const cost = total('ASSESSMENT', 'EXPENSE');
        return {
          ...stage,
          cost,
          paid: total('SETTLEMENT', 'EXPENSE'),
          receipts: total('SALE_RECEIPT'),
          variance: stage.budgetMinor === null ? null : stage.budgetMinor - cost,
        };
      }),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export function reportMoney(amount: bigint) {
  const absolute = amount < zero ? -amount : amount;
  const hundred = BigInt(100);
  return `${amount < zero ? '−' : ''}${(absolute / hundred).toLocaleString('en-US')}.${String(absolute % hundred).padStart(2, '0')}`;
}
