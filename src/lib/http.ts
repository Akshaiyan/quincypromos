// Small helpers shared by the API routes.

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

// A few sign-ups per address every ten minutes is plenty for a real person.
const hits = new Map<string, number[]>();
export function limited(key: string, max = Number(process.env.JOIN_RATE_LIMIT) || 6, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.every((t) => now - t > windowMs)) hits.delete(k);
  }
  return recent.length > max;
}

export function clientIp(request: Request, fallback?: string) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || fallback || 'unknown';
}
