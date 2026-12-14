import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getServerSession } from 'next-auth/next';
import { authOptions } from '@/lib/auth';

export async function POST(
  _request: Request,
  { params }: { params: { id: string; transferId: string } },
) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as { id?: string; role?: string } | undefined;
    if (user?.role !== 'ADMIN' || !user.id) {
      return NextResponse.json({ error: 'صلاحية المدير مطلوبة' }, { status: 403 });
    }
    const userId = user.id;
    const { id, transferId } = params;
    const result = await prisma.$transaction(async tx => {
      const transfer = await tx.transferTracking.findFirst({ where: { id: transferId, projectId: id } });
      if (!transfer) return { status: 404, body: { error: 'الحوالة غير موجودة في هذا المشروع' } };
      if (transfer.status === 'POSTED') return { status: 409, body: { error: 'تم ترحيل هذه الحوالة مسبقًا' } };
      const receivedAmount = transfer.receivedAmount;
      if (!transfer.referenceNumber || !transfer.arrivalDate || receivedAmount == null
        || !Number.isFinite(receivedAmount) || receivedAmount <= 0
        || !Number.isFinite(transfer.transferAmount) || transfer.transferAmount <= 0) {
        return { status: 400, body: { error: 'أكمل بيانات الحوالة والمبالغ قبل الترحيل' } };
      }

      const claimed = await tx.transferTracking.updateMany({
        where: { id: transferId, projectId: id, status: transfer.status, transactionId: null, updatedAt: transfer.updatedAt },
        data: { status: 'POSTED' },
      });
      if (claimed.count !== 1) return { status: 409, body: { error: 'الحوالة تغيرت أو تم ترحيلها. حدّث الصفحة.' } };

      const transaction = await tx.transaction.create({
        data: {
          projectId: id, userId, type: 'AUTHORITY_PAYMENT',
          amount: -transfer.transferAmount, officialAmount: receivedAmount,
          date: transfer.arrivalDate, purpose: transfer.reason || 'حوالة دولية (سويفت)',
          bankName: transfer.toAccountName, accountHolder: transfer.toAccountName,
          iban: transfer.toAccountNumber, transferCode: transfer.referenceNumber,
        },
      });
      const updatedTransfer = await tx.transferTracking.update({
        where: { id: transferId },
        data: { transactionId: transaction.id },
      });
      return { status: 200, body: { success: true, transaction, updatedTransfer } };
    });
    return NextResponse.json(result.body, { status: result.status });
  } catch (error) {
    console.error('Error posting transfer to finance:', error);
    return NextResponse.json({ error: 'حدث خطأ أثناء ترحيل الحوالة للمالية' }, { status: 500 });
  }
}
