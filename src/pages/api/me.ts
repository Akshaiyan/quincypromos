import type { APIRoute } from 'astro';
import { statusFor } from '../../lib/waitlist';
import { json } from '../../lib/http';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const id = url.searchParams.get('id') ?? '';
  if (!id) return json({ error: 'Missing id.' }, 400);
  try {
    const status = await statusFor(id);
    return status ? json(status) : json({ error: 'Not found.' }, 404);
  } catch (e) {
    console.error('status failed', e);
    return json({ error: 'Couldn’t check the queue just now.' }, 500);
  }
};
