'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LiveRefresher({ demo, intervalMs = 15000 }: { demo: boolean; intervalMs?: number }) {
  const router = useRouter();
  const [on, setOn] = useState(true);
  const [last, setLast] = useState<string>('');

  useEffect(() => {
    if (!on) return;
    let cancelled = false;
    const run = async () => {
      try {
        if (demo) await fetch('/api/tick', { method: 'POST' });
        if (!cancelled) {
          router.refresh();
          setLast(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        }
      } catch {}
    };
    run();
    const id = setInterval(run, intervalMs);
    return () => { cancelled = true; clearInterval(id); };
  }, [on, demo, intervalMs, router]);

  return (
    <span className="row" style={{ gap: 10 }}>
      <span className="tiny muted mono">{on ? `live · ${last || 'connecting'}` : 'paused'}</span>
      <button className="btn btn-sm" onClick={() => setOn((v) => !v)}>{on ? 'Pause' : 'Resume'}</button>
    </span>
  );
}
