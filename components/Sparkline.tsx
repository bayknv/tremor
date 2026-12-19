export default function Sparkline({ points, state, width = 120, height = 26 }: { points: number[]; state: string; width?: number; height?: number }) {
  if (!points || points.length < 2) return <svg width={width} height={height} />;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = width / (points.length - 1);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${(height - 3 - ((p - min) / span) * (height - 6)).toFixed(1)}`).join(' ');
  const color = state === 'alert' ? 'var(--alert)' : state === 'watch' ? 'var(--watch)' : 'var(--normal)';
  return (
    <svg width={width} height={height} style={{ display: 'block' }} aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth="1.2" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}
