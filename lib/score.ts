import { median, percentile, stdev, round } from './detect';
import type { Baseline, Axis, Features, Rule, Severity, State, Verdict } from './types';

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export function learnBaseline(axis: Axis, rows: { rms: number; peak: number; dom_freq: number; crest: number; kurtosis: number }[], peaksByWindow: { f: number; a: number }[][]): Baseline {
  const rms = rows.map((r) => Number(r.rms));
  const peak = rows.map((r) => Number(r.peak));
  const freq = rows.map((r) => Number(r.dom_freq)).filter((f) => f > 0.4);
  const crest = rows.map((r) => Number(r.crest));
  const kurt = rows.map((r) => Number(r.kurtosis));
  const med = median(freq);
  const mad = median(freq.map((f) => Math.abs(f - med))) || 0.02;

  // Merge the baseline spectral peaks across quiet windows: keep frequencies that
  // show up in at least 30% of them, at their median amplitude.
  const all = peaksByWindow.flat();
  const clusters: { f: number; a: number[] }[] = [];
  for (const p of [...all].sort((x, y) => x.f - y.f)) {
    const c = clusters.find((cl) => Math.abs(cl.f - p.f) <= 0.45);
    if (c) { c.a.push(p.a); c.f = median([c.f, ...c.a.map(() => c.f)]); } else clusters.push({ f: p.f, a: [p.a] });
  }
  const minCount = Math.max(2, Math.round(rows.length * 0.3));
  const peaks = clusters
    .filter((c) => c.a.length >= minCount)
    .map((c) => ({ f: round(median(c.a.map(() => c.f)), 3), a: round(percentile(c.a, 90), 6) }))
    .sort((a, b) => b.a - a.a)
    .slice(0, 6);

  return {
    axis,
    n_windows: rows.length,
    mean_rms: round(rms.reduce((a, b) => a + b, 0) / Math.max(1, rms.length), 7),
    std_rms: round(stdev(rms), 7),
    p99_rms: round(percentile(rms, 99), 7),
    mean_peak: round(peak.reduce((a, b) => a + b, 0) / Math.max(1, peak.length), 7),
    std_peak: round(stdev(peak), 7),
    p99_peak: round(percentile(peak, 99), 7),
    med_freq: round(med, 3),
    mad_freq: round(mad, 4),
    mean_crest: round(crest.reduce((a, b) => a + b, 0) / Math.max(1, crest.length), 4),
    std_crest: round(stdev(crest), 4),
    mean_kurt: round(kurt.reduce((a, b) => a + b, 0) / Math.max(1, kurt.length), 4),
    std_kurt: round(stdev(kurt), 4),
    peaks,
  };
}

/** Compare one window against the learned baseline. Pure function, no I/O. */
export function evaluate(b: Baseline, f: Features): Verdict {
  const rules: Rule[] = [];
  const sigmaR = Math.max(b.std_rms, b.mean_rms * 0.06, 1e-6);
  const ratio = b.mean_rms > 0 ? f.rms / b.mean_rms : 1;
  const zRms = (f.rms - b.mean_rms) / sigmaR;

  if (f.rms > 0 && ratio > 1.3) {
    const w = clamp(Math.max((ratio - 1.3) / 1.4, (zRms - 8) / 12));
    if (w > 0.12) {
      rules.push({
        code: 'rms_rise',
        weight: w,
        severity: w >= 0.62 ? 'alert' : 'watch',
        title: 'Vibration level above baseline',
        explanation: `RMS over this window was ${fmtG(f.rms)} g, ${ratio.toFixed(1)}x the learned baseline of ${fmtG(b.mean_rms)} g (${zRms.toFixed(1)} standard deviations above it). Sustained higher amplitude means the structure is moving more than it did when it was quiet.`,
      });
    }
  }

  if (b.med_freq > 0.5 && f.domFreq > 0.5) {
    const rel = (f.domFreq - b.med_freq) / b.med_freq;
    const zf = (f.domFreq - b.med_freq) / Math.max(1.4826 * b.mad_freq, b.med_freq * 0.015);
    const w = clamp(Math.max((Math.abs(rel) - 0.04) / 0.14, (Math.abs(zf) - 2.5) / 5));
    if (w > 0.12) {
      const dir = rel < 0 ? 'dropped' : 'rose';
      rules.push({
        code: 'frequency_shift',
        weight: w,
        severity: w >= 0.6 ? 'alert' : 'watch',
        title: `Dominant frequency ${dir} ${Math.abs(rel * 100).toFixed(0)}%`,
        explanation: `The strongest vibration peak moved from ${b.med_freq.toFixed(2)} Hz to ${f.domFreq.toFixed(2)} Hz. A structure's frequency is set by its stiffness and mass, so a shift that holds means one of them changed: a loosened fixing, a crack that opened, added load, or a support that lost contact.`,
      });
    }
  }

  const globalMax = Math.max(...b.peaks.map((p) => p.a), b.p99_peak * 0.05, 1e-6);
  for (const p of f.peaks) {
    const known = b.peaks.some((bp) => Math.abs(bp.f - p.f) <= 0.6);
    // compare against what the baseline had at this frequency, not its loudest peak
    const near = b.peaks.filter((bp) => Math.abs(bp.f - p.f) <= 1.5);
    const ref = near.length ? Math.max(...near.map((bp) => bp.a)) : globalMax * 0.12;
    if (!known && p.a > ref * 1.8) {
      const w = clamp((p.a / ref - 1.8) / 2.2);
      if (w > 0.12) {
        rules.push({
          code: 'new_peak',
          weight: w,
          severity: w >= 0.6 ? 'alert' : 'watch',
          title: `New vibration peak at ${p.f.toFixed(2)} Hz`,
          explanation: `A spectral peak appeared at ${p.f.toFixed(2)} Hz that was not present during the quiet period, and it is ${(p.a / ref).toFixed(1)}x stronger than anything at that frequency before. Something new is resonating: a loose component, a failing bearing, a panel that started to rattle.`,
        });
      }
      break;
    }
  }

  const p99 = Math.max(b.p99_peak, 1e-6);
  if (f.peak > p99 * 1.6 && f.crest > 2.6) {
    const hard = f.peak > p99 * 2.2 && f.crest > 3.0;
    rules.push({
      code: 'impact',
      weight: hard ? 1 : 0.55,
      severity: hard ? 'alert' : 'watch',
      title: hard ? 'Impact event' : 'Sharp transient',
      explanation: `Peak acceleration reached ${fmtG(f.peak)} g (${(f.peak / p99).toFixed(1)}x the quiet-period maximum) with a crest factor of ${f.crest.toFixed(1)}, which is the shape of a short hit rather than a steady vibration. Something struck the structure or a support slipped.`,
    });
  }

  rules.sort((a, b2) => b2.weight - a.weight);
  const top = rules[0]?.weight ?? 0;
  const second = rules[1]?.weight ?? 0;
  const score = clamp(10 * top + 4 * second, 0, 10);
  const state: State = score >= 6.5 ? 'alert' : score >= 3 ? 'watch' : 'normal';
  const headline = rules.length ? rules[0].title : 'Within learned baseline';
  const explanation = rules.length
    ? rules.map((r) => r.explanation).join(' ')
    : `Every measured feature is inside the range this structure showed during its quiet period. RMS ${fmtG(f.rms)} g, dominant frequency ${f.domFreq.toFixed(2)} Hz.`;

  return { score: round(score, 2), state, rules, headline, explanation };
}

/** Hysteresis so one noisy window cannot flip the state, and recovery is not instant. */
export function advanceState(current: State, verdictState: State, up: number, down: number): { state: State; up: number; down: number } {
  if (verdictState === 'normal') {
    down += 1;
    up = 0;
    if (current === 'alert' && down >= 4) return { state: 'watch', up: 0, down: 0 };
    if (current === 'watch' && down >= 2) return { state: 'normal', up: 0, down: 0 };
    return { state: current, up, down };
  }
  up += 1;
  down = 0;
  if (verdictState === 'alert') {
    if (up >= 2) return { state: 'alert', up: 0, down: 0 };
    return { state: current === 'alert' ? 'alert' : 'watch', up, down };
  }
  // watch-level verdict
  if (current === 'alert') return { state: 'alert', up: 0, down: 0 };
  return { state: 'watch', up: 0, down: 0 };
}

export function fmtG(v: number): string {
  if (v >= 0.01) return v.toFixed(4);
  if (v >= 0.001) return v.toFixed(5);
  return v.toExponential(2);
}

export function severityRank(s: Severity) {
  return s === 'alert' ? 3 : s === 'watch' ? 2 : 1;
}
