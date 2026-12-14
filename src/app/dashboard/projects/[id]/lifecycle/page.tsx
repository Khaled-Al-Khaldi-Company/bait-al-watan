import { redirect } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import { getAdminSessionId } from '@/lib/admin-session';
import ProjectLifecycle from './ProjectLifecycle';

export const dynamic = 'force-dynamic';

export default async function LifecyclePage({ params }: { params: { id: string } }) {
  if (!await getAdminSessionId()) redirect('/dashboard');
  return (
    <>
      <Sidebar />
      <ProjectLifecycle projectId={params.id} />
    </>
  );
}
