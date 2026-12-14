import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getLedger, LedgerError, ledgerInput, postLedgerEntry } from '@/lib/ledger';
import prisma from '@/lib/prisma';
import { createProjectStage, stageInput } from '@/lib/project-lifecycle';

export const dynamic = 'force-dynamic';

async function connectorAdmin(request: Request) {
  const secret = process.env.BAIT_LEDGER_CONNECTOR_SECRET;
  const email = process.env.BAIT_LEDGER_CONNECTOR_ADMIN_EMAIL?.toLowerCase();
  const bearer = request.headers.get('authorization');
  if (!secret || !email || !bearer?.startsWith('Bearer ')) return null;
  const presented = Buffer.from(bearer.slice(7));
  const expected = Buffer.from(secret);
  if (presented.length !== expected.length || !timingSafeEqual(presented, expected)) return null;
  if (request.headers.get('x-bait-verified-admin')?.toLowerCase() !== email) return null;
  return prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' }, role: 'ADMIN' },
    select: { id: true },
  });
}

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  try {
    const actor = await connectorAdmin(request);
    if (!actor) return respond({ error: 'غير مصرح لهذا المكوّن' }, 403);

    const body = await request.json().catch(() => null);
    if (body?.operation === 'list_ledger') return respond(await getLedger());
    if (body?.operation === 'list_projects') {
      const projects = await prisma.project.findMany({
        orderBy: { name: 'asc' },
        select: {
          id: true, name: true,
          participations: { select: { user: { select: { id: true, name: true } } } },
        },
      });
      return respond({ projects });
    }
    if (body?.operation === 'list_project_stages') {
      if (typeof body.projectId !== 'string' || !body.projectId) return respond({ error: 'المشروع مطلوب' }, 400);
      const stages = await prisma.projectStage.findMany({
        where: { projectId: body.projectId }, orderBy: { createdAt: 'desc' },
        select: { id: true, name: true, kind: true, status: true, currency: true, budgetMinor: true, targetDate: true },
      });
      return respond({ stages: stages.map(stage => ({
        ...stage, budgetMinor: stage.budgetMinor === null ? null : String(stage.budgetMinor),
      })) });
    }
    if (body?.operation === 'create_project_stage') {
      if (typeof body.projectId !== 'string' || !body.projectId) return respond({ error: 'المشروع مطلوب' }, 400);
      const input = stageInput.safeParse(body.stage);
      if (!input.success) return respond({ error: 'راجع بيانات المرحلة' }, 400);
      const stage = await createProjectStage(body.projectId, input.data);
      return stage ? respond(stage, 201) : respond({ error: 'المشروع غير موجود' }, 404);
    }
    if (body?.operation === 'update_project_stage_status') {
      if (typeof body.projectId !== 'string' || typeof body.stageId !== 'string'
        || !['PLANNED', 'ACTIVE', 'DONE'].includes(body.status)) return respond({ error: 'راجع بيانات المرحلة' }, 400);
      const updated = await prisma.projectStage.updateMany({
        where: { id: body.stageId, projectId: body.projectId }, data: { status: body.status },
      });
      return updated.count ? respond({ success: true }) : respond({ error: 'المرحلة غير موجودة' }, 404);
    }
    if (body?.operation === 'post_ledger_entry') {
      const input = ledgerInput.safeParse(body.entry);
      if (!input.success) return respond({ error: 'راجع بيانات القيد أو المبلغ أو العملة' }, 400);
      return respond(await postLedgerEntry(input.data, actor.id));
    }
    return respond({ error: 'العملية غير معروفة' }, 400);
  } catch (error) {
    if (error instanceof LedgerError) return respond({ error: error.message }, error.status);
    console.error('Ledger connector request failed', error);
    return respond({ error: 'تعذر تنفيذ الطلب في بيت الوطن' }, 500);
  }
}
