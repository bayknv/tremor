import { NextResponse } from 'next/server';
import { getStructure, ingestWindow } from '@/lib/store';
import type { Axis } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/ingest
 * Header: x-api-key: <structure api key>
 * Body: { "structure": "a-01-esil-footbridge", "ts": "ISO", "sample_rate": 200,
 *         "axes": { "x": [...], "y": [...], "z": [...] } }
 *    or: { "samples": [[x,y,z], ...] }
 */
export async function POST(req: Request) {
  const key = req.headers.get('x-api-key') ?? '';
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'invalid JSON' }, { status: 400 }); }

  const structureId = body?.structure ?? body?.structure_id;
  if (!structureId) return NextResponse.json({ error: 'structure required' }, { status: 400 });
  const structure = await getStructure(String(structureId));
  if (!structure) return NextResponse.json({ error: 'unknown structure' }, { status: 404 });
  if (structure.api_key !== key) return NextResponse.json({ error: 'bad api key' }, { status: 401 });

  const axes: { axis: Axis; samples: number[] }[] = [];
  if (body.axes && typeof body.axes === 'object') {
    for (const a of ['x', 'y', 'z'] as Axis[]) {
      const arr = body.axes[a];
      if (Array.isArray(arr) && arr.length) axes.push({ axis: a, samples: arr.map(Number) });
    }
  } else if (Array.isArray(body.samples)) {
    const rows: number[][] = body.samples.map((r: any) => (Array.isArray(r) ? r.map(Number) : [Number(r)]));
    const cols = Math.max(...rows.map((r) => r.length));
    for (let c = 0; c < Math.min(3, cols); c++) {
      axes.push({ axis: (['x', 'y', 'z'] as Axis[])[c], samples: rows.map((r) => r[c] ?? 0) });
    }
  }
  if (!axes.length) return NextResponse.json({ error: 'no samples' }, { status: 400 });

  const result = await ingestWindow({
    structure,
    ts: body.ts ? new Date(body.ts).toISOString() : undefined,
    sampleRate: Number(body.sample_rate ?? structure.sample_rate_hz),
    axes,
    source: 'api',
  });
  return NextResponse.json({ ok: true, ...result });
}

export async function GET() {
  return NextResponse.json({
    endpoint: 'POST /api/ingest',
    headers: { 'x-api-key': 'the api key shown on the structure page' },
    body: { structure: 'structure id', ts: 'ISO 8601 (optional)', sample_rate: 200, axes: { x: ['g'], y: ['g'], z: ['g'] } },
    note: 'One window is 256-2048 samples per axis at a fixed rate. Send at most one window every 20 s.',
  });
}
