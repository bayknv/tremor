import { NextResponse } from 'next/server';
import { getBaselines, getEvents, getLatestWindows, getState, getStructure, getWindows } from '@/lib/store';
import type { Axis } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });
  const structure = await getStructure(id);
  if (!structure) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const axis = (url.searchParams.get('axis') ?? 'z') as Axis;
  const hours = Math.min(72, Math.max(1, Number(url.searchParams.get('hours') ?? 6)));
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const [windows, events, state, baselines, latest] = await Promise.all([
    getWindows(id, axis, since), getEvents(id, 40), getState(id), getBaselines(id), getLatestWindows(id),
  ]);
  return NextResponse.json({ structure, windows, events, state, baseline: baselines[axis] ?? null, latest });
}
