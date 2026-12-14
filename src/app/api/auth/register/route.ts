import { NextResponse } from 'next/server';

export function POST() {
  return NextResponse.json({ error: 'Use the administrator member management screen' }, { status: 403 });
}
