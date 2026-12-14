/**
 * BookOurSpace no-GCP API gateway (Supabase Edge Function, Deno).
 *
 * Server-authoritative routes only. Every user route runs inside a PostgreSQL
 * transaction with transaction-local JWT claims (auth.uid()), RLS role and the
 * same reviewed RPCs used by the existing Express API. Webhooks verify the
 * provider HMAC over the exact raw body before a service-role settlement RPC.
 *
 * No browser-side business logic, no service-role key in the browser/Pages
 * proxy, no new SQL migrations, and no GCP dependency.
 */

export interface AuthUser {
  id: string;
  email?: string;
  phone?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface SqlClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  setRole(role: 'anon' | 'authenticated' | 'service_role', sub?: string): Promise<void>;
}

export interface GatewayEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_PROJECT_ID?: string;
  BOS_EDGE_DATABASE_URL?: string;
  BOS_SERVER_HMAC_SECRET?: string;
  BOS_EDGE_PROXY_SECRET?: string;
  BOS_EDGE_ALLOWED_ORIGINS?: string;
  BOS_WEB_APP_ORIGINS?: string;
  BOS_NATIVE_APP_ORIGINS?: string;
  BOS_UPI_MERCHANT_VPA?: string;
  BOS_UPI_MERCHANT_NAME?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  BOS_PAYMENT_SANDBOX?: string;
  BOS_PAYMENT_SANDBOX_SECRET?: string;
  BOS_EDGE_RUNTIME_ENV?: string;
  BOS_STAY_ALLOW_DEMO_BOOKING?: string;
  BOS_SERVICES_UPI_VPA?: string;
  BOS_SERVICES_UPI_NAME?: string;
  BOS_VENUE_PAYMENT_SANDBOX?: string;
  BOS_VENUE_PAYMENT_SANDBOX_SECRET?: string;
  BOS_UPI_SANDBOX?: string;
  BOS_UPI_QR_ENABLED?: string;
}

export interface GatewayDeps {
  env: GatewayEnv;
  verifyUser(token: string): Promise<AuthUser | null>;
  logout(token: string): Promise<'revoked' | 'invalid' | 'unavailable'>;
  consumeRateLimit(bucketHash: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number; remaining: number }>;
  withTransaction<T>(ctx: { role: 'anon' | 'authenticated' | 'service_role'; sub?: string }, run: (client: SqlClient) => Promise<T>): Promise<T>;
  fetch: typeof fetch;
  now?: () => number;
}

export const IMPLEMENTED_ROUTES = [
  ['GET', '/api/auth/me'],
  ['POST', '/api/auth/logout'],
  ['GET', '/api/auth/protected/:routeTarget'],
  ['GET', '/api/health/live'],
  ['GET', '/api/live'],
  ['GET', '/api/health'],
  ['GET', '/api/ready'],
  ['GET', '/api/modules'],
  ['GET', '/api/live-page-config'],
  ['GET', '/api/marketplace/listings'],
  ['GET', '/api/marketplace/listings/:id'],
  ['GET', '/api/marketplace/categories'],
  ['GET', '/api/notifications'],
  ['POST', '/api/notifications/read'],
  ['POST', '/api/notifications/clear'],
  ['GET', '/api/services/payment-config'],
  ['GET', '/api/services/listings/:id/profile'],
  ['GET', '/api/services/listings/:id/availability'],
  ['GET', '/api/services/listings/:id/reviews'],
  ['POST', '/api/bookings/atomic'],
  ['POST', '/api/stays/checkout'],
  ['POST', '/api/stays/payments/razorpay/webhook'],
  ['POST', '/api/stays/bookings/:bookingId/cancel'],
  ['POST', '/api/stays/payments/razorpay/verify'],
  ['POST', '/api/payments/intents/:intentId/refund'],
  ['POST', '/api/services/bookings/:id/refund'],
  ['POST', '/api/services/bookings/:id/actions'],
  ['POST', '/api/services/payments/sandbox/webhook'],
  ['POST', '/api/venue-payments/sandbox/webhook'],
  ['POST', '/api/venue-bookings/:id/payment-intent'],
  ['GET', '/api/admin/pg/bookings'],
  ['GET', '/api/admin/pg/audit'],
  ['GET', '/api/pg/bookings/:id/audit-trail'],
  ['POST', '/api/admin/pg/bookings/:id/adjust'],
  ['POST', '/api/admin/pg/bookings/:id/waive-fee'],
  ['POST', '/api/admin/pg/bookings/:id/approve-refund'],
  ['GET', '/api/admin/users'],
  ['PATCH', '/api/admin/users/:id/role'],
  ['PATCH', '/api/admin/users/:id/status'],
  ['PATCH', '/api/admin/users/:id/verify'],
  ['POST', '/api/venue-bookings/:id/actions'],
  ['PATCH', '/api/provider/venue-bookings/:id/reschedule'],
  ['POST', '/api/venue-bookings/:id/disputes'],
  ['POST', '/api/admin/venue-disputes/:id/resolve'],
  ['POST', '/api/classes/enrollments/:id/cancel'],
  ['POST', '/api/pg/bookings'],
  ['POST', '/api/venue-bookings'],
  ['PUT', '/api/provider/pg/listings/:listingId/inventory'],
  ['GET', '/api/stays/:listingId/availability'],
  ['POST', '/api/stays/:listingId/holds'],
  ['POST', '/api/stays/holds/:token/confirm'],
  ['POST', '/api/stays/holds/:token/release'],
  ['POST', '/api/pg/bookings/:id/payment-intent'],
  ['POST', '/api/services/bookings/:id/payment-intent'],
  ['POST', '/api/services/bookings/:id/confirm-delivery'],
  ['POST', '/api/services/bookings/:id/otp'],
  ['POST', '/api/services/bookings/:id/verify-otp'],
  ['POST', '/api/pg/payments/razorpay/webhook'],
  ['POST', '/api/pg/payments/provider-webhook'],
] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_WEBHOOK_BYTES = 512 * 1024;

const SQL_ERRORS: Record<string, number> = {
  AUTH_REQUIRED: 401, AUTH_INVALID: 401, ACTIVE_PROFILE_REQUIRED: 403, ACTIVE_CUSTOMER_REQUIRED: 403,
  CUSTOMER_ROLE_REQUIRED: 403, CUSTOMER_GOOGLE_IDENTITY_REQUIRED: 403, VERIFIED_GOOGLE_IDENTITY_REQUIRED: 403,
  FORBIDDEN_ROLE: 403, PG_BOOKING_NOT_OWNED: 403, PG_BOOKING_NOT_FOUND: 404, PG_BOOKING_NOT_PAYABLE: 409,
  PG_BOOKING_ALREADY_PAID: 409, PG_AMOUNT_NOT_CONFIGURED: 409, PG_BOOKING_DISABLED: 409,
  INVALID_PG_BOOKING: 400, INVALID_PG_INVENTORY: 400, INVALID_ROOM_TYPE_ID: 400, INVALID_LISTING_ID: 400,
  INVALID_BOOKING_ID: 400, INVALID_PAYMENT_MODE: 400, MISSING_IDEMPOTENCY_KEY: 400,
  IDEMPOTENCY_CONFLICT: 409, MERCHANT_VPA_NOT_CONFIGURED: 503, RAZORPAY_NOT_CONFIGURED: 503,
  RAZORPAY_WEBHOOK_NOT_CONFIGURED: 503, RAZORPAY_UNREACHABLE: 502, RAZORPAY_ORDER_FAILED: 502,
  INVALID_PROVIDER_EVENT: 400, INVALID_PROVIDER_EVENT_TYPE: 400, PAYMENT_INTENT_NOT_FOUND: 404,
  PAYMENT_INTENT_NOT_SETTLEABLE: 409, PAYMENT_AMOUNT_MISMATCH: 400, PAYMENT_BINDING_MISMATCH: 409,
  PAYMENT_PROVIDER_MISMATCH: 409, PAYMENT_NOT_VERIFIED: 409, INVALID_WEBHOOK_SIGNATURE: 401,
  INVALID_PROVIDER_SIGNATURE: 401, INVALID_VENUE_BOOKING: 400, VENUE_BOOKING_NOT_FOUND: 404,
  VENUE_QUOTE_CURRENCY_INVALID: 400, HOLD_EXPIRED: 409, BOOKING_ID_REQUIRED: 400,
  SUPER_ADMIN_REQUIRED: 403, INVALID_PAYMENT_SIGNATURE: 401, REFUND_PROVIDER_NOT_CONFIGURED: 503,
  VENUE_BOOKING_HOLD_EXPIRED: 409, VENUE_PAYMENT_PROVIDER_MISMATCH: 409, PAYMENT_NOT_CAPTURED: 409,
  RAZORPAY_ORDER_MISMATCH: 409, INVALID_CHECKOUT_PAYLOAD: 400, INVALID_BOOKING_ACTION: 400,
  ADJUSTMENT_REASON_REQUIRED: 400, INVALID_WAIVER_AMOUNT: 400, INVALID_REFUND_AMOUNT: 400,
  INVALID_ACCOUNT_STATUS: 400, INVALID_ROLE: 400, AUDIT_REASON_REQUIRED: 400, ADMIN_REQUIRED: 403,
  INVALID_VENUE_BOOKING_ACTION: 400, INVALID_DISPUTE_REASON: 400, INVALID_DISPUTE_RESOLUTION: 400,
  INVALID_ENROLLMENT_ID: 400, CLASS_ENROLLMENT_NOT_FOUND: 404,
  NO_REFUND_DUE: 409, PAYMENT_REFERENCE_MISSING: 409, REFUND_ALREADY_PROCESSED: 409,
  INVALID_SERVICE_ACTION: 400, BOOKING_FORBIDDEN: 403, PROVIDER_ACTION_REQUIRED: 403, RESCHEDULE_PROVIDER_ONLY: 403,
  BOOKING_NOT_FOUND: 404, BOOKING_STATE_CONFLICT: 409, BOOKING_NOT_RESCHEDULABLE: 409,
  ADMIN_APPROVAL_REQUIRED: 409, LICENSED_PHARMACY_REQUIRED: 409, SERVICE_DOCUMENTS_NOT_VERIFIED: 409,
  DELIVERY_CONFIRMATION_REQUIRED: 409, OTP_REQUIRED_FOR_CONFIRMATION: 409, PRESCRIPTION_NOT_VERIFIED: 409,
  CANCELLATION_REASON_REQUIRED: 400, REASON_TOO_LONG: 400, COMPLETED_BOOKING_CANNOT_BE_CANCELLED: 409,
  CUSTOMER_CANCEL_WINDOW_CLOSED: 409, PROVIDER_CANCEL_WINDOW_CLOSED: 409, BOOKING_EXPIRED: 409,
  SERVICE_DATE_IN_PAST: 400, INVALID_SERVICE_DATE: 400, INVALID_TIME_SLOT: 400,
  SERVICE_DATE_UNAVAILABLE: 409, SERVICE_SLOT_UNAVAILABLE: 409, SERVICE_SLOT_ALREADY_BOOKED: 409, SERVICE_DATE_TOO_FAR: 400,
  OTP_EXPIRED: 409, OTP_NOT_FOUND: 409, OTP_ALREADY_USED: 409, OTP_ATTEMPTS_EXCEEDED: 409, OTP_INVALID: 400,
  OTP_DISABLED_FOR_SERVICE: 409, TRACKING_NOT_ACTIVE: 409, DELIVERY_PROFILE_NOT_FOUND: 404,
  DELIVERY_CONFIRMATION_NOT_REQUIRED: 409, FORBIDDEN: 403,
  RAZORPAY_REFUND_FAILED: 502, RAZORPAY_UPI_QR_FAILED: 502, REFUND_PAYMENT_MISMATCH: 409,
  REFUND_AMOUNT_MISMATCH: 409, REFUND_CURRENCY_MISMATCH: 409, REFUND_NOT_ACCEPTED: 502,
  REFUND_EXCEEDS_PAYMENT: 400, COMPLETED_JOB_REFUND_REQUIRES_PROVIDER: 409, SERVICE_REFUND_FAILED: 500,
};

export class HttpError extends Error {
  constructor(public status: number, public code: string, message = '') {
    super(message || code);
  }
}

function jsonResponse(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });
}

function errorStatus(error: unknown, fallback = 500): { status: number; code: string } {
  const raw = String((error as { message?: string })?.message || '');
  const match = Object.keys(SQL_ERRORS).find((candidate) => raw.includes(candidate));
  if (match) return { status: SQL_ERRORS[match], code: match };
  const code = String((error as { code?: string })?.code || '');
  if (code === '23505') return { status: 409, code: 'IDEMPOTENCY_CONFLICT' };
  if (code === '23503' || code === '23514' || code === '22P02' || code === '22023') return { status: 400, code: 'INVALID_INPUT' };
  if (code === '42501') return { status: 403, code: 'FORBIDDEN' };
  if (code === 'P0002') return { status: 404, code: 'NOT_FOUND' };
  if (code === 'P0001' || code === '23P01' || code === '40001') return { status: 409, code: 'CONFLICT' };
  return { status: fallback, code: 'API_OPERATION_FAILED' };
}

function normalizeJson<T>(value: unknown): T {
  if (typeof value === 'string') {
    try { return JSON.parse(value) as T; } catch { /* fall through */ }
  }
  return value as T;
}

function decodeTokenPayload(token: string): { iat?: number; exp?: number } {
  try {
    const part = token.split('.')[1];
    if (!part) return {};
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { iat?: number; exp?: number };
    return { iat: payload.iat, exp: payload.exp };
  } catch {
    return {};
  }
}

function extractToken(req: Request): string {
  const raw = String(req.headers.get('x-bos-session-token') || req.headers.get('authorization') || '').trim();
  return raw.replace(/^Bearer\s+/i, '').trim();
}

function authProvider(user: AuthUser): 'google' | 'phone' | null {
  const provider = String(user.app_metadata?.provider || user.user_metadata?.provider || '').toLowerCase();
  if (provider === 'google' || provider === 'phone') return provider;
  return null;
}

function redirectTarget(role: string): 'marketplace' | 'provider_portal' | 'admin_console' {
  if (role === 'admin') return 'admin_console';
  if (role === 'provider') return 'provider_portal';
  return 'marketplace';
}

function clientIp(req: Request): string {
  // Only trust the header set by the owner-controlled Cloudflare Pages proxy
  // after the proxy-secret check in the gateway. Direct callers cannot choose
  // their rate-limit bucket by spoofing cf-connecting-ip or X-Forwarded-For.
  const proxied = String(req.headers.get('x-bos-client-ip') || '').trim();
  return (proxied || 'unknown').slice(0, 128);
}

function timingSafeEqualText(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

const LIVENESS_PATHS = new Set(['/api/health/live', '/api/live']);
const READINESS_PATHS = new Set(['/api/health', '/api/ready']);

async function healthResponse(
  method: string,
  pathname: string,
  headers: Record<string, string>,
  deps: GatewayDeps,
): Promise<Response | null> {
  if (method !== 'GET') return null;
  if (LIVENESS_PATHS.has(pathname)) {
    return jsonResponse(200, { ok: true, service: 'bookourspace-api', probe: 'liveness' }, headers);
  }
  if (READINESS_PATHS.has(pathname)) {
    try {
      await deps.withTransaction({ role: 'anon' }, async (client) => {
        await client.query('select 1 as healthy');
      });
      return jsonResponse(200, { ok: true, service: 'bookourspace-api' }, headers);
    } catch {
      return jsonResponse(503, { ok: false, error: 'DATABASE_UNAVAILABLE' }, headers);
    }
  }
  return null;
}

function routeBucket(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return `/${parts.slice(0, 2).join('/')}/`.slice(0, 128);
}

function policyFor(method: string, route: string): { limit: number; windowSeconds: number } {
  if (method === 'POST' && route === '/api/ai/') return { limit: 30, windowSeconds: 60 };
  if (/^\/api\/auth\//.test(route)) return { limit: 20, windowSeconds: 60 };
  if (/^\/api\/(?:payments|refunds|bookings|stays\/(?:holds|checkout)|seats\/hold)/.test(route)) return { limit: 120, windowSeconds: 60 };
  if (/^\/api\/(?:admin|super-admin)\//.test(route)) return { limit: 300, windowSeconds: 60 };
  if (/^\/api\/builder\//.test(route)) return { limit: 120, windowSeconds: 60 };
  return { limit: 300, windowSeconds: 60 };
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.toLowerCase().charCodeAt(i) ^ b.toLowerCase().charCodeAt(i);
  return diff === 0;
}

function allowedOrigins(env: GatewayEnv): Set<string> {
  const raw = [env.BOS_EDGE_ALLOWED_ORIGINS, env.BOS_WEB_APP_ORIGINS, env.BOS_NATIVE_APP_ORIGINS]
    .filter(Boolean).join(',');
  return new Set(raw.split(',').map((item) => item.trim()).filter((item) => item && item !== '*'));
}

function corsHeaders(req: Request, env: GatewayEnv): Record<string, string> {
  const origin = String(req.headers.get('origin') || '').trim();
  if (!origin || !allowedOrigins(env).has(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,idempotency-key,x-idempotency-key,x-bos-session-token,x-razorpay-signature,x-bos-signature,x-request-id',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

async function readBody(req: Request, maxBytes: number): Promise<{ bytes: Uint8Array; text: string }> {
  const declared = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > maxBytes) throw new HttpError(413, 'PAYLOAD_TOO_LARGE');
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new HttpError(413, 'PAYLOAD_TOO_LARGE');
  return { bytes, text: new TextDecoder().decode(bytes) };
}

function jsonBody<T = Record<string, unknown>>(text: string): T {
  if (!text.trim()) return {} as T;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not-object');
    return parsed as T;
  } catch {
    throw new HttpError(400, 'INVALID_JSON');
  }
}

function safeNumber(value: unknown): number {
  return Number(value);
}

function requireText(value: unknown, code: string, max = 160): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw new HttpError(400, code);
  return text;
}

async function loadProfile(client: SqlClient, roles?: string[]): Promise<{ id: string; email: string | null; full_name: string | null; phone: string | null; role: string; account_status: string; avatar_url: string | null }> {
  const { rows } = await client.query<any>(
    `select id, email, full_name, phone, role, account_status, avatar_url
       from public.profiles where id = auth.uid() limit 1`,
  );
  const profile = rows[0];
  if (!profile || profile.account_status !== 'active') throw new HttpError(403, 'ACTIVE_PROFILE_REQUIRED');
  if (roles && !roles.includes(String(profile.role))) throw new HttpError(403, roles[0] === 'customer' ? 'CUSTOMER_ROLE_REQUIRED' : 'FORBIDDEN_ROLE');
  return profile;
}

function baseHeaders(req: Request, env: GatewayEnv): Record<string, string> {
  return corsHeaders(req, env);
}

function nowMs(deps: GatewayDeps): number {
  return (deps.now || Date.now)();
}

export function createGateway(deps: GatewayDeps): (req: Request) => Promise<Response> {
  const env = deps.env;
  const gateway = async (req: Request): Promise<Response> => {
    const headers = baseHeaders(req, env);
    const url = new URL(req.url);
    let pathname = url.pathname;
    const mountPrefix = '/functions/v1/api-gateway';
    if (pathname === mountPrefix || pathname.startsWith(`${mountPrefix}/`)) {
      pathname = pathname.slice(mountPrefix.length) || '/';
    }
    if (req.method === 'OPTIONS') {
      if (!String(req.headers.get('origin') || '').trim() || !Object.keys(headers).length) {
        return jsonResponse(403, { ok: false, error: 'ORIGIN_NOT_ALLOWED' }, headers);
      }
      return new Response(null, { status: 204, headers });
    }
    if (!pathname.startsWith('/api/')) return jsonResponse(404, { ok: false, error: 'API_ROUTE_NOT_FOUND' }, headers);

    // 0) Public process/database health probes (never rate-limited, no DB for liveness).
    const health = await healthResponse(req.method.toUpperCase(), pathname, headers, deps);
    if (health) return health;

    // 0b) Direct Edge Function invocation is refused. Every non-health request
    // must arrive through the owner-controlled Cloudflare Pages proxy with the
    // shared proxy secret; rate-limit client IP is trusted only after this check.
    const proxySecret = String(env.BOS_EDGE_PROXY_SECRET || '');
    if (proxySecret.length < 16) {
      return jsonResponse(503, { ok: false, error: 'EDGE_PROXY_SECRET_NOT_CONFIGURED' }, headers);
    }
    const suppliedProxySecret = String(req.headers.get('x-bos-edge-proxy-secret') || '');
    if (!timingSafeEqualText(suppliedProxySecret, proxySecret)) {
      return jsonResponse(403, { ok: false, error: 'DIRECT_INVOCATION_FORBIDDEN' }, headers);
    }

    // 1) Resolve the Supabase Auth user once (never trust custom/Bearer tokens unverified).
    let auth: AuthUser | null = null;
    let token = '';
    try {
      token = extractToken(req);
      if (token) auth = await deps.verifyUser(token);
    } catch {
      return jsonResponse(503, { ok: false, error: 'AUTH_SERVICE_UNAVAILABLE' }, headers);
    }

    // 2) Distributed rate limit (mirrors src/server/distributedApiRateLimit.ts).
    const method = req.method.toUpperCase();
    const route = routeBucket(pathname);
    const policy = policyFor(method, route);
    const secret = String(env.BOS_SERVER_HMAC_SECRET || '');
    if (secret.length < 32) {
      return jsonResponse(503, { ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' }, headers);
    }
    let limitResult: { allowed: boolean; retryAfterSeconds: number; remaining: number };
    try {
      const subject = auth ? auth.id : `ip:${clientIp(req)}`;
      const bucketHash = await hmacHex(secret, `${subject}\0${method}\0${route}`);
      limitResult = await deps.consumeRateLimit(bucketHash, policy.limit, policy.windowSeconds);
    } catch {
      return jsonResponse(503, { ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' }, headers);
    }
    const rateHeaders = {
      ...headers,
      'ratelimit-limit': String(policy.limit),
      'ratelimit-remaining': String(Math.max(0, limitResult.remaining)),
    };
    if (!limitResult.allowed) {
      const retryAfter = Math.max(1, Math.min(86400, Number(limitResult.retryAfterSeconds) || 1));
      return jsonResponse(429, { ok: false, error: 'RATE_LIMITED', retryAfterSeconds: retryAfter }, { ...rateHeaders, 'retry-after': String(retryAfter) });
    }

    // 3) Read body once (raw bytes needed for webhook signatures).
    let raw: { bytes: Uint8Array; text: string } | null = null;
    if (!['GET', 'HEAD'].includes(method)) {
      try {
        raw = await readBody(req, pathname.endsWith('/webhook') || pathname.endsWith('/provider-webhook') ? MAX_WEBHOOK_BYTES : MAX_BODY_BYTES);
      } catch (error) {
        if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, rateHeaders);
        return jsonResponse(400, { ok: false, error: 'INVALID_REQUEST_BODY' }, rateHeaders);
      }
    }

    const ctx = { req, url, pathname, method, env, deps, auth, token, raw, rateHeaders, userId: auth?.id || '' };
    try {
      return await dispatch(ctx);
    } catch (error) {
      if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, rateHeaders);
      const mapped = errorStatus(error);
      return jsonResponse(mapped.status, { ok: false, error: mapped.code }, rateHeaders);
    }
  };
  return gateway;
}

interface RouteContext {
  req: Request;
  url: URL;
  pathname: string;
  method: string;
  env: GatewayEnv;
  deps: GatewayDeps;
  auth: AuthUser | null;
  token: string;
  raw: { bytes: Uint8Array; text: string } | null;
  rateHeaders: Record<string, string>;
  userId: string;
}

type Handler = (ctx: RouteContext, params: Record<string, string>) => Promise<Response>;

const ROUTES: Array<{ method: string; pattern: RegExp; handler: Handler; names: string[] }> = [
  { method: 'GET', pattern: /^\/api\/auth\/me\/?$/i, handler: authMe, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/logout\/?$/i, handler: authLogout, names: [] },
  { method: 'GET', pattern: /^\/api\/auth\/protected\/([^/]+)\/?$/i, handler: authProtected, names: ['routeTarget'] },
  { method: 'GET', pattern: /^\/api\/modules\/?$/i, handler: publicModules, names: [] },
  { method: 'GET', pattern: /^\/api\/live-page-config\/?$/i, handler: livePageConfig, names: [] },
  { method: 'GET', pattern: /^\/api\/marketplace\/listings\/?$/i, handler: marketplaceListings, names: [] },
  { method: 'GET', pattern: /^\/api\/marketplace\/listings\/([^/]+)\/?$/i, handler: marketplaceListingDetail, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/marketplace\/categories\/?$/i, handler: marketplaceCategories, names: [] },
  { method: 'GET', pattern: /^\/api\/notifications\/?$/i, handler: notificationsList, names: [] },
  { method: 'POST', pattern: /^\/api\/notifications\/read\/?$/i, handler: notificationsRead, names: [] },
  { method: 'POST', pattern: /^\/api\/notifications\/clear\/?$/i, handler: notificationsClear, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/payment-config\/?$/i, handler: servicePaymentConfig, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/listings\/([^/]+)\/profile\/?$/i, handler: serviceListingProfile, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/listings\/([^/]+)\/availability\/?$/i, handler: serviceListingAvailability, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/listings\/([^/]+)\/reviews\/?$/i, handler: serviceListingReviews, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/bookings\/atomic\/?$/i, handler: atomicBooking, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/checkout\/?$/i, handler: stayCheckout, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/payments\/razorpay\/webhook\/?$/i, handler: stayRazorpayWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/bookings\/([^/]+)\/cancel\/?$/i, handler: stayCancel, names: ['bookingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/payments\/razorpay\/verify\/?$/i, handler: stayRazorpayVerify, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/intents\/([^/]+)\/refund\/?$/i, handler: stayRefund, names: ['intentId'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/refund\/?$/i, handler: serviceRefund, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/actions\/?$/i, handler: serviceBookingActions, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/payments\/sandbox\/webhook\/?$/i, handler: serviceSandboxWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/venue-payments\/sandbox\/webhook\/?$/i, handler: venueSandboxWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/([^/]+)\/payment-intent\/?$/i, handler: venuePaymentIntent, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/pg\/bookings\/?$/i, handler: adminPgBookings, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/pg\/audit\/?$/i, handler: adminPgAudit, names: [] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/audit-trail\/?$/i, handler: pgAuditTrail, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/bookings\/([^/]+)\/adjust\/?$/i, handler: adminPgAdjust, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/bookings\/([^/]+)\/waive-fee\/?$/i, handler: adminPgWaiveFee, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/bookings\/([^/]+)\/approve-refund\/?$/i, handler: adminPgApproveRefund, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/users\/?$/i, handler: adminUsersList, names: [] },
  { method: 'PATCH', pattern: /^\/api\/admin\/users\/([^/]+)\/role\/?$/i, handler: adminUserRole, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/admin\/users\/([^/]+)\/status\/?$/i, handler: adminUserStatus, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/admin\/users\/([^/]+)\/verify\/?$/i, handler: adminUserVerify, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/([^/]+)\/actions\/?$/i, handler: venueAction, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/provider\/venue-bookings\/([^/]+)\/reschedule\/?$/i, handler: venueReschedule, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/([^/]+)\/disputes\/?$/i, handler: venueDispute, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/venue-disputes\/([^/]+)\/resolve\/?$/i, handler: venueResolveDispute, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/classes\/enrollments\/([^/]+)\/cancel\/?$/i, handler: classEnrollmentCancel, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/pg\/bookings\/?$/i, handler: pgCreateBooking, names: [] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/?$/i, handler: venueCreateBooking, names: [] },
  { method: 'PUT', pattern: /^\/api\/provider\/pg\/listings\/([^/]+)\/inventory\/?$/i, handler: pgUpsertInventory, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/([^/]+)\/availability\/?$/i, handler: stayAvailability, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/([^/]+)\/holds\/?$/i, handler: stayHold, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/holds\/([^/]+)\/confirm\/?$/i, handler: stayConfirm, names: ['token'] },
  { method: 'POST', pattern: /^\/api\/stays\/holds\/([^/]+)\/release\/?$/i, handler: stayRelease, names: ['token'] },
  { method: 'POST', pattern: /^\/api\/pg\/bookings\/([^/]+)\/payment-intent\/?$/i, handler: pgPaymentIntent, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/payment-intent\/?$/i, handler: servicePaymentIntent, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/confirm-delivery\/?$/i, handler: serviceConfirmDelivery, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/otp\/?$/i, handler: serviceCreateOtp, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/verify-otp\/?$/i, handler: serviceVerifyOtp, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/pg\/payments\/razorpay\/webhook\/?$/i, handler: pgRazorpayWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/pg\/payments\/provider-webhook\/?$/i, handler: pgProviderWebhook, names: [] },
];

async function dispatch(ctx: RouteContext): Promise<Response> {
  let pathMatched = false;
  for (const route of ROUTES) {
    const match = route.pattern.exec(ctx.pathname);
    if (!match) continue;
    pathMatched = true;
    if (route.method !== ctx.method) continue;
    const params: Record<string, string> = {};
    try {
      route.names.forEach((name, index) => {
        const value = decodeURIComponent(match[index + 1] || '');
        if (!value || value.includes('/') || value.length > 160) throw new Error('bad-param');
        params[name] = value;
      });
    } catch {
      throw new HttpError(400, 'INVALID_PATH_PARAMETER');
    }
    return route.handler(ctx, params);
  }
  if (pathMatched) return jsonResponse(405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, ctx.rateHeaders);
  return jsonResponse(404, { ok: false, error: 'API_ROUTE_NOT_FOUND' }, ctx.rateHeaders);
}

async function authMe(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const provider = authProvider(ctx.auth);
  if (!provider) return jsonResponse(503, { ok: false, error: 'AUTH_PROFILE_UNAVAILABLE' }, ctx.rateHeaders);
  const profile = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, email, full_name, phone, role, account_status, avatar_url
         from public.profiles where id = auth.uid() limit 1`,
    );
    return rows[0] || null;
  });
  if (!profile) return jsonResponse(503, { ok: false, error: 'AUTH_PROFILE_NOT_PROVISIONED' }, ctx.rateHeaders);
  if (!['customer', 'provider', 'admin'].includes(String(profile.role)) || profile.account_status !== 'active') {
    return jsonResponse(403, { ok: false, error: 'AUTH_PROFILE_INACTIVE' }, ctx.rateHeaders);
  }
  const times = decodeTokenPayload(ctx.token);
  const providerId = profile.role === 'provider' ? `prov-${ctx.auth.id.slice(0, 8).toLowerCase()}` : undefined;
  const name = String(profile.full_name || ctx.auth.user_metadata?.full_name || ctx.auth.email || 'BookOurSpace User');
  const email = String(profile.email || ctx.auth.email || '');
  const phone = String(ctx.auth.phone || profile.phone || '');
  const claims = {
    userId: String(profile.id),
    supabaseUserId: ctx.auth.id,
    email,
    name,
    role: String(profile.role),
    ...(providerId ? { providerId } : {}),
    phone,
    authProvider: provider,
    issuedAt: times.iat ? times.iat * 1000 : nowMs(ctx.deps),
    ...(times.exp ? { expiresAt: times.exp * 1000 } : {}),
  };
  let projectId = String(ctx.env.SUPABASE_PROJECT_ID || '');
  if (!projectId && ctx.env.SUPABASE_URL) {
    try { projectId = new URL(ctx.env.SUPABASE_URL).hostname.split('.')[0]; } catch { /* ignore */ }
  }
  return jsonResponse(200, {
    ok: true,
    authenticated: true,
    authProvider: provider,
    supabaseProjectId: projectId,
    claims,
    user: {
      id: String(profile.id),
      supabaseUserId: ctx.auth.id,
      name,
      email,
      phone,
      role: String(profile.role),
      ...(providerId ? { providerId } : {}),
      authProvider: provider,
      verified: true,
      accountStatus: 'active',
      status: 'active',
      city: '',
      avatarUrl: profile.avatar_url || '',
      joinedAt: new Date(nowMs(ctx.deps)).toISOString().slice(0, 10),
      lastLoginAt: new Date(nowMs(ctx.deps)).toISOString(),
      listingsCount: 0,
      bookingsCount: 0,
      totalSpentOrEarned: 0,
    },
    redirectTarget: redirectTarget(String(profile.role)),
  }, ctx.rateHeaders);
}

async function authLogout(ctx: RouteContext): Promise<Response> {
  if (!ctx.token) return jsonResponse(200, { ok: true, loggedOut: true, revoked: false }, ctx.rateHeaders);
  const result = await ctx.deps.logout(ctx.token);
  if (result === 'unavailable') return jsonResponse(503, { ok: false, error: 'SESSION_REVOCATION_UNAVAILABLE' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, loggedOut: true, revoked: result === 'revoked' }, ctx.rateHeaders);
}

async function pgCreateBooking(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  const roomTypeId = typeof body.roomTypeId === 'string' ? body.roomTypeId : '';
  const moveIn = typeof body.moveIn === 'string' ? body.moveIn.trim() : '';
  const months = Number(body.months); const beds = Number(body.beds); const occupants = Number(body.occupants);
  const key = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  if (!listingId || listingId.length > 160 || !UUID.test(roomTypeId) || !DATE.test(moveIn)
    || !Number.isInteger(months) || !Number.isInteger(beds) || !Number.isInteger(occupants)
    || key.length < 8 || key.length > 128) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PG_BOOKING' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      `select public.pg_create_booking($1,$2,$3::date,$4,$5,$6,$7) as result`,
      [listingId, roomTypeId, moveIn, months, beds, occupants, key],
    );
    const created = normalizeJson<any>(rows[0]?.result) || {};
    const bookingId = typeof created.bookingId === 'string' ? created.bookingId : '';
    if (bookingId && created.replayed !== true) {
      const listing = await client.query<any>(
        `select business_id from public.listings where id=$1 and business_id is not null limit 1`, [listingId],
      );
      const businessId = listing.rows[0]?.business_id;
      if (businessId) {
        await client.setRole('service_role', ctx.auth!.id);
        await client.query(
          `update public.bookings set business_id=$1, updated_at=now()
            where id=$2 and listing_id=$3 and user_id=$4 and business_id is null`,
          [businessId, bookingId, listingId, ctx.auth!.id],
        );
      }
    }
    return created;
  });
  return jsonResponse(booking.replayed ? 200 : 201, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function venueCreateBooking(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'CUSTOMER_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const paymentMode = String(body.paymentMode || 'pay_at_venue');
  const sandboxOnline = ctx.env.BOS_PAYMENT_SANDBOX === '1'
    && String(ctx.env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '').length >= 16;
  const onlineAllowed = ['razorpay', 'upi'].includes(paymentMode) && sandboxOnline;
  if (paymentMode !== 'pay_at_venue' && !onlineAllowed) {
    return jsonResponse(503, { ok: false, error: 'VERIFIED_ONLINE_PAYMENT_UNAVAILABLE' }, ctx.rateHeaders);
  }
  const listingId = String(body.listingId || '').trim();
  const startsAt = String(body.startsAt || ''); const endsAt = String(body.endsAt || '');
  const slotType = String(body.slotType || ''); const guests = Number(body.guests);
  const addons = Array.isArray(body.addons) ? [...new Set(body.addons.map(String))].slice(0, 20) : [];
  const idempotencyKey = String(body.idempotencyKey || '');
  if (!listingId || listingId.length > 160 || !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt))
    || !Number.isInteger(guests) || !UUID.test(idempotencyKey)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_BOOKING' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      `select public.venue_create_booking($1,$2::timestamptz,$3::timestamptz,$4,$5,$6::text[],$7,$8::uuid) as booking`,
      [listingId, startsAt, endsAt, slotType, guests, addons, paymentMode, idempotencyKey],
    );
    return normalizeJson<any>(rows[0]?.booking) || {};
  });
  return jsonResponse(booking.idempotent ? 200 : 201, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function pgUpsertInventory(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const listingId = params.listingId;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const name = typeof body.roomName === 'string' ? body.roomName.trim() : '';
  const rent = Number(body.monthlyRentRupees);
  const deposit = Number(body.securityDepositRupees ?? 0);
  const occupancy = Number(body.occupancyPerBed ?? 1);
  const labels = Array.isArray(body.bedLabels) ? body.bedLabels.map((x: unknown) => String(x).trim()) : [];
  const amenities = Array.isArray(body.amenities) ? body.amenities.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 30) : [];
  if (!name || name.length > 100 || !Number.isFinite(rent) || rent <= 0 || rent > 1000000
    || !Number.isFinite(deposit) || deposit < 0 || deposit > 5000000 || !Number.isInteger(occupancy)
    || labels.length < 1 || labels.length > 100 || labels.some((label: string) => !label || label.length > 40)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PG_INVENTORY' }, ctx.rateHeaders);
  }
  const roomTypeId = body.roomTypeId == null || body.roomTypeId === '' ? null : String(body.roomTypeId);
  if (roomTypeId && !UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE_ID' }, ctx.rateHeaders);
  const inventory = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      `select public.pg_owner_upsert_inventory($1,$2,$3,$4,$5,$6,$7::text[],$8::text[]) as result`,
      [listingId, roomTypeId, name, Math.round(rent * 100), Math.round(deposit * 100), occupancy, labels, amenities],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, inventory, source: 'postgres' }, ctx.rateHeaders);
}

async function stayAvailability(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const listingId = params.listingId;
  const checkIn = String(ctx.url.searchParams.get('checkIn') || '');
  const checkOut = String(ctx.url.searchParams.get('checkOut') || '');
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) {
    return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  }
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  const role = ctx.auth ? 'authenticated' : 'anon';
  const roomTypes = await ctx.deps.withTransaction({ role, ...(ctx.auth ? { sub: ctx.auth.id } : {}) }, async (client) => {
    const { rows } = await client.query<any>(
      `select rt.id, rt.name, rt.base_price_paise, rt.max_adults, rt.amenities,
              (select count(*)::int from public.stay_units u where u.room_type_id = rt.id and u.is_active) as total_units,
              (select count(*)::int from public.stay_availability(rt.id, $2::date, $3::date)) as available_units
         from public.stay_room_types rt
         join public.stay_properties p on p.id = rt.property_id
         join public.listings l on l.id = p.listing_id and p.owner_user_id = l.owner_id
         join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where p.listing_id = $1 and rt.is_active and p.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null
          and (coalesce(l.payload->>'demo','false') <> 'true' or $4::boolean)
          and l.payload->>'stayLifecycle' = 'approved'
        order by rt.name`,
      [listingId, checkIn, checkOut, allowDemo],
    );
    return rows.map((row: any) => ({
      roomTypeId: row.id, name: row.name, basePricePaise: Number(row.base_price_paise),
      maxAdults: Number(row.max_adults), totalUnits: Number(row.total_units || 0),
      availableUnits: Number(row.available_units || 0),
    }));
  });
  return jsonResponse(200, { ok: true, listingId, checkIn, checkOut, roomTypes }, ctx.rateHeaders);
}

async function stayHold(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = params.listingId;
  const checkIn = String(body.checkIn || ''); const checkOut = String(body.checkOut || '');
  const roomTypeId = String(body.roomTypeId || '');
  const units = Math.min(5, Math.max(1, Number(body.units) || 1));
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  if (!UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE' }, ctx.rateHeaders);
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      const owned = await client.query<any>(
        `select 1 from public.stay_room_types rt
           join public.stay_properties p on p.id = rt.property_id
           join public.listings l on l.id = p.listing_id and p.owner_user_id = l.owner_id
           join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
          where rt.id = $1 and p.listing_id = $2 and rt.is_active and p.is_active
            and l.status = 'active' and l.is_verified is true and l.verified_by is not null
            and l.payload->>'stayLifecycle' = 'approved'
            and (coalesce(l.payload->>'demo','false') <> 'true' or $3::boolean)`,
        [roomTypeId, listingId, allowDemo],
      );
      if (!owned.rows.length) return { error: 'ROOM_TYPE_NOT_FOUND' as const };
      await client.setRole('service_role', ctx.auth!.id);
      const { rows } = await client.query<any>(
        `select allocation_id, unit_id, hold_token, expires_at
           from public.stay_hold_units($1, $2, $3, $4, 15)`,
        [roomTypeId, checkIn, checkOut, units],
      );
      if (!rows.length) return { error: 'NO_UNITS_AVAILABLE' as const };
      return { held: rows };
    });
    if ('error' in result) {
      if (result.error === 'ROOM_TYPE_NOT_FOUND') return jsonResponse(404, { ok: false, error: 'ROOM_TYPE_NOT_FOUND' }, ctx.rateHeaders);
      return jsonResponse(409, { ok: false, error: 'NO_UNITS_AVAILABLE' }, ctx.rateHeaders);
    }
    return jsonResponse(201, {
      ok: true,
      holds: result.held.map((row: any) => ({ allocationId: row.allocation_id, unitId: row.unit_id, holdToken: row.hold_token, expiresAt: row.expires_at })),
    }, ctx.rateHeaders);
  } catch (error) {
    const mapped = errorStatus(error, 500);
    if (mapped.code === 'ACTIVE_PROFILE_REQUIRED') return jsonResponse(403, { ok: false, error: 'ACTIVE_ACCOUNT_REQUIRED' }, ctx.rateHeaders);
    if (['P0001', '23P01', '40001', 'CONFLICT'].includes(mapped.code) || mapped.status === 409) {
      return jsonResponse(409, { ok: false, error: 'NO_UNITS_AVAILABLE' }, ctx.rateHeaders);
    }
    throw error;
  }
}

async function stayConfirm(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const token = params.token;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const bookingId = String(body.bookingId || '');
  if (!UUID.test(token)) return jsonResponse(400, { ok: false, error: 'INVALID_HOLD_TOKEN' }, ctx.rateHeaders);
  if (!bookingId) return jsonResponse(400, { ok: false, error: 'BOOKING_ID_REQUIRED' }, ctx.rateHeaders);
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      const confirmed = await client.query<any>(`select public.stay_confirm_booking_for_actor($1, $2, $3) as result`, [token, bookingId, ctx.auth!.id]);
      if (Number(confirmed.rows[0]?.result) !== 1) return { error: 'HOLD_EXPIRED' as const };
      const after = await client.query<any>(`select booking_id, total_paise from public.stay_allocations where hold_token = $1`, [token]);
      return { bookingId: after.rows[0]?.booking_id || bookingId, totalPaise: Number(after.rows[0]?.total_paise || 0), replayed: false };
    });
    if ('error' in result) return jsonResponse(409, { ok: false, error: result.error }, ctx.rateHeaders);
    return jsonResponse(201, { ok: true, ...result }, ctx.rateHeaders);
  } catch (error) {
    const raw = String((error as { message?: string })?.message || '');
    if (raw.includes('NOT_OWNED_BY_ACTOR')) return jsonResponse(403, { ok: false, error: 'FORBIDDEN' }, ctx.rateHeaders);
    if ((error as { code?: string })?.code === '42501') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_VERIFIED' }, ctx.rateHeaders);
    if ((error as { code?: string })?.code === '22023') return jsonResponse(409, { ok: false, error: 'BOOKING_LISTING_MISMATCH' }, ctx.rateHeaders);
    if (['P0002', 'P0001'].includes(String((error as { code?: string })?.code || ''))) return jsonResponse(409, { ok: false, error: 'HOLD_EXPIRED' }, ctx.rateHeaders);
    throw error;
  }
}

async function stayRelease(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const token = params.token;
  if (!UUID.test(token)) return jsonResponse(400, { ok: false, error: 'INVALID_HOLD_TOKEN' }, ctx.rateHeaders);
  const released = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(`select public.stay_release_hold($1) as result`, [token]);
    return Number(rows[0]?.result || 0);
  });
  if (released !== 1) return jsonResponse(404, { ok: false, error: 'HOLD_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true }, ctx.rateHeaders);
}

function merchantVpa(env: GatewayEnv): string {
  return String(env.BOS_UPI_MERCHANT_VPA || '').trim();
}
function razorpayConfigured(env: GatewayEnv): boolean {
  return Boolean(String(env.RAZORPAY_KEY_ID || '').trim() && String(env.RAZORPAY_KEY_SECRET || '').trim());
}
function razorpayWebhookConfigured(env: GatewayEnv): boolean {
  return String(env.RAZORPAY_WEBHOOK_SECRET || '').trim().length >= 16;
}
function sandboxEnabled(env: GatewayEnv): boolean {
  return env.BOS_PAYMENT_SANDBOX === '1'
    && String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && String(env.BOS_PAYMENT_SANDBOX_SECRET || '').length >= 16;
}
function pgRazorpayReady(env: GatewayEnv): boolean {
  if (!razorpayConfigured(env)) return false;
  if (String(env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_test_')) {
    return String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production';
  }
  return sandboxEnabled(env) || razorpayWebhookConfigured(env);
}

async function createRazorpayOrder(ctx: RouteContext, amountPaise: number, receipt: string): Promise<string> {
  if (!razorpayConfigured(ctx.env)) throw new HttpError(503, 'RAZORPAY_NOT_CONFIGURED');
  if (sandboxEnabled(ctx.env)) return `order_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const keyId = String(ctx.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(ctx.env.RAZORPAY_KEY_SECRET || '').trim();
  const authorization = btoa(`${keyId}:${keySecret}`);
  let response: Response;
  try {
    response = await ctx.deps.fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, payment_capture: 1 }),
    });
  } catch {
    throw new HttpError(502, 'RAZORPAY_UNREACHABLE');
  }
  if (!response.ok) throw new HttpError(502, 'RAZORPAY_ORDER_FAILED');
  const payload = await response.json().catch(() => ({})) as { id?: string };
  const orderId = String(payload?.id || '').trim();
  if (!orderId) throw new HttpError(502, 'RAZORPAY_ORDER_FAILED');
  return orderId;
}

async function serviceConfirmDelivery(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>('select public.confirm_service_delivery($1::uuid) as confirmed', [params.id]);
    return { confirmed: rows[0]?.confirmed === true };
  });
  return jsonResponse(200, { ok: true, ...booking, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceCreateOtp(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const code = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>('select public.create_delivery_otp($1::uuid) as code', [params.id]);
    return String(rows[0]?.code || '');
  });
  if (!/^\d{6}$/.test(code)) throw new HttpError(502, 'DELIVERY_OTP_UNAVAILABLE');
  return jsonResponse(201, { ok: true, code, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceVerifyOtp(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const code = String(body.code || '').trim();
  if (!/^\d{6}$/.test(code)) return jsonResponse(400, { ok: false, error: 'OTP_INVALID' }, ctx.rateHeaders);
  const verified = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>('select public.verify_delivery_otp($1::uuid,$2) as verified', [params.id, code]);
    return rows[0]?.verified === true;
  });
  return jsonResponse(200, { ok: true, verified, source: 'postgres' }, ctx.rateHeaders);
}

async function servicePaymentIntent(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const bookingId = params.id;
  if (!UUID.test(bookingId)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const merchantVpa = typeof body.merchantVpa === 'string' ? body.merchantVpa.trim() : '';
  const merchantName = typeof body.merchantName === 'string' ? body.merchantName.trim() : '';
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('idempotency-key') || '').trim();
  if (!merchantVpa || merchantVpa.length > 128 || !merchantVpa.includes('@') || !merchantName || merchantName.length > 160
    || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return jsonResponse(400, { ok: false, error: 'INVALID_SERVICE_PAYMENT_INTENT' }, ctx.rateHeaders);
  }
  const intent = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      `select public.create_service_payment_intent($1::uuid,$2,$3,$4) as result`,
      [bookingId, merchantVpa, merchantName, idempotencyKey],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(intent.replayed === true || intent.idempotent === true ? 200 : 201, { ok: true, intent, source: 'postgres' }, ctx.rateHeaders);
}

async function pgPaymentIntent(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) === null) return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookingId = params.id;
  if (!bookingId || bookingId.length > 160) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  const paymentMode = String(body.paymentMode || 'upi').trim();
  if (!['upi', 'pay_after_service', 'razorpay'].includes(paymentMode)) return jsonResponse(400, { ok: false, error: 'INVALID_PAYMENT_MODE' }, ctx.rateHeaders);
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) return jsonResponse(400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' }, ctx.rateHeaders);
  if (paymentMode === 'upi' && !merchantVpa(ctx.env)) return jsonResponse(503, { ok: false, error: 'MERCHANT_VPA_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (paymentMode === 'razorpay') {
    if (!razorpayConfigured(ctx.env)) return jsonResponse(503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' }, ctx.rateHeaders);
    if (!pgRazorpayReady(ctx.env)) return jsonResponse(503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    await client.setRole('service_role', ctx.auth!.id);
    let providerReference = '';
    if (paymentMode === 'razorpay') {
      const { rows } = await client.query<any>(
        `select b.total_paise, b.user_id from public.bookings b where b.id = $1 and b.payload->>'source' = 'pg_booking'`, [bookingId],
      );
      const row = rows[0];
      if (!row) throw new HttpError(404, 'PG_BOOKING_NOT_FOUND');
      if (row.user_id !== ctx.auth!.id) throw new HttpError(403, 'PG_BOOKING_NOT_OWNED');
      const total = Number(row.total_paise || 0);
      if (total <= 0) throw new HttpError(409, 'PG_AMOUNT_NOT_CONFIGURED');
      providerReference = await createRazorpayOrder(ctx, total, `pg_${Date.now()}`);
    }
    const { rows } = await client.query<any>(
      `select public.pg_create_payment_intent($1,$2,$3,$4,$5,$6) as result`,
      [bookingId, paymentMode, idempotencyKey, merchantVpa(ctx.env), String(ctx.env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim(), providerReference],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(result.replayed ? 200 : 201, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

function mapRazorpayEvent(event: string): string {
  if (event === 'payment.captured') return 'payment.captured';
  if (event === 'payment.failed') return 'payment.failed';
  if (event === 'refund.processed') return 'refund.succeeded';
  return '';
}

async function pgRazorpayWebhook(ctx: RouteContext): Promise<Response> {
  const webhookSecret = String(ctx.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) return jsonResponse(503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (!ctx.raw || ctx.raw.bytes.length === 0) return jsonResponse(400, { ok: false, error: 'RAW_WEBHOOK_BODY_REQUIRED' }, ctx.rateHeaders);
  const expected = await hmacHex(webhookSecret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-razorpay-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_WEBHOOK_SIGNATURE' }, ctx.rateHeaders);
  }
  const body = jsonBody<any>(ctx.raw.text);
  const event = String(body.event || '').trim();
  const payload = body.payload || {};
  const entity = payload.payment?.entity || payload.refund?.entity || {};
  const orderId = String(entity.order_id || '').trim();
  const providerReference = String(entity.id || '').trim();
  const lookupReference = event === 'refund.processed' ? String(entity.payment_id || '').trim() : providerReference;
  const amountPaise = Number(entity.amount);
  if (!event || !providerReference || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  const eventType = mapRazorpayEvent(event);
  if (!eventType) return jsonResponse(202, { ok: true, ignored: true, event }, ctx.rateHeaders);
  const eventId = `razorpay:${event}:${providerReference}`;
  const settled = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.pg_razorpay_settle_verified_payment($1,$2,$3,$4,$5,$6) as result`,
      [eventId, orderId, eventType, lookupReference, amountPaise, expected],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...settled, verified: eventType === 'payment.captured' }, ctx.rateHeaders);
}

async function pgProviderWebhook(ctx: RouteContext): Promise<Response> {
  const sandboxSecret = String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '');
  if (!sandboxEnabled(ctx.env) || sandboxSecret.length < 16) {
    return jsonResponse(503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  }
  if (!ctx.raw || !ctx.raw.text.trim()) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw.text);
  const eventId = String(body.eventId || '').trim();
  const intentId = String(body.intentId || '').trim();
  const bookingId = String(body.bookingId || '').trim();
  const eventType = String(body.eventType || '').trim();
  const provider = String(body.provider || '').trim();
  const providerReference = String(body.providerPaymentId || '').trim();
  const amountPaise = Number(body.amountPaise);
  if (!eventId || !intentId || !bookingId || !provider || !providerReference) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  if (!['payment.captured', 'payment.failed', 'refund.succeeded'].includes(eventType)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT_TYPE' }, ctx.rateHeaders);
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const expected = await hmacHex(sandboxSecret, `${eventId}|${intentId}|${bookingId}|${eventType}|${provider}|${amountPaise}|${providerReference}`);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-bos-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_PROVIDER_SIGNATURE' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.pg_settle_verified_payment($1,$2,$3,$4,$5,$6,$7,$8) as result`,
      [eventId, intentId, bookingId, eventType, provider, providerReference, amountPaise, expected],
    );
    const payload = normalizeJson<any>(rows[0]?.result) || {};
    const intent = await client.query<any>(
      `select status from public.payment_intents where id = $1 and booking_id = $2`, [intentId, bookingId],
    );
    if (!intent.rows[0]) throw new HttpError(404, 'PAYMENT_INTENT_NOT_FOUND');
    return { ...payload, intentStatus: String(intent.rows[0].status) };
  });
  return jsonResponse(200, { ok: true, ...result, verified: eventType === 'payment.captured' }, ctx.rateHeaders);
}


// ---------------------------------------------------------------------------
// P0 batch: auth guard, public config, marketplace, notifications, services,
// atomic booking and stay checkout/webhook.
// ---------------------------------------------------------------------------

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'string' ? value : '';
}

function base64UrlEncode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(value: string): unknown {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

const PUBLIC_SENSITIVE_KEY = /(phone|whatsapp|email|contact|address|gstin|owneruserid|token|secret|verificationdocuments|verification_documents|documentreference|document_reference)/i;
const PUBLIC_PRIVATE_STORAGE = /(?:^storage:\/\/bos-private[^/]*\/|\/storage\/v1\/object\/(?:public\/|sign\/|authenticated\/)?bos-private[^/]*\/)/i;
const PUBLIC_IMAGE_KEY = /^(images?|photos?|photo|imageurl|coverimage|cover)$/i;

function containsPrivateStorage(value: unknown): boolean {
  if (typeof value === 'string') return PUBLIC_PRIVATE_STORAGE.test(value);
  if (Array.isArray(value)) return value.some(containsPrivateStorage);
  if (value && typeof value === 'object') return Object.values(value as Record<string, unknown>).some(containsPrivateStorage);
  return false;
}

function sanitizePublic(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return PUBLIC_PRIVATE_STORAGE.test(value) ? undefined : value;
  if (value === null || typeof value !== 'object') return value;
  if (depth > 4) return containsPrivateStorage(value) ? undefined : value;
  if (Array.isArray(value)) return value.map((entry) => sanitizePublic(entry, depth + 1)).filter((entry) => entry !== undefined);
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (PUBLIC_SENSITIVE_KEY.test(key)) continue;
    if (PUBLIC_IMAGE_KEY.test(key) && containsPrivateStorage(entry)) {
      if (Array.isArray(entry)) out[key] = entry.filter((candidate) => !containsPrivateStorage(candidate)).map((candidate) => sanitizePublic(candidate, depth + 1));
      continue;
    }
    const sanitized = sanitizePublic(entry, depth + 1);
    if (sanitized !== undefined) out[key] = sanitized;
  }
  return out;
}

function mergePublicMedia(payload: unknown, references: unknown): Record<string, unknown> {
  const cleaned = sanitizePublic(payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}) as Record<string, unknown>;
  const existing = Array.isArray(cleaned.images) ? cleaned.images.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
  const media = Array.isArray(references)
    ? references.filter((v): v is string => typeof v === 'string' && /^storage:\/\/bos-public-media\/[^?#\\\u0000-\u001f\u007f]+$/.test(v) && !v.includes('..') && !v.slice('storage://'.length).includes('//'))
    : [];
  if (media.length) cleaned.images = [...new Set([...existing, ...media])].slice(0, 20);
  return cleaned;
}

const PUBLIC_CACHE = { 'cache-control': 'public, max-age=30, s-maxage=30, stale-while-revalidate=60', vary: 'Accept-Encoding' };

function publicListingRow(row: any, media: string[] = []) {
  return {
    id: String(row.id), title: String(row.title || ''), categoryId: String(row.category_id || ''),
    subcategory: String(row.subcategory || ''), entityType: String(row.entity_type || 'listing'),
    price: Number(row.price || 0), priceUnit: String(row.price_unit || 'quote'),
    providerName: String(row.provider_name || row.payload?.provider?.name || ''),
    status: String(row.status || ''), isFeatured: row.payload?.isFeatured === true, isVerified: row.is_verified === true,
    createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
    attributes: mergePublicMedia(row.payload, media),
  };
}

async function attachPublicMedia(client: SqlClient, rows: any[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!rows.length) return map;
  await client.setRole('service_role');
  const ids = rows.map((row) => String(row.id));
  const { rows: mediaRows } = await client.query<any>(
    `select asset.parent_id as listing_id,
            jsonb_agg('storage://' || asset.bucket_id || '/' || asset.object_path order by asset.display_order, asset.created_at, asset.id) as images
       from public.media_assets asset
       join public.listings l on l.id = asset.parent_id and l.owner_id = asset.owner_id
      where l.id = any($1::text[]) and l.status = 'active'
        and asset.parent_type = 'provider_listing' and asset.bucket_id = 'bos-public-media'
        and asset.privacy = 'public' and asset.processing_status = 'ready'
      group by asset.parent_id`,
    [ids],
  );
  for (const row of mediaRows) if (row?.listing_id && Array.isArray(row.images)) map.set(String(row.listing_id), row.images.filter((x: unknown): x is string => typeof x === 'string'));
  return map;
}

async function authProtected(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const routeTarget = params.routeTarget.toLowerCase();
  if (routeTarget === 'marketplace') return jsonResponse(200, { ok: true, allowed: true, routeTarget, publicRoute: true }, ctx.rateHeaders);
  if (!ctx.auth) return jsonResponse(401, { ok: false, allowed: false, routeTarget, error: 'UNAUTHORIZED_SESSION', redirectTarget: 'marketplace' }, ctx.rateHeaders);
  const provider = authProvider(ctx.auth);
  if (!provider) return jsonResponse(503, { ok: false, allowed: false, routeTarget, error: 'AUTH_PROFILE_UNAVAILABLE' }, ctx.rateHeaders);
  const profile = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(`select id, full_name, email, role, account_status from public.profiles where id = auth.uid() limit 1`);
    return rows[0] || null;
  });
  if (!profile) return jsonResponse(403, { ok: false, allowed: false, routeTarget, error: 'AUTH_PROFILE_NOT_PROVISIONED', redirectTarget: 'marketplace' }, ctx.rateHeaders);
  const role = String(profile.role);
  if (!['customer', 'provider', 'admin'].includes(role) || profile.account_status !== 'active') {
    return jsonResponse(403, { ok: false, allowed: false, routeTarget, error: 'AUTH_PROFILE_INACTIVE', redirectTarget: 'marketplace' }, ctx.rateHeaders);
  }
  const roleRedirect = redirectTarget(role);
  if (routeTarget === 'admin_console' && role !== 'admin') return jsonResponse(403, { ok: false, allowed: false, routeTarget, role, redirectTarget: roleRedirect, error: 'FORBIDDEN_ADMIN_ONLY' }, ctx.rateHeaders);
  if (routeTarget === 'provider_portal' && role !== 'provider' && role !== 'admin') return jsonResponse(403, { ok: false, allowed: false, routeTarget, role, redirectTarget: roleRedirect, error: 'FORBIDDEN_PROVIDER_OR_ADMIN_ONLY' }, ctx.rateHeaders);
  return jsonResponse(200, {
    ok: true, allowed: true, routeTarget, role, redirectTarget: roleRedirect,
    user: { id: String(profile.id), supabaseUserId: ctx.auth.id, name: profile.full_name || ctx.auth.user_metadata?.full_name || profile.email || 'BookOurSpace User', email: profile.email || ctx.auth.email || '', role, accountStatus: 'active', authProvider: provider },
  }, ctx.rateHeaders);
}

async function publicModules(ctx: RouteContext): Promise<Response> {
  const modules = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select module_key, is_enabled, allow_contact_owner, allow_online_booking, requires_owner_approval, booking_approved_at
         from public.platform_module_flags order by module_key`,
    );
    return rows;
  });
  return jsonResponse(200, { ok: true, modules }, ctx.rateHeaders);
}

async function livePageConfig(ctx: RouteContext): Promise<Response> {
  const row = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, config, published_at, published_by from public.platform_live_page_config where state = 'published' order by version_number desc limit 1`,
    );
    return rows[0] || null;
  });
  const published = row ? {
    ...(row.config && typeof row.config === 'object' ? row.config : {}),
    versionId: String(row.id), lastPublishedAt: iso(row.published_at), publishedBy: row.published_by ?? null,
  } : null;
  const otaSync = {
    web: 'synced', android: 'synced', ios: 'synced',
    activeVersion: published ? String(published.versionId) : 'v1.0.0',
    lastPublishedAt: published ? String(published.lastPublishedAt || '') : 'Default Baseline',
  };
  return jsonResponse(200, { ok: true, published, otaSync }, ctx.rateHeaders);
}

async function marketplaceListings(ctx: RouteContext): Promise<Response> {
  const q = ctx.url.searchParams;
  const text = (name: string) => { const v = q.get(name); return v && v.trim() ? v.trim() : undefined; };
  const amount = (name: string) => { const raw = q.get(name); const n = Number(raw); return raw && raw.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined; };
  const categoryId = text('categoryId'); const subcategory = text('subcategory'); const search = text('q') ?? text('query');
  const minPrice = amount('minPrice'); const maxPrice = amount('maxPrice');
  const requestedLimit = Number(q.get('limit'));
  const limit = Number.isInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 500 ? requestedLimit : 500;
  const rawCursor = text('cursor');
  let cursor: { updatedAt: string; id: string } | null = null;
  if (rawCursor) {
    try {
      const parsed = base64UrlDecode(rawCursor) as { u?: unknown; i?: unknown };
      if (typeof parsed?.u !== 'string' || Number.isNaN(Date.parse(parsed.u)) || typeof parsed?.i !== 'string' || !parsed.i || parsed.i.length > 180) throw new Error('bad');
      cursor = { updatedAt: parsed.u, id: parsed.i };
    } catch {
      return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_CURSOR' }, ctx.rateHeaders);
    }
  }
  const clauses = [`l.status = 'active'`]; const values: unknown[] = [];
  if (categoryId) { values.push(categoryId); clauses.push(`l.category_id = $${values.length}`); }
  if (subcategory) { values.push(subcategory); clauses.push(`l.subcategory = $${values.length}`); }
  if (search) { values.push(`%${search}%`); clauses.push(`(l.title ilike $${values.length} or l.subcategory ilike $${values.length})`); }
  if (minPrice !== undefined) { values.push(minPrice); clauses.push(`l.price >= $${values.length}`); }
  if (maxPrice !== undefined) { values.push(maxPrice); clauses.push(`l.price <= $${values.length}`); }
  if (cursor) {
    values.push(cursor.updatedAt); clauses.push(`l.updated_at <= $${values.length}::timestamptz`);
    values.push(cursor.id); clauses.push(`(l.updated_at < $${values.length - 1}::timestamptz or (l.updated_at = $${values.length - 1}::timestamptz and l.id > $${values.length}))`);
  }
  values.push(limit); const limitParam = values.length;
  const rows = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select l.*, l.payload #>> '{provider,name}' as provider_name from public.listings l where ${clauses.join(' and ')} order by l.updated_at desc, l.id asc limit $${limitParam}`,
      values,
    );
    const media = await attachPublicMedia(client, rows);
    return rows.map((row) => publicListingRow(row, media.get(String(row.id)) || []));
  });
  const last = rows[rows.length - 1];
  const nextCursor = rows.length === limit && last ? base64UrlEncode({ u: last.updatedAt, i: last.id }) : null;
  return jsonResponse(200, { ok: true, listings: rows, count: rows.length, nextCursor, source: 'postgresql', generatedAt: new Date(nowMs(ctx.deps)).toISOString() }, { ...ctx.rateHeaders, ...PUBLIC_CACHE });
}

async function marketplaceListingDetail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const id = params.id;
  const listing = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select l.*, l.payload #>> '{provider,name}' as provider_name from public.listings l where l.id = $1 and l.status = 'active' limit 1`, [id],
    );
    if (!rows[0]) return null;
    const media = await attachPublicMedia(client, rows);
    return publicListingRow(rows[0], media.get(String(rows[0].id)) || []);
  });
  if (!listing) return jsonResponse(404, { ok: false, error: 'LISTING_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, listing, source: 'postgresql' }, { ...ctx.rateHeaders, ...PUBLIC_CACHE });
}

async function marketplaceCategories(ctx: RouteContext): Promise<Response> {
  const categories = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select category_id as id, count(*)::integer as count, coalesce(array_agg(distinct subcategory order by subcategory), '{}') as subcategories
         from public.listings where status = 'active' group by category_id order by category_id`,
    );
    return rows.map((row) => ({ id: row.id, label: row.id, count: Number(row.count), subcategories: row.subcategories || [] }));
  });
  return jsonResponse(200, { ok: true, categories, count: categories.length, source: 'postgresql' }, { ...ctx.rateHeaders, ...PUBLIC_CACHE });
}

async function notificationsList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    const role = String(profile.role);
    const { rows } = await client.query<any>(
      `select id, recipient_user_id, target_role, title, message, notif_type, read_by, is_read, link_id, created_at
         from public.notifications
        where (recipient_user_id = auth.uid() or public.is_admin() or $1::boolean
               or target_role = 'all_users' or target_role = $2 or target_role = $3)
        order by created_at desc limit 100`,
      [role === 'admin', role, `${role}s`],
    );
    return rows.map((row) => ({
      id: String(row.id), title: String(row.title || ''), message: String(row.message || ''),
      type: String(row.notif_type || 'booking'), createdAt: iso(row.created_at),
      read: row.is_read === true || (Array.isArray(row.read_by) && row.read_by.includes(ctx.auth!.id)),
      readBy: Array.isArray(row.read_by) ? row.read_by : [], linkId: row.link_id ?? null,
      targetRole: row.target_role, recipientUserId: row.recipient_user_id ?? null,
    }));
  });
  return jsonResponse(200, { ok: true, notifications: result, campaigns: [] }, ctx.rateHeaders);
}

async function notificationsRead(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const id = String(body.notificationId || body.id || '').trim();
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    if (!id || id.length > 160) return;
    await client.query(
      `update public.notifications
          set is_read = true,
              read_by = case when read_by ? $2 then read_by else read_by || to_jsonb($2::text) end
        where id = $1 and (recipient_user_id = auth.uid() or recipient_user_id is null or public.is_admin())`,
      [id, ctx.auth!.id],
    );
  });
  return jsonResponse(200, { ok: true, id }, ctx.rateHeaders);
}

async function notificationsClear(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    if (profile.role === 'admin') {
      await client.query(`delete from public.notifications where recipient_user_id = auth.uid() or public.is_admin()`);
    } else {
      await client.query(`delete from public.notifications where recipient_user_id = auth.uid()`);
    }
  });
  return jsonResponse(200, { ok: true, notifications: [] }, ctx.rateHeaders);
}

async function servicePaymentConfig(ctx: RouteContext): Promise<Response> {
  return servicePaymentConfigResponse(ctx);
}

function servicePaymentConfigResponse(ctx: RouteContext): Response {
  const vpa = String(ctx.env.BOS_SERVICES_UPI_VPA || '').trim();
  const payeeName = String(ctx.env.BOS_SERVICES_UPI_NAME || 'BookOurSpace Services').trim();
  const valid = /^[a-z0-9._-]{2,64}@[a-z]{2,32}$/i.test(vpa);
  return jsonResponse(200, { ok: true, payAfterService: true, upi: { enabled: valid, vpa: valid ? vpa : null, payeeName }, razorpay: { configured: false } }, ctx.rateHeaders);
}

async function serviceListingProfile(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const profile = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(`select public.service_listing_profile($1) as payload`, [params.id]);
    return normalizeJson<any>(rows[0]?.payload) || null;
  });
  if (!profile) return jsonResponse(404, { ok: false, error: 'SERVICE_LISTING_NOT_AVAILABLE' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, profile }, ctx.rateHeaders);
}

async function serviceListingAvailability(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const from = String(ctx.url.searchParams.get('from') || '');
  const to = String(ctx.url.searchParams.get('to') || from);
  if (!DATE.test(from) || !DATE.test(to) || to < from) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  const slots = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select slot_date, to_char(slot_start, 'HH24:MI') as slot_start, to_char(slot_end, 'HH24:MI') as slot_end,
              slot_label, slot_key, is_booked
         from public.service_listing_slots($1, $2::date, $3::date)`, [params.id, from, to],
    );
    return rows.map((row) => ({ date: String(row.slot_date).slice(0, 10), start: row.slot_start, end: row.slot_end, label: row.slot_label, slotKey: row.slot_key, isBooked: Boolean(row.is_booked) }));
  });
  return jsonResponse(200, { ok: true, listingId: params.id, from, to, slots, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceListingReviews(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const reviews = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, booking_id, listing_id, rating, comment, created_at
         from public.service_reviews where listing_id = $1 and is_published = true order by created_at desc limit 100`, [params.id],
    );
    return rows.map((row) => ({ id: String(row.id), bookingId: String(row.booking_id), listingId: String(row.listing_id), rating: Number(row.rating), comment: row.comment ?? null, createdAt: iso(row.created_at) }));
  });
  return jsonResponse(200, { ok: true, reviews }, ctx.rateHeaders);
}

async function atomicBooking(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'CUSTOMER_SESSION_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  const listingId = String(body.listingId || '').trim();
  const scheduledDate = String(body.scheduledDate || '').trim();
  const timeSlot = String(body.timeSlot || '').trim();
  if (!idempotencyKey || idempotencyKey.length > 128) return jsonResponse(400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' }, ctx.rateHeaders);
  if (!listingId || listingId.length > 160 || !DATE.test(scheduledDate) || !timeSlot || timeSlot.length > 80) {
    return jsonResponse(400, { ok: false, error: 'MISSING_REQUIRED_FIELDS' }, ctx.rateHeaders);
  }
  const seats = Array.isArray(body.seats) ? body.seats.map(String) : [];
  if (seats.length > 0 || /movie|cinema/i.test(String(body.module || body.moduleKey || body.entityType || body.categoryId || ''))) {
    return jsonResponse(410, { ok: false, error: 'MOVIES_V1_DISPLAY_ONLY' }, ctx.rateHeaders);
  }
  if (body.paymentMode !== undefined && String(body.paymentMode) !== 'pay_later') {
    return jsonResponse(402, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED', message: 'Trusted online payment verification is not implemented for this route; choose pay_later where offered.' }, ctx.rateHeaders);
  }
  const notes = String(body.notes || '').slice(0, 1000);
  const address = String(body.customerAddress || '').trim();
  if (address.length > 250) return jsonResponse(400, { ok: false, error: 'INVALID_ADDRESS' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, ['customer']);
    const listingResult = await client.query<any>(
      `select id, title, price, owner_id, payload, category_id, entity_type from public.listings where id = $1 and status = 'active' limit 1`, [listingId],
    );
    const listing = listingResult.rows[0];
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND');
    if (/movie|cinema/i.test(`${listing.category_id || ''} ${listing.entity_type || ''}`)) throw new HttpError(410, 'MOVIES_V1_DISPLAY_ONLY');
    const customerName = String(body.customerName || profile.full_name || profile.email || 'Guest Customer').trim().slice(0, 120);
    const customerPhone = String(body.customerPhone || profile.phone || '').trim().slice(0, 20);
    const listingTitle = String(listing.title || 'BookOurSpace Listing');
    const providerId = String(listing.payload?.provider?.id || listing.owner_id || 'prov-1');
    const totalAmount = Number(listing.price ?? 0);
    await client.setRole('service_role', ctx.auth!.id);
    await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`${listingId}::${scheduledDate}::${timeSlot}`]);
    const duplicate = await client.query<any>(
      `select id from public.bookings where status = 'confirmed' and listing_id = $1 and scheduled_date = $2 and scheduled_time = $3 limit 1`,
      [listingId, scheduledDate, timeSlot],
    );
    if (duplicate.rows[0]) return { conflict: String(duplicate.rows[0].id) };
    const bookingId = `bk-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const rpc = await client.query<any>(
      `select public.create_booking_atomic($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::numeric,$12,$13,$14,$15,$16::text[],$17,$18,$19) as result`,
      [bookingId, idempotencyKey, listingId, listingTitle, providerId, customerName, customerPhone, address, scheduledDate, timeSlot, totalAmount, 'pay_later', null, null, null, null, null, null, notes],
    );
    return normalizeJson<any>(rpc.rows[0]?.result) || { ok: false };
  });
  if ('conflict' in result) return jsonResponse(409, { ok: false, error: 'SLOT_ALREADY_BOOKED', conflictingBookingId: result.conflict }, ctx.rateHeaders);
  if (result?.ok === false) return jsonResponse(409, { ok: false, error: String(result.error || 'BOOKING_CONFLICT'), conflictingSeats: result.conflictingSeats || [] }, ctx.rateHeaders);
  return jsonResponse(result.idempotentReplay ? 200 : 201, {
    ok: true, bookingId: String(result.bookingId || ''), replayed: Boolean(result.idempotentReplay),
    status: String(result.status || 'confirmed'), paymentStatus: String(result.paymentStatus || 'pay_later'),
    booking: { id: String(result.bookingId || ''), listingId, scheduledDate, timeSlot, status: 'confirmed', paymentStatus: 'pay_later' },
  }, ctx.rateHeaders);
}

function validateStayGuestPayload(nameInput: unknown, emailInput: unknown, phoneInput: unknown): { ok: true; name: string; email: string; phone: string } | { ok: false } {
  const name = String(nameInput ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const email = String(emailInput ?? '').trim().toLowerCase();
  const digits = String(phoneInput ?? '').replace(/\D/g, '');
  const national = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  const phone = national.length === 10 ? `+91${national}` : '';
  const nameOk = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{1,59}$/u.test(name);
  const emailOk = email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const phoneOk = phone !== '' && /^[6-9]\d{9}$/.test(phone.slice(3));
  return nameOk && emailOk && phoneOk ? { ok: true, name, email, phone } : { ok: false };
}

async function stayCheckout(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = String(body.listingId || '').trim();
  const roomTypeId = String(body.roomTypeId || '');
  const checkIn = String(body.checkIn || '');
  const checkOut = String(body.checkOut || '');
  const units = Math.min(5, Math.max(1, Number(body.units) || 1));
  const requestedMode = String(body.paymentMode || 'upi');
  const mode = requestedMode === 'pay_after_service' ? 'pay_after_service' : requestedMode === 'razorpay' ? 'razorpay' : 'upi';
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  if (!listingId) return jsonResponse(400, { ok: false, error: 'MISSING_LISTING' }, ctx.rateHeaders);
  if (!UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE' }, ctx.rateHeaders);
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) return jsonResponse(400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' }, ctx.rateHeaders);
  const guest = validateStayGuestPayload(body.guestName, body.guestEmail, body.guestPhone);
  if (!guest.ok) return jsonResponse(400, { ok: false, error: 'INVALID_GUEST_DETAILS' }, ctx.rateHeaders);
  const requestedGuests = Number(body.guests ?? 1);
  if (!Number.isInteger(requestedGuests) || requestedGuests < 1 || requestedGuests > 20) return jsonResponse(400, { ok: false, error: 'INVALID_GUEST_COUNT' }, ctx.rateHeaders);
  const guestAddress = String(body.guestAddress || '').trim();
  if (guestAddress.length > 250) return jsonResponse(400, { ok: false, error: 'INVALID_GUEST_ADDRESS' }, ctx.rateHeaders);
  const rzpReady = pgRazorpayReady(ctx.env);
  const upiQrEnabled = stayUpiQrEnabled(ctx.env);
  if (mode === 'razorpay' && !rzpReady) return jsonResponse(503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (mode === 'upi' && !upiQrEnabled && !rzpReady) return jsonResponse(503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, ['customer', 'provider', 'admin']);
    const accountEmail = String(profile.email || ctx.auth!.email || '').trim().toLowerCase();
    if (!accountEmail || guest.email !== accountEmail) throw new HttpError(403, 'GUEST_EMAIL_MISMATCH');
    const gateRes = await client.query<any>(
      `select l.status, l.payload, p.is_active, l.is_verified, l.verified_by, coalesce(owner.verified, false) as owner_verified
         from public.listings l join public.stay_properties p on p.listing_id = l.id
         left join public.public_provider_profile_projection owner on owner.id = p.owner_user_id
        where l.id = $1 limit 1`, [listingId],
    );
    const gate = gateRes.rows[0];
    if (!gate) throw new HttpError(404, 'LISTING_NOT_FOUND');
    const payload = gate.payload && typeof gate.payload === 'object' ? gate.payload : {};
    const isDemo = payload.demo === true || payload.demo === 'true';
    if (isDemo && !allowDemo) throw new HttpError(409, 'STAY_DEMO_NOT_BOOKABLE');
    if (String(gate.status || '') !== 'active' || gate.is_verified !== true || !gate.verified_by || gate.is_active !== true || gate.owner_verified !== true || String(payload.stayLifecycle || '') !== 'approved') {
      throw new HttpError(409, 'STAY_NOT_APPROVED');
    }
    const quoteRes = await client.query<any>(
      `select q.total_paise from public.stay_room_types rt join public.stay_properties p on p.id = rt.property_id
        cross join lateral public.stay_price_quote(rt.id, $2::date, $3::date, $4::int) q
        join public.listings l on l.id = p.listing_id
        join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where rt.id = $1 and p.listing_id = $5 and rt.is_active and p.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null and l.payload->>'stayLifecycle' = 'approved'
          and (coalesce(l.payload->>'demo','false') <> 'true' or $6::boolean)`,
      [roomTypeId, checkIn, checkOut, units, listingId, allowDemo],
    );
    const amountPaise = Number(quoteRes.rows[0]?.total_paise);
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new HttpError(404, 'ROOM_TYPE_NOT_FOUND');
    let providerOrderId: string | null = null;
    let upiUriOverride: string | null = null;
    let qrImageUrl: string | null = null;
    let effectiveMode: 'pay_after_service' | 'upi' | 'razorpay' = mode;
    await client.setRole('service_role', ctx.auth!.id);
    if (mode !== 'pay_after_service') {
      if (mode === 'upi' && upiQrEnabled) {
        try {
          const qr = await createStayUpiQr(
            ctx, amountPaise, `BookOurSpace stay ${listingId.slice(0, 18)}`,
            merchantVpa(ctx.env), String(ctx.env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim(), idempotencyKey,
          );
          providerOrderId = qr.qrId; upiUriOverride = qr.upiUri; qrImageUrl = qr.imageUrl; effectiveMode = 'upi';
        } catch (error) {
          if (!rzpReady) throw error;
          providerOrderId = await createRazorpayOrder(ctx, amountPaise, `stay_${idempotencyKey}`.slice(0, 40));
          effectiveMode = 'razorpay';
        }
      } else {
        providerOrderId = await createRazorpayOrder(ctx, amountPaise, `stay_${idempotencyKey}`.slice(0, 40));
        effectiveMode = 'razorpay';
      }
    }
    const rpc = await client.query<any>(
      `select public.create_stay_checkout($1,$2,$3::date,$4::date,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13) as payload`,
      [listingId, roomTypeId, checkIn, checkOut, units, effectiveMode, idempotencyKey, merchantVpa(ctx.env), String(ctx.env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim(), JSON.stringify({ name: guest.name, phone: guest.phone }), providerOrderId, upiUriOverride, qrImageUrl],
    );
    const payloadOut = normalizeJson<any>(rpc.rows[0]?.payload) || {};
    if (payloadOut.ok !== false && payloadOut.bookingId) {
      await client.setRole('authenticated', ctx.auth!.id);
      await client.query(`select public.attach_stay_booking_guest_details($1,$2,$3,$4)`, [String(payloadOut.bookingId), guest.email, requestedGuests, guestAddress || null]);
    }
    return payloadOut;
  });
  return jsonResponse(result.replayed ? 200 : 201, { ...result, source: 'postgres' }, ctx.rateHeaders);
}

async function stayRazorpayWebhook(ctx: RouteContext): Promise<Response> {
  const configuredSecret = String(ctx.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const sandboxSecret = String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '').trim();
  const webhookSigningSecret = configuredSecret.length >= 16 ? configuredSecret : sandboxEnabled(ctx.env) ? sandboxSecret : '';
  if (!webhookSigningSecret) return jsonResponse(503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (!ctx.raw || !ctx.raw.bytes.length) return jsonResponse(400, { ok: false, error: 'RAW_WEBHOOK_BODY_REQUIRED' }, ctx.rateHeaders);
  const expected = await hmacHex(webhookSigningSecret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-razorpay-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_WEBHOOK_SIGNATURE' }, ctx.rateHeaders);
  }
  const body = jsonBody<any>(ctx.raw.text);
  const event = String(body.event || '').trim();
  const payment = body.payload?.payment?.entity || {};
  const refund = body.payload?.refund?.entity || {};
  const qr = body.payload?.qr_code?.entity || {};
  let eventType = ''; let paymentId = ''; let orderId = ''; let amountPaise = 0; let eventReference = '';
  if (event === 'payment.captured' || event === 'qr_code.credited') {
    eventType = 'payment.captured'; paymentId = String(payment.id || '').trim(); orderId = String(payment.order_id || qr.id || '').trim();
    amountPaise = Number(payment.amount); eventReference = paymentId || String(qr.id || '').trim();
  } else if (event === 'payment.failed') {
    eventType = 'payment.failed'; paymentId = String(payment.id || '').trim(); orderId = String(payment.order_id || qr.id || '').trim();
    amountPaise = Number(payment.amount); eventReference = paymentId;
  } else if (event === 'refund.processed') {
    eventType = 'refund.succeeded'; paymentId = String(refund.payment_id || payment.id || '').trim(); orderId = String(payment.order_id || '').trim();
    amountPaise = Number(refund.amount || payment.amount); eventReference = String(refund.id || '').trim() || `${paymentId}:${String(refund.amount ?? '')}`;
  } else {
    return jsonResponse(202, { ok: true, ignored: true, event }, ctx.rateHeaders);
  }
  if (!eventType || !paymentId || !Number.isInteger(amountPaise) || amountPaise <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const eventId = `razorpay:stay:${event}:${eventReference || paymentId}`;
  const settled = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
      [eventId, eventType, 'razorpay', null, orderId || null, paymentId, amountPaise, expected],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ok: true, ...settled, verified: eventType === 'payment.captured' && settled?.status === 'verified' }, ctx.rateHeaders);
}


async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function requireAdminProfile(client: SqlClient, superRequired = false): Promise<any> {
  const profile = await loadProfile(client, ['admin']);
  if (superRequired) {
    const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
    if (rows[0]?.ok !== true) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED');
  }
  return profile;
}

async function stayCancel(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const bookingId = params.bookingId;
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>('select public.stay_cancel_booking($1, $2) as result', [bookingId, ctx.auth!.id]);
    return normalizeJson<any>(rows[0]?.result) || { ok: false, error: 'BOOKING_NOT_FOUND' };
  });
  if (result.ok !== true) {
    if (result.error === 'BOOKING_NOT_FOUND') return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
    return jsonResponse(403, { ok: false, error: 'FORBIDDEN' }, ctx.rateHeaders);
  }
  return jsonResponse(200, {
    ok: true, released: result.released === true, refundPaise: Number(result.refundPaise || 0),
    refundPolicy: String(result.refundPolicy || ''), note: 'Refund quote only. Settlement must be confirmed by the payment provider.',
  }, ctx.rateHeaders);
}

async function stayRazorpayVerify(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!razorpayConfigured(ctx.env) || !pgRazorpayReady(ctx.env)) return jsonResponse(503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const intentId = String(body.intentId || '').trim();
  const orderId = String(body.razorpayOrderId || '').trim();
  const paymentId = String(body.razorpayPaymentId || '').trim();
  const signature = String(body.razorpaySignature || '').trim();
  if (!intentId || !orderId || !paymentId || !signature) return jsonResponse(400, { ok: false, error: 'INVALID_CHECKOUT_PAYLOAD' }, ctx.rateHeaders);
  const keySecret = String(ctx.env.RAZORPAY_KEY_SECRET || '').trim();
  const expected = await hmacHex(keySecret, `${orderId}|${paymentId}`);
  if (!timingSafeEqualHex(signature, expected)) return jsonResponse(401, { ok: false, error: 'INVALID_CHECKOUT_SIGNATURE' }, ctx.rateHeaders);
  const owned = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(
      `select pi.id, pi.amount_paise, pi.provider_order_id, pi.status from public.payment_intents pi where pi.id = $1 and pi.user_id = auth.uid()`, [intentId],
    );
    return rows[0] || null;
  });
  if (!owned) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  if (String(owned.provider_order_id || '') !== orderId) return jsonResponse(409, { ok: false, error: 'RAZORPAY_ORDER_MISMATCH' }, ctx.rateHeaders);
  let capturedAmount = Number(owned.amount_paise);
  if (sandboxEnabled(ctx.env) && (orderId.startsWith('order_sandbox_') || paymentId.startsWith('pay_sandbox_'))) {
    if (!(capturedAmount > 0)) return jsonResponse(409, { ok: false, error: 'PAYMENT_AMOUNT_MISMATCH' }, ctx.rateHeaders);
  } else {
    const authorization = btoa(`${String(ctx.env.RAZORPAY_KEY_ID || '').trim()}:${keySecret}`);
    let payment: { status?: string; amount?: number; order_id?: string };
    try {
      const response = await ctx.deps.fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Basic ${authorization}` },
      });
      if (!response.ok) return jsonResponse(502, { ok: false, error: 'RAZORPAY_PAYMENT_LOOKUP_FAILED' }, ctx.rateHeaders);
      payment = await response.json().catch(() => ({}));
    } catch {
      return jsonResponse(502, { ok: false, error: 'RAZORPAY_UNREACHABLE' }, ctx.rateHeaders);
    }
    if (String(payment.status || '') !== 'captured') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_CAPTURED' }, ctx.rateHeaders);
    if (payment.order_id && String(payment.order_id) !== orderId) return jsonResponse(409, { ok: false, error: 'RAZORPAY_ORDER_MISMATCH' }, ctx.rateHeaders);
    if (Number(payment.amount) !== Number(owned.amount_paise)) return jsonResponse(400, { ok: false, error: 'PAYMENT_AMOUNT_MISMATCH' }, ctx.rateHeaders);
    capturedAmount = Number(payment.amount);
  }
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
      [`razorpay:stay:checkout:${paymentId}`, 'payment.captured', 'razorpay', intentId, orderId, paymentId, capturedAmount, signature],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ok: true, verified: result.status === 'verified', ...result }, ctx.rateHeaders);
}

async function serviceSandboxWebhook(ctx: RouteContext): Promise<Response> {
  const sandboxSecret = String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '');
  if (!sandboxEnabled(ctx.env) || sandboxSecret.length < 16) return jsonResponse(503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (!ctx.raw || !ctx.raw.text.trim()) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw.text);
  const eventId = String(body.eventId || '').trim();
  const intentId = String(body.intentId || '').trim();
  const eventType = String(body.eventType || '').trim();
  const providerPaymentId = String(body.providerPaymentId || '').trim();
  const amountPaise = Number(body.amountPaise);
  if (!eventId || !intentId || !providerPaymentId || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  if (!['payment.captured', 'payment.failed', 'refund.succeeded'].includes(eventType)) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT_TYPE' }, ctx.rateHeaders);
  const expected = await hmacHex(sandboxSecret, `${eventId}|${intentId}|${eventType}|${amountPaise}|${providerPaymentId}`);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-bos-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_PROVIDER_SIGNATURE' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    if (eventType === 'payment.failed') {
      await client.query(`update public.service_payment_intents set status = 'failed', updated_at = now() where id = $1 and status in ('created','pending')`, [intentId]);
      return { status: 'failed', settled: false };
    }
    if (eventType === 'refund.succeeded') {
      const { rows } = await client.query<any>('select public.refund_service_payment($1, $2, $3, $4, $5) as payload', [eventId, intentId, amountPaise, providerPaymentId, expected]);
      return { ...(normalizeJson<any>(rows[0]?.payload) || {}), refunded: true };
    }
    const { rows } = await client.query<any>('select public.settle_service_payment($1, $2, $3, $4, $5) as payload', [eventId, intentId, providerPaymentId, amountPaise, expected]);
    return { ...(normalizeJson<any>(rows[0]?.payload) || {}), verified: true };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function venueSandboxWebhook(ctx: RouteContext): Promise<Response> {
  const secret = String(ctx.env.BOS_VENUE_PAYMENT_SANDBOX_SECRET || '');
  const enabled = ctx.env.BOS_EDGE_RUNTIME_ENV === 'test' && ctx.env.BOS_VENUE_PAYMENT_SANDBOX === '1' && secret.length >= 16;
  if (!enabled || !ctx.raw) return jsonResponse(404, { ok: false, error: 'NOT_FOUND' }, ctx.rateHeaders);
  const expected = await hmacHex(secret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-bos-sandbox-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_PAYMENT_SIGNATURE' }, ctx.rateHeaders);
  }
  const e = jsonBody<any>(ctx.raw.text);
  const eventId = String(e.eventId || '').trim();
  const intentId = String(e.intentId || '').trim();
  const bookingId = String(e.bookingId || '').trim();
  const eventType = String(e.eventType || '').trim();
  const providerReference = String(e.providerReference || '').trim();
  const amountPaise = Number(e.amountPaise);
  if (!eventId || !UUID.test(intentId) || !UUID.test(bookingId) || !eventType || !providerReference || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  const payloadHash = await sha256Hex(ctx.raw.text);
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.venue_settle_verified_payment($1,$2::uuid,$3::uuid,$4,$5,$6,$7) as result`,
      [eventId, intentId, bookingId, eventType, providerReference, amountPaise, payloadHash],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'verified_sandbox_webhook' }, ctx.rateHeaders);
}

async function venuePaymentIntent(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'CUSTOMER_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const sandboxOnline = ctx.env.BOS_EDGE_RUNTIME_ENV === 'test' && ctx.env.BOS_VENUE_PAYMENT_SANDBOX === '1' && String(ctx.env.BOS_VENUE_PAYMENT_SANDBOX_SECRET || '').length >= 16;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const provider = String(body.provider || '');
  if (!sandboxOnline || !['sandbox', 'razorpay', 'upi_webhook'].includes(provider)) {
    return jsonResponse(503, { ok: false, error: 'VERIFIED_ONLINE_PAYMENT_UNAVAILABLE' }, ctx.rateHeaders);
  }
  const bookingId = params.id;
  if (!UUID.test(bookingId)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const intent = await ctx.deps.withTransaction({ role: 'service_role', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const bookingRes = await client.query<any>(
      `select * from public.venue_bookings where id = $1 and customer_user_id = auth.uid() for update`, [bookingId],
    );
    const booking = bookingRes.rows[0];
    if (!booking || booking.status !== 'pending_payment' || new Date(booking.hold_expires_at).getTime() <= nowMs(ctx.deps)) throw new HttpError(409, 'VENUE_BOOKING_HOLD_EXPIRED');
    const paymentMode = String(booking.payment_mode || '');
    const expectedProvider = paymentMode === 'razorpay' ? 'razorpay' : paymentMode === 'upi' ? 'upi_webhook' : null;
    if (!expectedProvider || !['sandbox', expectedProvider].includes(provider)) throw new HttpError(409, 'VENUE_PAYMENT_PROVIDER_MISMATCH');
    const existing = await client.query<any>('select * from public.venue_payment_intents where booking_id = $1 and provider = $2', [bookingId, provider]);
    if (existing.rows[0]) return existing.rows[0];
    const inserted = await client.query<any>(
      `insert into public.venue_payment_intents(booking_id,customer_user_id,provider,provider_order_id,amount_paise,status,expires_at)
       values($1,$2,$3,$4,$5,'created',$6) returning *`,
      [bookingId, ctx.auth!.id, provider, null, booking.total_paise, booking.hold_expires_at],
    );
    return inserted.rows[0];
  });
  return jsonResponse(201, { ok: true, intent: { id: intent.id, amountPaise: Number(intent.amount_paise), provider, expiresAt: intent.expires_at }, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgBookings(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const limit = Math.min(Math.max(Number(ctx.url.searchParams.get('limit')) || 100, 1), 500);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>('select public.pg_admin_booking_overview($1) as result', [limit]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgAudit(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookingId = ctx.url.searchParams.get('bookingId') || undefined;
  const limit = Math.min(Math.max(Number(ctx.url.searchParams.get('limit')) || 100, 1), 200);
  const rows = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const result = bookingId
      ? await client.query<any>(
        `select a.id, a."booking_id" as "bookingId", a.action, a.reason, a.detail, a."actor_role" as "actorRole", a."created_at" as "createdAt"
           from public.pg_admin_audit a where a."booking_id" = $1 order by a.id desc limit $2`, [bookingId, limit])
      : await client.query<any>(
        `select a.id, a."booking_id" as "bookingId", a.action, a.reason, a.detail, a."actor_role" as "actorRole", a."created_at" as "createdAt"
           from public.pg_admin_audit a order by a.id desc limit $1`, [limit]);
    return result.rows;
  });
  return jsonResponse(200, { ok: true, events: rows, source: 'postgres' }, ctx.rateHeaders);
}

async function pgAuditTrail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const events = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select e.event, e.detail, e.created_at from public.stay_audit_events e where e.detail->>'bookingId' = $1 order by e.created_at desc limit 100`,
      [params.id],
    );
    return rows.map((row) => ({ event: row.event, detail: row.detail || {}, createdAt: iso(row.created_at) }));
  });
  return jsonResponse(200, { ok: true, events, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgAdjust(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '').trim().toLowerCase();
  const reason = String(body.reason || '').trim();
  if (!['cancel', 'check_in', 'check_out'].includes(action)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ACTION' }, ctx.rateHeaders);
  if (!reason || reason.length > 500) return jsonResponse(400, { ok: false, error: 'ADJUSTMENT_REASON_REQUIRED' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>('select public.pg_admin_adjust_booking($1,$2,$3) as result', [params.id, action, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgWaiveFee(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim(); const amount = Number(body.amountPaise);
  if (reason.length < 10 || reason.length > 500) return jsonResponse(400, { ok: false, error: 'ADJUSTMENT_REASON_REQUIRED' }, ctx.rateHeaders);
  if (!Number.isInteger(amount) || amount <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_WAIVER_AMOUNT' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client, true);
    const { rows } = await client.query<any>('select public.pg_admin_waive_fee($1,$2,$3) as result', [params.id, amount, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgApproveRefund(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim(); const amount = Number(body.amountPaise);
  if (reason.length < 10 || reason.length > 500) return jsonResponse(400, { ok: false, error: 'ADJUSTMENT_REASON_REQUIRED' }, ctx.rateHeaders);
  if (!Number.isInteger(amount) || amount <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_REFUND_AMOUNT' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client, true);
    const { rows } = await client.query<any>('select public.pg_admin_approve_refund($1,$2,$3) as result', [params.id, amount, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}


async function adminUsersList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const users = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      `select id, email, full_name, phone, role, account_status, verified, city
         from public.profiles order by created_at desc nulls last limit 500`,
    );
    return rows.map((row) => ({
      id: String(row.id), supabaseUserId: String(row.id), name: row.full_name || row.email || 'Google user',
      email: row.email || '', phone: row.phone || '', role: row.role,
      status: row.account_status || 'active', accountStatus: row.account_status || 'active',
      verified: row.verified === true, city: row.city || '', authProvider: 'google',
    }));
  });
  return jsonResponse(200, { ok: true, users, source: 'supabase' }, ctx.rateHeaders);
}

async function applyUserAccess(ctx: RouteContext, userId: string, action: string, reason: string): Promise<Response> {
  if (!UUID.test(userId)) return jsonResponse(400, { ok: false, error: 'INVALID_USER_ID' }, ctx.rateHeaders);
  if (reason.length < 5 || reason.length > 500) return jsonResponse(400, { ok: false, error: 'AUDIT_REASON_REQUIRED' }, ctx.rateHeaders);
  const row = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      'select * from public.manage_user_access($1::uuid, $2, $3) limit 1', [userId, action, reason],
    );
    return rows[0] || null;
  });
  if (!row) throw new HttpError(404, 'USER_NOT_FOUND');
  return jsonResponse(200, {
    ok: true,
    user: { id: row.id, email: row.email, role: row.role, accountStatus: row.account_status, verified: row.verified },
    source: 'supabase',
  }, ctx.rateHeaders);
}

async function adminUserRole(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const nextRole = String(body.role || '').trim().toLowerCase();
  const action = ({ customer: 'demote', provider: 'set_provider', admin: 'promote' } as Record<string, string>)[nextRole];
  if (!action) return jsonResponse(400, { ok: false, error: 'INVALID_ROLE' }, ctx.rateHeaders);
  return applyUserAccess(ctx, params.id, action, String(body.reason || '').trim());
}

async function adminUserStatus(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const nextStatus = String(body.status || body.accountStatus || '').trim();
  const action = ({ active: 'activate', suspended: 'suspend', blocked: 'block', pending_verification: 'require_verification' } as Record<string, string>)[nextStatus];
  if (!action) return jsonResponse(400, { ok: false, error: 'INVALID_ACCOUNT_STATUS' }, ctx.rateHeaders);
  return applyUserAccess(ctx, params.id, action, String(body.reason || '').trim());
}

async function adminUserVerify(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  return applyUserAccess(ctx, params.id, body.verified === true ? 'verify' : 'unverify', String(body.reason || '').trim());
}

async function venueAction(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '');
  const reason = String(body.reason || '');
  if (!['accept', 'reject', 'cancel', 'complete', 'admin_override'].includes(action)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_BOOKING_ACTION' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    if (action === 'admin_override' && (profile.role !== 'admin' || reason.trim().length < 5)) throw new HttpError(403, 'AUDITED_ADMIN_REASON_REQUIRED');
    const { rows } = await client.query<any>('select public.venue_booking_action($1::uuid,$2,$3) as booking', [params.id, action, reason]);
    return normalizeJson<any>(rows[0]?.booking) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function venueReschedule(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const startsAt = String(body.startsAt || ''); const endsAt = String(body.endsAt || ''); const slotType = String(body.slotType || '');
  if (!UUID.test(params.id) || !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt)) || Date.parse(endsAt) <= Date.parse(startsAt)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_RESCHEDULE' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      'select public.venue_owner_reschedule_booking($1::uuid,$2::timestamptz,$3::timestamptz,$4) as booking', [params.id, startsAt, endsAt, slotType],
    );
    return normalizeJson<any>(rows[0]?.booking) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function venueDispute(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim();
  if (!UUID.test(params.id) || reason.length < 10 || reason.length > 2000) return jsonResponse(400, { ok: false, error: 'INVALID_DISPUTE_REASON' }, ctx.rateHeaders);
  const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>('select public.venue_open_dispute($1::uuid,$2) as dispute', [params.id, reason]);
    return normalizeJson<any>(rows[0]?.dispute) || {};
  });
  return jsonResponse(201, { ok: true, dispute, source: 'postgres' }, ctx.rateHeaders);
}

async function venueResolveDispute(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const resolution = String(body.resolution || '').trim();
  if (!UUID.test(params.id) || resolution.length < 10 || resolution.length > 2000) return jsonResponse(400, { ok: false, error: 'INVALID_DISPUTE_RESOLUTION' }, ctx.rateHeaders);
  const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>('select public.venue_resolve_dispute($1::uuid,$2) as dispute', [params.id, resolution]);
    return normalizeJson<any>(rows[0]?.dispute) || {};
  });
  return jsonResponse(200, { ok: true, dispute, source: 'postgres' }, ctx.rateHeaders);
}

async function classEnrollmentCancel(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_ENROLLMENT_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim().slice(0, 500);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>('select public.class_cancel_enrollment($1, $2) as result', [params.id, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}


function stayUpiSandboxEnabled(env: GatewayEnv): boolean {
  return sandboxEnabled(env) || (
    env.BOS_UPI_SANDBOX === '1'
    && String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && String(env.BOS_PAYMENT_SANDBOX_SECRET || '').length >= 16
  );
}

function stayUpiQrEnabled(env: GatewayEnv): boolean {
  const merchantVpaValue = merchantVpa(env);
  if (stayUpiSandboxEnabled(env)) return merchantVpaValue.includes('@');
  return pgRazorpayReady(env) && env.BOS_UPI_QR_ENABLED === '1';
}

async function createStayUpiQr(
  ctx: RouteContext,
  amountPaise: number,
  description: string,
  merchantVpaValue: string,
  merchantName: string,
  intentHint: string,
): Promise<{ qrId: string; upiUri: string | null; imageUrl: string | null; sandbox: boolean }> {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new HttpError(400, 'INVALID_ORDER_AMOUNT');
  if (stayUpiSandboxEnabled(ctx.env)) {
    const qrId = `qr_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    const upiUri = merchantVpaValue.includes('@')
      ? `upi://pay?pa=${encodeURIComponent(merchantVpaValue)}&pn=${encodeURIComponent(merchantName || 'BookOurSpace')}&am=${(amountPaise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(description.slice(0, 50))}&tr=${encodeURIComponent(intentHint)}`
      : null;
    return { qrId, upiUri, imageUrl: null, sandbox: true };
  }
  if (!razorpayConfigured(ctx.env)) throw new HttpError(503, 'RAZORPAY_NOT_CONFIGURED');
  const authorization = btoa(`${String(ctx.env.RAZORPAY_KEY_ID || '').trim()}:${String(ctx.env.RAZORPAY_KEY_SECRET || '').trim()}`);
  const closeBy = Math.floor(nowMs(ctx.deps) / 1000) + 30 * 60;
  let response: Response;
  try {
    response = await ctx.deps.fetch('https://api.razorpay.com/v1/payments/qr_codes', {
      method: 'POST',
      headers: { Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'upi_qr', name: (merchantName || 'BookOurSpace').slice(0, 40), usage: 'single_use',
        fixed_amount: true, payment_amount: amountPaise, description: description.slice(0, 80), close_by: closeBy,
        notes: { module: 'stays', hint: intentHint.slice(0, 40) },
      }),
    });
  } catch {
    throw new HttpError(502, 'RAZORPAY_UNREACHABLE');
  }
  if (!response.ok) throw new HttpError(502, 'RAZORPAY_UPI_QR_FAILED');
  const payload = await response.json().catch(() => ({})) as { id?: string; image_url?: string };
  const qrId = String(payload?.id || '').trim();
  if (!qrId) throw new HttpError(502, 'RAZORPAY_UPI_QR_FAILED');
  const imageUrl = String(payload?.image_url || '').trim() || null;
  return { qrId, upiUri: null, imageUrl, sandbox: false };
}

async function stayRefund(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const intentId = params.intentId;
  if (!intentId || intentId.length > 160) return jsonResponse(400, { ok: false, error: 'INVALID_INTENT_ID' }, ctx.rateHeaders);
  // Authority is re-derived from the current profile row before any provider
  // readiness/infrastructure detail is disclosed.
  const prepared = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      `select pi.id, pi.amount_paise, pi.status, pi.provider, pi.provider_payment_id,
              pi.provider_order_id, pi.refund_paise, b.check_in
         from public.payment_intents pi left join public.bookings b on b.id = pi.booking_id
        where pi.id = $1 for update of pi`, [intentId],
    );
    return rows[0] || null;
  });
  if (!prepared) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  const sandbox = sandboxEnabled(ctx.env);
  if (!sandbox && !pgRazorpayReady(ctx.env)) return jsonResponse(503, { ok: false, error: 'REFUND_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (prepared.status === 'refunded' || Number(prepared.refund_paise || 0) > 0) {
    return jsonResponse(409, { ok: false, error: 'REFUND_ALREADY_PROCESSED' }, ctx.rateHeaders);
  }
  if (prepared.status !== 'verified') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_VERIFIED' }, ctx.rateHeaders);
  const checkInIso = String(prepared.check_in || '').slice(0, 10);
  const checkInMs = /^\d{4}-\d{2}-\d{2}$/.test(checkInIso) ? Date.parse(`${checkInIso}T12:00:00+05:30`) : NaN;
  const hours = Number.isFinite(checkInMs) ? (checkInMs - nowMs(ctx.deps)) / 3_600_000 : 0;
  const amount = Number(prepared.amount_paise);
  const refundPaise = hours >= 48 ? amount : hours >= 24 ? Math.round(amount / 2) : 0;
  if (refundPaise <= 0) return jsonResponse(409, { ok: false, error: 'NO_REFUND_DUE' }, ctx.rateHeaders);
  const razorpayIntent = String(prepared.provider || '') === 'razorpay';
  if (razorpayIntent && !sandbox && !prepared.provider_payment_id) return jsonResponse(409, { ok: false, error: 'PAYMENT_REFERENCE_MISSING' }, ctx.rateHeaders);
  if (razorpayIntent && !sandbox) {
    const authorization = btoa(`${String(ctx.env.RAZORPAY_KEY_ID || '').trim()}:${String(ctx.env.RAZORPAY_KEY_SECRET || '').trim()}`);
    let response: Response;
    try {
      response = await ctx.deps.fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(String(prepared.provider_payment_id))}/refund`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json',
          'X-Razorpay-Idempotency-Key': `stay-refund:${intentId}`,
        },
        body: JSON.stringify({ amount: refundPaise }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      return jsonResponse(502, { ok: false, error: 'RAZORPAY_UNREACHABLE' }, ctx.rateHeaders);
    }
    if (!response.ok) return jsonResponse(502, { ok: false, error: 'RAZORPAY_REFUND_FAILED' }, ctx.rateHeaders);
    const payload = await response.json().catch(() => ({})) as any;
    const refundId = String(payload?.id || '').trim();
    if (!refundId) return jsonResponse(502, { ok: false, error: 'RAZORPAY_REFUND_FAILED' }, ctx.rateHeaders);
    if (String(payload?.payment_id || '') !== String(prepared.provider_payment_id)) return jsonResponse(409, { ok: false, error: 'REFUND_PAYMENT_MISMATCH' }, ctx.rateHeaders);
    if (Number(payload?.amount) !== refundPaise) return jsonResponse(409, { ok: false, error: 'REFUND_AMOUNT_MISMATCH' }, ctx.rateHeaders);
    if (String(payload?.currency || '').toUpperCase() !== 'INR') return jsonResponse(409, { ok: false, error: 'REFUND_CURRENCY_MISMATCH' }, ctx.rateHeaders);
    const status = String(payload?.status || '').toLowerCase();
    if (status !== 'processed' && status !== 'pending') return jsonResponse(502, { ok: false, error: 'REFUND_NOT_ACCEPTED' }, ctx.rateHeaders);
    if (status === 'pending') {
      return jsonResponse(202, {
        ok: true, status: 'pending_provider_refund', provider: 'razorpay', providerRefundId: refundId,
        amountPaise: refundPaise, currency: 'INR',
        message: 'Refund accepted by the provider and pending. Nothing was marked refunded; the signed webhook will settle it.',
      }, ctx.rateHeaders);
    }
    const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
      const { rows } = await client.query<any>(
        `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
        [`razorpay:stay:refund.processed:${refundId}`, 'refund.succeeded', 'razorpay', intentId, null, String(prepared.provider_payment_id), refundPaise, refundId],
      );
      return normalizeJson<any>(rows[0]?.payload) || {};
    });
    return jsonResponse(200, { ok: true, ...result, provider: 'razorpay', providerRefundId: refundId }, ctx.rateHeaders);
  }
  const eventId = `sandbox-refund-${crypto.randomUUID()}`;
  const providerRefundId = `rfnd_${crypto.randomUUID().replace(/-/g, '')}`;
  const signature = await hmacHex(String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || ''), `${eventId}|${intentId}|refund.succeeded|${refundPaise}|${providerRefundId}`);
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.refund_stay_payment($1,$2,$3,$4,$5) as payload`, [eventId, intentId, refundPaise, providerRefundId, signature],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ...result, provider: razorpayIntent ? 'razorpay_sandbox' : 'upi_sandbox', note: 'Sandbox refund recorded with a signed provider event. No live money moved.' }, ctx.rateHeaders);
}

async function serviceRefund(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
  if (!sandboxEnabled(ctx.env)) return jsonResponse(503, { ok: false, error: 'REFUND_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  const prepared = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      `select i.id, i.amount, i.status, b.status as booking_status
         from public.service_payment_intents i join public.service_bookings b on b.id = i.booking_id
        where i.booking_id = $1 order by i.created_at desc limit 1`, [params.id],
    );
    return rows[0] || null;
  });
  if (!prepared) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  if (prepared.status !== 'verified') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_VERIFIED' }, ctx.rateHeaders);
  if (prepared.booking_status === 'completed') return jsonResponse(409, { ok: false, error: 'COMPLETED_JOB_REFUND_REQUIRES_PROVIDER' }, ctx.rateHeaders);
  const refundPaise = Math.round(Number(prepared.amount) * 100);
  if (!Number.isInteger(refundPaise) || refundPaise <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_REFUND_AMOUNT' }, ctx.rateHeaders);
  const eventId = `sandbox-svc-refund-${crypto.randomUUID()}`;
  const providerRefundId = `rfnd_${crypto.randomUUID().replace(/-/g, '')}`;
  const signature = await hmacHex(String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || ''), `${eventId}|${prepared.id}|refund.succeeded|${refundPaise}|${providerRefundId}`);
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.refund_service_payment($1,$2,$3,$4,$5) as payload`, [eventId, prepared.id, refundPaise, providerRefundId, signature],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ...result, provider: 'upi_sandbox', note: 'Sandbox refund recorded with a signed provider event. No live money moved.' }, ctx.rateHeaders);
}


async function serviceBookingActions(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '').trim().toLowerCase();
  if (!['accept', 'reject', 'start', 'complete', 'reschedule', 'cancel'].includes(action)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_SERVICE_ACTION' }, ctx.rateHeaders);
  }
  const reason = String(body.reason || '').trim();
  if (reason.length > 500) return jsonResponse(400, { ok: false, error: 'REASON_TOO_LONG' }, ctx.rateHeaders);
  let scheduledDate: string | null = null; let timeSlot: string | null = null;
  if (action === 'reschedule') {
    scheduledDate = String(body.scheduledDate || '').trim();
    timeSlot = String(body.timeSlot || '').trim();
    if (!DATE.test(scheduledDate)) return jsonResponse(400, { ok: false, error: 'INVALID_SERVICE_DATE' }, ctx.rateHeaders);
    if (!timeSlot || timeSlot.length > 60) return jsonResponse(400, { ok: false, error: 'INVALID_TIME_SLOT' }, ctx.rateHeaders);
  } else if (['reject', 'cancel'].includes(action) && reason.length < 3) {
    return jsonResponse(400, { ok: false, error: 'CANCELLATION_REASON_REQUIRED' }, ctx.rateHeaders);
  }
  // Only action/reason/reschedule fields cross the boundary. Actor identity,
  // role, current status, payment state and amounts are derived inside the RPC.
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select public.service_booking_transition_for_actor($1::uuid,$2,$3,$4::date,$5) as result`,
      [params.id, action, reason || null, scheduledDate, timeSlot],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

/** Exposed for tests. */
export const __test = { routeBucket, policyFor, hmacHex, timingSafeEqualHex, timingSafeEqualText, allowedOrigins, errorStatus };
