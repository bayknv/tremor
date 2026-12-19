import { one, q } from './db';

/**
 * Sends the alert email through Resend if a key is configured.
 * Every attempt is recorded in the alerts table, sent or not, so the UI can
 * show honestly whether an email actually left the building.
 */
export async function sendAlertEmail(opts: { structureId: string; subject: string; body: string }) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  const from = process.env.ALERT_EMAIL_FROM || 'Tremor Alerts <onboarding@resend.dev>';
  const base = process.env.PUBLIC_BASE_URL || '';

  if (!key || !to) {
    await q(
      `insert into alerts (structure_id, to_email, subject, body, status, error)
       values ($1,$2,$3,$4,'skipped','No email provider configured')`,
      [opts.structureId, to ?? null, opts.subject, opts.body],
    );
    return { sent: false, reason: 'no_provider' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: [to],
        subject: opts.subject,
        text: `${opts.body}\n\n--\nTremor, structural vibration monitoring.\nThis alert is a signal to inspect. It is not a certification of safety and it does not replace a structural engineer.\n${base}`,
      }),
    });
    const data: any = await res.json().catch(() => ({}));
    await q(
      `insert into alerts (structure_id, to_email, subject, body, status, provider_id, error)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [opts.structureId, to, opts.subject, opts.body, res.ok ? 'sent' : 'failed', data?.id ?? null, res.ok ? null : JSON.stringify(data).slice(0, 500)],
    );
    return { sent: res.ok, reason: res.ok ? 'sent' : 'provider_error' };
  } catch (err: any) {
    await q(
      `insert into alerts (structure_id, to_email, subject, body, status, error)
       values ($1,$2,$3,$4,'failed',$5)`,
      [opts.structureId, to, opts.subject, opts.body, String(err?.message ?? err).slice(0, 500)],
    );
    return { sent: false, reason: 'exception' };
  }
}

export async function getAlerts(structureId: string, limit = 10) {
  return q<any>(`select id, ts, to_email, subject, status, error, provider_id from alerts where structure_id = $1 order by ts desc limit $2`, [structureId, limit]);
}
