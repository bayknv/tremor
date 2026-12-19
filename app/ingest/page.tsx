import Link from 'next/link';

export const metadata = { title: 'Connect a sensor · Tremor' };

export default function IngestDocs() {
  return (
    <main className="shell">
      <div className="page-head">
        <div>
          <div className="eyebrow">Documentation</div>
          <h1>Connect a sensor</h1>
          <div className="sub">One accelerometer, one structure, one HTTP endpoint.</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="stack">
          <div className="panel">
            <div className="panel-h"><h3>1 · The window format</h3></div>
            <div className="panel-b">
              <p className="small muted">
                Tremor does not need a continuous stream. It needs fixed windows: 512 samples per axis at 200 Hz, which is
                2.56 seconds of vibration. Send one window every 20 seconds. That is enough to see a structure change and
                light enough for a battery-powered ESP32.
              </p>
              <pre className="code">{`POST /api/ingest
x-api-key: <structure api key>
content-type: application/json

{
  "structure": "a-01-esil-footbridge",
  "sample_rate": 200,
  "axes": { "x": [0.0021, -0.0013, ...], "y": [...], "z": [...] }
}`}</pre>
              <p className="tiny muted" style={{ marginBottom: 0 }}>
                Values are acceleration in g, DC removed. Only the z axis is required; x and y improve the reading. A
                response looks like <span className="mono">{`{"ok":true,"state":"watch","score":4.1}`}</span>.
              </p>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h"><h3>2 · Wiring an MPU6050 to an ESP32</h3></div>
            <div className="panel-b tight">
              <table>
                <thead><tr><th>MPU6050</th><th>ESP32</th><th>Note</th></tr></thead>
                <tbody>
                  <tr><td className="mono">VCC</td><td className="mono">3V3</td><td className="tiny muted">3.3 V only. 5 V will damage it.</td></tr>
                  <tr><td className="mono">GND</td><td className="mono">GND</td><td className="tiny muted">common ground</td></tr>
                  <tr><td className="mono">SDA</td><td className="mono">GPIO 21</td><td className="tiny muted">I2C data</td></tr>
                  <tr><td className="mono">SCL</td><td className="mono">GPIO 22</td><td className="tiny muted">I2C clock</td></tr>
                  <tr><td className="mono">AD0</td><td className="mono">GND</td><td className="tiny muted">sets address 0x68</td></tr>
                </tbody>
              </table>
            </div>
            <div className="panel-b">
              <p className="small muted" style={{ marginBottom: 0 }}>
                The sketch lives in the repository at <span className="mono">firmware/tremor_esp32/tremor_esp32.ino</span>.
                It sets the MPU6050 to +/-2 g, samples 512 readings per axis, removes the DC offset, and posts JSON. Fill
                in Wi-Fi, the site URL, the structure id and the API key at the top, then flash it.
              </p>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h"><h3>3 · Uploading a recording instead</h3></div>
            <div className="panel-b">
              <p className="small muted">
                If you already have data, drop a CSV on the structure page. Two shapes work:
              </p>
              <pre className="code">{`timestamp,x,y,z
2026-12-19T10:00:00.000Z,0.0021,-0.0011,0.0004
2026-12-19T10:00:00.005Z,0.0023,-0.0010,0.0005

timestamp,axis,value
2026-12-19T10:00:00.000Z,z,0.0004`}</pre>
              <p className="tiny muted" style={{ marginBottom: 0 }}>
                The sample rate is read from the timestamps. Files up to 8 MB, first 600 windows per axis.
              </p>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="panel">
            <div className="panel-h"><h3>Attaching it to a real structure</h3></div>
            <div className="panel-b">
              <p className="small muted">
                <strong style={{ color: 'var(--ink)' }}>Ask first, in writing.</strong> A structure has an owner: the
                building manager, the bridge authority, the university facilities office, your coach if it is the pool
                building. Get a name, an email, and permission to mount a small box. Never attach anything to a public
                bridge, a balcony you do not rent, or a building you do not control.
              </p>
              <p className="small muted">
                Mount it rigidly. A sensor that wobbles measures itself. Epoxy or a screwed bracket onto a stiff member,
                not tape, not a zip tie. Keep it out of reach, out of water, and label it with a contact number.
              </p>
              <p className="small muted">
                Choose a place where a change would matter and where you can go back and look: mid-span of a footbridge,
                a stair landing, the beam under a rooftop unit. Record where it is and which way it points, because every
                number afterwards depends on that.
              </p>
              <p className="small muted" style={{ marginBottom: 0 }}>
                Then leave it alone for a quiet period. A baseline learned while people are jumping on the structure is
                worthless.
              </p>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h"><h3>What the numbers mean</h3></div>
            <div className="panel-b tight">
              <table>
                <tbody>
                  <tr><td className="mono" style={{ width: 120 }}>RMS</td><td className="small muted">How much the structure is moving overall. A sustained rise means more energy is going in, or less is being damped out.</td></tr>
                  <tr><td className="mono">Dominant frequency</td><td className="small muted">The tone the structure rings at. It is set by stiffness and mass, so a lasting shift means one of them changed.</td></tr>
                  <tr><td className="mono">New peak</td><td className="small muted">A tone that was not there in the quiet period. Usually something loose, or a part that started to rattle.</td></tr>
                  <tr><td className="mono">Crest factor</td><td className="small muted">Peak divided by RMS. High values mean short hits, not steady vibration.</td></tr>
                  <tr><td className="mono">Score</td><td className="small muted">0 to 10. Under 3 is normal, 3 to 6.5 is watch, over 6.5 is alert. Two bad windows in a row are needed to alert.</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="note">
            <strong>One accelerometer is not an inspection.</strong> It cannot see a crack on the far side of a beam,
            corrosion inside a bearing, a void under a footing, or anything that is not moving. Read{' '}
            <Link href="/limits" style={{ color: 'var(--accent)' }}>what this cannot do</Link> before you trust it with
            anything that matters.
          </div>
        </div>
      </div>
    </main>
  );
}
