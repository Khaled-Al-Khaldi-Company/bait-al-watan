import { NextResponse } from 'next/server';
import { getAdminSessionId } from '@/lib/admin-session';
import prisma from '@/lib/prisma';

const maxBytes = 3 * 1024 * 1024;

function format(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  return null;
}

export async function POST(request: Request, { params }: { params: { id: string } }) {
  if (!await getAdminSessionId()) return NextResponse.json({ error: 'صلاحية المدير مطلوبة' }, { status: 403 });
  if (Number(request.headers.get('content-length')) > maxBytes + 65536) {
    return NextResponse.json({ error: 'الحد الأقصى 3 ميغابايت للملف' }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const file = form?.get('file');
  const stageId = form?.get('stageId');
  if (typeof stageId !== 'string' || !(file instanceof File) || !file.size) {
    return NextResponse.json({ error: 'اختر المرحلة والملف' }, { status: 400 });
  }
  if (file.size > maxBytes) return NextResponse.json({ error: 'الحد الأقصى 3 ميغابايت للملف' }, { status: 413 });
  const bytes = Buffer.from(await file.arrayBuffer());
  const mediaType = format(bytes);
  if (!mediaType) return NextResponse.json({ error: 'الملفات المدعومة PDF وPNG وJPEG' }, { status: 415 });
  const stage = await prisma.projectStage.findFirst({ where: { id: stageId, projectId: params.id }, select: { id: true } });
  if (!stage) return NextResponse.json({ error: 'المرحلة غير موجودة في هذا المشروع' }, { status: 404 });
  const name = file.name.replace(/[\x00-\x1f\x7f/\\]/g, '_').slice(0, 160) || 'attachment';
  const record = await prisma.stageFile.create({
    data: { stageId, name, mediaType, bytes, size: bytes.length },
    select: { id: true, name: true, size: true },
  });
  return NextResponse.json(record, { status: 201 });
}
