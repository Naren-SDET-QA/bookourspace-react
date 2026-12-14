/**
 * Shared trusted-boundary guard for independently exposed BookOurSpace Edge
 * Functions. Enforces the owner Pages proxy secret, exact CORS allowlist,
 * trusted client IP, Bearer token presence and DB-backed rate limiting.
 *
 * No service-role key is used. Rate limiting runs through the existing
 * private.consume_api_rate_limit RPC as the service_role database role, using
 * the owner-supplied transaction-pooler DSN.
 */
import { Pool } from 'jsr:@db/postgres@0.19.5';

export interface EdgeGuardOptions {
  route: string;
  limit: number;
  windowSeconds: number;
}

export interface EdgeGuardSuccess {
  response?: undefined;
  token: string;
  clientIp: string;
  origin: string;
  headers: Record<string, string>;
}

export interface EdgeGuardFailure {
  response: Response;
}

type Env = Record<string, string | undefined>;

function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  });
}

function allowedOrigins(env: Env): Set<string> {
  const raw = [env.BOS_EDGE_ALLOWED_ORIGINS, env.BOS_WEB_APP_ORIGINS, env.BOS_NATIVE_APP_ORIGINS].filter(Boolean).join(',');
  return new Set(raw.split(',').map((value) => value.trim()).filter((value) => value && value !== '*'));
}

function safeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

function extractToken(req: Request): string {
  const raw = String(req.headers.get('authorization') || req.headers.get('x-bos-session-token') || '').trim();
  return raw.replace(/^Bearer\s+/i, '').trim();
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

let rateLimitPool: Pool | null = null;
let rateLimitPoolUrl = '';

function parseDbUrl(raw: string): { hostname: string; port: number; user: string; password: string; database: string; tls?: { enabled: boolean } } {
  const url = new URL(raw);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('EDGE_DATABASE_URL_INVALID');
  const hostname = url.hostname.toLowerCase();
  if (!(hostname.endsWith('.supabase.co') || hostname.endsWith('.pooler.supabase.com') || ['127.0.0.1', 'localhost'].includes(hostname))) {
    throw new Error('EDGE_DATABASE_TARGET_UNAPPROVED');
  }
  const dbPassword = decodeURIComponent(url.password || '');
  const config: { hostname: string; port: number; user: string; password: string; database: string; tls?: { enabled: boolean } } = {
    hostname, port: Number(url.port || 5432), user: decodeURIComponent(url.username || ''),
    password: dbPassword, database: decodeURIComponent(url.pathname.replace(/^\//, '')),
  };
  if (String(url.searchParams.get('sslmode') || '').toLowerCase() !== 'disable') config.tls = { enabled: true };
  return config;
}

async function consumeRateLimit(env: Env, bucketHash: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number; remaining: number }> {
  const rawUrl = String(env.BOS_EDGE_DATABASE_URL || env.SUPABASE_DB_URL || '').trim();
  if (!rawUrl) throw new Error('EDGE_DATABASE_NOT_CONFIGURED');
  if (!rateLimitPool || rateLimitPoolUrl !== rawUrl) {
    rateLimitPool = new Pool(parseDbUrl(rawUrl), 2);
    rateLimitPoolUrl = rawUrl;
  }
  const client = await rateLimitPool.connect();
  try {
    await client.queryArray('begin');
    await client.queryArray('set local role service_role');
    await client.queryArray("select set_config('request.jwt.claim.sub','',true), set_config('request.jwt.claim.role','service_role',true), set_config('request.jwt.claims','{\"role\":\"service_role\"}',true)");
    const result: any = await client.queryObject(
      'select allowed, retry_after_seconds, remaining from private.consume_api_rate_limit($1, $2, $3)',
      [bucketHash, limit, windowSeconds],
    );
    const row = result.rows?.[0];
    await client.queryArray('commit');
    if (!row || typeof row.allowed !== 'boolean') throw new Error('RATE_LIMIT_RESULT_INVALID');
    return { allowed: row.allowed, retryAfterSeconds: Number(row.retry_after_seconds) || 1, remaining: Number(row.remaining) || 0 };
  } catch (error) {
    try { await client.queryArray('rollback'); } catch { /* preserve original */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function guardEdgeRequest(req: Request, env: Env, options: EdgeGuardOptions): Promise<EdgeGuardSuccess | EdgeGuardFailure> {
  const origin = String(req.headers.get('origin') || '').trim();
  const origins = allowedOrigins(env);
  const originAllowed = !origin || origins.has(origin);
  const cors: Record<string, string> = originAllowed && origin ? {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,x-bos-session-token,x-idempotency-key,idempotency-key,x-request-id',
    vary: 'Origin',
  } : {};

  if (req.method === 'OPTIONS') {
    if (!origin || !originAllowed) return { response: json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, 403) };
    return { response: new Response(null, { status: 204, headers: cors }) };
  }
  if (!originAllowed) return { response: json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, 403) };

  const proxySecret = String(env.BOS_EDGE_PROXY_SECRET || '');
  if (proxySecret.length < 16) return { response: json({ ok: false, error: 'EDGE_PROXY_SECRET_NOT_CONFIGURED' }, 503) };
  if (!safeEqual(String(req.headers.get('x-bos-edge-proxy-secret') || ''), proxySecret)) {
    return { response: json({ ok: false, error: 'DIRECT_INVOCATION_FORBIDDEN' }, 403) };
  }

  const token = extractToken(req);
  if (!token || token.length > 8192) return { response: json({ ok: false, error: 'AUTH_REQUIRED' }, 401, cors) };
  const clientIp = (String(req.headers.get('x-bos-client-ip') || '').trim() || 'unknown').slice(0, 128);
  const hmacSecret = String(env.BOS_SERVER_HMAC_SECRET || '');
  if (hmacSecret.length < 32) return { response: json({ ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' }, 503, cors) };

  try {
    const subject = `token:${await sha256Hex(token)}`;
    const bucketHash = await hmacHex(hmacSecret, `${subject}\0${req.method.toUpperCase()}\0${options.route}`);
    const limit = await consumeRateLimit(env, bucketHash, options.limit, options.windowSeconds);
    const headers = { ...cors, 'ratelimit-limit': String(options.limit), 'ratelimit-remaining': String(Math.max(0, limit.remaining)) };
    if (!limit.allowed) {
      const retry = Math.max(1, Math.min(86400, Number(limit.retryAfterSeconds) || 1));
      return { response: json({ ok: false, error: 'RATE_LIMITED', retryAfterSeconds: retry }, 429, { ...headers, 'retry-after': String(retry) }) };
    }
    return { token, clientIp, origin, headers };
  } catch {
    return { response: json({ ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' }, 503, cors) };
  }
}
