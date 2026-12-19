import type { State } from '@/lib/types';

export default function StateBadge({ state, small }: { state: State; small?: boolean }) {
  const label = state === 'alert' ? 'alert' : state === 'watch' ? 'watch' : 'normal';
  return (
    <span className={`badge ${label}`} style={small ? { fontSize: 10, padding: '2px 6px' } : undefined}>
      <span className="dot" style={{ background: 'currentColor', width: 5, height: 5 }} />
      {label}
    </span>
  );
}
