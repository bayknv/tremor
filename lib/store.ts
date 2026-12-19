import { q, one } from './db';
import { features as computeFeatures } from './detect';
import { advanceState, evaluate, learnBaseline as buildBaseline } from './score';
import type { Axis, Baseline, EventRow, Features, State, Structure, WindowRow } from './types';
import { sendAlertEmail } from './email';

export const AXES: Axis[] = ['x', 'y', 'z'];

export async function getStructures(): Promise<Structure[]> {
  return q<Structure>('select * from structures where archived = false order by demo desc, name asc');
}

export async function getStructure(id: string): Promise<Structure | null> {
  return one<Structure>('select * from structures where id = $1', [id]);
}

export async function getWindows(id: string, axis: Axis, sinceIso: string): Promise<WindowRow[]> {
  return q<WindowRow>(
    `select ts, axis, rms, peak, dom_freq, centroid, crest, kurtosis, score, state
       from windows where structure_id = $1 and axis = $2 and ts >= $3
      order by ts asc limit 3000`,
    [id, axis, sinceIso],
  );
}

export async function getLatestWindows(id: string): Promise<WindowRow[]> {
  return q<WindowRow>(
    `select distinct on (axis) ts, axis, rms, peak, dom_freq, centroid, crest, kurtosis, score, state
       from windows where structure_id = $1 order by axis, ts desc`,
    [id],
  );
}

export async function getEvents(id: string, limit = 40): Promise<EventRow[]> {
  return q<EventRow>(
    `select id, structure_id, ts, type, severity, axis, title, explanation, features
       from events where structure_id = $1 order by ts desc limit $2`,
    [id, limit],
  );
}

export async function getBaselines(id: string): Promise<Record<string, Baseline>> {
  const rows = await q<any>('select * from baselines where structure_id = $1', [id]);
  const out: Record<string, Baseline> = {};
  for (const r of rows) {
    out[r.axis] = {
      axis: r.axis, n_windows: r.n_windows,
      mean_rms: Number(r.mean_rms), std_rms: Number(r.std_rms), p99_rms: Number(r.p99_rms),
      mean_peak: Number(r.mean_peak), std_peak: Number(r.std_peak), p99_peak: Number(r.p99_peak),
      med_freq: Number(r.med_freq), mad_freq: Number(r.mad_freq),
      mean_crest: Number(r.mean_crest), std_crest: Number(r.std_crest),
      mean_kurt: Number(r.mean_kurt), std_kurt: Number(r.std_kurt),
      peaks: r.peaks ?? [],
    };
  }
  return out;
}

export async function getState(id: string): Promise<{ state: State; score: number; last_seen: string | null; streak_up: number; streak_down: number }> {
  const row = await one<any>('select state, score, last_seen, streak_up, streak_down from structure_state where structure_id = $1', [id]);
  return {
    state: (row?.state as State) ?? 'normal',
    score: Number(row?.score ?? 0),
    last_seen: row?.last_seen ?? null,
    streak_up: Number(row?.streak_up ?? 0),
    streak_down: Number(row?.streak_down ?? 0),
  };
}

export type IngestAxis = { axis: Axis; samples: number[] };

/** Full pipeline for one window of raw samples across axes. */
export async function ingestWindow(opts: {
  structure: Structure;
  ts?: string;
  sampleRate?: number;
  axes: IngestAxis[];
  source?: 'api' | 'csv' | 'demo';
}): Promise<{ state: State; score: number; events: { type: string; title: string; severity: string }[] }> {
  const { structure } = opts;
  const ts = opts.ts ?? new Date().toISOString();
  const rate = opts.sampleRate ?? structure.sample_rate_hz;
  const baselines = await getBaselines(structure.id);
  const prev = await getState(structure.id);

  let worstScore = 0;
  let worstVerdictState: State = 'normal';
  const fired: { axis: Axis; verdict: ReturnType<typeof evaluate> }[] = [];
  const inserts: unknown[][] = [];

  for (const { axis, samples } of opts.axes) {
    if (!samples || samples.length < 32) continue;
    const f = computeFeatures(samples, rate);
    const b = baselines[axis];
    let verdict = { score: 0, state: 'normal' as State, rules: [] as any[], headline: '', explanation: '' };
    if (b && b.n_windows >= 8) verdict = evaluate(b, f);
    inserts.push([structure.id, ts, axis, f.rms, f.peak, f.domFreq, f.centroid, f.crest, f.kurtosis, JSON.stringify(f.peaks), verdict.score, verdict.state]);
    if (verdict.score > worstScore) { worstScore = verdict.score; worstVerdictState = verdict.state; }
    if (verdict.rules.length) fired.push({ axis, verdict });
  }

  for (const row of inserts) {
    await q(
      `insert into windows (structure_id, ts, axis, rms, peak, dom_freq, centroid, crest, kurtosis, peaks, score, state)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      row,
    );
  }

  const next = advanceState(prev.state, worstVerdictState, prev.streak_up, prev.streak_down);
  await q(
    `insert into structure_state (structure_id, state, score, streak_up, streak_down, updated_at, last_seen)
     values ($1,$2,$3,$4,$5, now(), $6)
     on conflict (structure_id) do update set state = $2, score = $3, streak_up = $4, streak_down = $5, updated_at = now(), last_seen = $6`,
    [structure.id, next.state, worstScore, next.up, next.down, ts],
  );

  const created: { type: string; title: string; severity: string }[] = [];
  for (const { axis, verdict } of fired) {
    for (const rule of verdict.rules) {
      if (rule.weight < 0.35) continue;
      const recent = await one<any>(
        `select id from events where structure_id = $1 and type = $2 and axis = $3 and ts > now() - interval '20 minutes'`,
        [structure.id, rule.code, axis],
      );
      if (recent) continue;
      await q(
        `insert into events (structure_id, ts, type, severity, axis, title, explanation, features)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [structure.id, ts, rule.code, rule.severity, axis, rule.title, rule.explanation,
          JSON.stringify({ score: verdict.score, window: { rms: 0, peak: 0 } })],
      );
      created.push({ type: rule.code, title: rule.title, severity: rule.severity });
    }
  }

  if (prev.state !== 'alert' && next.state === 'alert') {
    await raiseAlert(structure, fired, worstScore);
  }
  return { state: next.state, score: worstScore, events: created };
}

async function raiseAlert(structure: Structure, fired: { axis: Axis; verdict: any }[], score: number) {
  const primary = fired.sort((a, b) => b.verdict.score - a.verdict.score)[0];
  const subject = `Tremor alert: ${structure.name} moved outside its baseline`;
  const reason = primary
    ? primary.verdict.rules.map((r: any) => r.explanation).join(' ')
    : 'The combined anomaly score crossed the alert threshold.';
  const body = [
    `Structure: ${structure.name}${structure.location ? ` (${structure.location})` : ''}`,
    `State: ALERT. Anomaly score ${score.toFixed(1)} of 10.`,
    '',
    reason,
    '',
    'This is a signal to inspect, not a diagnosis. Tremor reads one accelerometer and cannot see cracks, corrosion, foundation settlement or anything happening on parts of the structure that are not moving.',
    '',
    `Open the dashboard: ${process.env.PUBLIC_BASE_URL ?? ''}/s/${structure.id}`,
  ].join('\n');
  await sendAlertEmail({ structureId: structure.id, subject, body });
}

export async function learnBaselineFor(id: string, hours = 24): Promise<{ axes: number; windows: number }> {
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  let total = 0;
  for (const axis of AXES) {
    const rows = await q<any>(
      `select rms, peak, dom_freq, crest, kurtosis, peaks from windows
        where structure_id = $1 and axis = $2 and ts >= $3 and state = 'normal'
        order by ts asc limit 2000`,
      [id, axis, since],
    );
    if (rows.length < 8) continue;
    const b = buildBaseline(axis, rows as any, rows.map((r) => r.peaks ?? []));
    total += rows.length;
    await q(
      `insert into baselines (structure_id, axis, learned_at, n_windows, mean_rms, std_rms, p99_rms,
         mean_peak, std_peak, p99_peak, med_freq, mad_freq, mean_crest, std_crest, mean_kurt, std_kurt, peaks)
       values ($1,$2,now(),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       on conflict (structure_id, axis) do update set
         learned_at = now(), n_windows = $3, mean_rms = $4, std_rms = $5, p99_rms = $6,
         mean_peak = $7, std_peak = $8, p99_peak = $9, med_freq = $10, mad_freq = $11,
         mean_crest = $12, std_crest = $13, mean_kurt = $14, std_kurt = $15, peaks = $16`,
      [id, axis, b.n_windows, b.mean_rms, b.std_rms, b.p99_rms, b.mean_peak, b.std_peak, b.p99_peak,
        b.med_freq, b.mad_freq, b.mean_crest, b.std_crest, b.mean_kurt, b.std_kurt, JSON.stringify(b.peaks)],
    );
    await q(
      `insert into events (structure_id, ts, type, severity, axis, title, explanation)
       values ($1, now(), 'baseline_learned', 'info', $2, $3, $4)`,
      [id, axis, `Baseline learned on ${axis} axis`,
        `Tremor studied ${b.n_windows} quiet windows: RMS ${b.mean_rms.toFixed(5)} g, dominant frequency ${b.med_freq.toFixed(2)} Hz. New windows are now scored against this.`],
    );
  }
  return { axes: AXES.length, windows: total };
}

export async function getOverview(): Promise<any[]> {
  return q<any>(
    `select s.id, s.name, s.kind, s.location, s.demo,
            coalesce(st.state, 'normal') as state, coalesce(st.score, 0) as score,
            st.last_seen,
            (select count(*) from events e where e.structure_id = s.id and e.severity <> 'info' and e.ts > now() - interval '7 days') as events_7d,
            (select count(*) from windows w where w.structure_id = s.id and w.ts > now() - interval '24 hours') as windows_24h,
            (select w.rms from windows w where w.structure_id = s.id and w.axis = 'z' order by w.ts desc limit 1) as rms,
            (select w.dom_freq from windows w where w.structure_id = s.id and w.axis = 'z' order by w.ts desc limit 1) as dom_freq,
            (select json_agg(x) from (select rms, score, ts from windows w where w.structure_id = s.id and w.axis = 'z' order by w.ts desc limit 60) x) as spark
       from structures s left join structure_state st on st.structure_id = s.id
      where s.archived = false
      order by (coalesce(st.state,'normal') = 'alert') desc, (coalesce(st.state,'normal') = 'watch') desc, s.name asc`,
  );
}

export async function createStructure(input: { id: string; name: string; kind: string; location?: string }): Promise<Structure> {
  const key = 'tk_' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);
  const row = await one<Structure>(
    `insert into structures (id, name, kind, location, api_key) values ($1,$2,$3,$4,$5) returning *`,
    [input.id, input.name, input.kind, input.location ?? null, key],
  );
  if (!row) throw new Error('insert failed');
  await q(`insert into structure_state (structure_id, state, score) values ($1,'normal',0)`, [row.id]);
  return row;
}
