import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Tremor - structural vibration monitoring',
  description: 'Learns how a structure normally vibrates, then tells you when it changes. A signal to inspect, not a certification.',
};

function Mark() {
  return (
    <svg className="mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M1 13h4l2-6 3 12 3-15 3 11 2-4h5" stroke="#e0a458" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="topbar-in">
            <Link href="/" className="brand"><Mark />TREMOR</Link>
            <nav className="nav">
              <Link href="/">Structures</Link>
              <Link href="/ingest">Connect a sensor</Link>
              <Link href="/limits">What this cannot do</Link>
            </nav>
            <div className="spacer" />
            <div className="sysline">
              <span className="dot live" /> ingest online
              <span>v1.0</span>
            </div>
          </div>
        </header>
        {children}
        <div className="shell">
          <div className="footer">
            <span>Tremor reads one accelerometer per structure. It flags change, it does not certify safety. Any alert means: send someone to look.</span>
            <span className="mono">not a substitute for an engineer</span>
          </div>
        </div>
      </body>
    </html>
  );
}
