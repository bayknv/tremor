import { NextResponse } from 'next/server';
import { getStructure } from '@/lib/store';
import { ingestSeries, parseCsv } from '@/lib/series';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: 'expected multipart form' }, { status: 400 });
  const id = String(form.get('structure') ?? '');
  const file = form.get('file');
  if (!id) return NextResponse.json({ error: 'structure required' }, { status: 400 });
  if (!(file instanceof File)) return NextResponse.json({ error: 'file required' }, { status: 400 });
  const structure = await getStructure(id);
  if (!structure) return NextResponse.json({ error: 'unknown structure' }, { status: 404 });
  if (file.size > 8 * 1024 * 1024) return NextResponse.json({ error: 'file over 8 MB' }, { status: 413 });

  const text = await file.text();
  try {
    const parsed = parseCsv(text);
    const result = await ingestSeries({ structure, series: parsed.series });
    return NextResponse.json({ ok: true, rows: parsed.rows, format: parsed.format, ...result });
  } catch (err: any) {
    return NextResponse.json({ error: String(err?.message ?? err) }, { status: 400 });
  }
}
