'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function UploadPanel({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget as HTMLFormElement;
        const fd = new FormData(form);
        fd.set('structure', id);
        setBusy(true); setErr(null); setMsg(null);
        try {
          const res = await fetch('/api/upload', { method: 'POST', body: fd });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error ?? 'upload failed');
          setMsg(`Read ${data.rows} rows (${data.format}). Scored ${data.windows} windows, ${data.events} new events, state ${data.state}.${data.truncated ? ' Only the first 600 windows were used.' : ''}`);
          router.refresh();
        } catch (e2: any) {
          setErr(String(e2?.message ?? e2));
        } finally {
          setBusy(false);
        }
      }}
      className="stack"
      style={{ gap: 10 }}
    >
      <input type="file" name="file" accept=".csv,text/csv,text/plain" required />
      <div className="row">
        <button className="btn btn-sm" disabled={busy}>{busy ? 'Reading…' : 'Upload and score'}</button>
        <span className="tiny muted">CSV: <span className="mono">timestamp,x,y,z</span> or <span className="mono">timestamp,axis,value</span>. Values in g. Up to 8 MB.</span>
      </div>
      {msg && <div className="note quiet small">{msg}</div>}
      {err && <div className="note small" style={{ borderLeftColor: 'var(--alert)' }}>{err}</div>}
    </form>
  );
}
