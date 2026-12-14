import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function getAdminSessionId() {
  const session = await getServerSession(authOptions);
  const actor = session?.user as { id?: string; role?: string } | undefined;
  return actor?.role === 'ADMIN' ? actor.id ?? null : null;
}
