import type { APIRoute } from 'astro';
import { exportCsv } from '../../../lib/waitlist';

export const prerender = false;

// Download the waitlist as a spreadsheet: /api/admin/export?key=YOUR_ADMIN_KEY
// Only works once ADMIN_KEY is set in Railway's variables.
export const GET: APIRoute = async ({ url }) => {
  const key = process.env.ADMIN_KEY;
  if (!key || url.searchParams.get('key') !== key) return new Response('Not found', { status: 404 });
  const csv = await exportCsv();
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="quincy-waitlist-${new Date().toISOString().slice(0, 10)}.csv"`,
      'cache-control': 'no-store',
    },
  });
};
