import type { APIRoute } from 'astro';
import { ticketInfo } from '../../lib/waitlist';
import { json } from '../../lib/http';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  try {
    return json(await ticketInfo(url.searchParams.get('code') ?? ''));
  } catch (e) {
    console.error('ticket failed', e);
    return json({ valid: false }, 500);
  }
};
