import { NextResponse } from 'next/server';
import { sendAlertEmail, getAlerts } from '@/lib/email';
import { getStructure } from '@/lib/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (body?.token !== process.env.ADMIN_TOKEN) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const structure = await getStructure(String(body?.id ?? 'a-01-esil-footbridge'));
  if (!structure) return NextResponse.json({ error: 'unknown structure' }, { status: 404 });
  const res = await sendAlertEmail({
    structureId: structure.id,
    subject: `Tremor alert: ${structure.name} moved outside its baseline`,
    body: `Structure: ${structure.name}\nState: ALERT. Anomaly score 7.4 of 10.\n\nThe dominant vibration peak moved from 4.62 Hz to 3.91 Hz, and RMS rose from 0.00212 g to 0.00584 g (2.8x baseline).\n\nThis is a signal to inspect, not a diagnosis.`,
  });
  const alerts = await getAlerts(structure.id, 3);
  return NextResponse.json({ ok: true, ...res, alerts });
}
