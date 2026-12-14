import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionId } from '@/lib/admin-session';
import { getPortfolioReport } from '@/lib/portfolio-report';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!await getAdminSessionId()) return NextResponse.json({ error: 'صلاحية المدير مطلوبة' }, { status: 403 });
  const projectId = request.nextUrl.searchParams.get('project') || undefined;
  const data = await getPortfolioReport(projectId);
  if (!data) return NextResponse.json({ error: 'المشروع غير موجود' }, { status: 404 });
  return NextResponse.json({
    totals: data.totals.map(row => ({ currency: row.currency, balance: String(row.wallet), payable: String(row.payable) })),
    wallets: data.wallets.map(row => ({
      id: row.id, projectId: row.projectId, project: row.project.name.trim(), currency: row.currency, balance: String(row.balance),
    })),
    stageCount: data.stages.length,
    completedStageCount: data.stages.filter(row => row.status === 'DONE').length,
    openObligations: data.obligations.length,
  }, { headers: { 'Cache-Control': 'private, no-store' } });
}
