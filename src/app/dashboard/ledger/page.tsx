import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import { authOptions } from '@/lib/auth';
import prisma from '@/lib/prisma';
import LedgerForm from './LedgerForm';

export const dynamic = 'force-dynamic';

export default async function LedgerPage({ searchParams }: { searchParams: { stageId?: string } }) {
  const session = await getServerSession(authOptions);
  const id = (session?.user as { id?: string } | undefined)?.id;
  if (!id) redirect('/login');
  const actor = await prisma.user.findUnique({ where: { id }, select: { role: true } });
  if (actor?.role !== 'ADMIN') redirect('/dashboard');

  const projects = await prisma.project.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true, name: true,
      participations: { select: { user: { select: { id: true, name: true } } } },
    },
  });
  const stage = typeof searchParams.stageId === 'string' ? await prisma.projectStage.findUnique({
    where: { id: searchParams.stageId },
    select: { id: true, name: true, kind: true, projectId: true, currency: true },
  }) : null;
  return (
    <>
      <Sidebar />
      <main dir="rtl" style={{ marginRight: 'var(--sidebar-width, 0px)', padding: 'clamp(1rem, 4vw, 3rem)', paddingBottom: '6rem' }}>
        <h1>دفتر القيود والمحافظ</h1>
        <p><Link href={{ pathname: '/dashboard/reports/portfolio', query: { view: 'wallets', ...(stage ? { project: stage.projectId } : {}) } }}>تقرير أرصدة المحافظ</Link></p>
        <LedgerForm projects={projects} stage={stage} />
      </main>
    </>
  );
}
