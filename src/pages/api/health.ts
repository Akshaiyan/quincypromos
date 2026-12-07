import type { APIRoute } from 'astro';
import { json } from '../../lib/http';
import { storageKind } from '../../lib/waitlist';

export const prerender = false;

export const GET: APIRoute = () => json({ ok: true, storage: storageKind() });
