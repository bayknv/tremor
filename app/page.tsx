import Link from 'next/link';
import { getOverview } from '@/lib/store';
import { getStructures } from '@/lib/store';
import StateBadge from '@/components/StateBadge';
import Sparkline from '@/components/Sparkline';
import LiveRefresher from '@/components/LiveRefresher';
import { createStructureAction } from './actions';
import { fmtAgo, fmtTime, g, hz } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Home() {
  let rows: any[] = [];
  let structures: any[] = [];
  let dbError: string | null = null;
  try {
    rows = await getOverview();
    structures = await getStructures();
  } catch (err: any) {
    dbError = String(err?.message ?? err);
  }

  const alerts = rows.filter((r) => r.state === 'alert');
  const watch = rows.filter((r) => r.state === 'watch');
  const demo = structures.find((s) => s.demo);

  return (
    <main className="shell">
      <div className="page-head">
        <div>
          <div className="eyebrow">Fleet overview</div>
          <h1>Structures</h1>
          <div className="sub">
            {rows.length} monitored · {alerts.length} in alert · {watch.length} on watch · times GMT+5
          </div>
        </div>
        <div className="row">
          <LiveRefresher demo={Boolean(demo)} />
        </div>
      </div>

      {dbError && (
        <div className="note" style={{ marginBottom: 16 }}>
          <strong>Database not reachable.</strong> {dbError}. Set <span className="mono">DATABASE_URL</span> and run the schema, then reload.
        </div>
      )}

      {alerts.length > 0 && (
        <div className="note" style={{ marginBottom: 16, borderLeftColor: 'var(--alert)' }}>
          <strong>{alerts.length === 1 ? alerts[0].name : `${alerts.length} structures`} outside the learned baseline.</strong>{' '}
          {alerts.map((a) => a.name).join(', ')} — a signal to send someone to look, not a diagnosis.
        </div>
      )}

      <div className="panel">
        <div className="panel-h">
          <h3>Monitored structures</h3>
          <span className="tiny muted mono">state · last window · RMS · frequency</span>
        </div>
        <div className="panel-b tight">
          <table>
            <thead>
              <tr>
                <th>State</th>
                <th>Structure</th>
                <th className="num">Score</th>
                <th className="num">RMS (g)</th>
                <th className="num">Dominant</th>
                <th className="num">Events 7d</th>
                <th>Last 5 h</th>
                <th>Last window</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const spark = Array.isArray(r.spark) ? r.spark.map((p: any) => Number(p.rms)).reverse() : [];
                return (
                  <tr key={r.id}>
                    <td><StateBadge state={r.state} /></td>
                    <td>
                      <Link href={`/s/${r.id}`} style={{ fontWeight: 500 }}>{r.name}</Link>
                      <div className="tiny muted">{r.kind}{r.location ? ` · ${r.location}` : ''}{r.demo ? ' · demo stream' : ''}</div>
                    </td>
                    <td className="num">{Number(r.score).toFixed(1)}</td>
                    <td className="num">{g(r.rms)}</td>
                    <td className="num">{r.dom_freq ? hz(r.dom_freq) : '—'}</td>
                    <td className="num">{r.events_7d}</td>
                    <td><Sparkline points={spark} state={r.state} /></td>
                    <td className="mono-sm muted">{fmtAgo(r.last_seen)}</td>
                  </tr>
                );
              })}
              {!rows.length && !dbError && (
                <tr><td colSpan={8}><div className="empty">No structures yet. Create one below, or run the demo seed.</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="panel">
          <div className="panel-h"><h3>How it works</h3><span className="tiny muted mono">4 steps</span></div>
          <div className="panel-b">
            <p className="small muted">
              Tremor takes raw acceleration from one sensor per structure and cuts it into fixed windows. It learns what
              those windows look like when the structure is quiet: level, dominant frequency, spectral shape.
            </p>
            <p className="small muted">
              Every new window is scored against that baseline on four things — a rise in RMS, a shift in the dominant
              frequency, a spectral peak that was not there before, and short impacts. Two consecutive bad windows push a
              structure to alert. Recovery takes four clean ones, so a single gust or a passing truck does not cry wolf.
            </p>
            <p className="small muted" style={{ marginBottom: 0 }}>
              Every flag carries the numbers that produced it and a plain-language reading. None of it is a
              certification: one accelerometer sees motion, not cracks.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-h"><h3>Add a structure</h3><span className="tiny muted mono">api key issued on creation</span></div>
          <div className="panel-b">
            <form action={createStructureAction}>
              <label className="field"><span>Name</span><input type="text" name="name" placeholder="D-04 · Parking ramp" required /></label>
              <label className="field"><span>Type</span><input type="text" name="kind" placeholder="Steel frame, bridge, slab…" /></label>
              <label className="field"><span>Location</span><input type="text" name="location" placeholder="Astana, Block D" /></label>
              <button className="btn primary" type="submit">Create structure</button>
            </form>
            <p className="tiny muted" style={{ marginTop: 12, marginBottom: 0 }}>
              New structures start with no baseline. Send a quiet period of data, then press “Learn baseline” on the
              structure page.
            </p>
          </div>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-h"><h3>Ingest</h3><span className="tiny muted mono">POST /api/ingest</span></div>
        <div className="panel-b">
          <pre className="code">{`curl -X POST ${'${BASE_URL}'}/api/ingest \\
  -H 'content-type: application/json' \\
  -H 'x-api-key: <structure api key>' \\
  -d '{"structure":"${rows[0]?.id ?? 'a-01-esil-footbridge'}","sample_rate":200,
       "axes":{"x":[...],"y":[...],"z":[...]}}'`}</pre>
          <p className="tiny muted" style={{ marginBottom: 0 }}>
            One window is 512 samples per axis at a fixed rate. The ESP32 sketch in the repository samples an MPU6050 at
            200 Hz and posts one window every 20 s. <Link href="/ingest" style={{ color: 'var(--accent)' }}>Wiring and setup →</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
