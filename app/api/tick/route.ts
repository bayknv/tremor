import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { DEMO_STRUCTURES, demoWindow, DEMO_HISTORY_HOURS } from '@/lib/demo';
import { getStructure, ingestWindow } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Advances the demo stream: one new window per structure per 20 s of wall clock. */
export async function POST() {
  const out: Record<string, unknown>[] = [];
  for (const demo of DEMO_STRUCTURES) {
    const structure = await getStructure(demo.id);
    if (!structure) continue;
    const last = await q<{ ts: string }>(
      `select ts from windows where structure_id = $1 order by ts desc limit 1`,
      [demo.id],
    );
    const lastTs = last[0] ? new Date(last[0].ts).getTime() : 0;
    if (Date.now() - lastTs < 18000) { out.push({ id: demo.id, skipped: true }); continue; }
    const tHours = DEMO_HISTORY_HOURS + (Date.now() - lastTs) / 3600000;
    const w = demoWindow(demo.id as any, Math.min(tHours, DEMO_HISTORY_HOURS + 2), Math.floor(Date.now() / 20000));
    const res = await ingestWindow({ structure, ts: new Date().toISOString(), axes: w.axes, source: 'demo' });
    out.push({ id: demo.id, ...res });
  }
  return NextResponse.json({ ok: true, advanced: out });
}
