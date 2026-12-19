import type { Features, Peak } from './types';

/** In-place iterative radix-2 FFT. Length must be a power of two. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

function nextPow2(n: number) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** Top spectral peaks in the 0.5-45 Hz band, at least 0.35 Hz apart. */
export function spectralPeaks(samples: number[], sampleRate: number, limit = 4): Peak[] {
  const n = samples.length;
  const size = Math.max(nextPow2(n), 256);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  for (let i = 0; i < n; i++) {
    // Hann window to keep leakage from smearing real peaks
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    re[i] = (samples[i] - mean) * w;
  }
  fft(re, im);
  const binHz = sampleRate / size;
  const amp: Peak[] = [];
  const lo = Math.max(1, Math.round(0.5 / binHz));
  const hi = Math.min(size / 2 - 1, Math.round(Math.min(45, sampleRate / 2 - 1) / binHz));
  for (let k = lo; k <= hi; k++) {
    const a = Math.hypot(re[k], im[k]) / (n / 4);
    amp.push({ f: k * binHz, a });
  }
  // local maxima only
  const peaks: Peak[] = [];
  for (let i = 1; i < amp.length - 1; i++) {
    if (amp[i].a > amp[i - 1].a && amp[i].a >= amp[i + 1].a) peaks.push(amp[i]);
  }
  peaks.sort((p, q) => q.a - p.a);
  const picked: Peak[] = [];
  for (const p of peaks) {
    if (picked.every((x) => Math.abs(x.f - p.f) >= 0.35)) picked.push(p);
    if (picked.length >= limit) break;
  }
  return picked.sort((a, b) => a.f - b.f);
}

/** Features from a raw acceleration window in g. */
export function features(samples: number[], sampleRate: number): Features {
  const n = samples.length;
  if (n < 16) throw new Error('window too short');
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  const d = samples.map((s) => s - mean);
  let sum2 = 0, sum4 = 0, peak = 0;
  for (const v of d) {
    const s = v * v;
    sum2 += s;
    sum4 += s * s;
    if (Math.abs(v) > peak) peak = Math.abs(v);
  }
  const rms = Math.sqrt(sum2 / n);
  const kurtosis = rms > 1e-12 ? sum4 / n / Math.pow(rms, 4) : 0;
  const crest = rms > 1e-12 ? peak / rms : 0;
  const peaks = spectralPeaks(samples, sampleRate);
  const domFreq = peaks.length ? peaks.reduce((a, b) => (b.a > a.a ? b : a)).f : 0;

  // spectral centroid over the band, weighted by amplitude
  const size = Math.max(nextPow2(n), 256);
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < n; i++) re[i] = d[i];
  fft(re, im);
  const binHz = sampleRate / size;
  let num = 0, den = 0;
  for (let k = Math.max(1, Math.round(0.5 / binHz)); k <= Math.min(size / 2 - 1, Math.round(45 / binHz)); k++) {
    const a = Math.hypot(re[k], im[k]);
    num += a * k * binHz;
    den += a;
  }
  const centroid = den > 0 ? num / den : 0;

  return {
    rms: round(rms, 7),
    peak: round(peak, 7),
    domFreq: round(domFreq, 3),
    centroid: round(centroid, 3),
    crest: round(crest, 4),
    kurtosis: round(kurtosis, 4),
    peaks: peaks.map((p) => ({ f: round(p.f, 3), a: round(p.a, 6) })),
  };
}

export function round(v: number, d: number) {
  const m = Math.pow(10, d);
  return Math.round(v * m) / m;
}

export function median(xs: number[]) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function percentile(xs: number[], p: number) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.round((p / 100) * (s.length - 1))));
  return s[i];
}

export function stdev(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}
