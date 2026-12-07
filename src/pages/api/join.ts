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
  // Bots fill in every field, people never see this one
  if (body.website) return json({ error: 'Something went wrong. Try again.' }, 400);
  if (limited(clientIp(request, clientAddress))) {
    return json({ error: 'That’s a lot of sign-ups from one place. Give it a few minutes and try again.' }, 429);
  }
  try {
    const result = await join({
      name: body.name as string,
      phone: body.phone as string,
      device: (body.device as string) ?? null,
      firstJob: (body.firstJob as string) ?? null,
      ticket: (body.ticket as string) ?? null,
      consent: body.consent === true,
    });
    return json(result, result.existing ? 200 : 201);
  } catch (e) {
    if (e instanceof JoinError) return json({ error: e.message, field: e.field }, 422);
    console.error('join failed', e);
    return json({ error: 'Quincy couldn’t save that just now. Try again in a minute.' }, 500);
  }
};
