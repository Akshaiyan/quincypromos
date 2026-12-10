import type { APIRoute } from 'astro';
import { join, JoinError } from '../../lib/waitlist';
import { clientIp, json, limited } from '../../lib/http';

export const prerender = false;

export const POST: APIRoute = async ({ request, clientAddress }) => {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send the form as JSON.' }, 400);
  }
  // The hidden spam-trap field. Phone AutoFill can fill it too, so a filled trap never blocks
  // anyone: real people must always get through. It's only logged, to spot bots later.
  if (body.website) console.warn('join: spam trap was filled', { email: String(body.email ?? '').slice(0, 80) });
  if (limited(clientIp(request, clientAddress))) {
    return json({ error: 'That’s a lot of sign-ups from one place. Give it a few minutes and try again.' }, 429);
  }
  try {
    const result = await join({
      email: body.email as string,
      name: body.name as string | undefined,
      updates: body.updates === true,
      source: body.source as string | undefined,
      form: body.form as string | undefined,
    });
    return json(result, result.existing ? 200 : 201);
  } catch (e) {
    if (e instanceof JoinError) return json({ error: e.message, field: e.field }, 422);
    console.error('join failed', e);
    return json({ error: 'Quincy couldn’t save that just now. Try again in a minute.' }, 500);
  }
};
