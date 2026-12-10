import type { APIRoute } from 'astro';

export const prerender = false;

// Short links for bios and captions, so every sign-up records where it came from:
//   meetquincy.com/tt  → TikTok      meetquincy.com/ig → Instagram
//   meetquincy.com/yt  → YouTube     meetquincy.com/x  → X        meetquincy.com/li → LinkedIn
// Add ?v=… to tag a single video, e.g. meetquincy.com/tt?v=dentist-call
// The source is saved with the sign-up and shows in the CSV export.
const VIA: Record<string, string> = {
  tt: 'tiktok',
  ig: 'instagram',
  yt: 'youtube',
  x: 'x',
  li: 'linkedin',
};

export const GET: APIRoute = ({ params, url }) => {
  const source = VIA[String(params.via ?? '').toLowerCase()];
  if (!source) return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const to = new URLSearchParams({ utm_source: source, utm_medium: 'social', utm_campaign: 'bio' });
  const v = url.searchParams.get('v') ?? url.searchParams.get('utm_content');
  if (v) to.set('utm_content', v.slice(0, 60));
  return new Response(null, {
    status: 302,
    headers: { location: `/?${to}`, 'cache-control': 'no-store' },
  });
};
