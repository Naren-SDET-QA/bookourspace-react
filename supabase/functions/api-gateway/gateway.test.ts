import { assert, assertEquals, assertMatch, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  createGateway,
  HttpError,
  IMPLEMENTED_ROUTES,
  __test,
  type AuthUser,
  type GatewayDeps,
  type GatewayEnv,
  type SqlClient,
} from './handler.ts';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const BOOKING_UUID = '22222222-2222-4222-8222-222222222222';
const HOLD_TOKEN = '33333333-3333-4333-8333-333333333333';
const ROOM_TYPE_ID = '44444444-4444-4444-8444-444444444444';
const HMAC_SECRET = 'test-rate-limit-hmac-secret-0123456789abcdef';
const RAZORPAY_SECRET = 'rzp-webhook-secret-for-tests-0123456789';
const SANDBOX_SECRET = 'sandbox-provider-secret-for-tests-0123456789';
const PROXY_SECRET = 'edge-proxy-secret-for-tests-0123456789';

type QueryCall = { sql: string; params: unknown[]; role: string; sub?: string };
type TxContext = { role: string; sub?: string };

class Harness {
  env: GatewayEnv;
  deps: GatewayDeps;
  queries: QueryCall[] = [];
  txContexts: TxContext[] = [];
  roles: Array<{ role: string; sub?: string }> = [];
  sqlHandler: (sql: string, params: unknown[], role: string) => Promise<unknown[]> = async () => [];
  user: AuthUser | null = {
    id: USER_ID,
    email: 'customer@example.test',
    phone: '+910000000000',
    app_metadata: { provider: 'google' },
    user_metadata: { full_name: 'Test Customer' },
  };
  logoutResult: 'revoked' | 'invalid' | 'unavailable' = 'revoked';
  rateLimitResult = { allowed: true, retryAfterSeconds: 1, remaining: 99 };
  rateLimitError: Error | null = null;
  rateLimitCalls: Array<{ hash: string; limit: number; windowSeconds: number }> = [];
  fetchHandler: typeof fetch = (async () => new Response(JSON.stringify({ id: 'order_test_123' }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  now = () => Date.parse('2026-12-14T12:00:00.000Z');

  constructor(env: Partial<GatewayEnv> = {}) {
    this.env = {
      SUPABASE_URL: 'https://project.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key-test',
      SUPABASE_PROJECT_ID: 'projectref123',
      BOS_SERVER_HMAC_SECRET: HMAC_SECRET,
      BOS_EDGE_PROXY_SECRET: PROXY_SECRET,
      BOS_EDGE_RUNTIME_ENV: 'production',
      BOS_UPI_MERCHANT_VPA: 'merchant@upi',
      BOS_UPI_MERCHANT_NAME: 'BookOurSpace',
      ...env,
    };
    const self = this;
    this.deps = {
      env: this.env,
      fetch: ((...args: Parameters<typeof fetch>) => self.fetchHandler(...args)) as typeof fetch,
      now: this.now,
      async verifyUser(token: string) {
        if (token === 'valid-token') return self.user;
        return null;
      },
      async logout() { return self.logoutResult; },
      async consumeRateLimit(hash, limit, windowSeconds) {
        self.rateLimitCalls.push({ hash, limit, windowSeconds });
        if (self.rateLimitError) throw self.rateLimitError;
        return self.rateLimitResult;
      },
      async withTransaction(ctx, run) {
        self.txContexts.push(ctx);
        const client: SqlClient = {
          async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
            const role = self.roles.length ? self.roles[self.roles.length - 1].role : ctx.role;
            self.queries.push({ sql, params, role, sub: self.roles.length ? self.roles[self.roles.length - 1].sub : ctx.sub });
            const rows = await self.sqlHandler(sql, params, role);
            return { rows: rows as T[] };
          },
          async setRole(role, sub) {
            self.roles.push({ role, sub });
          },
        };
        return run(client);
      },
    };
  }

  gateway() { return createGateway(this.deps); }

  async call(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string>; raw?: string; proxySecret?: string | null } = {}) {
    const headers: Record<string, string> = { ...(opts.headers || {}) };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    if (opts.proxySecret !== null) headers['x-bos-edge-proxy-secret'] = opts.proxySecret ?? PROXY_SECRET;
    let body: BodyInit | undefined;
    if (opts.raw !== undefined) { body = opts.raw; headers['content-type'] ||= 'application/json'; }
    else if (opts.body !== undefined) { body = JSON.stringify(opts.body); headers['content-type'] ||= 'application/json'; }
    return this.gateway()(new Request(`https://edge.test${path}`, { method, headers, body }));
  }

  profile(overrides: Record<string, unknown> = {}) {
    return { id: USER_ID, email: 'customer@example.test', full_name: 'Test Customer', phone: '+910000000000', role: 'customer', account_status: 'active', avatar_url: '', ...overrides };
  }
}

const validToken = 'valid-token';

Deno.test('implemented route map matches the prioritized server-authoritative set', () => {
  assertEquals(IMPLEMENTED_ROUTES.length, 281);
  assertEquals(IMPLEMENTED_ROUTES.map(([m, p]) => `${m} ${p}`), [
    'GET /api/auth/me', 'POST /api/auth/logout', 'GET /api/auth/protected/:routeTarget',
    'GET /api/health/live', 'GET /api/live', 'GET /api/health', 'GET /api/ready',
    'GET /api/modules', 'GET /api/live-page-config',
    'GET /api/marketplace/listings', 'GET /api/marketplace/listings/:id', 'GET /api/marketplace/categories',
    'GET /api/notifications', 'POST /api/notifications/read', 'POST /api/notifications/clear',
    'GET /api/services/payment-config', 'GET /api/services/listings/:id/profile',
    'GET /api/services/listings/:id/availability', 'GET /api/services/listings/:id/reviews',
    'POST /api/bookings/atomic', 'POST /api/stays/checkout', 'POST /api/stays/payments/razorpay/webhook',
    'POST /api/stays/bookings/:bookingId/cancel', 'POST /api/stays/payments/razorpay/verify',
    'POST /api/payments/intents/:intentId/refund', 'GET /api/payments/intents/:intentId', 'POST /api/services/bookings/:id/refund',
    'POST /api/services/bookings/:id/actions',
    'POST /api/services/payments/sandbox/webhook', 'POST /api/venue-payments/sandbox/webhook',
    'POST /api/venue-bookings/:id/payment-intent', 'GET /api/admin/pg/bookings', 'GET /api/admin/pg/audit',
    'GET /api/pg/bookings/:id/audit-trail', 'POST /api/admin/pg/bookings/:id/adjust',
    'POST /api/admin/pg/bookings/:id/waive-fee', 'POST /api/admin/pg/bookings/:id/approve-refund',
    'GET /api/admin/users', 'PATCH /api/admin/users/:id/role', 'PATCH /api/admin/users/:id/status',
    'PATCH /api/admin/users/:id/verify', 'POST /api/venue-bookings/:id/actions',
    'PATCH /api/provider/venue-bookings/:id/reschedule', 'POST /api/venue-bookings/:id/disputes',
    'POST /api/admin/venue-disputes/:id/resolve', 'POST /api/classes/enrollments/:id/cancel',
    'POST /api/pg/bookings', 'POST /api/venue-bookings',
    'PUT /api/provider/pg/listings/:listingId/inventory', 'GET /api/stays/:listingId/availability', 'GET /api/stays/:listingId/room-types', 'GET /api/stays/search',
    'GET /api/stays/:listingId/calendar', 'GET /api/stays/:listingId/reviews', 'GET /api/pg/payment-capabilities',
    'POST /api/stays/:listingId/holds', 'POST /api/stays/holds/:token/confirm', 'POST /api/stays/holds/:token/release',
    'POST /api/pg/bookings/:id/payment-intent', 'POST /api/services/bookings/:id/payment-intent',
    'POST /api/services/bookings/:id/confirm-delivery', 'POST /api/services/bookings/:id/otp',
    'POST /api/services/bookings/:id/verify-otp',
    'POST /api/pg/payments/razorpay/webhook', 'POST /api/pg/payments/provider-webhook',
    'GET /api/services/bookings', 'GET /api/services/bookings/:id/tracking',
    'POST /api/services/bookings/:id/tracking/location', 'GET /api/services/earnings',
    'POST /api/services/bookings/:id/payment-claim', 'GET /api/services/payment-claims',
    'POST /api/admin/services/payment-claims/:id/decision', 'POST /api/services/bookings/:id/review',
    'GET /api/services/payment-intents/:id', 'PUT /api/services/provider/schedule',
    'POST /api/services/provider/blackouts', 'GET /api/services/provider/credentials', 'POST /api/services/provider/credentials',
    'GET /api/provider/registrations/me',
    'GET /api/platform-settings/access',
    'GET /api/service-catalog',
    'GET /api/service-catalog/:id', 'GET /api/admin/service-catalog',
    'GET /api/admin/service-catalog/audit', 'GET /api/admin/service-catalog/verifications',
    'GET /api/admin/service-catalog/credentials',
    'POST /api/admin/service-catalog/credentials/:id/decision',
    'POST /api/admin/service-catalog/documents/:id/decision',
    'GET /api/admin/service-catalog/:id', 'POST /api/admin/service-catalog/:id/draft',
    'POST /api/admin/service-catalog/:id/publish', 'POST /api/admin/service-catalog/:id/rollback',
    'POST /api/admin/service-catalog/:id/enabled', 'GET /api/venues/categories',
    'GET /api/admin/venues/categories', 'PUT /api/admin/venues/categories/:id',
    'GET /api/venues/:listingId/booking-settings', 'GET /api/venues/:listingId/calendar',
    'POST /api/venues/:listingId/quote', 'PUT /api/provider/venues/:listingId/booking-settings',
    'GET /api/provider/venues/:listingId/blocks', 'POST /api/provider/venues/:listingId/blocks',
    'DELETE /api/provider/venues/:listingId/blocks/:blockId',
    'PUT /api/provider/venues/:listingId/seasonal-rate', 'GET /api/venue-bookings',
    'GET /api/venues/payment-capabilities', 'GET /api/classes/listings/:listingId/batches',
    'POST /api/classes/enrollments', 'GET /api/classes/enrollments',
    'GET /api/provider/classes/enrollments', 'GET /api/admin/classes/enrollments',
    'PATCH /api/admin/classes/batches/:id/review', 'GET /api/provider/classes/batches',
    'GET /api/admin/classes/batches',
    'POST /api/provider/classes/listings/:listingId/batches',
    'PATCH /api/provider/classes/batches/:id',
    'GET /api/stays/:listingId/quote',
    'GET /api/stays/bookings',
    'GET /api/stays/wishlists',
    'PUT /api/stays/wishlists/:listingId',
    'DELETE /api/stays/wishlists/:listingId',
    'GET /api/pg/listings/:listingId/inventory',
    'GET /api/pg/bookings',
    'POST /api/pg/bookings/:id/cancel',
    'GET /api/pg/bookings/:id/payment',
    'GET /api/pg/bookings/:id/audit',
    'GET /api/payments/capabilities',
    'POST /api/provider/pg/bookings/:id/:action',
    'GET /api/provider/pg/listings/:listingId/blocks',
    'POST /api/provider/pg/listings/:listingId/blocks',
    'GET /api/stays/host/listings',
    'GET /api/stays/host/listings/:listingId',
    'POST /api/stays/host/listings/:listingId/submit',
    'GET /api/stays/host/bookings',
    'POST /api/stays/host/onboard',
    'GET /api/stays/hosts/:hostId',
    'PUT /api/stays/host/listings/:listingId/documents',
    'GET /api/businesses', 'GET /api/businesses/:id', 'POST /api/businesses',
    'PATCH /api/admin/businesses/:id/access', 'POST /api/businesses/:id/invitations',
    'POST /api/business-invitations/accept', 'GET /api/businesses/:id/members',
    'GET /api/businesses/:id/invitations', 'GET /api/admin/businesses',
    'POST /api/businesses/:id/ownership-transfer', 'POST /api/business-ownership-transfers/accept',
    'GET /api/admin/modules', 'PUT /api/admin/modules/:moduleKey', 'GET /api/admin/policies',
    'PUT /api/admin/policies', 'POST /api/live-page-config/draft', 'POST /api/live-page-config/publish',
    'POST /api/live-page-config/rollback', 'POST /api/live-page-config/section-styles',
    'POST /api/live-page-config/visibility', 'PATCH /api/platform-settings/module-flags/:moduleKey',
    'POST /api/pg/bookings/:id/disputes', 'GET /api/pg/bookings/:id/disputes',
    'POST /api/admin/pg/disputes/:id/review', 'POST /api/admin/pg/disputes/:id/resolve',
    'POST /api/provider/pg/bookings/:id/payment-claim', 'GET /api/pg/bookings/:id/claims',
    'POST /api/admin/pg/claims/:id/decision', 'GET /api/pg/bookings/:id/invoice',
    'GET /api/pg/bookings/:id/invoices', 'GET /api/stays/admin/listings',
    'GET /api/stays/admin/listings/:listingId/audit', 'POST /api/stays/admin/listings/:listingId/review',
    'POST /api/stays/holds', 'POST /api/stays/requests', 'GET /api/stays/bookings/:bookingId/qr',
    'GET /api/stays/bookings/:bookingId/receipt', 'POST /api/stays/bookings/:bookingId/review',
    'POST /api/locations/nearest', 'GET /api/mail/status', 'POST /api/payments/sandbox/psp-webhook',
    'POST /api/account/close',
    'GET /api/builder/registry', 'GET /api/builder/pages', 'GET /api/builder/pages/:key',
    'GET /api/builder/pages/:key/versions', 'POST /api/builder/pages/:key/draft',
    'POST /api/builder/pages/:key/publish', 'POST /api/builder/pages/:key/rollback',
    'GET /api/builder/entities', 'GET /api/builder/entities/:key',
    'POST /api/builder/entities/:key/draft', 'POST /api/builder/entities/:key/publish',
    'POST /api/builder/entities/:key/rollback', 'GET /api/builder/entities/:key/records',
    'POST /api/builder/entities/:key/records', 'POST /api/builder/entities/:key/records/:id/archive',
    'GET /api/builder/reports/:metric', 'GET /api/builder/audit',
    'POST /api/provider/registrations', 'GET /api/admin/provider-registrations',
    'PATCH /api/admin/provider-registrations/:id/review', 'GET /api/provider/listings',
    'GET /api/admin/provider/listings', 'GET /api/admin/provider-listing-owners',
    'POST /api/provider/listings', 'PATCH /api/provider/listings/:id',
    'PATCH /api/admin/provider/listings/:id/review', 'DELETE /api/provider/listings/:id',
    'PUT /api/stays/host/properties', 'POST /api/stays/host/room-types',
    'POST /api/stays/host/units', 'POST /api/stays/host/blocks',
    'PUT /api/stays/host/media-order', 'POST /api/stays/host/bookings/scan',
    'POST /api/stays/host/bookings/:bookingId/action',
    'GET /api/super-admin/overview', 'POST /api/super-admin/users/action',
    'POST /api/super-admin/listings/action', 'POST /api/super-admin/payments/action',
    'POST /api/refunds/:refundId/reconcile-manual', 'POST /api/admin/users',
    'POST /api/admin/ads/:id/archive', 'GET /api/admin/ads/:id/audit', 'POST /api/admin/ads/:id/pause',
    'POST /api/admin/ads/:id/publish', 'POST /api/admin/ads/:id/restore', 'PATCH /api/admin/ads/:id',
    'GET /api/admin/ads', 'POST /api/admin/ads',
    'POST /api/admin/login-branding/publish', 'POST /api/admin/login-branding/restore',
    'POST /api/admin/login-branding/upload', 'GET /api/admin/login-branding', 'PUT /api/admin/login-branding',
    'GET /api/admin/movies/records', 'GET /api/ads', 'POST /api/ai/quick-book',
    'POST /api/auth/google/authenticate', 'GET /api/auth/google/url', 'POST /api/auth/local-dev/session',
    'POST /api/auth/phone/authenticate', 'POST /api/auth/phone/local/request', 'POST /api/auth/phone/local/verify',
    'PATCH /api/auth/phone/profile', 'POST /api/auth/session', 'POST /api/auth/super-admin/session',
    'GET /api/billing/records', 'POST /api/billing/run-cycle', 'POST /api/bookings/cancellation-quote',
    'POST /api/dev/demo-session', 'GET /api/isolation/admin-summary', 'GET /api/isolation/bookings',
    'POST /api/locations/external/autocomplete', 'POST /api/locations/external/resolve',
    'GET /api/login-branding', 'POST /api/media/finalize',
    'POST /api/movies/screens/:screenId/owner', 'PUT /api/movies/screens',
    'PUT /api/movies/showtimes/:screenId', 'POST /api/movies/showtimes/sync', 'GET /api/movies/showtimes',
    'PATCH /api/movies/support/:ticketId', 'POST /api/movies/support', 'POST /api/notifications/send',
    'POST /api/passes/verify', 'POST /api/payments/create-intent', 'POST /api/payments/razorpay/create-order',
    'GET /api/payments/razorpay/history', 'GET /api/payments/razorpay/order-status/:orderId',
    'POST /api/payments/razorpay/verify', 'POST /api/payments/razorpay/webhook',
    'POST /api/payments/verify-upi', 'POST /api/payments/webhook-settle', 'POST /api/payments/webhook',
    'DELETE /api/provider/pg/listings/:listingId/blocks/:blockId', 'POST /api/services/bookings',
    'POST /api/sms/send', 'GET /api/super-admin/audit-logs/verify', 'POST /api/super-admin/bookings/action',
    'POST /api/super-admin/database/backup-snapshot', 'POST /api/super-admin/database/dry-run-migration',
    'POST /api/super-admin/database/rollback-snapshot', 'POST /api/super-admin/retention/execute',
  ]);
});

Deno.test('unknown routes, wrong methods and CORS fail safely without wildcard', async () => {
  const h = new Harness();
  const unknown = await h.call('GET', '/api/nope');
  assertEquals(unknown.status, 404);
  assertEquals((await unknown.json()).error, 'API_ROUTE_NOT_FOUND');
  assertEquals(unknown.headers.get('cache-control'), 'no-store');
  const wrong = await h.call('DELETE', '/api/pg/bookings');
  assertEquals(wrong.status, 405);
  assertEquals((await wrong.json()).error, 'METHOD_NOT_ALLOWED');
  const noOrigin = await h.call('OPTIONS', '/api/pg/bookings');
  assertEquals(noOrigin.status, 403);
  const h2 = new Harness({ BOS_EDGE_ALLOWED_ORIGINS: 'https://bookourspace.com' });
  const preflight = await h2.call('OPTIONS', '/api/pg/bookings', { headers: { Origin: 'https://bookourspace.com' } });
  assertEquals(preflight.status, 204);
  assertEquals(preflight.headers.get('access-control-allow-origin'), 'https://bookourspace.com');
  assert(!String(preflight.headers.get('access-control-allow-origin')).includes('*'));
});

Deno.test('direct Edge invocation is refused; health bypasses the proxy secret and rate limit; IP trust is Pages-only', async () => {
  const h = new Harness();
  const direct = await h.call('GET', '/api/auth/me', { proxySecret: null });
  assertEquals(direct.status, 403);
  assertEquals((await direct.json()).error, 'DIRECT_INVOCATION_FORBIDDEN');
  const wrong = await h.call('GET', '/api/auth/me', { proxySecret: 'wrong-secret-value-0123456789abcdef' });
  assertEquals(wrong.status, 403);
  const unset = new Harness({ BOS_EDGE_PROXY_SECRET: '' });
  const unsetRes = await unset.call('GET', '/api/auth/me', { proxySecret: null });
  assertEquals(unsetRes.status, 503);
  assertEquals((await unsetRes.json()).error, 'EDGE_PROXY_SECRET_NOT_CONFIGURED');

  const live = await h.call('GET', '/api/health/live', { proxySecret: null });
  assertEquals(live.status, 200);
  assertEquals((await live.json()).probe, 'liveness');
  const ready = await h.call('GET', '/api/health', { proxySecret: null });
  assertEquals(ready.status, 200);
  assertEquals((await ready.json()).service, 'bookourspace-api');
  assertEquals(h.rateLimitCalls.length, 0, 'health must bypass rate limiting');

  // Anonymous subject uses only the Pages-set client IP; spoofed XFF/cf headers are ignored.
  const spoofed = new Harness();
  spoofed.sqlHandler = async () => [];
  await spoofed.call('GET', '/api/stays/listing-1/availability?checkIn=2026-12-20&checkOut=2026-12-21', {
    headers: { 'x-forwarded-for': '9.9.9.9', 'cf-connecting-ip': '8.8.8.8', 'x-bos-client-ip': '1.2.3.4' },
  });
  const expected = await __test.hmacHex(HMAC_SECRET, 'ip:1.2.3.4\0GET\0/api/stays/');
  assertEquals(spoofed.rateLimitCalls[0].hash, expected);
});

Deno.test('rate limiting mirrors Express policy, hashes subject/method/route and fails closed', async () => {
  const h = new Harness();
  const profile = h.profile();
  h.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [profile] : [];
  const ok = await h.call('GET', '/api/auth/me', { token: validToken });
  assertEquals(ok.status, 200);
  assertEquals(h.rateLimitCalls.length, 1);
  assertEquals(h.rateLimitCalls[0].limit, 20);
  assertEquals(h.rateLimitCalls[0].windowSeconds, 60);
  assertMatch(h.rateLimitCalls[0].hash, /^[0-9a-f]{64}$/);
  assertEquals(ok.headers.get('ratelimit-limit'), '20');
  assertEquals(ok.headers.get('ratelimit-remaining'), '99');

  const expectedHash = await __test.hmacHex(HMAC_SECRET, `${USER_ID}\0GET\0/api/auth/`);
  assertEquals(h.rateLimitCalls[0].hash, expectedHash);

  const limited = new Harness();
  limited.rateLimitResult = { allowed: false, retryAfterSeconds: 37, remaining: 0 };
  const res = await limited.call('GET', '/api/auth/me', { token: validToken });
  assertEquals(res.status, 429);
  assertEquals(res.headers.get('retry-after'), '37');
  assertEquals((await res.json()).error, 'RATE_LIMITED');

  const down = new Harness();
  down.rateLimitError = new Error('db down');
  const unavailable = await down.call('GET', '/api/stays/listing-1/availability?checkIn=2026-12-20&checkOut=2026-12-21');
  assertEquals(unavailable.status, 503);
  assertEquals((await unavailable.json()).error, 'RATE_LIMIT_SERVICE_UNAVAILABLE');

  const noSecret = new Harness({ BOS_SERVER_HMAC_SECRET: 'short' });
  const failClosed = await noSecret.call('GET', '/api/auth/me');
  assertEquals(failClosed.status, 503);
  assertEquals((await failClosed.json()).error, 'RATE_LIMIT_SERVICE_UNAVAILABLE');
});

Deno.test('auth/me returns profile claims without minting a custom session token', async () => {
  const h = new Harness();
  const profile = h.profile();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [profile];
    return [];
  };
  const response = await h.call('GET', '/api/auth/me', { token: validToken });
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.ok, true);
  assertEquals(body.authenticated, true);
  assertEquals(body.user.id, USER_ID);
  assertEquals(body.user.role, 'customer');
  assertEquals(body.claims.supabaseUserId, USER_ID);
  assertEquals(body.authProvider, 'google');
  assertEquals(body.redirectTarget, 'marketplace');
  assert(!('sessionToken' in body), 'must not mint an Express HMAC session token');
  assertEquals(h.txContexts[0], { role: 'authenticated', sub: USER_ID });
  assert(h.queries[0].sql.includes('auth.uid()'));

  const missing = await h.call('GET', '/api/auth/me');
  assertEquals(missing.status, 401);
  const invalid = await h.call('GET', '/api/auth/me', { token: 'bad' });
  assertEquals(invalid.status, 401);

  const inactive = new Harness();
  inactive.sqlHandler = async () => [inactive.profile({ account_status: 'blocked' })];
  assertEquals((await inactive.call('GET', '/api/auth/me', { token: validToken })).status, 403);

  const noProfile = new Harness();
  noProfile.sqlHandler = async () => [];
  const noProfileRes = await noProfile.call('GET', '/api/auth/me', { token: validToken });
  assertEquals(noProfileRes.status, 503);
  assertEquals((await noProfileRes.json()).error, 'AUTH_PROFILE_NOT_PROVISIONED');
});

Deno.test('auth/logout revokes the Supabase Auth session and fails closed when auth is unavailable', async () => {
  const h = new Harness();
  const revoked = await h.call('POST', '/api/auth/logout', { token: validToken });
  assertEquals(revoked.status, 200);
  assertEquals((await revoked.json()).revoked, true);
  h.logoutResult = 'unavailable';
  const unavailable = await h.call('POST', '/api/auth/logout', { token: validToken });
  assertEquals(unavailable.status, 503);
  assertEquals((await unavailable.json()).error, 'SESSION_REVOCATION_UNAVAILABLE');
  const noToken = await h.call('POST', '/api/auth/logout');
  assertEquals(noToken.status, 200);
  assertEquals((await noToken.json()).revoked, false);
});

Deno.test('PG booking validates customer identity, calls pg_create_booking and links business_id', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('pg_create_booking')) return [{ result: { bookingId: 'pg-booking-1', replayed: false } }];
    if (sql.includes('select business_id from public.listings')) return [{ business_id: 'biz-1' }];
    return [];
  };
  const created = await h.call('POST', '/api/pg/bookings', {
    token: validToken,
    body: { listingId: 'listing-1', roomTypeId: ROOM_TYPE_ID, moveIn: '2027-01-10', months: 6, beds: 1, occupants: 1, idempotencyKey: 'idem-key-123456' },
  });
  assertEquals(created.status, 201);
  const body = await created.json();
  assertEquals(body.booking.bookingId, 'pg-booking-1');
  const rpc = h.queries.find((q) => q.sql.includes('pg_create_booking'))!;
  assertEquals(rpc.params, ['listing-1', ROOM_TYPE_ID, '2027-01-10', 6, 1, 1, 'idem-key-123456']);
  assertEquals(rpc.role, 'authenticated');
  const update = h.queries.find((q) => q.sql.includes('update public.bookings set business_id'))!;
  assertEquals(update.role, 'service_role');
  assertEquals(update.sub, USER_ID);
  assertEquals(update.params[0], 'biz-1');

  const invalid = await h.call('POST', '/api/pg/bookings', { token: validToken, body: { listingId: 'x' } });
  assertEquals(invalid.status, 400);

  const provider = new Harness();
  provider.user = { ...provider.user!, app_metadata: { provider: 'google' } };
  provider.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [provider.profile({ role: 'provider' })] : [];
  const forbidden = await provider.call('POST', '/api/pg/bookings', {
    token: validToken, body: { listingId: 'listing-1', roomTypeId: ROOM_TYPE_ID, moveIn: '2027-01-10', months: 6, beds: 1, occupants: 1, idempotencyKey: 'idem-key-123456' },
  });
  assertEquals(forbidden.status, 403);
  assertEquals((await forbidden.json()).error, 'CUSTOMER_ROLE_REQUIRED');
});

Deno.test('provider inventory upsert validates payload and calls pg_owner_upsert_inventory in authenticated transaction', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('pg_owner_upsert_inventory')) return [{ result: { roomTypeId: ROOM_TYPE_ID } }];
    return [];
  };
  const response = await h.call('PUT', `/api/provider/pg/listings/listing-1/inventory`, {
    token: validToken,
    body: { roomName: 'Deluxe', monthlyRentRupees: 12500.5, securityDepositRupees: 10000, occupancyPerBed: 2, bedLabels: ['A', 'B'], amenities: ['wifi'] },
  });
  assertEquals(response.status, 200);
  const rpc = h.queries.find((q) => q.sql.includes('pg_owner_upsert_inventory'))!;
  assertEquals(rpc.params.slice(0, 6), ['listing-1', null, 'Deluxe', 1250050, 1000000, 2]);
  assertEquals(rpc.role, 'authenticated');

  const bad = await h.call('PUT', `/api/provider/pg/listings/listing-1/inventory`, {
    token: validToken, body: { roomName: '', monthlyRentRupees: -1, bedLabels: [] },
  });
  assertEquals(bad.status, 400);

  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile()] : [];
  const denied = await customer.call('PUT', `/api/provider/pg/listings/listing-1/inventory`, {
    token: validToken, body: { roomName: 'X', monthlyRentRupees: 100, bedLabels: ['A'] },
  });
  assertEquals(denied.status, 403);
  assertEquals((await denied.json()).error, 'FORBIDDEN_ROLE');
});

Deno.test('stay availability is a public read using anon RLS and stay_availability', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    assert(sql.includes('public.stay_availability'));
    assertEquals(params, ['listing-1', '2026-12-20', '2026-12-21', false]);
    return [{ id: ROOM_TYPE_ID, name: 'Deluxe', base_price_paise: 500000, max_adults: 2, total_units: 3, available_units: 2 }];
  };
  const response = await h.call('GET', '/api/stays/listing-1/availability?checkIn=2026-12-20&checkOut=2026-12-21');
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.roomTypes[0].availableUnits, 2);
  assertEquals(h.txContexts[0].role, 'anon');
  assertEquals(h.rateLimitCalls[0].limit, 300);
  const invalid = await h.call('GET', '/api/stays/listing-1/availability?checkIn=2026-12-21&checkOut=2026-12-20');
  assertEquals(invalid.status, 400);
});

Deno.test('stay calendar is a public bounded read through stay_night_calendar', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    assert(sql.includes('public.stay_night_calendar'));
    assertEquals(params, ['listing-1', '2026-12-20', '2026-12-22']);
    return [{ night: '2026-12-20', free_units: 2, total_units: 3, min_price_paise: 500000 }];
  };
  const response = await h.call('GET', '/api/stays/listing-1/calendar?from=2026-12-20&to=2026-12-22');
  assertEquals(response.status, 200);
  assertEquals((await response.json()).calendar[0].freeUnits, 2);
  assertEquals(h.txContexts[0].role, 'anon');
  const invalid = await h.call('GET', '/api/stays/listing-1/calendar?from=2026-12-22&to=2026-12-20');
  assertEquals(invalid.status, 400);
});

Deno.test('stay search validates bounded public filters and returns an allowlisted projection', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('with eligible as')) return [{ listing_id: 'stay-1', name: 'P0 Stay', property_type: 'hotel', city: 'Hyderabad', area: 'Test', description: 'Public', amenities: ['wifi'], max_guests: 4, nightly_price: 800000, available_units: 2, total: 1 }];
    return [];
  };
  const response = await h.call('GET', '/api/stays/search?destination=Hyderabad&checkIn=2027-01-10&checkOut=2027-01-12&guests=2&page=0&pageSize=10&sort=price_asc');
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(Object.keys(body.items[0]).sort(), ['amenities', 'area', 'availableUnits', 'city', 'description', 'listingId', 'maxGuests', 'name', 'priceFromPaise', 'propertyType']);
  assertEquals(body.nights, 2);
  assertEquals((await h.call('GET', '/api/stays/search?checkIn=2027-01-12&checkOut=2027-01-10')).status, 400);
  assertEquals((await h.call('GET', '/api/stays/search?pageSize=49')).status, 400);
  const failed = new Harness();
  failed.sqlHandler = async (sql) => { if (sql.includes('with eligible as')) throw new Error('private SQL detail'); return []; };
  assertEquals((await failed.call('GET', '/api/stays/search')).status, 500);
});

Deno.test('stay room types return the approved public allowlist under anon and auth RLS contexts', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.stay_room_types rt')) {
      assertEquals(params, ['stay-1', false]);
      return [{ id: ROOM_TYPE_ID, name: 'Deluxe', base_price_paise: 800000, max_adults: 2, max_children: 1, amenities: ['wifi'] }];
    }
    return [];
  };
  const response = await h.call('GET', '/api/stays/stay-1/room-types');
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(Object.keys(body.roomTypes[0]).sort(), ['amenities', 'base_price_paise', 'id', 'max_adults', 'max_children', 'name']);
  const customer = new Harness();
  customer.sqlHandler = h.sqlHandler;
  const customerResponse = await customer.call('GET', '/api/stays/stay-1/room-types', { token: validToken });
  assertEquals(customerResponse.status, 200);
  assertEquals(customer.txContexts.at(-1), { role: 'authenticated', sub: USER_ID });
  const failed = new Harness();
  failed.sqlHandler = async (sql) => { if (sql.includes('from public.stay_room_types rt')) throw new Error('private database detail'); return []; };
  const failedResponse = await failed.call('GET', '/api/stays/stay-1/room-types');
  assertEquals(failedResponse.status, 500);
  const invalid = await h.call('GET', '/api/stays/%20/room-types');
  assertEquals(invalid.status, 400);
});


Deno.test('stay reviews are public and query only published rows', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    assert(sql.includes('from public.reviews') && sql.includes('where listing_id = $1'));
    assertEquals(params, ['listing-1']);
    return [{ id: 'review-1', user_id: USER_ID, rating: 5, comment: 'Great stay', created_at: '2026-12-14T12:00:00Z' }];
  };
  const response = await h.call('GET', '/api/stays/listing-1/reviews');
  assertEquals(response.status, 200);
  assertEquals((await response.json()).reviews[0].rating, 5);
  assertEquals(h.txContexts[0].role, 'anon');
});

Deno.test('stay quote uses stay_price_quote and stay_availability without client prices', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    assert(sql.includes('public.stay_price_quote'));
    assert(sql.includes('public.stay_availability'));
    assertEquals(params, [ROOM_TYPE_ID, '2027-01-10', '2027-01-12', 1, 'stay-1', false]);
    return [{
      room_type_id: ROOM_TYPE_ID, name: 'Deluxe', base_price_paise: 800000, nights: 2, units: 1,
      subtotal_paise: 1600000, cleaning_fee_paise: 0, service_fee_paise: 0, tax_percent: 0,
      taxes_paise: 0, total_paise: 1600000, available_units: 2,
    }];
  };
  const response = await h.call('GET', `/api/stays/stay-1/quote?roomTypeId=${ROOM_TYPE_ID}&checkIn=2027-01-10&checkOut=2027-01-12`);
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.totalPaise, 1600000);
  assertEquals(body.serverComputed, true);
  assertEquals(h.txContexts[0].role, 'anon');
  assertEquals((await h.call('GET', '/api/stays/stay-1/quote?roomTypeId=bad&checkIn=2027-01-10&checkOut=2027-01-12')).status, 400);
  const missing = new Harness();
  missing.sqlHandler = async () => [];
  assertEquals((await missing.call('GET', `/api/stays/stay-1/quote?roomTypeId=${ROOM_TYPE_ID}&checkIn=2027-01-10&checkOut=2027-01-12`)).status, 404);
});

Deno.test('stay bookings and wishlists stay inside auth.uid() RLS scope', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.stay_allocations')) {
      assert(sql.includes('a.guest_user_id = auth.uid()'));
      return [{
        booking_id: 'stay-booking-1', status: 'confirmed', total_paise: 1600000,
        check_in: '2027-01-10', check_out: '2027-01-12', property_name: 'P0 Stay',
        room_type: 'Deluxe', listing_id: 'stay-1', address: 'Hyderabad',
        check_in_time: '14:00', check_out_time: '11:00', cancellation_policy: 'moderate',
        cancellation_free_hours: 48, payment_status: 'unpaid', payment_mode: 'pay_later',
        created_at: '2026-12-14T12:00:00Z', reviewed: false,
      }];
    }
    if (sql.includes('from public.user_favorites')) {
      assert(sql.includes("user_id = auth.uid()"));
      return [{ listing_id: 'stay:stay-1' }];
    }
    return [];
  };
  const bookings = await h.call('GET', '/api/stays/bookings', { token: validToken });
  assertEquals(bookings.status, 200);
  assertEquals((await bookings.json()).bookings[0].bookingId, 'stay-booking-1');
  assertEquals((await h.call('GET', '/api/stays/bookings')).status, 401);
  const wishlists = await h.call('GET', '/api/stays/wishlists', { token: validToken });
  assertEquals(wishlists.status, 200);
  assertEquals((await wishlists.json()).listingIds, ['stay-1']);
  const saved = await h.call('PUT', '/api/stays/wishlists/stay-1', { token: validToken });
  assertEquals(saved.status, 200);
  const removed = await h.call('DELETE', '/api/stays/wishlists/stay-1', { token: validToken });
  assertEquals(removed.status, 200);
});

Deno.test('PG inventory, booking list, cancel, payment and owner actions use reviewed RPCs', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes("module_key='pg'")) return [{ enabled: true, today: '2026-12-15', move_out: '2027-02-10' }];
    if (sql.includes("p.property_type = 'pg_hostel'")) {
      assert(sql.includes('public.stay_availability'));
      assert(sql.includes('p.owner_user_id = l.owner_id'));
      assert(sql.includes('public.public_provider_profile_projection'));
      assert(sql.includes('l.is_verified is true'));
      return [{ id: ROOM_TYPE_ID, name: 'Shared', max_adults: 1, monthly_rent_paise: 800000, security_deposit_paise: 800000, amenities: ['wifi'], available_beds: 2 }];
    }
    if (sql.includes("payload->>'source' = 'pg_booking'")) return [{
      id: 'pg-booking-1', listing_id: 'pg-1', listing_title: 'PG One', user_id: USER_ID,
      status: 'confirmed', payment_status: 'unpaid', payment_mode: 'upi', amount: 8000,
      total_paise: 800000, check_in: '2027-01-10', check_out: '2027-02-10', units: 1,
      cancelled_at: null, created_at: '2026-12-14T12:00:00Z', payload: { rentPaise: 800000, depositPaise: 0 },
    }];
    if (sql.includes('public.pg_cancel_booking')) return [{ result: { id: 'pg-booking-1', status: 'cancelled' } }];
    if (sql.includes('public.pg_booking_payment_state')) return [{ result: { bookingId: 'pg-booking-1', status: 'unpaid' } }];
    if (sql.includes('public.pg_owner_update_booking')) return [{ result: { id: 'pg-booking-1', status: 'checked_in' } }];
    if (sql.includes('from public.stay_blocks')) return [];
    return [];
  };
  const inventory = await h.call('GET', '/api/pg/listings/pg-1/inventory?moveIn=2027-01-10&months=1');
  assertEquals(inventory.status, 200);
  const inventoryBody = await inventory.json();
  assertEquals(inventoryBody.roomTypes[0].availableBeds, 2);
  assertEquals(inventoryBody.roomTypes[0].beds, []);
  assertEquals((await h.call('GET', '/api/pg/listings/pg-1/inventory?moveIn=bad&months=1')).status, 400);
  const list = await h.call('GET', '/api/pg/bookings', { token: validToken });
  assertEquals(list.status, 200);
  assertEquals((await list.json()).bookings[0].party, 'customer');
  assertEquals((await h.call('GET', '/api/pg/bookings')).status, 401);
  const cancelled = await h.call('POST', '/api/pg/bookings/pg-booking-1/cancel', { token: validToken });
  assertEquals(cancelled.status, 200);
  const payment = await h.call('GET', '/api/pg/bookings/pg-booking-1/payment', { token: validToken });
  assertEquals(payment.status, 200);
  const owner = new Harness();
  owner.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [owner.profile({ role: 'provider' })];
    if (sql.includes('public.pg_owner_update_booking')) return [{ result: { id: 'pg-booking-1', status: 'checked_in' } }];
    return [];
  };
  const checkedIn = await owner.call('POST', '/api/provider/pg/bookings/pg-booking-1/check_in', { token: validToken });
  assertEquals(checkedIn.status, 200);
  assertEquals((await owner.call('POST', '/api/provider/pg/bookings/pg-booking-1/explode', { token: validToken })).status, 404);
});

Deno.test('legacy payment capabilities stay fail-closed for live settlement', async () => {
  const h = new Harness({ BOS_EDGE_RUNTIME_ENV: 'production', BOS_UPI_MERCHANT_VPA: 'merchant@upi', RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 'secret' });
  const response = await h.call('GET', '/api/payments/capabilities');
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.payAfterService, true);
  assertEquals(body.razorpay, false);
  assertEquals(body.merchantVpa, null);
  assertEquals(body.settlementVerification, 'unavailable');
  assertEquals(h.txContexts.length, 0);
});

Deno.test('PG payment capabilities are read-only and fail closed for live settlement', async () => {
  const h = new Harness({ BOS_EDGE_RUNTIME_ENV: 'production', BOS_UPI_MERCHANT_VPA: 'merchant@upi', RAZORPAY_KEY_ID: 'rzp_live_x', RAZORPAY_KEY_SECRET: 'secret' });
  const response = await h.call('GET', '/api/pg/payment-capabilities');
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.upi, true);
  assertEquals(body.razorpayConfigured, true);
  assertEquals(body.razorpay, false);
  assertEquals(h.txContexts.length, 0);
  const wrongMethod = await h.call('POST', '/api/pg/payment-capabilities');
  assertEquals(wrongMethod.status, 405);
});

Deno.test('stay host listings, bookings, onboard and submit stay inside owner RLS and reviewed RPCs', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('from public.listings l') && sql.includes('l.owner_id = auth.uid()')) {
      return [{ listing_id: 'stay-1', title: 'P0 Stay', status: 'active', payload: { stayLifecycle: 'approved' }, property_id: ROOM_TYPE_ID, name: 'P0 Stay', city: 'Hyderabad', area: 'Test Area', property_type: 'hotel', is_active: true }];
    }
    if (sql.includes('from public.listings') && sql.includes('owner_id = auth.uid()') && sql.includes('limit 1')) {
      return [{ id: 'stay-1', title: 'P0 Stay', status: 'active', payload: { stayLifecycle: 'approved', demo: false } }];
    }
    if (sql.includes('from public.stay_properties')) return [{ id: ROOM_TYPE_ID, listing_id: 'stay-1', name: 'P0 Stay', city: 'Hyderabad' }];
    if (sql.includes('from public.stay_room_types')) return [{ id: ROOM_TYPE_ID, name: 'Deluxe', units: [] }];
    if (sql.includes('from public.stay_blocks')) return [];
    if (sql.includes('from public.media_assets')) return [];
    if (sql.includes('from public.bookings b')) {
      assert(sql.includes('p.owner_user_id = auth.uid()'));
      assert(sql.includes('b.provider_id = auth.uid()::text'));
      return [{ booking_id: 'stay-booking-1', status: 'confirmed', payment_status: 'unpaid', listing_id: 'stay-1' }];
    }
    if (sql.includes('public.create_stay_owner_draft')) {
      assertEquals(params.slice(0, 3), ['New Stay', 'New Stay', 'Pune']);
      return [{ payload: { ok: true, listingId: 'stay-new', propertyId: ROOM_TYPE_ID, status: 'pending_approval', stayLifecycle: 'draft' } }];
    }
    if (sql.includes('public.submit_stay_listing_for_review')) {
      assertEquals(params, ['stay-1']);
      return [{ payload: { ok: true, listingId: 'stay-1', status: 'pending_approval', stayLifecycle: 'submitted' } }];
    }
    if (sql.includes('public.save_stay_listing_documents')) {
      const payload = JSON.parse(String(params[1]));
      assertEquals(payload.images, ['https://example.test/stay.jpg']);
      assertEquals(payload.verificationDocuments[0].kind, 'gst_certificate');
      assertEquals(payload.verificationDocuments[0].reference, 'storage://bos-public-media/gst.pdf');
      assertEquals(payload.verificationDocuments.length, 1);
      return [{ payload: { ok: true, listingId: 'stay-1', payload: { images: payload.images } } }];
    }
    return [];
  };
  assertEquals((await h.call('GET', '/api/stays/host/listings')).status, 401);
  const listings = await h.call('GET', '/api/stays/host/listings', { token: validToken });
  assertEquals(listings.status, 200);
  assertEquals((await listings.json()).listings[0].listing_id, 'stay-1');
  assertEquals(h.txContexts[0].role, 'authenticated');
  const detail = await h.call('GET', '/api/stays/host/listings/stay-1', { token: validToken });
  assertEquals(detail.status, 200);
  assertEquals((await detail.json()).listing.id, 'stay-1');
  const bookings = await h.call('GET', '/api/stays/host/bookings', { token: validToken });
  assertEquals(bookings.status, 200);
  assertEquals((await bookings.json()).bookings[0].booking_id, 'stay-booking-1');
  const onboard = await h.call('POST', '/api/stays/host/onboard', { token: validToken, body: { name: 'New Stay', city: 'Pune' } });
  assertEquals(onboard.status, 201);
  assertEquals((await onboard.json()).listingId, 'stay-new');
  assertEquals((await h.call('POST', '/api/stays/host/onboard', { token: validToken, body: { name: 'New Stay' } })).status, 400);
  const submitted = await h.call('POST', '/api/stays/host/listings/stay-1/submit', { token: validToken });
  assertEquals(submitted.status, 200);
  assertEquals((await submitted.json()).stayLifecycle, 'submitted');
  const documents = await h.call('PUT', '/api/stays/host/listings/stay-1/documents', {
    token: validToken,
    body: {
      images: ['https://example.test/stay.jpg', 'data:image/png;base64,abc'],
      documents: [
        { kind: 'gst_certificate', reference: 'storage://bos-public-media/gst.pdf' },
        { kind: 'signed', reference: 'https://signed.example/document?token=secret' },
      ],
    },
  });
  assertEquals(documents.status, 200);
  const customer = new Harness();
  customer.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [customer.profile({ role: 'customer' })];
    return [];
  };
  assertEquals((await customer.call('GET', '/api/stays/host/listings', { token: validToken })).status, 403);
});

Deno.test('public stay host profile is anonymous, verified-only and rejects invalid ids', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.public_provider_profile_projection pp')) {
      assertEquals(params, [USER_ID]);
      return [{ id: USER_ID, full_name: 'P0 Provider', avatar_url: '', city: 'Hyderabad', verified: true, host_languages: ['en'], active_stays: 1, rating: 4.5, review_count: 2 }];
    }
    if (sql.includes('from public.stay_properties sp') && sql.includes('join public.listings l')) {
      return [{ listing_id: 'stay-1', name: 'P0 Stay', property_type: 'hotel', place_type: 'entire_home', city: 'Hyderabad', area: 'Test Area', base_price_paise: 800000, guest_favourite: true }];
    }
    return [];
  };
  const response = await h.call('GET', `/api/stays/hosts/${USER_ID}`);
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.host.id, USER_ID);
  assertEquals(body.listings[0].listingId, 'stay-1');
  assertEquals(h.txContexts[0].role, 'anon');
  assertEquals((await h.call('GET', '/api/stays/hosts/not-a-uuid')).status, 400);
  const missing = new Harness();
  missing.sqlHandler = async () => [];
  assertEquals((await missing.call('GET', `/api/stays/hosts/${USER_ID}`)).status, 404);
});

Deno.test('stay hold checks active account and listing ownership before service-role hold RPC', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.stay_room_types rt')) return [{ '?column?': 1 }];
    if (sql.includes('from public.stay_hold_units')) {
      return [{ allocation_id: 'alloc-1', unit_id: 'unit-1', hold_token: HOLD_TOKEN, expires_at: '2026-12-14T12:15:00Z' }];
    }
    return [];
  };
  const response = await h.call('POST', '/api/stays/listing-1/holds', {
    token: validToken, body: { checkIn: '2026-12-20', checkOut: '2026-12-21', roomTypeId: ROOM_TYPE_ID, units: 1 },
  });
  assertEquals(response.status, 201);
  const body = await response.json();
  assertEquals(body.holds[0].holdToken, HOLD_TOKEN);
  const holdQuery = h.queries.find((q) => q.sql.includes('public.stay_hold_units'))!;
  assertEquals(holdQuery.role, 'service_role');
  assertEquals(holdQuery.sub, USER_ID);

  const noUnits = new Harness();
  noUnits.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [noUnits.profile()];
    if (sql.includes('from public.stay_room_types rt')) return [{ '?column?': 1 }];
    return [];
  };
  const conflict = await noUnits.call('POST', '/api/stays/listing-1/holds', {
    token: validToken, body: { checkIn: '2026-12-20', checkOut: '2026-12-21', roomTypeId: ROOM_TYPE_ID },
  });
  assertEquals(conflict.status, 409);

  const unauth = await h.call('POST', '/api/stays/listing-1/holds', { body: {} });
  assertEquals(unauth.status, 401);
});

Deno.test('stay confirm and release use actor-bound RPCs and return honest conflict states', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('stay_confirm_booking_for_actor')) return [{ result: 1 }];
    if (sql.includes('from public.stay_allocations')) return [{ booking_id: 'stay-booking-1', total_paise: 250000 }];
    if (sql.includes('stay_release_hold')) return [{ result: 1 }];
    return [];
  };
  const confirmed = await h.call('POST', `/api/stays/holds/${HOLD_TOKEN}/confirm`, {
    token: validToken, body: { bookingId: 'stay-booking-1' },
  });
  assertEquals(confirmed.status, 201);
  assertEquals((await confirmed.json()).totalPaise, 250000);
  const released = await h.call('POST', `/api/stays/holds/${HOLD_TOKEN}/release`, { token: validToken });
  assertEquals(released.status, 200);

  const expired = new Harness();
  expired.sqlHandler = async (sql) => sql.includes('stay_confirm_booking_for_actor') ? [{ result: 0 }] : [];
  const expiredRes = await expired.call('POST', `/api/stays/holds/${HOLD_TOKEN}/confirm`, { token: validToken, body: { bookingId: 'stay-booking-1' } });
  assertEquals(expiredRes.status, 409);
  assertEquals((await expiredRes.json()).error, 'HOLD_EXPIRED');
  const notFound = await expired.call('POST', `/api/stays/holds/${HOLD_TOKEN}/release`, { token: validToken });
  assertEquals(notFound.status, 404);
});

Deno.test('venue booking allows payable-at-venue by default and gates online modes behind explicit sandbox', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('venue_create_booking')) return [{ booking: { id: 'venue-booking-1', idempotent: false } }];
    return [];
  };
  const ok = await h.call('POST', '/api/venue-bookings', {
    token: validToken,
    body: { listingId: 'venue-1', startsAt: '2026-12-20T10:00:00Z', endsAt: '2026-12-20T12:00:00Z', slotType: 'hourly', guests: 10, addons: ['chairs'], paymentMode: 'pay_at_venue', idempotencyKey: BOOKING_UUID },
  });
  assertEquals(ok.status, 201);
  const rpc = h.queries.find((q) => q.sql.includes('venue_create_booking'))!;
  assertEquals(rpc.params, ['venue-1', '2026-12-20T10:00:00Z', '2026-12-20T12:00:00Z', 'hourly', 10, ['chairs'], 'pay_at_venue', BOOKING_UUID]);

  const online = await h.call('POST', '/api/venue-bookings', {
    token: validToken,
    body: { listingId: 'venue-1', startsAt: '2026-12-20T10:00:00Z', endsAt: '2026-12-20T12:00:00Z', slotType: 'hourly', guests: 10, addons: [], paymentMode: 'upi', idempotencyKey: BOOKING_UUID },
  });
  assertEquals(online.status, 503);
  assertEquals((await online.json()).error, 'VERIFIED_ONLINE_PAYMENT_UNAVAILABLE');

  const sandbox = new Harness({ BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET });
  sandbox.sqlHandler = h.sqlHandler;
  const sandboxOk = await sandbox.call('POST', '/api/venue-bookings', {
    token: validToken,
    body: { listingId: 'venue-1', startsAt: '2026-12-20T10:00:00Z', endsAt: '2026-12-20T12:00:00Z', slotType: 'hourly', guests: 10, addons: [], paymentMode: 'upi', idempotencyKey: BOOKING_UUID },
  });
  assertEquals(sandboxOk.status, 201);
});

Deno.test('PG payment intent checks role/mode/config and calls pg_create_payment_intent with server-side values', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('pg_create_payment_intent')) return [{ result: { intentId: 'intent-1', replayed: false } }];
    return [];
  };
  const response = await h.call('POST', '/api/pg/bookings/pg-booking-1/payment-intent', {
    token: validToken, body: { paymentMode: 'upi', idempotencyKey: 'idem-key-123456' },
  });
  assertEquals(response.status, 201);
  const rpc = h.queries.find((q) => q.sql.includes('pg_create_payment_intent'))!;
  assertEquals(rpc.params, ['pg-booking-1', 'upi', 'idem-key-123456', 'merchant@upi', 'BookOurSpace', '']);
  assertEquals(rpc.role, 'service_role');
  assertEquals(rpc.sub, USER_ID);

  const noVpa = new Harness({ BOS_UPI_MERCHANT_VPA: '' });
  noVpa.sqlHandler = h.sqlHandler;
  const vpaRes = await noVpa.call('POST', '/api/pg/bookings/pg-booking-1/payment-intent', { token: validToken, body: { paymentMode: 'upi', idempotencyKey: 'idem-key-123456' } });
  assertEquals(vpaRes.status, 503);
  assertEquals((await vpaRes.json()).error, 'MERCHANT_VPA_NOT_CONFIGURED');

  const badMode = await h.call('POST', '/api/pg/bookings/pg-booking-1/payment-intent', { token: validToken, body: { paymentMode: 'cash', idempotencyKey: 'idem-key-123456' } });
  assertEquals(badMode.status, 400);
});

Deno.test('service payment intent uses the reviewed RPC and customer transaction context', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('create_service_payment_intent')) return [{ result: { intentId: 'svc-intent-1', replayed: false } }];
    return [];
  };
  const response = await h.call('POST', '/api/services/bookings/11111111-1111-4111-8111-111111111111/payment-intent', {
    token: validToken,
    body: { merchantVpa: 'merchant@upi', merchantName: 'BookOurSpace', idempotencyKey: 'svc-key-1234' },
  });
  assertEquals(response.status, 201);
  const body = await response.json();
  assertEquals(body.intent.intentId, 'svc-intent-1');
  assertEquals(h.txContexts[0], { role: 'authenticated', sub: USER_ID });
  assert(h.queries.some((query) => query.sql.includes('create_service_payment_intent')));
});

Deno.test('stay payment intent status is owner/admin scoped and response-allowlisted', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.payment_intents')) return [{
      id: 'intent-1', booking_id: 'booking-1', status: 'verified', payment_mode: 'razorpay',
      amount_paise: 125000, currency: 'INR', provider: 'razorpay', provider_payment_id: 'pay-1',
      verified_at: '2026-12-15T00:00:00Z', refund_paise: null, expires_at: '2026-12-16T00:00:00Z',
      user_id: 'not-returned', raw_payload: 'not-returned',
    }];
    return [];
  };
  const response = await h.call('GET', '/api/payments/intents/intent-1', { token: validToken });
  assertEquals(response.status, 200);
  assertEquals(await response.json(), {
    ok: true, intentId: 'intent-1', bookingId: 'booking-1', status: 'verified',
    paymentMode: 'razorpay', amountPaise: 125000, currency: 'INR', provider: 'razorpay',
    providerPaymentId: 'pay-1', verifiedAt: '2026-12-15T00:00:00Z', refundPaise: null,
    expiresAt: '2026-12-16T00:00:00Z', paid: true,
  });
  assertEquals(h.txContexts[0], { role: 'authenticated', sub: USER_ID });
  assertMatch(h.queries.find((q) => q.sql.includes('from public.payment_intents'))!.sql, /user_id = auth\.uid\(\)/);

  const anonymous = await h.call('GET', '/api/payments/intents/intent-1');
  assertEquals(anonymous.status, 401);
  const missing = new Harness();
  missing.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [missing.profile()] : [];
  const notFound = await missing.call('GET', '/api/payments/intents/other-user-intent', { token: validToken });
  assertEquals(notFound.status, 404);
});

Deno.test('provider credential submission is owner-bound, validated and RLS-scoped', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider', full_name: 'Provider One' })];
    if (sql.includes('from public.service_category_configs')) return [{ id: 'pharmacy' }];
    if (sql.includes('insert into public.service_provider_credentials')) return [{
      id: BOOKING_UUID, provider_id: USER_ID, category_id: 'pharmacy', credential_type: 'pharmacy_license',
      license_number: 'LIC-123', issuing_authority: 'State Board', expires_on: '2028-01-01',
      document_reference: 'storage://bos-private-media/license.pdf', status: 'pending',
      reviewed_by: null, reviewed_at: null, review_note: null, created_at: '2026-12-15T00:00:00Z',
    }];
    return [];
  };
  const response = await h.call('POST', '/api/services/provider/credentials', {
    token: validToken,
    body: {
      credentialType: 'pharmacy_license', licenseNumber: 'LIC-123', categoryId: 'pharmacy',
      issuingAuthority: 'State Board', expiresOn: '2028-01-01', documentReference: 'storage://bos-private-media/license.pdf',
      role: 'admin', providerId: 'other-user',
    },
  });
  assertEquals(response.status, 201);
  const insert = h.queries.find((q) => q.sql.includes('insert into public.service_provider_credentials'))!;
  assertEquals(insert.role, 'authenticated');
  assertEquals(insert.sub, USER_ID);
  assert(insert.sql.includes('auth.uid()') || insert.params.includes(USER_ID));

  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile({ role: 'customer' })] : [];
  assertEquals((await customer.call('POST', '/api/services/provider/credentials', {
    token: validToken, body: { credentialType: 'other', licenseNumber: 'LIC-123' },
  })).status, 403);
  assertEquals((await h.call('POST', '/api/services/provider/credentials', {
    token: validToken, body: { credentialType: 'other', licenseNumber: 'x' },
  })).status, 400);
});

Deno.test('provider registration me provisions only the verified Google subject and reads its own registration', async () => {
  const h = new Harness();
  h.user = { ...h.user!, app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Google Provider', avatar_url: 'https://example.test/avatar.png' } };
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('private.provision_google_profile')) {
      assertEquals(params?.[0], 'Google Provider');
      assertEquals(params?.[1], 'https://example.test/avatar.png');
      return [{ id: USER_ID, email: 'provider@example.test', role: 'customer', account_status: 'active' }];
    }
    if (sql.includes('from public.provider_registration_requests')) return [{
      id: BOOKING_UUID, request_id: BOOKING_UUID, user_id: USER_ID, provider_type: 'services',
      business_name: 'Provider One', contact_phone: '+919000000000', city: 'Pune', area: 'Aundh',
      provider_kind: 'individual', service_categories: ['srv-cleaning'], skills: ['cleaning'],
      experience_years: 3, service_area: 'Pune', pricing_note: null, availability: { days: ['mon'] },
      status: 'pending', review_note: null, reviewed_by: null, reviewed_at: null,
      created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z',
    }];
    return [];
  };
  const response = await h.call('GET', '/api/provider/registrations/me', { token: validToken });
  assertEquals(response.status, 200);
  const body = await response.json();
  assertEquals(body.profile.role, 'customer');
  assertEquals(body.registration.userId, USER_ID);
  assertEquals(body.registration.businessName, 'Provider One');
  assert(!('email' in body.registration));

  const phone = new Harness();
  phone.user = { ...phone.user!, app_metadata: { provider: 'phone' } };
  assertEquals((await phone.call('GET', '/api/provider/registrations/me', { token: validToken })).status, 403);
});

Deno.test('platform settings access exposes only the active super-admin capability', async () => {
  const anon = new Harness();
  assertEquals((await anon.call('GET', '/api/platform-settings/access')).status, 200);
  assertEquals(await (await anon.call('GET', '/api/platform-settings/access')).json().then((body: any) => body.canManage), false);

  const admin = new Harness();
  admin.sqlHandler = async (sql) => sql.includes('is_super_admin')
    ? [{ one: 1 }]
    : [];
  const response = await admin.call('GET', '/api/platform-settings/access', { token: validToken });
  assertEquals(response.status, 200);
  assertEquals((await response.json()).canManage, true);
  assert(admin.queries.some((query) => query.sql.includes('auth.uid()')));
});

Deno.test('service delivery OTP routes preserve customer/provider role boundaries', async () => {
  const customer = new Harness();
  customer.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [customer.profile({ role: 'customer' })];
    if (sql.includes('create_delivery_otp')) return [{ code: '123456' }];
    return [];
  };
  const otp = await customer.call('POST', '/api/services/bookings/11111111-1111-4111-8111-111111111111/otp', { token: validToken });
  assertEquals(otp.status, 201);
  assertEquals((await otp.json()).code, '123456');

  const invalid = await customer.call('POST', '/api/services/bookings/11111111-1111-4111-8111-111111111111/verify-otp', {
    token: validToken, body: { code: '12' },
  });
  assertEquals(invalid.status, 400);
  assertEquals((await invalid.json()).error, 'OTP_INVALID');
});

Deno.test('service delivery confirmation requires provider or admin profile', async () => {
  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile({ role: 'customer' })] : [];
  const response = await customer.call('POST', '/api/services/bookings/11111111-1111-4111-8111-111111111111/confirm-delivery', { token: validToken });
  assertEquals(response.status, 403);
});

Deno.test('Razorpay payment intent reads the database amount and creates the order server-side', async () => {
  const h = new Harness({ RAZORPAY_KEY_ID: 'rzp_live_testkey', RAZORPAY_KEY_SECRET: 'live-secret', RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET });
  const orderRequest: { url?: string; init?: RequestInit } = {};
  h.fetchHandler = (async (input: RequestInfo | URL, init?: RequestInit) => {
    orderRequest.url = String(input); orderRequest.init = init;
    return new Response(JSON.stringify({ id: 'order_live_123' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('select b.total_paise, b.user_id')) return [{ total_paise: 125000, user_id: USER_ID }];
    if (sql.includes('pg_create_payment_intent')) return [{ result: { intentId: 'intent-rzp-1', replayed: false } }];
    return [];
  };
  const response = await h.call('POST', '/api/pg/bookings/pg-booking-1/payment-intent', {
    token: validToken, body: { paymentMode: 'razorpay', idempotencyKey: 'idem-key-123456' },
  });
  assertEquals(response.status, 201);
  assert(orderRequest.url, 'Razorpay order request was not made');
  assertEquals(orderRequest.url, 'https://api.razorpay.com/v1/orders');
  assertEquals(orderRequest.init?.method, 'POST');
  const sent = JSON.parse(String(orderRequest.init?.body));
  assertEquals(sent.amount, 125000);
  assertEquals(sent.currency, 'INR');
  const rpc = h.queries.find((q) => q.sql.includes('pg_create_payment_intent'))!;
  assertEquals(rpc.params[5], 'order_live_123');
  assertEquals(rpc.role, 'service_role');
  assertEquals(rpc.sub, USER_ID);
});

Deno.test('Razorpay webhook verifies raw-body HMAC, ignores unsupported events and binds idempotent settlement', async () => {
  const h = new Harness({ RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET });
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('pg_razorpay_settle_verified_payment')) return [{ result: { settled: true, replay: false } }];
    return [];
  };
  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 125000 } } },
  });
  const signature = await __test.hmacHex(RAZORPAY_SECRET, raw);
  const ok = await h.call('POST', '/api/pg/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': signature } });
  assertEquals(ok.status, 200);
  const rpc = h.queries.find((q) => q.sql.includes('pg_razorpay_settle_verified_payment'))!;
  assertEquals(rpc.params, ['razorpay:payment.captured:pay_1', 'order_1', 'payment.captured', 'pay_1', 125000, signature]);
  assertEquals(rpc.role, 'service_role');
  assert(!rpc.sub, 'webhooks are system events and must not set a user subject');

  // Replaying the same event produces the same event id and payload hash (RPC enforces idempotency).
  await h.call('POST', '/api/pg/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': signature } });
  const rpcReplay = h.queries.filter((q) => q.sql.includes('pg_razorpay_settle_verified_payment'))[1]!;
  assertEquals(rpcReplay.params.slice(0, 2), ['razorpay:payment.captured:pay_1', 'order_1']);

  const badSig = await h.call('POST', '/api/pg/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': '0'.repeat(64) } });
  assertEquals(badSig.status, 401);
  assertEquals((await badSig.json()).error, 'INVALID_WEBHOOK_SIGNATURE');

  const unsupportedRaw = JSON.stringify({ event: 'order.paid', payload: { payment: { entity: { id: 'pay_2', order_id: 'order_2', amount: 100 } } } });
  const unsupported = await h.call('POST', '/api/pg/payments/razorpay/webhook', { raw: unsupportedRaw, headers: { 'x-razorpay-signature': await __test.hmacHex(RAZORPAY_SECRET, unsupportedRaw) } });
  assertEquals(unsupported.status, 202);
  assertEquals((await unsupported.json()).ignored, true);

  const unconfigured = new Harness({ RAZORPAY_WEBHOOK_SECRET: '' });
  const unavailable = await unconfigured.call('POST', '/api/pg/payments/razorpay/webhook', { raw });
  assertEquals(unavailable.status, 503);
  assertEquals((await unavailable.json()).error, 'RAZORPAY_WEBHOOK_NOT_CONFIGURED');
});

Deno.test('provider sandbox webhook verifies canonical HMAC, settles and records intent status', async () => {
  const env = { BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET };
  const h = new Harness(env);
  h.sqlHandler = async (sql) => {
    if (sql.includes('pg_settle_verified_payment')) return [{ result: { settled: true } }];
    if (sql.includes('from public.payment_intents')) return [{ status: 'captured' }];
    return [];
  };
  const payload = { eventId: 'evt-1', intentId: 'intent-1', bookingId: 'pg-booking-1', eventType: 'payment.captured', provider: 'sandbox', providerPaymentId: 'pay_1', amountPaise: 50000 };
  const canonical = `${payload.eventId}|${payload.intentId}|${payload.bookingId}|${payload.eventType}|${payload.provider}|${payload.amountPaise}|${payload.providerPaymentId}`;
  const signature = await __test.hmacHex(SANDBOX_SECRET, canonical);
  const ok = await h.call('POST', '/api/pg/payments/provider-webhook', { body: payload, headers: { 'x-bos-signature': signature } });
  assertEquals(ok.status, 200);
  const body = await ok.json();
  assertEquals(body.intentStatus, 'captured');
  assertEquals(body.verified, true);
  const rpc = h.queries.find((q) => q.sql.includes('pg_settle_verified_payment'))!;
  assertEquals(rpc.params, ['evt-1', 'intent-1', 'pg-booking-1', 'payment.captured', 'sandbox', 'pay_1', 50000, signature]);
  assertEquals(rpc.role, 'service_role');

  const bad = await h.call('POST', '/api/pg/payments/provider-webhook', { body: payload, headers: { 'x-bos-signature': 'f'.repeat(64) } });
  assertEquals(bad.status, 401);

  const disabled = new Harness({ ...env, BOS_EDGE_RUNTIME_ENV: 'production' });
  const disabledRes = await disabled.call('POST', '/api/pg/payments/provider-webhook', { body: payload, headers: { 'x-bos-signature': signature } });
  assertEquals(disabledRes.status, 503);
  assertEquals((await disabledRes.json()).error, 'PAYMENT_PROVIDER_NOT_CONFIGURED');
});

Deno.test('auth/protected enforces server-derived roles while marketplace stays public', async () => {
  const h = new Harness();
  const publicMarket = await h.call('GET', '/api/auth/protected/marketplace');
  assertEquals(publicMarket.status, 200);
  assertEquals((await publicMarket.json()).publicRoute, true);

  h.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [h.profile()] : [];
  const customerAdmin = await h.call('GET', '/api/auth/protected/admin_console', { token: validToken });
  assertEquals(customerAdmin.status, 403);
  assertEquals((await customerAdmin.json()).error, 'FORBIDDEN_ADMIN_ONLY');
  const customerProvider = await h.call('GET', '/api/auth/protected/provider_portal', { token: validToken });
  assertEquals(customerProvider.status, 403);
  const profileOk = await h.call('GET', '/api/auth/protected/profile', { token: validToken });
  assertEquals(profileOk.status, 200);
  assertEquals((await profileOk.json()).allowed, true);
  const unauth = await h.call('GET', '/api/auth/protected/admin_console');
  assertEquals(unauth.status, 401);

  const provider = new Harness();
  provider.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [provider.profile({ role: 'provider' })] : [];
  const providerRes = await provider.call('GET', '/api/auth/protected/provider_portal', { token: validToken });
  assertEquals(providerRes.status, 200);
  assertEquals((await providerRes.json()).redirectTarget, 'provider_portal');
});

Deno.test('public config and marketplace reads use anon RLS, public cache headers and cursor validation', async () => {
  const h = new Harness();
  let listingParams: unknown[] = [];
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.platform_module_flags')) return [{ module_key: 'stays', is_enabled: true }];
    if (sql.includes('from public.platform_live_page_config')) return [{ id: 'v1', config: { hero: 'Book' }, published_at: '2026-12-14T10:00:00Z', published_by: null }];
    if (sql.includes('group by category_id')) return [{ id: 'stays', count: 2, subcategories: ['hotel'] }];
    if (sql.includes('from public.listings l') && sql.includes('order by l.updated_at')) {
      listingParams = params;
      return [{ id: 'lst-1', title: 'Stay', category_id: 'stays', subcategory: 'hotel', entity_type: 'stay', price: 1000, price_unit: 'night', provider_name: 'Host', status: 'active', is_verified: true, created_at: '2026-12-14T10:00:00Z', updated_at: '2026-12-14T10:00:00Z', payload: { provider: { name: 'Host', phone: '999' }, images: ['https://img/1.jpg'], contact: 'private' } }];
    }
    if (sql.includes('from public.media_assets')) return [];
    if (sql.includes('where l.id = $1')) return params[0] === 'nope' ? [] : [{ id: 'lst-1', title: 'Stay', category_id: 'stays', subcategory: 'hotel', entity_type: 'stay', price: 1000, price_unit: 'night', provider_name: 'Host', status: 'active', is_verified: true, created_at: '2026-12-14T10:00:00Z', updated_at: '2026-12-14T10:00:00Z', payload: { images: [] } }];
    return [];
  };
  const modules = await h.call('GET', '/api/modules');
  assertEquals(modules.status, 200);
  assertEquals((await modules.json()).modules[0].module_key, 'stays');
  const live = await h.call('GET', '/api/live-page-config');
  assertEquals(live.status, 200);
  const liveBody = await live.json();
  assertEquals(liveBody.published.versionId, 'v1');
  assertEquals(liveBody.otaSync.activeVersion, 'v1');
  assert(!('draft' in liveBody));

  const categories = await h.call('GET', '/api/marketplace/categories');
  assertEquals(categories.status, 200);
  assertEquals((await categories.json()).categories[0].id, 'stays');
  assertEquals(categories.headers.get('cache-control'), 'public, max-age=30, s-maxage=30, stale-while-revalidate=60');

  const listings = await h.call('GET', '/api/marketplace/listings?categoryId=stays&limit=10');
  assertEquals(listings.status, 200);
  const page = await listings.json();
  assertEquals(page.listings[0].id, 'lst-1');
  assertEquals(page.listings[0].attributes.contact, undefined, 'sensitive keys must be stripped');
  assertEquals(page.listings[0].attributes.images[0], 'https://img/1.jpg');
  assertEquals(listingParams[0], 'stays');
  assertEquals(listingParams[1], 10);
  const detail = await h.call('GET', '/api/marketplace/listings/lst-1');
  assertEquals(detail.status, 200);
  assertEquals((await detail.json()).listing.id, 'lst-1');
  const missing = await h.call('GET', '/api/marketplace/listings/nope');
  assertEquals(missing.status, 404);
  const badCursor = await h.call('GET', '/api/marketplace/listings?cursor=not-valid');
  assertEquals(badCursor.status, 400);
  assertEquals((await badCursor.json()).error, 'INVALID_LISTING_CURSOR');
});

Deno.test('notifications are authenticated, visibility-filtered and mark-read/clear stay scoped', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.notifications')) return [
      { id: 'n1', recipient_user_id: USER_ID, target_role: 'customer', title: 'Booked', message: 'Done', notif_type: 'booking', read_by: [], is_read: false, link_id: 'bk1', created_at: '2026-12-14T10:00:00Z' },
      { id: 'n2', recipient_user_id: null, target_role: 'all_users', title: 'Hello', message: 'All', notif_type: 'system', read_by: [USER_ID], is_read: false, link_id: null, created_at: '2026-12-14T09:00:00Z' },
    ];
    return [];
  };
  const list = await h.call('GET', '/api/notifications', { token: validToken });
  assertEquals(list.status, 200);
  const body = await list.json();
  assertEquals(body.notifications[0].read, false);
  assertEquals(body.notifications[1].read, true, 'read_by membership marks broadcast read for this user');
  const listQuery = h.queries.find((q) => q.sql.includes('from public.notifications'))!;
  assertEquals(listQuery.params.slice(1), ['customer', 'customers']);

  const read = await h.call('POST', '/api/notifications/read', { token: validToken, body: { id: 'n1' } });
  assertEquals(read.status, 200);
  const update = h.queries.find((q) => q.sql.includes('update public.notifications'))!;
  assertEquals(update.params, ['n1', USER_ID]);
  assertEquals(update.role, 'authenticated');

  const clear = await h.call('POST', '/api/notifications/clear', { token: validToken, body: {} });
  assertEquals(clear.status, 200);
  const del = h.queries.find((q) => q.sql.includes('delete from public.notifications'))!;
  assert(del.sql.includes('recipient_user_id = auth.uid()'));
  assert(!del.sql.includes('public.is_admin()'), 'non-admin must not delete broadcasts');

  const unauth = await h.call('GET', '/api/notifications');
  assertEquals(unauth.status, 401);
});

Deno.test('public service reads use reviewed RPCs/queries and config is env-only', async () => {
  const h = new Harness({ BOS_SERVICES_UPI_VPA: 'services@upi', BOS_SERVICES_UPI_NAME: 'BookOurSpace Services' });
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('service_listing_profile')) return [{ payload: { listingId: 'svc-1', title: 'Cleaning' } }];
    if (sql.includes('service_listing_slots')) return [{ slot_date: '2026-12-20', slot_start: '10:00', slot_end: '11:00', slot_label: '10:00', slot_key: 'k1', is_booked: false }];
    if (sql.includes('from public.service_reviews')) return [{ id: 'r1', booking_id: 'b1', listing_id: 'svc-1', rating: 5, comment: 'Great', created_at: '2026-12-14T10:00:00Z' }];
    return [];
  };
  const config = await h.call('GET', '/api/services/payment-config');
  assertEquals(config.status, 200);
  const cfg = await config.json();
  assertEquals(cfg.upi.vpa, 'services@upi');
  assertEquals(cfg.razorpay.configured, false);
  const profile = await h.call('GET', '/api/services/listings/svc-1/profile');
  assertEquals(profile.status, 200);
  assertEquals((await profile.json()).profile.title, 'Cleaning');
  const avail = await h.call('GET', '/api/services/listings/svc-1/availability?from=2026-12-20&to=2026-12-21');
  assertEquals(avail.status, 200);
  assertEquals((await avail.json()).slots[0].slotKey, 'k1');
  const badAvail = await h.call('GET', '/api/services/listings/svc-1/availability?from=2026-12-21&to=2026-12-20');
  assertEquals(badAvail.status, 400);
  const reviews = await h.call('GET', '/api/services/listings/svc-1/reviews');
  assertEquals(reviews.status, 200);
  assertEquals((await reviews.json()).reviews[0].rating, 5);
  const noProfile = new Harness();
  noProfile.sqlHandler = async () => [];
  const missing = await noProfile.call('GET', '/api/services/listings/nope/profile');
  assertEquals(missing.status, 404);
});

Deno.test('atomic booking uses server-side listing amount, advisory slot lock and reviewed RPC', async () => {
  const h = new Harness();
  let rpcParams: unknown[] = [];
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.listings where id = $1')) return [{ id: 'listing-1', title: 'Hall', price: 2500, owner_id: 'owner-1', payload: { provider: { id: 'prov-1' } }, category_id: 'venues', entity_type: 'venue' }];
    if (sql.includes('pg_advisory_xact_lock')) return [];
    if (sql.includes('from public.bookings where status')) return [];
    if (sql.includes('create_booking_atomic')) {
      rpcParams = params;
      return [{ result: { ok: true, idempotentReplay: false, bookingId: 'bk-1', status: 'confirmed', paymentStatus: 'pay_later' } }];
    }
    return [];
  };
  const ok = await h.call('POST', '/api/bookings/atomic', {
    token: validToken,
    body: { idempotencyKey: 'idem-key-123456', listingId: 'listing-1', scheduledDate: '2027-01-10', timeSlot: '10:00-11:00', totalAmount: 1, customerName: 'Test Customer', customerPhone: '9876543210', customerAddress: 'Mumbai', notes: 'note' },
  });
  const okBody = await ok.json();
  assertEquals(okBody.bookingId, 'bk-1');
  assertEquals(ok.status, 201);
  assertMatch(String(rpcParams[0]), /^bk-\d+-\d+$/);
  assertEquals(rpcParams[2], 'listing-1');
  assertEquals(rpcParams[3], 'Hall');
  assertEquals(rpcParams[5], 'Test Customer');
  assertEquals(rpcParams[10], 2500, 'server-derived listing price, not the client total');
  assertEquals(rpcParams[11], 'pay_later');
  assertEquals(rpcParams[18], 'note');
  const lock = h.queries.find((q) => q.sql.includes('pg_advisory_xact_lock'))!;
  assertEquals(lock.role, 'service_role');
  assertEquals(lock.params, ['listing-1::2027-01-10::10:00-11:00']);

  const paid = await h.call('POST', '/api/bookings/atomic', { token: validToken, body: { idempotencyKey: 'idem-key-123456', listingId: 'listing-1', scheduledDate: '2027-01-10', timeSlot: '10:00-11:00', paymentMode: 'pay_qr' } });
  assertEquals(paid.status, 402);
  const movie = await h.call('POST', '/api/bookings/atomic', { token: validToken, body: { idempotencyKey: 'idem-key-123456', listingId: 'listing-1', scheduledDate: '2027-01-10', timeSlot: '10:00', seats: ['A1'] } });
  assertEquals(movie.status, 410);

  const conflict = new Harness();
  conflict.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [conflict.profile()];
    if (sql.includes('from public.listings where id = $1')) return [{ id: 'listing-1', title: 'Hall', price: 2500, owner_id: 'owner-1', payload: {}, category_id: 'venues', entity_type: 'venue' }];
    if (sql.includes('pg_advisory_xact_lock')) return [];
    if (sql.includes('from public.bookings where status')) return [{ id: 'existing-bk' }];
    return [];
  };
  const conflictRes = await conflict.call('POST', '/api/bookings/atomic', { token: validToken, body: { idempotencyKey: 'idem-key-123456', listingId: 'listing-1', scheduledDate: '2027-01-10', timeSlot: '10:00' } });
  assertEquals(conflictRes.status, 409);
  assertEquals((await conflictRes.json()).conflictingBookingId, 'existing-bk');
});

Deno.test('stay checkout supports pay_after_service and Razorpay order creation with guest attachment', async () => {
  const baseHandler = (h: Harness, calls: { params?: unknown[] }) => async (sql: string, params: unknown[]) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.listings l join public.stay_properties p')) return [{ status: 'active', payload: { stayLifecycle: 'approved' }, is_active: true, is_verified: true, verified_by: 'admin-1', owner_verified: true }];
    if (sql.includes('stay_price_quote')) return [{ total_paise: 500000 }];
    if (sql.includes('create_stay_checkout')) {
      calls.params = params;
      return [{ payload: { ok: true, replayed: false, bookingId: 'stay-bk-1', intentId: 'intent-1', status: 'pay_after_service' } }];
    }
    if (sql.includes('attach_stay_booking_guest_details')) return [];
    return [];
  };
  const h = new Harness();
  const calls: { params?: unknown[] } = {};
  h.sqlHandler = baseHandler(h, calls);
  const ok = await h.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', units: 1, paymentMode: 'pay_after_service', idempotencyKey: 'stay-idem-key-123', guestName: 'Test Customer', guestEmail: 'customer@example.test', guestPhone: '9876543210', guests: 2, guestAddress: 'Mumbai' },
  });
  assertEquals(ok.status, 201);
  assertEquals(calls.params?.slice(0, 7), ['stay-1', ROOM_TYPE_ID, '2027-01-10', '2027-01-12', 1, 'pay_after_service', 'stay-idem-key-123']);
  const attach = h.queries.find((q) => q.sql.includes('attach_stay_booking_guest_details'))!;
  assertEquals(attach.role, 'authenticated');
  assertEquals(attach.params, ['stay-bk-1', 'customer@example.test', 2, 'Mumbai']);

  const rzp = new Harness({ RAZORPAY_KEY_ID: 'rzp_live_test', RAZORPAY_KEY_SECRET: 'live-secret', RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET });
  const rzpCalls: { params?: unknown[] } = {};
  rzp.sqlHandler = baseHandler(rzp, rzpCalls);
  rzp.fetchHandler = (async () => new Response(JSON.stringify({ id: 'order_stay_1' }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  const online = await rzp.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', units: 1, paymentMode: 'razorpay', idempotencyKey: 'stay-idem-key-456', guestName: 'Test Customer', guestEmail: 'customer@example.test', guestPhone: '9876543210', guests: 2 },
  });
  assertEquals(online.status, 201);
  assertEquals(rzpCalls.params?.[5], 'razorpay');
  assertEquals(rzpCalls.params?.[10], 'order_stay_1');

  const mismatch = await h.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', paymentMode: 'pay_after_service', idempotencyKey: 'stay-idem-key-789', guestName: 'Test Customer', guestEmail: 'other@example.test', guestPhone: '9876543210' },
  });
  assertEquals(mismatch.status, 403);
  assertEquals((await mismatch.json()).error, 'GUEST_EMAIL_MISMATCH');

  const unconfigured = new Harness();
  unconfigured.sqlHandler = baseHandler(unconfigured, {});
  const unavailable = await unconfigured.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', paymentMode: 'razorpay', idempotencyKey: 'stay-idem-key-000', guestName: 'Test Customer', guestEmail: 'customer@example.test', guestPhone: '9876543210' },
  });
  assertEquals(unavailable.status, 503);
});

Deno.test('stay Razorpay webhook verifies HMAC, keys refunds by refund id and settles via provider-event RPC', async () => {
  const h = new Harness({ RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET });
  let calls: unknown[][] = [];
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('settle_stay_provider_event')) { calls.push(params); return [{ payload: { status: 'verified', bookingId: 'stay-bk-1' } }]; }
    return [];
  };
  const raw = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 500000 } } } });
  const sig = await __test.hmacHex(RAZORPAY_SECRET, raw);
  const ok = await h.call('POST', '/api/stays/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': sig } });
  assertEquals(ok.status, 200);
  assertEquals(calls[0], ['razorpay:stay:payment.captured:pay_1', 'payment.captured', 'razorpay', null, 'order_1', 'pay_1', 500000, sig]);
  const bad = await h.call('POST', '/api/stays/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': '0'.repeat(64) } });
  assertEquals(bad.status, 401);
  const refundRaw = JSON.stringify({ event: 'refund.processed', payload: { refund: { entity: { id: 'rf_1', payment_id: 'pay_1', amount: 100000 } } } });
  const refund = await h.call('POST', '/api/stays/payments/razorpay/webhook', { raw: refundRaw, headers: { 'x-razorpay-signature': await __test.hmacHex(RAZORPAY_SECRET, refundRaw) } });
  assertEquals(refund.status, 200);
  assertEquals(calls[1]?.[0], 'razorpay:stay:refund.processed:rf_1');
  assertEquals(calls[1]?.[1], 'refund.succeeded');
  const unconfigured = new Harness({ RAZORPAY_WEBHOOK_SECRET: '' });
  const res = await unconfigured.call('POST', '/api/stays/payments/razorpay/webhook', { raw });
  assertEquals(res.status, 503);
});

Deno.test('stay cancellation and Razorpay verification use reviewed RPCs and server-side signatures', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('stay_cancel_booking')) return [{ result: { ok: true, released: true, refundPaise: 250000, refundPolicy: '50%' } }];
    return [];
  };
  const cancelled = await h.call('POST', '/api/stays/bookings/stay-bk-1/cancel', { token: validToken, body: {} });
  assertEquals(cancelled.status, 200);
  assertEquals((await cancelled.json()).refundPaise, 250000);

  const rzp = new Harness({ RAZORPAY_KEY_ID: 'rzp_live_test', RAZORPAY_KEY_SECRET: 'live-secret', RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET });
  const calls: unknown[][] = [];
  rzp.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.payment_intents')) return [{ id: 'intent-1', amount_paise: 500000, provider_order_id: 'order_1', status: 'pending' }];
    if (sql.includes('settle_stay_provider_event')) { calls.push(params); return [{ payload: { status: 'verified', bookingId: 'stay-bk-1' } }]; }
    return [];
  };
  rzp.fetchHandler = (async () => new Response(JSON.stringify({ id: 'pay_1', status: 'captured', amount: 500000, order_id: 'order_1' }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch;
  const sig = await __test.hmacHex('live-secret', 'order_1|pay_1');
  const verified = await rzp.call('POST', '/api/stays/payments/razorpay/verify', { token: validToken, body: { intentId: 'intent-1', razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1', razorpaySignature: sig } });
  assertEquals(verified.status, 200);
  assertEquals(calls[0]?.[0], 'razorpay:stay:checkout:pay_1');
  assertEquals(calls[0]?.[7], sig);
  const badSig = await rzp.call('POST', '/api/stays/payments/razorpay/verify', { token: validToken, body: { intentId: 'intent-1', razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1', razorpaySignature: '0'.repeat(64) } });
  assertEquals(badSig.status, 401);
  // Cross-user payment access: the intent lookup is scoped to auth.uid().
  const otherUser = new Harness({ RAZORPAY_KEY_ID: 'rzp_live_test', RAZORPAY_KEY_SECRET: 'live-secret', RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET });
  otherUser.sqlHandler = async () => [];
  const crossUser = await otherUser.call('POST', '/api/stays/payments/razorpay/verify', { token: validToken, body: { intentId: 'intent-1', razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1', razorpaySignature: sig } });
  assertEquals(crossUser.status, 404);
  assertEquals((await crossUser.json()).error, 'PAYMENT_INTENT_NOT_FOUND');
  const unconfigured = new Harness();
  const res = await unconfigured.call('POST', '/api/stays/payments/razorpay/verify', { token: validToken, body: {} });
  assertEquals(res.status, 503);
});

Deno.test('services and venue sandbox webhooks verify HMAC and settle only through reviewed RPCs', async () => {
  const svcEnv = { BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET };
  const svc = new Harness(svcEnv);
  const svcCalls: unknown[][] = [];
  svc.sqlHandler = async (sql, params) => {
    if (sql.includes('settle_service_payment')) { svcCalls.push(params); return [{ payload: { verified: true, bookingId: 'svc-bk-1' } }]; }
    if (sql.includes('refund_service_payment')) { svcCalls.push(params); return [{ payload: { refunded: true } }]; }
    return [];
  };
  const raw = JSON.stringify({ eventId: 'evt-1', intentId: 'intent-1', eventType: 'payment.captured', providerPaymentId: 'pay_1', amountPaise: 50000 });
  const sig = await __test.hmacHex(SANDBOX_SECRET, 'evt-1|intent-1|payment.captured|50000|pay_1');
  const ok = await svc.call('POST', '/api/services/payments/sandbox/webhook', { raw, headers: { 'x-bos-signature': sig } });
  assertEquals(ok.status, 200);
  assertEquals(svcCalls[0], ['evt-1', 'intent-1', 'pay_1', 50000, sig]);
  const bad = await svc.call('POST', '/api/services/payments/sandbox/webhook', { raw, headers: { 'x-bos-signature': 'f'.repeat(64) } });
  assertEquals(bad.status, 401);

  const venueEnv = { BOS_EDGE_RUNTIME_ENV: 'test', BOS_VENUE_PAYMENT_SANDBOX: '1', BOS_VENUE_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET };
  const venue = new Harness(venueEnv);
  const venueCalls: unknown[][] = [];
  venue.sqlHandler = async (sql, params) => {
    if (sql.includes('venue_settle_verified_payment')) { venueCalls.push(params); return [{ result: { settled: true } }]; }
    return [];
  };
  const venueRaw = JSON.stringify({ eventId: 'evt-v1', intentId: BOOKING_UUID, bookingId: BOOKING_UUID, eventType: 'payment.captured', providerReference: 'pay_v1', amountPaise: 100000 });
  const venueSig = await __test.hmacHex(SANDBOX_SECRET, venueRaw);
  const venueRes = await venue.call('POST', '/api/venue-payments/sandbox/webhook', { raw: venueRaw, headers: { 'x-bos-sandbox-signature': venueSig } });
  assertEquals(venueRes.status, 200);
  assertEquals(venueCalls[0]?.[0], 'evt-v1');
  assertEquals(String(venueCalls[0]?.[6]).length, 64);
  const wrongSig = await venue.call('POST', '/api/venue-payments/sandbox/webhook', { raw: venueRaw, headers: { 'x-bos-sandbox-signature': 'f'.repeat(64) } });
  assertEquals(wrongSig.status, 401);
  const prod = new Harness({ BOS_EDGE_RUNTIME_ENV: 'production' });
  const notFound = await prod.call('POST', '/api/venue-payments/sandbox/webhook', { raw: venueRaw, headers: { 'x-bos-sandbox-signature': venueSig } });
  assertEquals(notFound.status, 404);
});

Deno.test('venue payment intent is sandbox-gated, owner-scoped and provider-matched', async () => {
  const env = { BOS_EDGE_RUNTIME_ENV: 'test', BOS_VENUE_PAYMENT_SANDBOX: '1', BOS_VENUE_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET };
  const h = new Harness(env);
  const future = new Date(Date.parse('2026-12-14T12:00:00Z') + 3600_000).toISOString();
  const booking = { id: BOOKING_UUID, customer_user_id: USER_ID, status: 'pending_payment', payment_mode: 'upi', total_paise: 100000, hold_expires_at: future };
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.venue_bookings where id')) return [booking];
    if (sql.includes('from public.venue_payment_intents where booking_id')) return [];
    if (sql.includes('insert into public.venue_payment_intents')) return [{ id: 'vp-intent-1', amount_paise: 100000, expires_at: future }];
    return [];
  };
  const ok = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/payment-intent`, { token: validToken, body: { provider: 'sandbox' } });
  assertEquals(ok.status, 201);
  assertEquals((await ok.json()).intent.id, 'vp-intent-1');
  const insert = h.queries.find((q) => q.sql.includes('insert into public.venue_payment_intents'))!;
  assertEquals(insert.params[4], 100000);
  const mismatch = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/payment-intent`, { token: validToken, body: { provider: 'razorpay' } });
  assertEquals(mismatch.status, 409);
  const expired = new Harness(env);
  expired.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [expired.profile()];
    if (sql.includes('from public.venue_bookings where id')) return [{ ...booking, hold_expires_at: '2026-12-14T12:00:00Z' }];
    return [];
  };
  const expiredRes = await expired.call('POST', `/api/venue-bookings/${BOOKING_UUID}/payment-intent`, { token: validToken, body: { provider: 'sandbox' } });
  assertEquals(expiredRes.status, 409);
  const disabled = new Harness({ BOS_EDGE_RUNTIME_ENV: 'production' });
  const disabledRes = await disabled.call('POST', `/api/venue-bookings/${BOOKING_UUID}/payment-intent`, { token: validToken, body: { provider: 'sandbox' } });
  assertEquals(disabledRes.status, 503);
});

Deno.test('admin PG routes enforce admin/super-admin authorization and call reviewed audit/money RPCs', async () => {
  const h = new Harness();
  let superAdmin = true;
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: superAdmin }];
    if (sql.includes('pg_admin_booking_overview')) return [{ result: { bookings: [{ id: 'pg-bk-1' }] } }];
    if (sql.includes('from public.pg_admin_audit')) return [{ id: 1, bookingId: 'pg-bk-1', action: 'adjust', reason: 'x', detail: {}, actorRole: 'admin', createdAt: '2026-12-14T10:00:00Z' }];
    if (sql.includes('from public.stay_audit_events')) return [{ event: 'booking.created', detail: { bookingId: 'pg-bk-1' }, created_at: '2026-12-14T10:00:00Z' }];
    if (sql.includes('pg_admin_adjust_booking')) return [{ result: { id: 'pg-bk-1', status: 'cancelled' } }];
    if (sql.includes('pg_admin_waive_fee')) return [{ result: { id: 'pg-bk-1', waivedPaise: 5000 } }];
    if (sql.includes('pg_admin_approve_refund')) return [{ result: { id: 'pg-bk-1', refundPaise: 5000 } }];
    return [];
  };
  const overview = await h.call('GET', '/api/admin/pg/bookings?limit=20', { token: validToken });
  assertEquals(overview.status, 200);
  assertEquals((await overview.json()).bookings[0].id, 'pg-bk-1');
  const audit = await h.call('GET', '/api/admin/pg/audit?bookingId=pg-bk-1', { token: validToken });
  assertEquals(audit.status, 200);
  assertEquals((await audit.json()).events[0].action, 'adjust');
  const trail = await h.call('GET', '/api/pg/bookings/pg-bk-1/audit-trail', { token: validToken });
  assertEquals(trail.status, 200);
  assertEquals((await trail.json()).events[0].event, 'booking.created');
  const adjust = await h.call('POST', '/api/admin/pg/bookings/pg-bk-1/adjust', { token: validToken, body: { action: 'cancel', reason: 'fraud review' } });
  assertEquals(adjust.status, 200);
  const waive = await h.call('POST', '/api/admin/pg/bookings/pg-bk-1/waive-fee', { token: validToken, body: { amountPaise: 5000, reason: 'service recovery credit' } });
  assertEquals(waive.status, 200);
  const refund = await h.call('POST', '/api/admin/pg/bookings/pg-bk-1/approve-refund', { token: validToken, body: { amountPaise: 5000, reason: 'approved refund request' } });
  assertEquals(refund.status, 200);

  superAdmin = false;
  const deniedWaive = await h.call('POST', '/api/admin/pg/bookings/pg-bk-1/waive-fee', { token: validToken, body: { amountPaise: 5000, reason: 'service recovery credit' } });
  assertEquals(deniedWaive.status, 403);
  assertEquals((await deniedWaive.json()).error, 'SUPER_ADMIN_REQUIRED');
  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile()] : [];
  const forbidden = await customer.call('GET', '/api/admin/pg/bookings', { token: validToken });
  assertEquals(forbidden.status, 403);
  const shortReason = await h.call('POST', '/api/admin/pg/bookings/pg-bk-1/adjust', { token: validToken, body: { action: 'cancel', reason: '' } });
  assertEquals(shortReason.status, 400);
});

Deno.test('admin user management requires current admin and maps role/status/verify actions to manage_user_access', async () => {
  const h = new Harness();
  const calls: unknown[][] = [];
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    if (sql.includes('manage_user_access')) {
      calls.push(params);
      return [{ id: BOOKING_UUID, email: 'target@example.test', role: 'provider', account_status: 'active', verified: true }];
    }
    return [];
  };
  const list = await h.call('GET', '/api/admin/users', { token: validToken });
  assertEquals(list.status, 200);
  assertEquals((await list.json()).users[0].role, 'admin');
  const role = await h.call('PATCH', `/api/admin/users/${BOOKING_UUID}/role`, { token: validToken, body: { role: 'provider', reason: 'approved provider' } });
  assertEquals(role.status, 200);
  assertEquals(calls[0].slice(0, 2), [BOOKING_UUID, 'set_provider']);
  const status = await h.call('PATCH', `/api/admin/users/${BOOKING_UUID}/status`, { token: validToken, body: { status: 'suspended', reason: 'policy breach' } });
  assertEquals(status.status, 200);
  assertEquals(calls[1][1], 'suspend');
  const verify = await h.call('PATCH', `/api/admin/users/${BOOKING_UUID}/verify`, { token: validToken, body: { verified: true, reason: 'documents checked' } });
  assertEquals(verify.status, 200);
  assertEquals(calls[2][1], 'verify');
  const short = await h.call('PATCH', `/api/admin/users/${BOOKING_UUID}/role`, { token: validToken, body: { role: 'admin', reason: 'x' } });
  assertEquals(short.status, 400);
  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile()] : [];
  const denied = await customer.call('GET', '/api/admin/users', { token: validToken });
  assertEquals(denied.status, 403);
});

Deno.test('venue actions, reschedule, disputes and class cancellation are role-gated and RPC-backed', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('venue_booking_action')) return [{ booking: { id: BOOKING_UUID, status: 'cancelled' } }];
    if (sql.includes('venue_owner_reschedule_booking')) return [{ booking: { id: BOOKING_UUID, starts_at: '2027-01-10T10:00:00Z' } }];
    if (sql.includes('venue_open_dispute')) return [{ dispute: { id: BOOKING_UUID, reason: 'service not as described' } }];
    if (sql.includes('venue_resolve_dispute')) return [{ dispute: { id: BOOKING_UUID, status: 'resolved' } }];
    if (sql.includes('class_cancel_enrollment')) return [{ result: { alreadyCancelled: false, refundPercent: 100, refundAmount: 500 } }];
    return [];
  };
  const accepted = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/actions`, { token: validToken, body: { action: 'cancel', reason: 'changed plans' } });
  assertEquals(accepted.status, 200);
  assertEquals((await accepted.json()).booking.status, 'cancelled');
  const override = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/actions`, { token: validToken, body: { action: 'admin_override', reason: 'admin override reason' } });
  assertEquals(override.status, 403);
  const badAction = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/actions`, { token: validToken, body: { action: 'explode' } });
  assertEquals(badAction.status, 400);
  const reschedule = await h.call('PATCH', `/api/provider/venue-bookings/${BOOKING_UUID}/reschedule`, { token: validToken, body: { startsAt: '2027-01-10T10:00:00Z', endsAt: '2027-01-10T12:00:00Z', slotType: 'hourly' } });
  assertEquals(reschedule.status, 403, 'customer cannot reschedule provider bookings');
  const provider = new Harness();
  provider.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [provider.profile({ role: 'provider' })];
    if (sql.includes('venue_owner_reschedule_booking')) return [{ booking: { id: BOOKING_UUID } }];
    return [];
  };
  const rescheduleOk = await provider.call('PATCH', `/api/provider/venue-bookings/${BOOKING_UUID}/reschedule`, { token: validToken, body: { startsAt: '2027-01-10T10:00:00Z', endsAt: '2027-01-10T12:00:00Z', slotType: 'hourly' } });
  assertEquals(rescheduleOk.status, 200);
  const dispute = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/disputes`, { token: validToken, body: { reason: 'service not as described' } });
  assertEquals(dispute.status, 201);
  const shortDispute = await h.call('POST', `/api/venue-bookings/${BOOKING_UUID}/disputes`, { token: validToken, body: { reason: 'short' } });
  assertEquals(shortDispute.status, 400);
  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('venue_resolve_dispute')) return [{ dispute: { id: BOOKING_UUID, status: 'resolved' } }];
    return [];
  };
  const resolved = await admin.call('POST', `/api/admin/venue-disputes/${BOOKING_UUID}/resolve`, { token: validToken, body: { resolution: 'full refund approved' } });
  assertEquals(resolved.status, 200);
  const cancel = await h.call('POST', `/api/classes/enrollments/${BOOKING_UUID}/cancel`, { token: validToken, body: { reason: 'schedule conflict' } });
  assertEquals(cancel.status, 200);
  assertEquals((await cancel.json()).refundAmount, 500);
  const badId = await h.call('POST', '/api/classes/enrollments/not-a-uuid/cancel', { token: validToken, body: {} });
  assertEquals(badId.status, 400);
});

Deno.test('stay checkout creates direct UPI QR and falls back to Razorpay order on QR failure', async () => {
  const base = (h: Harness, calls: { params?: unknown[] }) => async (sql: string, params: unknown[]) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.listings l join public.stay_properties p')) return [{ status: 'active', payload: { stayLifecycle: 'approved' }, is_active: true, is_verified: true, verified_by: 'admin-1', owner_verified: true }];
    if (sql.includes('stay_price_quote')) return [{ total_paise: 500000 }];
    if (sql.includes('create_stay_checkout')) { calls.params = params; return [{ payload: { ok: true, replayed: false, bookingId: 'stay-bk-1', status: 'pending' } }]; }
    if (sql.includes('attach_stay_booking_guest_details')) return [];
    return [];
  };
  const upiEnv = { BOS_EDGE_RUNTIME_ENV: 'test', BOS_UPI_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET, BOS_UPI_MERCHANT_VPA: 'merchant@upi' };
  const h = new Harness(upiEnv);
  const calls: { params?: unknown[] } = {};
  h.sqlHandler = base(h, calls);
  const qr = await h.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', units: 1, paymentMode: 'upi', idempotencyKey: 'stay-idem-key-123', guestName: 'Test Customer', guestEmail: 'customer@example.test', guestPhone: '9876543210' },
  });
  assertEquals(qr.status, 201);
  assertEquals(calls.params?.[5], 'upi');
  assertMatch(String(calls.params?.[10]), /^qr_sandbox_/);
  assertMatch(String(calls.params?.[11]), /^upi:\/\/pay\?/);
  assertEquals(calls.params?.[12], null);

  const rzpEnv = { RAZORPAY_KEY_ID: 'rzp_live_test', RAZORPAY_KEY_SECRET: 'live-secret', RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET, BOS_UPI_QR_ENABLED: '1', BOS_UPI_MERCHANT_VPA: 'merchant@upi' };
  const rzp = new Harness(rzpEnv);
  const rzpCalls: { params?: unknown[] } = {};
  rzp.sqlHandler = base(rzp, rzpCalls);
  const requests: Array<{ url: string; body: any }> = [];
  rzp.fetchHandler = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), body: JSON.parse(String(init?.body || '{}')) });
    return new Response(JSON.stringify({ id: 'qr_live_1', image_url: 'https://cdn/qr.png' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const liveQr = await rzp.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', units: 1, paymentMode: 'upi', idempotencyKey: 'stay-idem-key-456', guestName: 'Test Customer', guestEmail: 'customer@example.test', guestPhone: '9876543210' },
  });
  assertEquals(liveQr.status, 201);
  assertEquals(requests[0].url, 'https://api.razorpay.com/v1/payments/qr_codes');
  assertEquals(requests[0].body.payment_amount, 500000);
  assertEquals(rzpCalls.params?.[10], 'qr_live_1');
  assertEquals(rzpCalls.params?.[12], 'https://cdn/qr.png');

  // QR provider failure falls back to Razorpay Checkout order when ready.
  const fallback = new Harness(rzpEnv);
  const fallbackCalls: { params?: unknown[] } = {};
  fallback.sqlHandler = base(fallback, fallbackCalls);
  fallback.fetchHandler = (async (input: RequestInfo | URL) => {
    if (String(input).includes('/payments/qr_codes')) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify({ id: 'order_fallback_1' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const fallbackRes = await fallback.call('POST', '/api/stays/checkout', {
    token: validToken,
    body: { listingId: 'stay-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2027-01-10', checkOut: '2027-01-12', units: 1, paymentMode: 'upi', idempotencyKey: 'stay-idem-key-789', guestName: 'Test Customer', guestEmail: 'customer@example.test', guestPhone: '9876543210' },
  });
  assertEquals(fallbackRes.status, 201);
  assertEquals(fallbackCalls.params?.[5], 'razorpay');
  assertEquals(fallbackCalls.params?.[10], 'order_fallback_1');
});

Deno.test('stay refund enforces admin, eligibility, idempotency, Razorpay pending/failure and duplicate protection', async () => {
  const future = new Date(Date.parse('2026-12-14T12:00:00Z') + 72 * 3600_000).toISOString().slice(0, 10);
  const base = (h: Harness, state: { status?: string; checkIn?: string; calls?: unknown[][] }, sandbox = true) => async (sql: string, params: unknown[]) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    if (sql.includes('from public.payment_intents pi')) return [{ id: 'intent-1', amount_paise: 500000, status: state.status || 'verified', provider: sandbox ? 'upi_sandbox' : 'razorpay', provider_payment_id: 'pay_1', provider_order_id: 'order_1', refund_paise: null, check_in: state.checkIn || future }];
    if (sql.includes('refund_stay_payment')) { state.calls?.push(params); return [{ payload: { status: 'refunded', refundAmount: Number(params[2]) } }]; }
    if (sql.includes('settle_stay_provider_event')) { state.calls?.push(params); return [{ payload: { status: 'refunded' } }]; }
    return [];
  };
  const h = new Harness({ BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET });
  const state: { calls?: unknown[][] } = { calls: [] };
  h.sqlHandler = base(h, state);
  const full = await h.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(full.status, 200);
  assertEquals(state.calls?.[0]?.[2], 500000, 'full refund when check-in is >=48h away');

  const half = new Harness({ BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET });
  const halfState: { calls?: unknown[][] } = { calls: [] };
  half.sqlHandler = base(half, { ...halfState, checkIn: '2026-12-16' });
  const halfRes = await half.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(halfRes.status, 200);
  // 30h away → 50% of 500000 = 250000 (date-only check-in uses 12:00 IST).
  assertEquals(half.queries.find((q) => q.sql.includes('refund_stay_payment'))?.params[2], 250000);

  const late = new Harness({ BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET });
  late.sqlHandler = base(late, { checkIn: '2026-12-15' });
  const lateRes = await late.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(lateRes.status, 409);
  assertEquals((await lateRes.json()).error, 'NO_REFUND_DUE');

  const duplicate = new Harness({ BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET });
  duplicate.sqlHandler = base(duplicate, { status: 'refunded' });
  const dupRes = await duplicate.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(dupRes.status, 409);
  assertEquals((await dupRes.json()).error, 'REFUND_ALREADY_PROCESSED');

  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile()] : [];
  const denied = await customer.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(denied.status, 403);

  const rzpEnv = { RAZORPAY_KEY_ID: 'rzp_live_test', RAZORPAY_KEY_SECRET: 'live-secret', RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET };
  const rzp = new Harness(rzpEnv);
  const rzpState: { calls?: unknown[][] } = { calls: [] };
  rzp.sqlHandler = base(rzp, rzpState, false);
  const idempotencyHeaders: string[] = [];
  let refundStatus = 'processed';
  rzp.fetchHandler = (async (input: RequestInfo | URL, init?: RequestInit) => {
    idempotencyHeaders.push(String((init?.headers as Record<string, string>)?.['X-Razorpay-Idempotency-Key'] || ''));
    if (refundStatus === 'pending') return new Response(JSON.stringify({ id: 'rfnd_pending_1', payment_id: 'pay_1', amount: 500000, currency: 'INR', status: 'pending' }), { status: 200, headers: { 'content-type': 'application/json' } });
    if (refundStatus === 'fail') return new Response('{}', { status: 500 });
    return new Response(JSON.stringify({ id: 'rfnd_ok_1', payment_id: 'pay_1', amount: 500000, currency: 'INR', status: 'processed' }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const ok = await rzp.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(ok.status, 200);
  assertEquals(idempotencyHeaders[0], 'stay-refund:intent-1');
  assertEquals(rzpState.calls?.[0]?.[0], 'razorpay:stay:refund.processed:rfnd_ok_1');

  refundStatus = 'pending';
  const pending = await rzp.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(pending.status, 202);
  assertEquals((await pending.json()).status, 'pending_provider_refund');
  assertEquals(rzpState.calls?.length, 1, 'pending provider refund must not settle/mark refunded');

  refundStatus = 'fail';
  const failed = await rzp.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(failed.status, 502);

  const timeout = new Harness(rzpEnv);
  timeout.sqlHandler = base(timeout, {}, false);
  timeout.fetchHandler = (async () => { throw new Error('timeout'); }) as typeof fetch;
  const timeoutRes = await timeout.call('POST', '/api/payments/intents/intent-1/refund', { token: validToken, body: {} });
  assertEquals(timeoutRes.status, 502);
  assertEquals((await timeoutRes.json()).error, 'RAZORPAY_UNREACHABLE');
});

Deno.test('service refund is admin-only, sandbox-gated, server-priced and rejects duplicate/completed bookings', async () => {
  const env = { BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET };
  const h = new Harness(env);
  const calls: unknown[][] = [];
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    if (sql.includes('from public.service_payment_intents')) return [{ id: 'svc-intent-1', amount: 500, status: 'verified', booking_status: 'accepted' }];
    if (sql.includes('refund_service_payment')) { calls.push(params); return [{ payload: { status: 'refunded', refundAmount: 50000 } }]; }
    return [];
  };
  const ok = await h.call('POST', `/api/services/bookings/${BOOKING_UUID}/refund`, { token: validToken, body: {} });
  assertEquals(ok.status, 200);
  assertEquals(calls[0]?.[2], 50000, 'server-derived full refund in paise');
  assertEquals(calls[0]?.[1], 'svc-intent-1');

  const completed = new Harness(env);
  completed.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [completed.profile({ role: 'admin' })] : [{ id: 'svc-intent-1', amount: 500, status: 'verified', booking_status: 'completed' }];
  const completedRes = await completed.call('POST', `/api/services/bookings/${BOOKING_UUID}/refund`, { token: validToken, body: {} });
  assertEquals(completedRes.status, 409);
  assertEquals((await completedRes.json()).error, 'COMPLETED_JOB_REFUND_REQUIRES_PROVIDER');

  const unverified = new Harness(env);
  unverified.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [unverified.profile({ role: 'admin' })] : [{ id: 'svc-intent-1', amount: 500, status: 'pending', booking_status: 'accepted' }];
  const unverifiedRes = await unverified.call('POST', `/api/services/bookings/${BOOKING_UUID}/refund`, { token: validToken, body: {} });
  assertEquals(unverifiedRes.status, 409);

  const alreadyRefunded = new Harness(env);
  alreadyRefunded.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [alreadyRefunded.profile({ role: 'admin' })] : [{ id: 'svc-intent-1', amount: 500, status: 'refunded', booking_status: 'cancelled' }];
  const duplicateRes = await alreadyRefunded.call('POST', `/api/services/bookings/${BOOKING_UUID}/refund`, { token: validToken, body: {} });
  assertEquals(duplicateRes.status, 409);
  assertEquals((await duplicateRes.json()).error, 'PAYMENT_NOT_VERIFIED');

  const customer = new Harness(env);
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile()] : [];
  const denied = await customer.call('POST', `/api/services/bookings/${BOOKING_UUID}/refund`, { token: validToken, body: {} });
  assertEquals(denied.status, 403);

  const prod = new Harness({ BOS_EDGE_RUNTIME_ENV: 'production' });
  const notConfigured = await prod.call('POST', `/api/services/bookings/${BOOKING_UUID}/refund`, { token: validToken, body: {} });
  assertEquals(notConfigured.status, 503);
  const badId = await h.call('POST', '/api/services/bookings/not-a-uuid/refund', { token: validToken, body: {} });
  assertEquals(badId.status, 404);
});

Deno.test('service booking actions route validates input, ignores client authority fields and maps RPC errors', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('service_booking_transition_for_actor')) {
      return [{ result: { booking: { id: BOOKING_UUID, status: 'cancelled', paymentStatus: 'settled' }, idempotent: false, action: 'cancel', fromStatus: 'requested', toStatus: 'cancelled', actorRole: 'customer', refundEligible: true, auditEventId: 'evt-1' } }];
    }
    return [];
  };
  const cancelled = await h.call('POST', `/api/services/bookings/${BOOKING_UUID}/actions`, {
    token: validToken,
    body: { action: 'cancel', reason: 'plans changed', actorId: 'spoofed', role: 'admin', status: 'completed', paymentStatus: 'refunded' },
  });
  assertEquals(cancelled.status, 200);
  const body = await cancelled.json();
  assertEquals(body.idempotent, false);
  assertEquals(body.refundEligible, true);
  const call = h.queries.find((q) => q.sql.includes('service_booking_transition_for_actor'))!;
  assertEquals(call.params, [BOOKING_UUID, 'cancel', 'plans changed', null, null]);

  const provider = new Harness();
  provider.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [provider.profile({ role: 'provider' })];
    if (sql.includes('service_booking_transition_for_actor')) return [{ result: { booking: { id: BOOKING_UUID, status: 'accepted' }, idempotent: true, action: 'accept', fromStatus: 'accepted', toStatus: 'accepted' } }];
    return [];
  };
  const replay = await provider.call('POST', `/api/services/bookings/${BOOKING_UUID}/actions`, { token: validToken, body: { action: 'accept' } });
  assertEquals(replay.status, 200);
  assertEquals((await replay.json()).idempotent, true);

  const reschedule = new Harness();
  reschedule.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [reschedule.profile({ role: 'provider' })];
    if (sql.includes('service_booking_transition_for_actor')) return [{ result: { booking: { id: BOOKING_UUID, scheduledDate: '2027-08-01', timeSlot: '10:00' }, idempotent: false } }];
    return [];
  };
  const moved = await reschedule.call('POST', `/api/services/bookings/${BOOKING_UUID}/actions`, { token: validToken, body: { action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '10:00' } });
  assertEquals(moved.status, 200);
  const rescheduleCall = reschedule.queries.find((q) => q.sql.includes('service_booking_transition_for_actor'))!;
  assertEquals(rescheduleCall.params.slice(3), ['2027-08-01', '10:00']);

  for (const [payload, status] of [
    [{ action: 'explode' }, 400],
    [{ action: 'reject' }, 400],
    [{ action: 'cancel', reason: 'x' }, 400],
    [{ action: 'reschedule', scheduledDate: 'nope', timeSlot: '10:00' }, 400],
    [{ action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '' }, 400],
    [{ action: 'accept', reason: 'x'.repeat(501) }, 400],
  ] as const) {
    const res = await h.call('POST', `/api/services/bookings/${BOOKING_UUID}/actions`, { token: validToken, body: payload });
    assertEquals(res.status, status);
  }
  const unauth = await new Harness().call('POST', `/api/services/bookings/${BOOKING_UUID}/actions`, { body: { action: 'accept' } });
  assertEquals(unauth.status, 401);

  for (const [code, status] of [
    ['BOOKING_FORBIDDEN', 403], ['PROVIDER_ACTION_REQUIRED', 403], ['RESCHEDULE_PROVIDER_ONLY', 403],
    ['BOOKING_STATE_CONFLICT', 409], ['CUSTOMER_CANCEL_WINDOW_CLOSED', 409], ['BOOKING_EXPIRED', 409],
    ['SERVICE_SLOT_ALREADY_BOOKED', 409], ['ADMIN_APPROVAL_REQUIRED', 409], ['LICENSED_PHARMACY_REQUIRED', 409],
    ['OTP_REQUIRED_FOR_CONFIRMATION', 409], ['SERVICE_DOCUMENTS_NOT_VERIFIED', 409],
  ] as const) {
    const err = new Harness();
    err.sqlHandler = async (sql) => {
      if (sql.includes('from public.profiles')) return [err.profile({ role: 'provider' })];
      if (sql.includes('service_booking_transition_for_actor')) throw Object.assign(new Error(code), { code: 'P0001' });
      return [];
    };
    const res = await err.call('POST', `/api/services/bookings/${BOOKING_UUID}/actions`, { token: validToken, body: { action: 'accept' } });
    assertEquals(res.status, status, code);
    assertEquals((await res.json()).error, code);
  }
});

Deno.test('database errors map to safe HTTP codes without leaking raw SQL details', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('pg_create_booking')) throw Object.assign(new Error('PG_BOOKING_NOT_PAYABLE'), { code: 'P0001' });
    return [];
  };
  const response = await h.call('POST', '/api/pg/bookings', {
    token: validToken, body: { listingId: 'listing-1', roomTypeId: ROOM_TYPE_ID, moveIn: '2027-01-10', months: 6, beds: 1, occupants: 1, idempotencyKey: 'idem-key-123456' },
  });
  assertEquals(response.status, 409);
  assertEquals((await response.json()).error, 'PG_BOOKING_NOT_PAYABLE');

  const secretLeak = new Harness();
  secretLeak.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [secretLeak.profile()];
    throw new Error('password authentication failed for secret-user');
  };
  const leakRes = await secretLeak.call('POST', '/api/pg/bookings', {
    token: validToken, body: { listingId: 'listing-1', roomTypeId: ROOM_TYPE_ID, moveIn: '2027-01-10', months: 6, beds: 1, occupants: 1, idempotencyKey: 'idem-key-123456' },
  });
  assertEquals(leakRes.status, 500);
  const leakBody = await leakRes.json();
  assertEquals(leakBody.error, 'API_OPERATION_FAILED');
  assert(!JSON.stringify(leakBody).includes('password'));
});
