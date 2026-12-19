-- Tremor schema. Postgres 14+. Safe to run twice.
create table if not exists structures (
  id text primary key,
  name text not null,
  kind text not null default 'Structure',
  location text,
  sample_rate_hz integer not null default 200,
  window_samples integer not null default 512,
  api_key text not null,
  demo boolean not null default false,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists windows (
  id bigserial primary key,
  structure_id text not null references structures(id) on delete cascade,
  ts timestamptz not null,
  axis text not null,
  rms double precision not null,
  peak double precision not null,
  dom_freq double precision not null,
  centroid double precision not null default 0,
  crest double precision not null default 0,
  kurtosis double precision not null default 0,
  peaks jsonb not null default '[]'::jsonb,
  score double precision not null default 0,
  state text not null default 'normal',
  created_at timestamptz not null default now()
);
create index if not exists windows_structure_ts on windows (structure_id, ts desc);
create index if not exists windows_structure_axis_ts on windows (structure_id, axis, ts desc);

create table if not exists baselines (
  structure_id text not null references structures(id) on delete cascade,
  axis text not null,
  learned_at timestamptz not null default now(),
  n_windows integer not null,
  mean_rms double precision not null,
  std_rms double precision not null,
  p99_rms double precision not null,
  mean_peak double precision not null,
  std_peak double precision not null,
  p99_peak double precision not null,
  med_freq double precision not null,
  mad_freq double precision not null,
  mean_crest double precision not null,
  std_crest double precision not null,
  mean_kurt double precision not null,
  std_kurt double precision not null,
  peaks jsonb not null default '[]'::jsonb,
  primary key (structure_id, axis)
);

create table if not exists events (
  id bigserial primary key,
  structure_id text not null references structures(id) on delete cascade,
  ts timestamptz not null default now(),
  type text not null,
  severity text not null,
  axis text,
  title text not null,
  explanation text not null,
  features jsonb,
  acknowledged boolean not null default false
);
create index if not exists events_structure_ts on events (structure_id, ts desc);

create table if not exists alerts (
  id bigserial primary key,
  structure_id text references structures(id) on delete cascade,
  ts timestamptz not null default now(),
  to_email text,
  subject text not null,
  body text not null,
  status text not null,
  provider_id text,
  error text
);

create table if not exists structure_state (
  structure_id text primary key references structures(id) on delete cascade,
  state text not null default 'normal',
  score double precision not null default 0,
  streak_up integer not null default 0,
  streak_down integer not null default 0,
  updated_at timestamptz not null default now(),
  last_seen timestamptz
);
