import { NextResponse } from 'next/server';
import { learnBaselineFor } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.token !== process.env.ADMIN_TOKEN) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!body?.id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  const res = await learnBaselineFor(String(body.id), Number(body.hours ?? 24));
  return NextResponse.json({ ok: true, ...res });
}
