export const metadata = { title: 'What Tremor cannot do' };

export default function Limits() {
  return (
    <main className="shell">
      <div className="page-head">
        <div>
          <div className="eyebrow">Honesty</div>
          <h1>What this cannot do</h1>
          <div className="sub">Read this before you act on an alert.</div>
        </div>
      </div>

      <div className="grid-2">
        <div className="stack">
          <div className="panel">
            <div className="panel-h"><h3>It does not certify anything</h3></div>
            <div className="panel-b">
              <p className="small muted">
                Tremor is a change detector. It learns how a structure vibrates when it is quiet and tells you when that
                pattern moves. It does not test strength, it does not calculate a safety factor, and it cannot say a
                structure is safe. A normal reading only means nothing changed in the motion it can see.
              </p>
              <p className="small muted" style={{ marginBottom: 0 }}>
                No output from this system replaces a structural engineer, a statutory inspection, or the owner&apos;s
                legal obligations. If a structure matters, a qualified person inspects it on a schedule whether Tremor is
                quiet or not.
              </p>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h"><h3>What one accelerometer cannot see</h3></div>
            <div className="panel-b tight">
              <table>
                <tbody>
                  <tr><td style={{ width: 150 }} className="small">Cracks</td><td className="small muted">A crack that has not changed the stiffness enough to move the frequency is invisible here.</td></tr>
                  <tr><td className="small">Corrosion</td><td className="small muted">Section loss inside a member shows up late, if at all, and only on the part that carries vibration.</td></tr>
                  <tr><td className="small">Foundations</td><td className="small muted">Settlement or scour under a footing can be far from the sensor and silent at the surface.</td></tr>
                  <tr><td className="small">Static load</td><td className="small muted">An accelerometer measures motion. Slow deformation, creep and tilt are outside what it reads.</td></tr>
                  <tr><td className="small">Other parts</td><td className="small muted">One sensor sees one place. A problem in a member that does not move when this one does will not appear.</td></tr>
                  <tr><td className="small">Cause</td><td className="small muted">A shift tells you something changed, never what. Loose bolt, crack, added load and a support losing contact can look alike.</td></tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h"><h3>Where it is easy to fool yourself</h3></div>
            <div className="panel-b">
              <p className="small muted">
                <strong style={{ color: 'var(--ink)' }}>Temperature.</strong> A structure&apos;s frequency drifts a little
                with temperature over a day. Tremor allows for a few percent; a real seasonal swing can exceed that.
              </p>
              <p className="small muted">
                <strong style={{ color: 'var(--ink)' }}>Occupancy.</strong> A bridge full of people at 18:00 looks nothing
                like the same bridge at 04:00. Learn the baseline from a genuinely quiet period, and read a spike at rush
                hour as traffic until it repeats.
              </p>
              <p className="small muted">
                <strong style={{ color: 'var(--ink)' }}>A bad mount.</strong> If the sensor loosens, you are measuring the
                sensor. A sudden shift with no other change should send someone to check the bracket first.
              </p>
              <p className="small muted" style={{ marginBottom: 0 }}>
                <strong style={{ color: 'var(--ink)' }}>A stale baseline.</strong> A baseline learned two seasons ago
                describes a different structure. Relearn it after any repair, any change of use, and at least twice a
                year.
              </p>
            </div>
          </div>
        </div>

        <div className="stack">
          <div className="note" style={{ borderLeftColor: 'var(--alert)' }}>
            <strong>Every alert means the same thing: send someone to look.</strong> It does not mean evacuate, and it does
            not mean the structure is fine either. A person with eyes on the member is the only thing that settles it.
          </div>

          <div className="panel">
            <div className="panel-h"><h3>What it is genuinely good at</h3></div>
            <div className="panel-b">
              <p className="small muted">Telling you that something changed, early, on a structure nobody was watching.</p>
              <p className="small muted">Catching a hit: a vehicle strike, a dropped load, a door slammed hard enough to matter.</p>
              <p className="small muted">Watching a repair. Learn a baseline after the fix and you have a reference for the next year.</p>
              <p className="small muted" style={{ marginBottom: 0 }}>Turning &quot;it feels different&quot; into a number you can show the person who owns the building.</p>
            </div>
          </div>

          <div className="panel">
            <div className="panel-h"><h3>If you see something that worries you</h3></div>
            <div className="panel-b">
              <p className="small muted" style={{ marginBottom: 0 }}>
                A visible crack that is widening, a sag you can see, a member that has moved, water where there should be
                none, or a sound the structure did not make before: stop using it and call the owner. Do not wait for the
                dashboard to agree with you. The dashboard is a tool; you are the judgement.
              </p>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
