import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminSessionId } from '@/lib/admin-session';
import prisma from '@/lib/prisma';
import { createProjectStage, stageInput } from '@/lib/project-lifecycle';

export const dynamic = 'force-dynamic';

type Context = { params: { id: string } };

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(_request: Request, { params }: Context) {
  if (!await getAdminSessionId()) return json({ error: 'صلاحية المدير مطلوبة' }, 403);
  const project = await prisma.project.findUnique({
    where: { id: params.id },
    select: {
      name: true,
      lifecycleStages: {
        orderBy: { createdAt: 'desc' },
        include: {
          files: { select: { id: true, name: true, size: true } },
          entries: {
            where: { reversesId: null, reversal: null },
            orderBy: { postedAt: 'desc' },
            select: { id: true, kind: true, amountMinor: true, description: true, postedAt: true },
          },
        },
      },
    },
  });
  if (!project) return json({ error: 'المشروع غير موجود' }, 404);
  return json({
    name: project.name,
    stages: project.lifecycleStages.map(stage => ({
      ...stage,
      budgetMinor: stage.budgetMinor === null ? null : String(stage.budgetMinor),
      entries: stage.entries.map(entry => ({ ...entry, amountMinor: String(entry.amountMinor) })),
      recordedCostMinor: String(stage.entries.reduce((sum, entry) =>
        sum + (['ASSESSMENT', 'EXPENSE'].includes(entry.kind) ? entry.amountMinor : BigInt(0)), BigInt(0))),
    })),
  });
}

export async function POST(request: Request, { params }: Context) {
  if (!await getAdminSessionId()) return json({ error: 'صلاحية المدير مطلوبة' }, 403);
  const input = stageInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: 'راجع بيانات المرحلة' }, 400);
  const stage = await createProjectStage(params.id, input.data);
  return stage ? json(stage, 201) : json({ error: 'المشروع غير موجود' }, 404);
}

export async function PATCH(request: Request, { params }: Context) {
  if (!await getAdminSessionId()) return json({ error: 'صلاحية المدير مطلوبة' }, 403);
  const input = z.object({
    id: z.string().min(1), status: z.enum(['PLANNED', 'ACTIVE', 'DONE']),
  }).strict().safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: 'حالة المرحلة غير صحيحة' }, 400);
  const result = await prisma.projectStage.updateMany({
    where: { id: input.data.id, projectId: params.id },
    data: { status: input.data.status },
  });
  return result.count ? json({ success: true }) : json({ error: 'المرحلة غير موجودة' }, 404);
}
