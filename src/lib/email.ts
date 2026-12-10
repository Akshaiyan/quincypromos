// The welcome email everyone gets the moment they join the beta list.
//
// It's sent through Resend (resend.com). Nothing is sent until these are set in Railway's variables:
//   RESEND_API_KEY   an API key from Resend
//   EMAIL_FROM       who it's from, on a domain you've verified in Resend,
//                    e.g. "Akshaiyan at Quincy <hello@meetquincy.com>"
//   EMAIL_REPLY_TO   optional: where replies go, if not the From address
//
// This is a service email about the invite they asked for, so it doesn't need the separate
// "occasional Quincy news" opt-in. It never promises a call, and never shows numbers.

import site from '../../site.config.mjs';

type Recipient = { id: string; email: string | null; name: string | null };

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

const founderFirst = site.founderName.split(' ')[0];

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function welcomeEmail(name: string | null) {
  const first = name?.split(' ')[0]?.trim();
  const hi = first ? `Hi ${first},` : 'Hi there,';
  const subject = 'You’re on the list for Quincy';

  const paras = [
    'Thanks for signing up. You’re on the list for the Quincy private beta.',
    'We’re letting people in in small batches so every errand goes right. I’ll email you at this address when your spot opens.',
    'One favour while you wait: reply to this email and tell me the first errand you’d hand Quincy. The call you keep putting off, a booking, an email you haven’t answered. I read every reply.',
    'And whatever you hand it, Quincy always asks you before it sends, books or pays.',
  ];
  const sign = [founderFirst, 'Founder, Quincy', site.url.replace(/^https?:\/\//, '')];
  const foot =
    'You’re getting this because this address was used to join the Quincy beta at meetquincy.com. If that wasn’t you, ignore this email. To come off the list, reply with “remove”.';

  const text = [hi, '', ...paras.flatMap((p) => [p, '']), ...sign, '', '—', foot].join('\n');

  const p = (t: string) => `<p style="margin:0 0 16px">${esc(t)}</p>`;
  const html = `<!doctype html>
<html lang="en-GB">
  <body style="margin:0;padding:0;background:#f3f0eb">
    <div style="max-width:560px;margin:0 auto;padding:32px 24px;font:16px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#231a29">
      <p style="margin:0 0 28px;font:italic 500 28px/1 Georgia,'Times New Roman',serif;color:#231a29">quincy</p>
      ${p(hi)}
      ${paras.map(p).join('\n      ')}
      <p style="margin:24px 0 0">${esc(sign[0])}<br><span style="color:#675d6b">${esc(sign[1])}</span><br><a href="${site.url}" style="color:#2f6fb5">${esc(sign[2])}</a></p>
      <p style="margin:36px 0 0;padding-top:16px;border-top:1px solid rgba(35,26,41,.12);font-size:13px;line-height:1.5;color:#8a7f8d">${esc(foot)}</p>
    </div>
  </body>
</html>`;

  return { subject, text, html };
}

// Sends the welcome email. Resolves true if Resend accepted it, false if email isn't set up yet.
export async function sendWelcome(m: Recipient): Promise<boolean> {
  if (!m.email || !emailConfigured()) return false;
  const { subject, text, html } = welcomeEmail(m.name);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 5000);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'content-type': 'application/json',
        // the same sign-up never gets two welcome emails, even if this is retried
        'idempotency-key': `welcome-${m.id}`,
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [m.email],
        ...(process.env.EMAIL_REPLY_TO ? { reply_to: process.env.EMAIL_REPLY_TO } : {}),
        subject,
        text,
        html,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.error('welcome email refused', res.status, (await res.text().catch(() => '')).slice(0, 300));
      return false;
    }
    return true;
  } finally {
    clearTimeout(t);
  }
}
