import { NextResponse } from 'next/server';
import { getStructure, ingestWindow } from '@/lib/store';
import { mulberry32, synthWindow } from '@/lib/demo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Injects a synthetic event into a structure. Clearly labelled in the event log. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.token !== process.env.ADMIN_TOKEN) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const structure = await getStructure(String(body?.id ?? ''));
  if (!structure) return NextResponse.json({ error: 'unknown structure' }, { status: 404 });
  const kind = body?.kind === 'impact' ? 'impact' : 'stiffness';
  const rng = mulberry32(Date.now() & 0xffffffff);
  const axes = (['x', 'y', 'z'] as const).map((axis) => ({
    axis,
    samples: kind === 'impact'
      ? synthWindow({ tones: [{ f: 4.6, a: 1 }], rms: 0.0024, rng, impactPeak: axis === 'z' ? 0.55 : 0.25 })
      : synthWindow({ tones: [{ f: 3.85, a: 1 }], rms: 0.0062, rng }),
  }));
  const res = await ingestWindow({ structure, axes, source: 'api' });
  return NextResponse.json({ ok: true, simulated: kind, ...res });
}
