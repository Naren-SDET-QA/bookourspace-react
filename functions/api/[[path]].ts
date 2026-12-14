/**
 * Cloudflare Pages Functions API boundary.
 *
 * This is deliberately a fail-closed proxy: Pages does not receive database,
 * Supabase service-role, HMAC, payment or provider secrets. The owner supplies
 * BOOKOURSPACE_API_ORIGIN as a Pages secret only after approving a compatible
 * API runtime. Until then, `/api/*` returns a controlled 503 instead of the
 * stale static-site 404 or an open proxy.
 */

const ALLOWED_REQUEST_HEADERS = [
  'accept', 'authorization', 'content-type', 'cookie', 'if-match',
  'if-none-match', 'idempotency-key', 'origin', 'range', 'x-request-id',
];

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function resolveOrigin(value: unknown): URL | null {
  try {
    const url = new URL(String(value || '').trim());
    if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash) return null;
    return url;
  } catch {
    return null;
  }
}

export const onRequest = async (context: any): Promise<Response> => {
  const origin = resolveOrigin(context.env?.BOOKOURSPACE_API_ORIGIN);
  if (!origin) return json(503, { ok: false, error: 'API_ORIGIN_NOT_CONFIGURED' });

  const requestUrl = new URL(context.request.url);
  const target = new URL(requestUrl.pathname + requestUrl.search, origin);
  const headers = new Headers();
  for (const name of ALLOWED_REQUEST_HEADERS) {
    const value = context.request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set('x-forwarded-host', requestUrl.host);
  headers.set('x-forwarded-proto', requestUrl.protocol.replace(':', ''));

  try {
    const upstream = await fetch(target, {
      method: context.request.method,
      headers,
      body: ['GET', 'HEAD'].includes(context.request.method) ? undefined : context.request.body,
      redirect: 'manual',
    });
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.set('cache-control', 'no-store');
    responseHeaders.delete('set-cookie');
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return json(502, { ok: false, error: 'API_UPSTREAM_UNAVAILABLE' });
  }
};
