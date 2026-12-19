'use client';

import { useMemo, useState } from 'react';

export type ChartPoint = { ts: string; rms: number; state: string };

export default function TrendChart({
  points,
  baselineMean,
  baselineHigh,
  height = 260,
}: {
  points: ChartPoint[];
  baselineMean: number;
  baselineHigh: number;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 880;
  const H = height;
  const padL = 58, padR = 14, padT = 14, padB = 26;
  const iw = W - padL - padR;
  const ih = H - padT - padB;

  const geo = useMemo(() => {
    if (!points.length) return null;
    const values = points.map((p) => p.rms);
    const max = Math.max(baselineHigh * 1.35, ...values) * 1.06;
    const min = 0;
    const t0 = new Date(points[0].ts).getTime();
    const t1 = new Date(points[points.length - 1].ts).getTime();
    const span = Math.max(1, t1 - t0);
    const x = (ts: string) => padL + ((new Date(ts).getTime() - t0) / span) * iw;
    const y = (v: number) => padT + ih - ((v - min) / (max - min)) * ih;
    const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.ts).toFixed(1)},${y(p.rms).toFixed(1)}`).join(' ');
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: min + (max - min) * f, y: y(min + (max - min) * f) }));
    const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ t: t0 + span * f, x: padL + iw * f }));
    return { x, y, line, max, min, ticks, xTicks };
  }, [points, baselineHigh, ih, iw]);

  if (!geo) return <div className="empty">No windows yet. Send data to the ingest endpoint or press “Advance demo”.</div>;

  const bandTop = geo.y(baselineHigh);
  const bandBottom = geo.y(0);
  const meanY = geo.y(baselineMean);

  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((px - padL) / iw) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}
      >
        {geo.ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={t.y} y2={t.y} stroke="var(--line)" strokeWidth="1" />
            <text x={padL - 8} y={t.y + 3} textAnchor="end" fill="var(--ink-3)" fontSize="9.5" fontFamily="var(--mono)">
              {t.v >= 0.01 ? t.v.toFixed(3) : t.v.toExponential(0)}
            </text>
          </g>
        ))}

        <rect x={padL} y={bandTop} width={iw} height={Math.max(0, bandBottom - bandTop)} fill="rgba(127,168,143,0.07)" />
        <line x1={padL} x2={W - padR} y1={meanY} y2={meanY} stroke="rgba(127,168,143,0.55)" strokeWidth="1" strokeDasharray="3 3" />
        <text x={W - padR} y={meanY - 5} textAnchor="end" fill="var(--normal)" fontSize="9" fontFamily="var(--mono)">baseline mean</text>

        <path d={geo.line} fill="none" stroke="var(--accent)" strokeWidth="1.4" strokeLinejoin="round" />

        {points.map((p, i) =>
          p.state === 'alert' ? (
            <circle key={i} cx={geo.x(p.ts)} cy={geo.y(p.rms)} r="2.1" fill="var(--alert)" />
          ) : p.state === 'watch' ? (
            <circle key={i} cx={geo.x(p.ts)} cy={geo.y(p.rms)} r="1.7" fill="var(--watch)" />
          ) : null,
        )}

        {geo.xTicks.map((t, i) => (
          <text key={i} x={t.x} y={H - 8} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} fill="var(--ink-3)" fontSize="9" fontFamily="var(--mono)">
            {new Date(t.t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </text>
        ))}

        {hover !== null && points[hover] && (
          <g>
            <line x1={geo.x(points[hover].ts)} x2={geo.x(points[hover].ts)} y1={padT} y2={padT + ih} stroke="var(--line-2)" strokeWidth="1" />
            <circle cx={geo.x(points[hover].ts)} cy={geo.y(points[hover].rms)} r="3" fill="var(--ink)" />
          </g>
        )}
      </svg>
      <div className="chart-legend" style={{ marginTop: 6, justifyContent: 'space-between' }}>
        <span className="legend-item"><span className="swatch" style={{ background: 'var(--accent)' }} /> RMS per window (g)</span>
        <span className="legend-item"><span className="swatch" style={{ background: 'rgba(127,168,143,0.35)', height: 8 }} /> learned normal band</span>
        <span className="legend-item"><span className="dot" style={{ background: 'var(--alert)', width: 5, height: 5 }} /> alert window</span>
        {hover !== null && points[hover] && (
          <span className="legend-item" style={{ color: 'var(--ink)' }}>
            {new Date(points[hover].ts).toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' })} · {points[hover].rms.toFixed(5)} g
          </span>
        )}
      </div>
    </div>
  );
}
