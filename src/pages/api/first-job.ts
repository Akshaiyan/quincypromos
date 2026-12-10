import type { APIRoute } from 'astro';
import { JoinError, setFirstJob } from '../../lib/waitlist';
import { clientIp, json, limited } from '../../lib/http';

export const prerender = false;

// After signing up: "What's the first errand you'd hand Quincy?"
export const POST: APIRoute = async ({ request, clientAddress }) => {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send the answer as JSON.' }, 400);
  }
  if (limited(`job:${clientIp(request, clientAddress)}`, 20)) return json({ error: 'Give it a minute and try again.' }, 429);
  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) return json({ error: 'Missing id.' }, 400);
  try {
    return (await setFirstJob(id, body.job)) ? json({ ok: true }) : json({ error: 'Not found.' }, 404);
  } catch (e) {
    if (e instanceof JoinError) return json({ error: e.message }, 422);
    console.error('first-job failed', e);
    return json({ error: 'Couldn’t save that just now.' }, 500);
  }
};
