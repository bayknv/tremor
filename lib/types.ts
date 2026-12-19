export type Axis = 'x' | 'y' | 'z';
export type State = 'normal' | 'watch' | 'alert';
export type Severity = 'info' | 'watch' | 'alert';

export type Peak = { f: number; a: number };

export type Features = {
  rms: number;
  peak: number;
  domFreq: number;
  centroid: number;
  crest: number;
  kurtosis: number;
  peaks: Peak[];
};

export type Baseline = {
  axis: Axis;
  n_windows: number;
  mean_rms: number;
  std_rms: number;
  p99_rms: number;
  mean_peak: number;
  std_peak: number;
  p99_peak: number;
  med_freq: number;
  mad_freq: number;
  mean_crest: number;
  std_crest: number;
  mean_kurt: number;
  std_kurt: number;
  peaks: Peak[];
};

export type Rule = {
  code: 'frequency_shift' | 'rms_rise' | 'new_peak' | 'impact';
  weight: number; // 0..1
  severity: Severity;
  title: string;
  explanation: string;
};

export type Verdict = {
  score: number; // 0..10
  state: State;
  rules: Rule[];
  headline: string;
  explanation: string;
};

export type Structure = {
  id: string;
  name: string;
  kind: string;
  location: string | null;
  sample_rate_hz: number;
  window_samples: number;
  api_key: string;
  demo: boolean;
  created_at: string;
};

export type WindowRow = {
  ts: string;
  axis: Axis;
  rms: number;
  peak: number;
  dom_freq: number;
  centroid: number;
  crest: number;
  kurtosis: number;
  score: number;
  state: State;
};

export type EventRow = {
  id: number;
  structure_id: string;
  ts: string;
  type: string;
  severity: Severity;
  axis: Axis | null;
  title: string;
  explanation: string;
  features: Record<string, unknown> | null;
};
