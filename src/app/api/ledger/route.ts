import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import { getLedger, LedgerError, ledgerInput, postLedgerEntry } from '@/lib/ledger';

export const dynamic = 'force-dynamic';

async function adminId() {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  return user?.role === 'ADMIN' ? id : null;
}

function failure(error: unknown) {
  if (error instanceof LedgerError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error('Ledger request failed', error);
  return NextResponse.json({ error: 'تعذر إتمام عملية دفتر القيود' }, { status: 500 });
}

export async function GET() {
  try {
    if (!await adminId()) return NextResponse.json({ error: 'صلاحية المدير مطلوبة' }, { status: 403 });
    return NextResponse.json(await getLedger(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    const id = await adminId();
    if (!id) return NextResponse.json({ error: 'صلاحية المدير مطلوبة' }, { status: 403 });
    const input = ledgerInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return NextResponse.json({ error: 'راجع بيانات القيد والمبلغ والعملة' }, { status: 400 });
    return NextResponse.json(await postLedgerEntry(input.data, id));
  } catch (error) {
    return failure(error);
  }
}
