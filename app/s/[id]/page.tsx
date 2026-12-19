import Link from 'next/link';
import { notFound } from 'next/navigation';
import { q } from '@/lib/db';
import { getAlerts } from '@/lib/email';
import { getBaselines, getEvents, getState, getStructure, getWindows } from '@/lib/store';
import { evaluate } from '@/lib/score';
import { fmtDateTime, g } from '@/lib/format';
import type { Axis, Features } from '@/lib/types';
import StateBadge from '@/components/StateBadge';
import TrendChart from '@/components/TrendChart';
import LiveRefresher from '@/components/LiveRefresher';
import AdminButtons from '@/components/AdminButtons';
import UploadPanel from '@/components/UploadPanel';

export const dynamic = 'force-dynamic';

const AXES: Axis[] = ['x', 'y', 'z'];

export default async function StructurePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ axis?: string; hours?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const axis = (AXES.includes(sp.axis as Axis) ? sp.axis : 'z') as Axis;
  const hours = Math.min(72, Math.max(1, Number(sp.hours ?? 6)));

  const structure = await getStructure(id);
  if (!structure) notFound();

  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const [windows, events, state, baselines, latest, alerts] = await Promise.all([
    getWindows(id, axis, since),
    getEvents(id, 30),
    getState(id),
    getBaselines(id),
    q<any>(
      `select distinct on (axis) axis, ts, rms, peak, dom_freq, crest, kurtosis, peaks, score, state
         from windows where structure_id = $1 order by axis, ts desc`,
      [id],
    ),
    getAlerts(id, 6),
  ]);

  const byAxis: Record<string, any> = Object.fromEntries(latest.map((r) => [r.axis, r]));
  const verdicts = AXES.map((a) => {
    const row = byAxis[a];
    const b = baselines[a];
    if (!row || !b) return null;
    const f: Features = {
      rms: Number(row.rms),
      peak: Number(row.peak),
      domFreq: Number(row.dom_freq),
      centroid: 0,
      crest: Number(row.crest),
      kurtosis: Number(row.kurtosis),
      peaks: row.peaks ?? [],
    };
    return { axis: a, verdict: evaluate(b, f), row };
  }).filter(Boolean) as { axis: Axis; verdict: ReturnType<typeof evaluate>; row: any }[];
  verdicts.sort((x, y) => y.verdict.score - x.verdict.score);
  const top = verdicts[0];

  const zRow = byAxis['z'];
  const zBase = baselines['z'];
  const rmsRatio = zRow && zBase && zBase.mean_rms > 0 ? Number(zRow.rms) / zBase.mean_rms : null;
  const freqDelta = zRow && zBase && Number(zBase.med_freq) > 0
    ? (Number(zRow.dom_freq) - Number(zBase.med_freq)) / Number(zBase.med_freq)
    : null;

  const chartPoints = windows.map((w) => ({ ts: w.ts, rms: Number(w.rms), state: w.state }));
  const axisBase = baselines[axis];
  const baselineHigh = axisBase ? Math.max(axisBase.p99_rms, axisBase.mean_rms + 3 * axisBase.std_rms) : 0.004;
  const hasBaseline = Boolean(zBase);

  const link = (patch: Record<string, string | number>) => {
    const p = new URLSearchParams({ axis, hours: String(hours) });
    for (const [k, v] of Object.entries(patch)) p.set(k, String(v));
    return `/s/${id}?${p.toString()}`;
  };

  return (
    <main className="shell">
      <div style={{ paddingTop: 18 }}>
        <Link href="/" className="tiny muted mono">← all structures</Link>
      </div>

      <div className="page-head">
        <div>
          <div className="eyebrow">
            {structure.kind}
            {structure.location ? ` · ${structure.location}` : ''}
          </div>
          <h1>{structure.name}</h1>
          <div className="sub mono" style={{ fontSize: 11.5 }}>
            {structure.id} · {structure.sample_rate_hz} Hz · {structure.window_samples} samples/window
            {structure.demo ? ' · demo stream' : ''}
          </div>
        </div>
        <div className="row">
          <StateBadge state={state.state} />
          <LiveRefresher demo={structure.demo} />
          <AdminButtons id={id} hasBaseline={hasBaseline} />
        </div>
      </div>

      <div className="kpis" style={{ marginBottom: 16 }}>
        <div className="kpi">
          <div className="k">State</div>
          <div
            className="v"
            style={{ color: state.state === 'alert' ? 'var(--alert)' : state.state === 'watch' ? 'var(--watch)' : 'var(--normal)' }}
          >
            {state.state.toUpperCase()}
          </div>
        </div>
        <div className="kpi">
          <div className="k">Anomaly score</div>
          <div className="v">
            {Number(state.score).toFixed(1)}
            <span className="u">/10</span>
          </div>
        </div>
        <div className="kpi">
          <div className="k">RMS now</div>
          <div className="v">
            {g(zRow?.rms)}
            <span className="u">g</span>
          </div>
          <div className="tiny muted">{rmsRatio ? `${rmsRatio.toFixed(2)}x baseline` : 'no baseline yet'}</div>
        </div>
        <div className="kpi">
          <div className="k">Dominant frequency</div>
          <div className="v">
            {zRow ? Number(zRow.dom_freq).toFixed(2) : '—'}
            <span className="u">Hz</span>
          </div>
          <div className="tiny muted">
            {freqDelta !== null
              ? `${(freqDelta * 100).toFixed(1)}% vs baseline`
              : hasBaseline
                ? 'baseline frequency not stable enough to compare'
                : 'no baseline yet'}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="panel">
          <div className="panel-h">
            <h3>Vibration level · {axis} axis</h3>
            <div className="row" style={{ gap: 6 }}>
              <div className="seg">
                {AXES.map((a) => (
                  <Link key={a} href={link({ axis: a })} className={a === axis ? 'on' : ''}>{a}</Link>
                ))}
              </div>
              <div className="seg">
                {[1, 6, 24, 48].map((h) => (
                  <Link key={h} href={link({ hours: h })} className={h === hours ? 'on' : ''}>{h}h</Link>
                ))}
              </div>
            </div>
          </div>
          <div className="panel-b">
            <TrendChart
              points={chartPoints}
              baselineMean={axisBase?.mean_rms ?? 0}
              baselineHigh={baselineHigh}
            />
          </div>
        </div>

        <div className="stack">
          <div className="panel">
            <div className="panel-h">
              <h3>Why this state</h3>
              <span className="tiny muted mono">
                {top ? `${top.axis} axis · score ${top.verdict.score.toFixed(1)}` : 'no data'}
              </span>
            </div>
            <div className="panel-b">
              {!hasBaseline && (
                <div className="note quiet small" style={{ marginBottom: 10 }}>
                  No baseline yet. Send a quiet period of data, then press “Learn baseline”. Until then windows are
                  recorded but not scored.
                </div>
              )}
              {top ? (
                <>
                  <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 6 }}>{top.verdict.headline}</div>
                  <p className="small muted" style={{ marginBottom: 10 }}>{top.verdict.explanation}</p>
                  <div className="tiny mono muted">
                    rules fired:{' '}
                    {top.verdict.rules.length
                      ? top.verdict.rules.map((r) => `${r.code} ${(r.weight * 100).toFixed(0)}%`).join(' · ')
                      : 'none'}
                  </div>
                  {top.verdict.state !== 'normal' && (
                    <div className="note small" style={{ marginTop: 12 }}>
                      <strong>Send someone to look.</strong> This is a signal to inspect, not a diagnosis. Tremor reads
                      one accelerometer and cannot see cracks, corrosion, settlement, or any part of the structure that
                      is not moving.
                    </div>
                  )}
                </>
              ) : (
                <div className="empty">No windows yet.</div>
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-h">
              <h3>Learned baseline</h3>
              <span className="tiny muted mono">quiet period</span>
            </div>
            <div className="panel-b tight">
              <table>
                <thead>
                  <tr>
                    <th>Axis</th>
                    <th className="num">RMS mean</th>
                    <th className="num">p99</th>
                    <th className="num">Freq</th>
                    <th className="num">Windows</th>
                  </tr>
                </thead>
                <tbody>
                  {AXES.filter((a) => baselines[a]).map((a) => (
                    <tr key={a}>
                      <td className="mono">{a}</td>
                      <td className="num">{g(baselines[a].mean_rms)}</td>
                      <td className="num">{g(baselines[a].p99_rms)}</td>
                      <td className="num">{baselines[a].med_freq.toFixed(2)} Hz</td>
                      <td className="num">{baselines[a].n_windows}</td>
                    </tr>
                  ))}
                  {!hasBaseline && (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty">Not learned yet.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h">
              <h3>Alert email</h3>
              <span className="tiny muted mono">{alerts.length} recent</span>
            </div>
            <div className="panel-b tight">
              {alerts.length ? (
                <table>
                  <tbody>
                    {alerts.map((a) => (
                      <tr key={a.id}>
                        <td className="mono-sm muted" style={{ width: 96 }}>{fmtDateTime(a.ts)}</td>
                        <td className="small">{String(a.subject).replace(/^Tremor alert: /, '')}</td>
                        <td
                          className="mono-sm"
                          style={{ color: a.status === 'sent' ? 'var(--normal)' : a.status === 'failed' ? 'var(--alert)' : 'var(--ink-3)' }}
                        >
                          {a.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="empty">
                  No alert raised on this structure yet. One email goes out the moment it moves from normal or watch
                  into alert, with the reason.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-h">
          <h3>Event history</h3>
          <span className="tiny muted mono">newest first · last 30</span>
        </div>
        <div className="panel-b tight">
          {events.length ? (
            events.map((e) => (
              <div className="event" key={e.id}>
                <div className="when">
                  {fmtDateTime(e.ts)}
                  <div className="tiny" style={{ marginTop: 2 }}>{e.axis ? `${e.axis} axis` : ''}</div>
                </div>
                <div>
                  <div className="what">
                    <span className={`sev-bar ${e.severity}`} />
                    {e.title}
                    <span className="badge info" style={{ marginLeft: 8, fontSize: 9.5 }}>{String(e.type).replace('_', ' ')}</span>
                  </div>
                  <div className="why">{e.explanation}</div>
                </div>
              </div>
            ))
          ) : (
            <div className="empty">No events. A quiet structure produces no events, and that is the point.</div>
          )}
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="panel">
          <div className="panel-h">
            <h3>Upload a recording</h3>
            <span className="tiny muted mono">CSV · same pipeline as a live sensor</span>
          </div>
          <div className="panel-b">
            <UploadPanel id={id} />
          </div>
        </div>
        <div className="panel">
          <div className="panel-h">
            <h3>Live endpoint</h3>
            <span className="tiny muted mono">POST /api/ingest</span>
          </div>
          <div className="panel-b">
            <label className="field">
              <span>API key for this structure</span>
              <input type="text" readOnly value={structure.api_key} />
            </label>
            <pre className="code" style={{ marginBottom: 8 }}>{`curl -X POST $BASE_URL/api/ingest \\
  -H 'content-type: application/json' \\
  -H 'x-api-key: ${structure.api_key}' \\
  -d '{"structure":"${id}","sample_rate":200,"axes":{"z":[...]}}'`}</pre>
            <p className="tiny muted" style={{ marginBottom: 0 }}>
              Keep the key server-side. Anyone holding it can post windows into this structure.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
