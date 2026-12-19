# Tremor

Structural health monitoring from vibration data. Tremor takes accelerometer sample windows, extracts vibration features, compares them with a learned baseline, and records structure state and events. Alerts are prompts to inspect, not diagnoses or certifications.

## Stack
- Next.js 15, React 19, TypeScript
- PostgreSQL 14+ via `DATABASE_URL`; `.env.example` lists Neon as a supported provider, alongside other PostgreSQL hosts.
- Vercel deployment: https://tremor-navy.vercel.app/

## Run locally
Requires Node.js, npm, and PostgreSQL 14+.
1. `npm install`
2. Copy `.env.example` to `.env.local`; set `DATABASE_URL` and `ADMIN_TOKEN`.
3. Export `DATABASE_URL` in your shell, then run `npm run db:init`.
4. Start the app with `npm run dev`.

## Demo data
`POST /api/admin/seed` generates three demo structures with 48 hours of synthetic history. It replaces their existing demo windows, baselines, events and alerts, so use it only with a local/test database. It expects JSON `{"token":"<ADMIN_TOKEN>"}`.

## Sensor ingest
`POST /api/ingest` uses the selected structure's API key in the `x-api-key` header. Its JSON body accepts `structure`, optional `sample_rate` and `ts`, plus per-axis sample arrays in `axes` or interleaved `[x,y,z]` rows in `samples`. It stores processed windows and returns state, score and events.

## ESP32 firmware
`firmware/tremor_esp32` contains an Arduino sketch for ESP32 + MPU6050. It samples 512 readings per axis at 200 Hz and posts one JSON window to `/api/ingest` every 20 seconds.
