/**
 * Demo stream. Generates raw accelerometer windows for three demo structures.
 * The windows go through the same feature extraction and scoring as a real
 * sensor, so what you see on the dashboard is the detector working, not a
 * pre-drawn picture.
 */

export type DemoKey = 'a-01-esil-footbridge' | 'b-02-block-c-stair' | 'c-03-hvac-frame';

export const DEMO_STRUCTURES: { id: DemoKey; name: string; kind: string; location: string }[] = [
  { id: 'a-01-esil-footbridge', name: 'A-01 · Esil footbridge', kind: 'Pedestrian bridge', location: 'Astana, Esil embankment' },
  { id: 'b-02-block-c-stair', name: 'B-02 · Block C stair core', kind: 'Reinforced concrete stair', location: 'Astana, Block C' },
  { id: 'c-03-hvac-frame', name: 'C-03 · Rooftop HVAC frame', kind: 'Steel support frame', location: 'Astana, Block C roof' },
];

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: () => number) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

type Tone = { f: number; a: number };

/** Build a raw acceleration window (g) with the given tones, noise and optional impact. */
export function synthWindow(opts: {
  tones: Tone[];
  rms: number;
  n?: number;
  rate?: number;
  rng: () => number;
  impactPeak?: number;
}): number[] {
  const n = opts.n ?? 512;
  const rate = opts.rate ?? 200;
  const { rng } = opts;
  const phases = opts.tones.map(() => rng() * Math.PI * 2);
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let v = 0;
    for (let k = 0; k < opts.tones.length; k++) {
      v += opts.tones[k].a * Math.sin(2 * Math.PI * opts.tones[k].f * t + phases[k]);
    }
    v += gauss(rng) * 0.35;
    out[i] = v;
  }
  // normalise the random part to the requested RMS, then add a transient
  let s2 = 0;
  for (const v of out) s2 += v * v;
  const cur = Math.sqrt(s2 / n) || 1;
  const scale = opts.rms / cur;
  for (let i = 0; i < n; i++) out[i] *= scale;
  if (opts.impactPeak) {
    const start = Math.floor(n * (0.2 + rng() * 0.3));
    const decay = 18 + rng() * 10;
    for (let i = start; i < n; i++) {
      const dt = (i - start) / rate;
      out[i] += opts.impactPeak * Math.exp(-dt * decay) * Math.sin(2 * Math.PI * 34 * dt) * (0.6 + 0.4 * rng());
    }
  }
  return out;
}

export type DemoWindow = { ts: Date; axes: { axis: 'x' | 'y' | 'z'; samples: number[] }[] };

/**
 * One window at `tHours` after the start of the demo history (history is 48 h).
 * Deterministic for a given structure and index, so the seeded history is stable.
 */
export function demoWindow(key: DemoKey, tHours: number, index: number): DemoWindow {
  const rng = mulberry32(0x9e3779b9 ^ (index * 2654435761) ^ key.length * 7919);
  const diurnal = Math.sin((2 * Math.PI * (tHours % 24)) / 24);
  const thermal = 1 + 0.012 * diurnal;

  let baseF = 4.62, baseRms = 0.00212;
  let extra: Tone[] = [];
  let impactPeak = 0;
  let burst = 1;

  if (key === 'a-01-esil-footbridge') {
    const prog = tHours >= 47 ? Math.min(1, (tHours - 47) / 0.7) : 0;
    baseF = 4.62 * thermal * (1 - 0.152 * prog);
    baseRms = 0.00212 * (1 + 1.75 * prog) * (1 + 0.1 * diurnal);
    if (prog === 0 && tHours > 12 && rng() < 0.03) burst = 1.35;
    if (prog > 0.35) extra = [{ f: 6.35, a: 0.00028 * prog }];
  } else if (key === 'b-02-block-c-stair') {
    baseF = 7.88 * thermal;
    baseRms = 0.00138 * (1 + 0.08 * diurnal);
    if (Math.abs(tHours - 20) < 0.09) impactPeak = 0.42;
    if (tHours > 14 && rng() < 0.03) burst = 1.3;
  } else {
    baseF = 12.42 * thermal;
    baseRms = 0.00318 * (1 + 0.06 * diurnal);
    if (tHours > 41) {
      const g = Math.min(1, (tHours - 41) / 5);
      extra = [{ f: 18.62, a: 0.00082 * g }];
    }
  }

  const axes: DemoWindow['axes'] = (['x', 'y', 'z'] as const).map((axis) => {
    const factor = axis === 'z' ? 1 : axis === 'y' ? 0.55 : 0.38;
    const tones: Tone[] = [{ f: baseF * (axis === 'z' ? 1 : axis === 'y' ? 1.03 : 1.06), a: 1 }];
    for (const e of extra) tones.push({ f: e.f, a: e.a / (baseRms * factor) });
    const samples = synthWindow({
      tones,
      rms: baseRms * factor * burst * (0.96 + rng() * 0.08),
      rng,
      impactPeak: axis === 'z' ? impactPeak : impactPeak * 0.45,
    });
    return { axis, samples };
  });

  return { ts: new Date(), axes };
}

export const DEMO_HISTORY_HOURS = 48;
export const DEMO_STEP_MINUTES = 5;

/** Window index for the live stream: one new window per 20 s of wall clock. */
export function liveIndex(now = Date.now()) {
  return Math.floor(now / 20000);
}
