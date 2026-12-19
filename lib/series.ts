import { q } from './db';
import { features as computeFeatures, median } from './detect';
import { advanceState, evaluate } from './score';
import { getBaselines, getState } from './store';
import { sendAlertEmail } from './email';
import type { Axis, State, Structure } from './types';

/** Ingest a continuous multi-axis series (CSV upload) as consecutive windows. */
export async function ingestSeries(opts: {
  structure: Structure;
  series: { axis: Axis; samples: number[]; rate: number; startTs: number }[];
  windowSamples?: number;
  maxWindows?: number;
}): Promise<{ windows: number; state: State; score: number; events: number; truncated: boolean }> {
  const n = opts.windowSamples ?? opts.structure.window_samples ?? 512;
  const maxWindows = opts.maxWindows ?? 600;
  const baselines = await getBaselines(opts.structure.id);
  const prev = await getState(opts.structure.id);
  const rows: unknown[][] = [];
  const fired: { ts: string; axis: Axis; rules: any[] }[] = [];
  let windows = 0;
  let worst = 0;
  let worstState: State = 'normal';
  let truncated = false;

  for (const s of opts.series) {
    const count = Math.floor(s.samples.length / n);
    const use = Math.min(count, maxWindows);
    if (count > maxWindows) truncated = true;
    for (let w = 0; w < use; w++) {
      const chunk = s.samples.slice(w * n, w * n + n);
      const ts = new Date(s.startTs + (w * n * 1000) / s.rate).toISOString();
      const f = computeFeatures(chunk, s.rate);
      const b = baselines[s.axis];
      const v = b && b.n_windows >= 8 ? evaluate(b, f) : { score: 0, state: 'normal' as State, rules: [] as any[] };
      rows.push([opts.structure.id, ts, s.axis, f.rms, f.peak, f.domFreq, f.centroid, f.crest, f.kurtosis,
        JSON.stringify(f.peaks), v.score, v.state]);
      if (v.score > worst) { worst = v.score; worstState = v.state; }
      if (v.rules.length) fired.push({ ts, axis: s.axis, rules: v.rules });
      if (s.axis === 'z') windows++;
    }
  }

  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const values = chunk.map((_, k) => {
      const base = k * 12;
      return `($${base + 1},$${base + 2},$${base + 3},$${base + 4},$${base + 5},$${base + 6},$${base + 7},$${base + 8},$${base + 9},$${base + 10},$${base + 11},$${base + 12})`;
    }).join(',');
    await q(
      `insert into windows (structure_id, ts, axis, rms, peak, dom_freq, centroid, crest, kurtosis, peaks, score, state)
       values ${values}`,
      chunk.flat(),
    );
  }

  const next = advanceState(prev.state, worstState, 0, 0);
  await q(
    `insert into structure_state (structure_id, state, score, updated_at, last_seen)
     values ($1,$2,$3, now(), now())
     on conflict (structure_id) do update set state = $2, score = $3, updated_at = now(), last_seen = now()`,
    [opts.structure.id, next.state, worst],
  );

  let events = 0;
  const seen = new Set<string>();
  for (const f of fired.slice(-40)) {
    for (const rule of f.rules) {
      if (rule.weight < 0.4) continue;
      const k = `${rule.code}:${f.axis}`;
      if (seen.has(k)) continue;
      seen.add(k);
      await q(
        `insert into events (structure_id, ts, type, severity, axis, title, explanation, features)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [opts.structure.id, f.ts, rule.code, rule.severity, f.axis, rule.title, rule.explanation, JSON.stringify({ source: 'csv' })],
      );
      events++;
    }
  }

  if (prev.state !== 'alert' && next.state === 'alert') {
    const top = fired[fired.length - 1];
    await sendAlertEmail({
      structureId: opts.structure.id,
      subject: `Tremor alert: ${opts.structure.name} moved outside its baseline`,
      body: `Structure: ${opts.structure.name}\nState: ALERT after an uploaded recording.\n\n${top ? top.rules.map((r) => r.explanation).join(' ') : ''}\n\nThis is a signal to inspect, not a diagnosis.`,
    });
  }

  return { windows, state: next.state, score: worst, events, truncated };
}

/** Parse a CSV with either `timestamp,axis,value` rows or `timestamp,x,y,z` rows. */
export function parseCsv(text: string): { series: { axis: Axis; samples: number[]; rate: number; startTs: number }[]; rows: number; format: string } {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length && !l.trim().startsWith('#'));
  if (!lines.length) throw new Error('empty file');
  const head = lines[0].split(/[,;\t]/).map((h) => h.trim().toLowerCase());
  const hasHeader = head.some((h) => /time|timestamp|t$|axis|value|acc|x|y|z/.test(h));
  const body = hasHeader ? lines.slice(1) : lines;
  const cols = (hasHeader ? head : ['timestamp', 'x', 'y', 'z']);

  const longFormat = cols.includes('axis') || cols.includes('value');
  const buckets: Record<string, { t: number; v: number }[]> = { x: [], y: [], z: [] };

  for (const line of body) {
    const parts = line.split(/[,;\t]/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const t = Date.parse(parts[0].replace(' ', 'T'));
    if (Number.isNaN(t)) continue;
    if (longFormat) {
      const ai = cols.findIndex((c) => c === 'axis');
      const vi = cols.findIndex((c) => c === 'value');
      const axis = (parts[ai >= 0 ? ai : 1] || 'z').toLowerCase()[0];
      const val = Number(parts[vi >= 0 ? vi : 2]);
      if (['x', 'y', 'z'].includes(axis) && Number.isFinite(val)) buckets[axis].push({ t, v: val });
    } else {
      for (const axis of ['x', 'y', 'z'] as Axis[]) {
        const i = cols.indexOf(axis);
        if (i < 0) continue;
        const val = Number(parts[i]);
        if (Number.isFinite(val)) buckets[axis].push({ t, v: val });
      }
    }
  }

  const series = (['x', 'y', 'z'] as Axis[])
    .filter((a) => buckets[a].length >= 64)
    .map((axis) => {
      const arr = buckets[axis].sort((p, q2) => p.t - q2.t);
      const dts = arr.slice(1, 200).map((p, i) => (p.t - arr[i].t) / 1000).filter((d) => d > 0);
      const dt = median(dts) || 0.005;
      return { axis, samples: arr.map((p) => p.v), rate: Math.max(1, Math.round(1 / dt)), startTs: arr[0].t };
    });
  if (!series.length) throw new Error('no usable accelerometer columns found');
  return { series, rows: body.length, format: longFormat ? 'long (timestamp,axis,value)' : 'wide (timestamp,x,y,z)' };
}
