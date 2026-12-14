import {reconcile} from '@/lib/legacy-reconciliation';
import prisma from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionId } from '@/lib/admin-session';
import { getPortfolioReport } from '@/lib/portfolio-report';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!await getAdminSessionId()) return NextResponse.json({ error: 'صلاحية المدير مطلوبة' }, { status: 403 });
  const projectId = request.nextUrl.searchParams.get('project') || undefined;
  const data = await getPortfolioReport(projectId);
  if (!data) return NextResponse.json({ error: 'المشروع غير موجود' }, { status: 404 });
  const tracking=await prisma.task.findUnique({where:{id:'e110-transfer-2026'},select:{isCompleted:true}});
  const khaled=data.wallets.find(w=>w.projectId==='cmon2ps2i00001hcgd4p5efpo'&&w.currency==='USD');
  const egp=data.obligations.filter(o=>o.type==='AUTHORITY_DUE_EGP');
  const legacy=projectId?null:await reconcile().catch(()=>null);
  return NextResponse.json({
    legacy,
    pending:khaled && tracking?.isCompleted===false?String(khaled.balance-BigInt(3450000)):null,
    egp:egp.length&&!egp.some(o=>o.status==='PARTIAL')?egp.reduce((s,o)=>s+o.amount,0):null,
    totals: data.totals.map(row => ({ currency: row.currency, balance: String(row.wallet), payable: String(row.payable),cost:String(row.cost),expense:String(row.expense) })),
    wallets: data.wallets.map(row => ({
      id: row.id, projectId: row.projectId, project: row.project.name.trim(), currency: row.currency, balance: String(row.balance),
    })),
    stageCount: data.stages.length,
    completedStageCount: data.stages.filter(row => row.status === 'DONE').length,
    next: data.obligations.filter(o=>o.type.startsWith('AUTHORITY_DUE')).slice(0,1).map(o=>({
      name:o.project.name, date:o.dueDate.toISOString().slice(0,10), title:o.title,
    }))[0] ?? null,
    openObligations: data.obligations.length,
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
