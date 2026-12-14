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

/**
 * Optional Supabase Edge Function mount path, e.g. `/functions/v1/api-gateway`.
 * Only a Supabase project origin may be used with this mode; the existing
 * BOOKOURSPACE_API_ORIGIN fail-closed proxy remains unchanged when unset.
 */
function resolveEdgePath(value: unknown): string | null {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return /^\/functions\/v1\/[a-z0-9][a-z0-9-]{1,60}$/.test(raw) ? raw : null;
}

export const onRequest = async (context: any): Promise<Response> => {
  const origin = resolveOrigin(context.env?.BOOKOURSPACE_API_ORIGIN);
  if (!origin) return json(503, { ok: false, error: 'API_ORIGIN_NOT_CONFIGURED' });
  const edgePath = resolveEdgePath(context.env?.BOOKOURSPACE_EDGE_FUNCTION_PATH);
  if (edgePath === null) return json(503, { ok: false, error: 'EDGE_FUNCTION_PATH_INVALID' });
  if (edgePath && !origin.hostname.endsWith('.supabase.co')) {
    return json(503, { ok: false, error: 'API_ORIGIN_NOT_APPROVED' });
  }
  const proxySecret = String(context.env?.BOOKOURSPACE_EDGE_PROXY_SECRET || '').trim();
  if (edgePath && proxySecret.length < 16) {
    return json(503, { ok: false, error: 'EDGE_PROXY_SECRET_NOT_CONFIGURED' });
  }

  const requestUrl = new URL(context.request.url);
  const target = new URL((edgePath || '') + requestUrl.pathname + requestUrl.search, origin);
  const headers = new Headers();
  for (const name of ALLOWED_REQUEST_HEADERS) {
    const value = context.request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Cloudflare supplies cf-connecting-ip; derive the rate-limit client key
  // from it instead of trusting an incoming x-bos-client-ip header.
  const clientIp = String(context.request.headers.get('cf-connecting-ip') || '').trim();
  if (clientIp) headers.set('x-bos-client-ip', clientIp);
  if (edgePath) headers.set('x-bos-edge-proxy-secret', proxySecret);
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
