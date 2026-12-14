import { getAdminSessionId } from '@/lib/admin-session';
import prisma from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: { id: string; fileId: string } }) {
  if (!await getAdminSessionId()) return new Response(null, { status: 403 });
  const file = await prisma.stageFile.findFirst({
    where: { id: params.fileId, stage: { projectId: params.id } },
    select: { bytes: true, name: true, mediaType: true },
  });
  if (!file) return new Response(null, { status: 404 });
  const encoded = encodeURIComponent(file.name).replace(/['()*]/g, character =>
    `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      'Content-Type': file.mediaType,
      'Content-Disposition': `attachment; filename="attachment"; filename*=UTF-8''${encoded}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
