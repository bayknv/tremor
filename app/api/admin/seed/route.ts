import { NextResponse } from 'next/server';
import { q } from '@/lib/db';
import { features as computeFeatures } from '@/lib/detect';
import { learnBaseline as buildBaseline, evaluate, advanceState } from '@/lib/score';
import { DEMO_STRUCTURES, demoWindow, DEMO_HISTORY_HOURS, DEMO_STEP_MINUTES } from '@/lib/demo';
import type { Axis, State } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const BASELINE_HOURS = 10;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.token !== process.env.ADMIN_TOKEN) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const now = Date.now();
  const steps = Math.floor((DEMO_HISTORY_HOURS * 60) / DEMO_STEP_MINUTES);
  const summary: any[] = [];

  for (const demo of DEMO_STRUCTURES) {
    const existing = await q<any>('select id, api_key from structures where id = $1', [demo.id]);
    const apiKey = existing[0]?.api_key ?? 'tk_demo_' + Math.random().toString(36).slice(2, 12);
    if (!existing.length) {
      await q(
        `insert into structures (id, name, kind, location, api_key, demo) values ($1,$2,$3,$4,$5,true)`,
        [demo.id, demo.name, demo.kind, demo.location, apiKey],
      );
    } else {
      await q(`update structures set name = $2, kind = $3, location = $4, demo = true where id = $1`,
        [demo.id, demo.name, demo.kind, demo.location]);
    }
    await q('delete from windows where structure_id = $1', [demo.id]);
    await q('delete from events where structure_id = $1', [demo.id]);
    await q('delete from baselines where structure_id = $1', [demo.id]);
    await q('delete from alerts where structure_id = $1', [demo.id]);

    // 1. generate every window through the real feature extractor
    type Gen = { ts: string; tHours: number; axis: Axis; f: ReturnType<typeof computeFeatures> };
    const gen: Gen[] = [];
    for (let i = 0; i < steps; i++) {
      const tHours = i * (DEMO_STEP_MINUTES / 60);
      const ts = new Date(now - (DEMO_HISTORY_HOURS - tHours) * 3600 * 1000).toISOString();
      const w = demoWindow(demo.id as any, tHours, i);
      for (const a of w.axes) gen.push({ ts, tHours, axis: a.axis, f: computeFeatures(a.samples, 200) });
    }

    // 2. insert windows
    const rows = gen.map((g) => [demo.id, g.ts, g.axis, g.f.rms, g.f.peak, g.f.domFreq, g.f.centroid,
      g.f.crest, g.f.kurtosis, JSON.stringify(g.f.peaks), 0, 'normal']);
    for (let i = 0; i < rows.length; i += 300) {
      const chunk = rows.slice(i, i + 300);
      const values = chunk.map((_, k) => {
        const b = k * 12;
        return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11},$${b + 12})`;
      }).join(',');
      await q(`insert into windows (structure_id, ts, axis, rms, peak, dom_freq, centroid, crest, kurtosis, peaks, score, state)
              values ${values}`, chunk.flat());
    }

    // 3. learn the baseline on the quiet period, per axis
    const baselines: Record<string, ReturnType<typeof buildBaseline>> = {};
    for (const axis of ['x', 'y', 'z'] as Axis[]) {
      const quiet = gen.filter((g) => g.axis === axis && g.tHours < BASELINE_HOURS);
      if (quiet.length < 8) continue;
      const b = buildBaseline(
        axis,
        quiet.map((g) => ({ rms: g.f.rms, peak: g.f.peak, dom_freq: g.f.domFreq, crest: g.f.crest, kurtosis: g.f.kurtosis })) as any,
        quiet.map((g) => g.f.peaks),
      );
      baselines[axis] = b;
      await q(
        `insert into baselines (structure_id, axis, learned_at, n_windows, mean_rms, std_rms, p99_rms, mean_peak,
           std_peak, p99_peak, med_freq, mad_freq, mean_crest, std_crest, mean_kurt, std_kurt, peaks)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
        [demo.id, axis, new Date(now - (DEMO_HISTORY_HOURS - BASELINE_HOURS) * 3600 * 1000).toISOString(),
          b.n_windows, b.mean_rms, b.std_rms, b.p99_rms, b.mean_peak, b.std_peak, b.p99_peak, b.med_freq,
          b.mad_freq, b.mean_crest, b.std_crest, b.mean_kurt, b.std_kurt, JSON.stringify(b.peaks)],
      );
    }
    await q(`insert into events (structure_id, ts, type, severity, axis, title, explanation)
             values ($1,$2,'baseline_learned','info','z',$3,$4)`,
      [demo.id, new Date(now - (DEMO_HISTORY_HOURS - BASELINE_HOURS) * 3600 * 1000).toISOString(),
        'Baseline learned', `Tremor studied ${BASELINE_HOURS} h of quiet vibration per axis and stored the normal band. Everything after this point is scored against it.`]);

    // 4. score every window after the baseline, in time order, and log the events
    const times = [...new Set(gen.filter((g) => g.tHours >= BASELINE_HOURS).map((g) => g.ts))];
    let state: State = 'normal';
    let up = 0, down = 0;
    const lastEventAt: Record<string, number> = {};
    let score = 0;
    const updates: unknown[][] = [];
    for (const ts of times) {
      let worstScore = 0;
      let worstState: State = 'normal';
      const rules: any[] = [];
      for (const axis of ['x', 'y', 'z'] as Axis[]) {
        const g = gen.find((x) => x.ts === ts && x.axis === axis);
        const b = baselines[axis];
        if (!g || !b) continue;
        const v = evaluate(b, g.f);
        updates.push([demo.id, ts, axis, v.score, v.state]);
        if (v.score > worstScore) { worstScore = v.score; worstState = v.state; }
        for (const r of v.rules) if (r.weight >= 0.5) rules.push({ axis, ...r });
      }
      score = worstScore;
      const next = advanceState(state, worstState, up, down);
      state = next.state; up = next.up; down = next.down;
      for (const r of rules) {
        const key = `${r.code}:${r.axis}`;
        if (lastEventAt[key] && Date.parse(ts) - lastEventAt[key] < 3 * 3600 * 1000) continue;
        lastEventAt[key] = Date.parse(ts);
        await q(`insert into events (structure_id, ts, type, severity, axis, title, explanation, features)
                 values ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [demo.id, ts, r.code, r.severity, r.axis, r.title, r.explanation, JSON.stringify({ score: worstScore, source: 'demo' })]);
      }
    }
    for (let i = 0; i < updates.length; i += 300) {
      const chunk = updates.slice(i, i + 300);
      const values = chunk.map((_, k) => {
        const b = k * 5;
        return `($${b + 1}::text,$${b + 2}::timestamptz,$${b + 3}::text,$${b + 4}::float8,$${b + 5}::text)`;
      }).join(',');
      await q(
        `update windows w set score = v.score, state = v.state
           from (values ${values}) as v(structure_id, ts, axis, score, state)
          where w.structure_id = v.structure_id and w.ts = v.ts and w.axis = v.axis`,
        chunk.flat(),
      );
    }
    await q(
      `insert into structure_state (structure_id, state, score, streak_up, streak_down, updated_at, last_seen)
       values ($1,$2,$3,$4,$5, now(), now())
       on conflict (structure_id) do update set state = $2, score = $3, streak_up = $4, streak_down = $5, updated_at = now(), last_seen = now()`,
      [demo.id, state, score, up, down],
    );

    const events = await q<any>(`select count(*)::int as c, max(ts) as last from events where structure_id = $1 and severity <> 'info'`, [demo.id]);
    summary.push({ id: demo.id, name: demo.name, state, score, windows: rows.length / 3, events: events[0]?.c ?? 0, api_key: apiKey });
  }

  return NextResponse.json({ ok: true, summary });
}
