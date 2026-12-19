import { NextResponse } from 'next/server';
import { createStructure, getStructures } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ structures: await getStructures() });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.token !== process.env.ADMIN_TOKEN) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const name = String(body?.name ?? '').trim();
  if (!name) return NextResponse.json({ error: 'name required' }, { status: 400 });
  const id = String(body?.id ?? name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const structure = await createStructure({ id, name, kind: String(body?.kind ?? 'Structure'), location: body?.location });
  return NextResponse.json({ ok: true, structure });
}
