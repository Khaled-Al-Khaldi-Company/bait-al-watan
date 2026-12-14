import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import prisma from "@/lib/prisma";
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;
    const isAdmin = user?.role === 'ADMIN';
    
    if (!session || !isAdmin) {
      return NextResponse.json({ error: 'عذراً، هذه الصلاحية للمدراء فقط.' }, { status: 403 });
    }

    const userId = (session.user as any).id;

    const body = await req.json();
    const { sourceProjectId, targetProjectId, amount, purpose, date, mirrorPartners, transferType } = body;
    
    const transferDate = date ? new Date(date) : new Date();
    const validAmount = (typeof amount === 'number' || typeof amount === 'string')
      && /^\d+(\.\d{1,2})?$/.test(String(amount));
    const cents = validAmount ? Math.round(Number(amount) * 100) : 0;
    if (typeof sourceProjectId !== 'string' || !sourceProjectId
      || typeof targetProjectId !== 'string' || !targetProjectId
      || sourceProjectId === targetProjectId || !Number.isSafeInteger(cents)
      || cents <= 0 || !Number.isFinite(transferDate.getTime())) {
      return NextResponse.json({ error: 'بيانات التحويل أو المبلغ غير صالحة' }, { status: 400 });
    }

    const absAmount = cents / 100;
    const isVirtual = transferType === 'AUTHORITY_BALANCE';
    const transferId = `TID-${randomUUID()}`;

    const sourceProject = await prisma.project.findUnique({
      where: { id: sourceProjectId },
      include: { participations: true }
    });

    if (!sourceProject) {
      return NextResponse.json({ error: 'المشروع المصدر غير موجود' }, { status: 404 });
    }

    const sourceName = sourceProject.name;

    const participants = sourceProject.participations
      .map(participant => ({
        userId: participant.userId,
        percentage: participant.percentage || (sourceProject.totalValue > 0
          ? (participant.shareAmount / sourceProject.totalValue) * 100 : 0),
      }))
      .filter(participant => participant.percentage > 0)
      .sort((left, right) => left.userId.localeCompare(right.userId));

    const partnerTransfers: { userId: string; amount: number }[] = [];
    if (mirrorPartners) {
      const totalPercentage = participants.reduce((sum, participant) => sum + participant.percentage, 0);
      if (Math.abs(totalPercentage - 100) > 0.011 || !participants.length) {
        return NextResponse.json({ error: 'راجع نسب الشركاء. إجمالي التوزيع يجب أن يساوي 100٪.' }, { status: 400 });
      }

      let cumulativePercentage = 0;
      let allocatedCents = 0;
      for (let index = 0; index < participants.length; index++) {
        const participant = participants[index];
        cumulativePercentage += participant.percentage;
        const cumulativeCents = index === participants.length - 1
          ? cents
          : Math.round(cents * (cumulativePercentage / totalPercentage));
        partnerTransfers.push({
          userId: participant.userId,
          amount: (cumulativeCents - allocatedCents) / 100,
        });
        allocatedCents = cumulativeCents;
      }
    }

    // Execute as a transaction
    const result = await prisma.$transaction(async (tx) => {
      // 1. Outgoing from source
      await tx.transaction.create({
        data: {
          projectId: sourceProjectId,
          userId: userId,
          amount: isVirtual ? 0 : -absAmount,
          officialAmount: isVirtual ? -absAmount : 0,
          type: 'LIQUIDITY_TRANSFER',
          purpose: `[${transferId}] ${isVirtual ? 'نقل رصيد هيئة' : 'تحويل سيولة'} صادر: ${purpose}`,
          date: transferDate,
        }
      });

      // 2. Incoming to target
      if (mirrorPartners && partnerTransfers.length > 0) {
        // Create individual transactions for each mirrored partner
        for (const pt of partnerTransfers) {
          if (pt.amount <= 0) continue;
          
          await tx.transaction.create({
            data: {
              projectId: targetProjectId,
              userId: pt.userId,
              amount: isVirtual ? 0 : pt.amount,
              officialAmount: isVirtual ? pt.amount : 0,
              type: isVirtual ? 'AUTHORITY_PAYMENT' : 'MEMBER_CONTRIBUTION',
              purpose: `[${transferId}] ${isVirtual ? 'رصيد هيئة مرحل' : 'سيولة مرحلة'} من ${sourceName}`,
              date: transferDate,
            }
          });

          // Also ensure they have a participation record in target
          // For virtual transfers, we don't necessarily update shareAmount (which is contractual) 
          // unless it's a contribution. But let's keep it consistent.
          await tx.projectParticipation.upsert({
            where: { projectId_userId: { projectId: targetProjectId, userId: pt.userId } },
            create: { projectId: targetProjectId, userId: pt.userId, shareAmount: isVirtual ? 0 : pt.amount },
            update: isVirtual ? {} : { shareAmount: { increment: pt.amount } }
          });
        }
      } else {
        // Standard single incoming transaction
        await tx.transaction.create({
          data: {
            projectId: targetProjectId,
            userId: userId,
            amount: isVirtual ? 0 : absAmount,
            officialAmount: isVirtual ? absAmount : 0,
            type: isVirtual ? 'AUTHORITY_PAYMENT' : 'MEMBER_CONTRIBUTION',
            purpose: `[${transferId}] ${isVirtual ? 'رصيد هيئة مرحل' : 'تحويل سيولة واردة'} من ${sourceName}`,
            date: transferDate,
          }
        });
      }

      return { success: true };
    });

    return NextResponse.json({ success: true, result });
  } catch (error: any) {
    console.error('Transfer Error:', error);
    return NextResponse.json({ error: error.message || 'فشل في عملية التحويل' }, { status: 500 });
  }
}
