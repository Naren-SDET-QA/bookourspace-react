import { assertEquals, assert } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createGateway, __test, type AuthUser, type GatewayDeps, type GatewayEnv, type SqlClient } from './handler.ts';
import { REMAINING_ROUTE_INVENTORY } from './remainingRoutes.ts';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '55555555-5555-4555-8555-555555555555';
const LISTING_ID = 'pg-listing-owned-1';
const BLOCK_ID = '22222222-2222-4222-8222-222222222222';
const CAMPAIGN_ID = '33333333-3333-4333-8333-333333333333';
const BOOKING_ID = '44444444-4444-4444-8444-444444444444';
const HMAC_SECRET = 'test-rate-limit-hmac-secret-0123456789abcdef';
const PROXY_SECRET = 'edge-proxy-secret-for-tests-0123456789';
const RAZORPAY_SECRET = 'razorpay-webhook-secret-for-tests-0123456789';

type QueryCall = { sql: string; params: unknown[]; role: string; sub?: string };

class Harness {
  env: GatewayEnv;
  deps: GatewayDeps;
  queries: QueryCall[] = [];
  sqlHandler: (sql: string, params: unknown[], role: string) => Promise<unknown[]> = async () => [];
  user: AuthUser = {
    id: USER_ID, email: 'customer@example.test', app_metadata: { provider: 'google' }, user_metadata: {},
  };

  constructor(env: Partial<GatewayEnv> = {}) {
    this.env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon-key-test',
      SUPABASE_PROJECT_ID: 'projectref123', BOS_SERVER_HMAC_SECRET: HMAC_SECRET,
      BOS_EDGE_PROXY_SECRET: PROXY_SECRET, BOS_EDGE_RUNTIME_ENV: 'production',
      RAZORPAY_WEBHOOK_SECRET: RAZORPAY_SECRET, ...env,
    };
    const self = this;
    this.deps = {
      env: this.env,
      fetch: (async () => new Response('{}')) as typeof fetch,
      now: () => Date.parse('2026-12-16T12:00:00.000Z'),
      async verifyUser(token: string) { return token === 'valid-token' ? self.user : null; },
      async logout() { return 'revoked'; },
      async consumeRateLimit() { return { allowed: true, retryAfterSeconds: 1, remaining: 99 }; },
      async withTransaction(ctx, run) {
        const client: SqlClient = {
          async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
            self.queries.push({ sql, params, role: ctx.role, sub: ctx.sub });
            return { rows: (await self.sqlHandler(sql, params, ctx.role)) as T[] };
          },
          async setRole(role, sub) { self.queries.push({ sql: `setRole:${role}`, params: [sub], role, sub }); },
        };
        return run(client);
      },
    };
  }

  gateway() { return createGateway(this.deps); }

  async call(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string>; raw?: string } = {}) {
    const headers: Record<string, string> = { 'x-bos-edge-proxy-secret': PROXY_SECRET, ...(opts.headers || {}) };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    let body: BodyInit | undefined;
    if (opts.raw !== undefined) {
      body = opts.raw;
      headers['content-type'] = headers['content-type'] || 'application/json';
    } else if (opts.body !== undefined) {
      body = JSON.stringify(opts.body);
      headers['content-type'] = 'application/json';
    }
    return this.gateway()(new Request(`https://edge.test${path}`, { method, headers, body }));
  }

  profile(overrides: Record<string, unknown> = {}) {
    return {
      id: USER_ID, email: 'customer@example.test', full_name: 'Test User', phone: '+919876543210',
      role: 'customer', account_status: 'active', avatar_url: '', ...overrides,
    };
  }
}

const tok = { token: 'valid-token' };

Deno.test('Movies V1 booking and seat routes stay unregistered', async () => {
  const h = new Harness();
  for (const [method, path] of [
    ['POST', '/api/seats/hold'],
    ['GET', '/api/seats/locks'],
    ['POST', '/api/seats/release'],
    ['POST', '/api/movies/bookings/abc/cancel'],
    ['GET', '/api/movies/my-bookings'],
    ['GET', '/api/movies/inventory'],
  ] as const) {
    const res = await h.call(method, path, method === 'GET' ? {} : { body: {} });
    assertEquals(res.status, 404);
    assertEquals((await res.json()).error, 'API_ROUTE_NOT_FOUND');
  }
});

Deno.test('local-dev, demo and HMAC session minting stay fail-closed on Edge', async () => {
  const h = new Harness();
  assertEquals((await h.call('POST', '/api/auth/local-dev/session', { body: { role: 'admin' } })).status, 404);
  assertEquals((await h.call('POST', '/api/dev/demo-session', { body: { role: 'guest' } })).status, 404);
  const session = await h.call('POST', '/api/auth/session', { body: {} });
  assertEquals(session.status, 410);
  assertEquals((await session.json()).error, 'SESSION_MINTING_DISABLED');
  const superMint = await h.call('POST', '/api/auth/super-admin/session', { body: {} });
  assertEquals(superMint.status, 403);
});

Deno.test('GET /api/auth/google/url never mints a session token', async () => {
  const h = new Harness();
  const res = await h.call('GET', '/api/auth/google/url');
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.ok, true);
  assertEquals(body.authProvider, 'google');
  assert(String(body.url).includes('/auth/v1/authorize?provider=google'));
  assertEquals('sessionToken' in body, false);
});

Deno.test('public login branding falls back to defaults when the table is missing', async () => {
  const h = new Harness();
  h.sqlHandler = async () => { throw Object.assign(new Error('relation login_branding_config does not exist'), { code: '42P01' }); };
  const res = await h.call('GET', '/api/login-branding');
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.ok, true);
  assertEquals(body.source, 'defaults');
  assertEquals(body.published.heading, 'Login with Mobile Number');
  assertEquals(body.meta.updatedBy, null);
});

Deno.test('GET movies showtimes is public discovery and hides empty/hidden rows', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    assert(sql.includes('is_visible is true'));
    return [{
      id: 'scr-1', cinema_listing_id: 'movie-1', cinema_title: 'AMB', movie_title: 'RRR',
      show_date: '2026-12-20', screen_name: 'Screen 1', city: 'Hyderabad', area: 'Gachibowli',
      pincode: '500032', showtimes: ['10:30 AM'], format: '4K', sound_system: 'Atmos',
      is_visible: true, updated_at: '2026-12-16T00:00:00Z',
    }];
  };
  const res = await h.call('GET', '/api/movies/showtimes?city=Hyderabad');
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.count, 1);
  assertEquals(body.screens[0].movieTitle, 'RRR');
  assertEquals(h.queries[0].role, 'anon');
});

Deno.test('provider PG block delete requires ownership and deactivates under RLS', async () => {
  const h = new Harness();
  const unauth = await h.call('DELETE', `/api/provider/pg/listings/${LISTING_ID}/blocks/${BLOCK_ID}`);
  assertEquals(unauth.status, 401);
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('from public.stay_blocks b')) return [{ id: BLOCK_ID }];
    if (sql.includes('update public.stay_blocks set is_active = false')) return [{ id: BLOCK_ID }];
    return [];
  };
  const ok = await h.call('DELETE', `/api/provider/pg/listings/${LISTING_ID}/blocks/${BLOCK_ID}`, tok);
  assertEquals(ok.status, 200);
  assertEquals((await ok.json()).removed, true);
  const stranger = new Harness();
  stranger.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [stranger.profile({ role: 'provider', id: OTHER_ID })];
    return [];
  };
  stranger.user = { ...stranger.user, id: OTHER_ID };
  const denied = await stranger.call('DELETE', `/api/provider/pg/listings/${LISTING_ID}/blocks/${BLOCK_ID}`, tok);
  assertEquals(denied.status, 403);
});

Deno.test('service booking create uses listing price and never trusts client payment status', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'customer' })];
    if (sql.includes('from public.listings l')) {
      return [{ id: 'svc-1', title: 'Deep clean', owner_id: OTHER_ID, category_id: 'cat-1', subcategory: '', price: 1499, price_unit: 'job', status: 'active', entity_type: 'service', business_id: null }];
    }
    if (sql.includes('insert into public.service_bookings')) {
      return [{ id: BOOKING_ID, listing_id: 'svc-1', payment_status: 'due', status: 'requested', amount: 1499 }];
    }
    return [];
  };
  const created = await h.call('POST', '/api/services/bookings', {
    ...tok,
    body: {
      listingId: 'svc-1', idempotencyKey: BOOKING_ID, scheduledDate: '2026-12-20',
      timeSlot: '10:00 AM', serviceAddress: '12 MG Road Hyderabad', customerPhone: '+919876543210',
      paymentMode: 'pay_after_service', amount: 1, paymentStatus: 'verified',
    },
  });
  assertEquals(created.status, 201);
  const insert = h.queries.find((q) => q.sql.includes('insert into public.service_bookings'));
  assertEquals(insert?.params.includes(1499), true);
  assertEquals(insert?.params.includes('due'), false);
  assert(insert?.sql.includes("'due'"));
  assert(insert?.sql.includes("'requested'"));
});

Deno.test('ads public projection and admin lifecycle use ads_server after authorization', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('from public.ad_campaigns') && sql.includes("status = 'published'")) {
      return [{ id: CAMPAIGN_ID, placement: 'top_spotlight', target_section: 'all', headline: 'H', subheadline: 'S', cta_text: 'Go', cta_url_or_query: '#pg', image_ref: '/assets/a.png', badge_text: null, target_city: null }];
    }
    if (sql.includes('insert into public.ad_campaigns')) {
      return [{
        id: CAMPAIGN_ID, campaign_name: 'Winter', advertiser_name: 'BOS', placement: 'top_spotlight',
        target_section: 'all', target_city: null, target_audience: 'all_users', headline: 'Headline',
        subheadline: 'Sub', cta_text: 'Book', cta_url_or_query: '#pg', image_ref: '/assets/brand/x.webp',
        badge_text: null, start_at: '2026-12-16T00:00:00Z', end_at: '2026-12-31T00:00:00Z', status: 'draft',
        revision: 1, created_at: '2026-12-16T00:00:00Z', updated_at: '2026-12-16T00:00:00Z', published_at: null, archived_at: null,
      }];
    }
    return [];
  };
  const publicAds = await h.call('GET', '/api/ads?section=pg_hostels');
  assertEquals(publicAds.status, 200);
  assert(h.queries.some((q) => q.sql.includes('set local role bookourspace_ads_server')));
  const created = await h.call('POST', '/api/admin/ads', {
    ...tok,
    body: {
      campaignName: 'Winter', advertiserName: 'BOS', placement: 'top_spotlight', targetSection: 'all',
      targetAudience: 'all_users', headline: 'Headline', subheadline: 'Subheadline text', ctaText: 'Book',
      ctaUrlOrQuery: '#pg', imageRef: '/assets/brand/x.webp', startAt: '2026-12-20', endAt: '2026-12-31',
    },
  });
  assertEquals(created.status, 200);
  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile({ role: 'customer' })] : [];
  const forbidden = await customer.call('POST', '/api/admin/ads', { ...tok, body: { campaignName: 'X' } });
  assertEquals(forbidden.status, 403);
});

Deno.test('generic Razorpay webhook verifies HMAC and never trusts client payment status', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('pg_razorpay_settle_verified_payment')) return [{ result: { ok: true, settled: true, status: 'verified' } }];
    return [];
  };
  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 50000 } } },
  });
  const signature = await __test.hmacHex(RAZORPAY_SECRET, raw);
  const ok = await h.call('POST', '/api/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': signature } });
  assertEquals(ok.status, 200);
  const body = await ok.json();
  assertEquals(body.verified, true);
  const upper = await h.call('POST', '/api/payments/webhook', { raw, headers: { 'x-razorpay-signature': signature.toUpperCase() } });
  assertEquals(upper.status, 200);
  const bad = await h.call('POST', '/api/payments/razorpay/webhook', { raw, headers: { 'x-razorpay-signature': '0'.repeat(64) } });
  assertEquals(bad.status, 401);
  const verify = await h.call('POST', '/api/payments/razorpay/verify', {
    ...tok,
    body: { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: await __test.hmacHex('razorpay-key-secret-for-tests-0123456', 'order_1|pay_1') },
  });
  assertEquals(verify.status, 503);
});

Deno.test('hosted database snapshot/migration/retention stay owner-gated', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    return [];
  };
  const res = await h.call('POST', '/api/super-admin/database/backup-snapshot', { ...tok, body: { reason: 'Need a dump' } });
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'HOSTED_DATABASE_OPERATION_FORBIDDEN');
  assert(h.queries.some((q) => q.sql.includes('insert into public.super_admin_audit_events')));
});

Deno.test('Provider B cannot read Provider A isolation bookings (auth.uid scope)', async () => {
  const a = new Harness();
  a.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [a.profile({ role: 'provider' })];
    if (sql.includes('from public.bookings')) return [{ id: BOOKING_ID, listing_id: 'stay-a', status: 'confirmed', payment_status: 'verified' }];
    if (sql.includes('from public.service_bookings')) return [];
    return [];
  };
  const own = await a.call('GET', '/api/isolation/bookings', tok);
  assertEquals(own.status, 200);
  assert((a.queries.find((q) => q.sql.includes('from public.bookings'))?.sql || '').includes('user_id = auth.uid()'));
  const b = new Harness();
  b.user = { ...b.user, id: OTHER_ID };
  b.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [b.profile({ id: OTHER_ID, role: 'provider' })];
    return [];
  };
  const other = await b.call('GET', '/api/isolation/bookings', tok);
  assertEquals(other.status, 200);
  assertEquals((await other.json()).bookings.length, 0);
  assertEquals(b.queries.find((q) => q.sql.includes('from public.bookings'))?.sub, OTHER_ID);
});

Deno.test('media finalize refuses non-owners and does not skip byte validation', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('from public.media_assets')) return [];
    return [];
  };
  const missing = await h.call('POST', '/api/media/finalize', { ...tok, body: { id: BLOCK_ID } });
  assertEquals(missing.status, 404);
  const ready = new Harness();
  ready.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [ready.profile({ role: 'provider' })];
    if (sql.includes('from public.media_assets')) {
      return [{ id: BLOCK_ID, owner_id: USER_ID, processing_status: 'ready', bucket_id: 'bos-public-media', media_kind: 'image', parent_type: 'provider_listing', parent_id: 'listing-1' }];
    }
    return [];
  };
  const already = await ready.call('POST', '/api/media/finalize', { ...tok, body: { id: BLOCK_ID } });
  assertEquals(already.status, 200);
  assertEquals((await already.json()).processingStatus, 'ready');

  const other = new Harness();
  other.user = { ...other.user, id: OTHER_ID };
  other.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [other.profile({ id: OTHER_ID, role: 'provider' })];
    if (sql.includes('from public.media_assets')) {
      assert(sql.includes('owner_id = auth.uid()'));
      assertEquals(params[0], BLOCK_ID);
      return [];
    }
    return [];
  };
  const stolen = await other.call('POST', '/api/media/finalize', { ...tok, body: { id: BLOCK_ID } });
  assertEquals(stolen.status, 404);
  assertEquals((await stolen.json()).error, 'MEDIA_ASSET_NOT_FOUND');
  assertEquals(other.queries.some((q) => /update|delete/i.test(q.sql) && q.sql.includes('media_assets')), false);
});

Deno.test('fail-closed remaining routes keep production contracts', async () => {
  const h = new Harness();
  assertEquals((await h.call('POST', '/api/auth/phone/authenticate', { body: {} })).status, 503);
  assertEquals((await h.call('POST', '/api/ai/quick-book', { body: {} })).status, 503);
  assertEquals((await h.call('POST', '/api/payments/create-intent', { ...tok, body: {} })).status, 503);
  assertEquals((await h.call('POST', '/api/payments/webhook-settle', { body: {} })).status, 410);
  const upi = await h.call('POST', '/api/payments/verify-upi', { ...tok, body: { intentId: 'intent-1', utrNumber: 'UTR1234567890' } });
  assertEquals(upi.status, 200);
  assertEquals((await upi.json()).verified, false);
  const pass = await h.call('POST', '/api/passes/verify', { ...tok, body: { passCode: 'ABC' } });
  assertEquals(pass.status, 410);
  assertEquals((await pass.json()).error, 'MOVIES_V1_DISPLAY_ONLY');
  const maps = await h.call('POST', '/api/locations/external/autocomplete', {
    body: { input: 'Hyderabad', sessionToken: BLOCK_ID },
  });
  assertEquals(maps.status, 503);
});

Deno.test('admin-only remaining writes refuse customers', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [h.profile({ role: 'customer' })] : [];
  assertEquals((await h.call('POST', '/api/sms/send', { ...tok, body: { to: '+9198', body: 'hi' } })).status, 403);
  assertEquals((await h.call('POST', '/api/notifications/send', { ...tok, body: { title: 'Hello', message: 'World' } })).status, 403);
  assertEquals((await h.call('GET', '/api/isolation/admin-summary', tok)).status, 403);
  assertEquals((await h.call('GET', '/api/admin/login-branding', tok)).status, 403);
  const screen = await h.call('PUT', '/api/movies/screens', { ...tok, body: { id: 'scr-1', screenName: 'IMAX' } });
  assertEquals(screen.status, 403);
});

Deno.test('Google authenticate returns the verified profile and never mints HMAC', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [h.profile({ role: 'customer' })] : [];
  const res = await h.call('POST', '/api/auth/google/authenticate', tok);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.authenticated, true);
  assertEquals(body.authProvider, 'google');
  assertEquals('sessionToken' in body, false);
});

Deno.test('Razorpay create-order uses database total_paise and rejects client amount mismatch', async () => {
  const unauth = new Harness({ RAZORPAY_KEY_ID: 'rzp_test_1', RAZORPAY_KEY_SECRET: 'razorpay-key-secret-for-tests-0123456' });
  assertEquals((await unauth.call('POST', '/api/payments/razorpay/create-order', { body: { bookingId: BOOKING_ID } })).status, 401);
  const missingKeys = new Harness();
  missingKeys.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [missingKeys.profile({ role: 'customer' })] : [];
  assertEquals((await missingKeys.call('POST', '/api/payments/razorpay/create-order', { ...tok, body: { bookingId: BOOKING_ID } })).status, 503);

  const h = new Harness({ RAZORPAY_KEY_ID: 'rzp_test_1', RAZORPAY_KEY_SECRET: 'razorpay-key-secret-for-tests-0123456' });
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'customer' })];
    if (sql.includes('from public.bookings')) {
      return [{ id: BOOKING_ID, user_id: USER_ID, total_paise: 50000, payment_status: 'pending_verification' }];
    }
    return [];
  };
  const mismatch = await h.call('POST', '/api/payments/razorpay/create-order', {
    ...tok, body: { bookingId: BOOKING_ID, amountPaise: 1 },
  });
  assertEquals(mismatch.status, 400);
  assertEquals((await mismatch.json()).error, 'PAYMENT_AMOUNT_MISMATCH');

  const stranger = new Harness({ RAZORPAY_KEY_ID: 'rzp_test_1', RAZORPAY_KEY_SECRET: 'razorpay-key-secret-for-tests-0123456' });
  stranger.user = { ...stranger.user, id: OTHER_ID };
  stranger.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [stranger.profile({ id: OTHER_ID, role: 'customer' })];
    return [];
  };
  const foreign = await stranger.call('POST', '/api/payments/razorpay/create-order', {
    ...tok, body: { bookingId: BOOKING_ID, amountPaise: 50000 },
  });
  assertEquals(foreign.status, 404);

  const stayBooking = new Harness({ RAZORPAY_KEY_ID: 'rzp_test_1', RAZORPAY_KEY_SECRET: 'razorpay-key-secret-for-tests-0123456' });
  let razorpayCalled = false;
  stayBooking.deps.fetch = (async () => {
    razorpayCalled = true;
    return new Response(JSON.stringify({ id: 'order_should_not_exist' }), { status: 200 });
  }) as typeof fetch;
  stayBooking.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [stayBooking.profile({ role: 'customer' })];
    if (sql.includes('from public.bookings')) {
      return [{ id: BOOKING_ID, user_id: USER_ID, total_paise: 50000, payment_status: 'pending_verification', source: 'stay_booking' }];
    }
    return [];
  };
  const moduleRoute = await stayBooking.call('POST', '/api/payments/razorpay/create-order', {
    ...tok, body: { bookingId: BOOKING_ID, amountPaise: 50000, idempotencyKey: 'idem-stay-order-1' },
  });
  assertEquals(moduleRoute.status, 409);
  assertEquals((await moduleRoute.json()).error, 'MODULE_PAYMENT_ROUTE_REQUIRED');
  assertEquals(razorpayCalled, false);

  const persist = new Harness({ RAZORPAY_KEY_ID: 'rzp_test_1', RAZORPAY_KEY_SECRET: 'razorpay-key-secret-for-tests-0123456' });
  persist.deps.fetch = (async () => new Response(JSON.stringify({ id: 'order_live_pg_1' }), { status: 200 })) as typeof fetch;
  persist.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [persist.profile({ role: 'customer' })];
    if (sql.includes('from public.bookings')) {
      return [{ id: BOOKING_ID, user_id: USER_ID, total_paise: 50000, payment_status: 'pending_verification', source: 'pg_booking' }];
    }
    if (sql.includes('pg_create_payment_intent')) {
      return [{ result: { ok: true, replayed: false, intentId: 'pi_pg_1', amountPaise: 50000 } }];
    }
    return [];
  };
  const created = await persist.call('POST', '/api/payments/razorpay/create-order', {
    ...tok, body: { bookingId: BOOKING_ID, amountPaise: 50000, idempotencyKey: 'idem-pg-order-1' },
  });
  assertEquals(created.status, 201);
  const createdBody = await created.json();
  assertEquals(createdBody.intentId, 'pi_pg_1');
  assertEquals(createdBody.razorpayOrderId, 'order_live_pg_1');
  assertEquals(createdBody.amountInPaise, 50000);
  assert(persist.queries.some((q) => q.sql.includes('pg_create_payment_intent')));
  assert(persist.queries.some((q) => q.sql === 'setRole:service_role'));
});

Deno.test('admin ad lifecycle, login branding and super-admin booking mutations stay role-gated', async () => {
  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile({ role: 'customer' })] : [];
  assertEquals((await customer.call('POST', `/api/admin/ads/${CAMPAIGN_ID}/publish`, { ...tok, body: { expectedRevision: 1 } })).status, 403);
  assertEquals((await customer.call('PUT', '/api/admin/login-branding', { ...tok, body: { config: { heading: 'X' } } })).status, 403);
  assertEquals((await customer.call('POST', '/api/super-admin/bookings/action', { ...tok, body: { bookingId: BOOKING_ID, action: 'cancel', reason: 'Need a refund path' } })).status, 403);

  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('from public.ad_campaigns')) {
      return [{
        id: CAMPAIGN_ID, campaign_name: 'Winter', advertiser_name: 'BOS', placement: 'top_spotlight',
        target_section: 'all', target_city: null, target_audience: 'all_users', headline: 'Headline',
        subheadline: 'Sub', cta_text: 'Book', cta_url_or_query: '#pg', image_ref: '/assets/brand/x.webp',
        badge_text: null, start_at: '2026-12-16T00:00:00Z', end_at: '2026-12-31T00:00:00Z', status: 'draft',
        revision: 1, created_at: '2026-12-16T00:00:00Z', updated_at: '2026-12-16T00:00:00Z', published_at: null, archived_at: null,
      }];
    }
    return [];
  };
  const pause = await admin.call('POST', `/api/admin/ads/${CAMPAIGN_ID}/pause`, { ...tok, body: { expectedRevision: 1 } });
  assertEquals(pause.status, 409);
  assertEquals((await pause.json()).error, 'INVALID_LIFECYCLE_TRANSITION');
  const note = await admin.call('POST', '/api/super-admin/bookings/action', {
    ...tok, body: { bookingId: BOOKING_ID, action: 'note', reason: 'Recorded by super admin' },
  });
  assertEquals(note.status, 200);
  const cancel = await admin.call('POST', '/api/super-admin/bookings/action', {
    ...tok, body: { bookingId: BOOKING_ID, action: 'cancel', reason: 'Need module RPC instead' },
  });
  assertEquals(cancel.status, 409);
  assertEquals((await cancel.json()).error, 'SUPER_ADMIN_BOOKING_MUTATION_REQUIRES_MODULE_RPC');
});

Deno.test('cancellation quote is owner-scoped and never uses a client-supplied refund amount', async () => {
  const h = new Harness();
  assertEquals((await h.call('POST', '/api/bookings/cancellation-quote', { body: { bookingId: BOOKING_ID, refundAmount: 9999 } })).status, 401);
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'customer' })];
    if (sql.includes('from public.bookings')) {
      return [{ id: BOOKING_ID, status: 'confirmed', payment_status: 'verified', total_paise: 100000, check_in: '2026-12-20', user_id: USER_ID, owner_user_id: OTHER_ID }];
    }
    return [];
  };
  const quote = await h.call('POST', '/api/bookings/cancellation-quote', { ...tok, body: { bookingId: BOOKING_ID, refundAmount: 1 } });
  assertEquals(quote.status, 200);
  const body = await quote.json();
  assertEquals(body.quote.totalAmount, 1000);
  assertEquals(body.quote.refundAmount, 1000);
});

Deno.test('remaining inventory stays registered and fail-closed without an authenticated session', async () => {
  const h = new Harness();
  assertEquals(REMAINING_ROUTE_INVENTORY.length, 62);
  for (const [method, pattern] of REMAINING_ROUTE_INVENTORY) {
    const path = pattern
      .replace(':id', CAMPAIGN_ID)
      .replace(':screenId', 'scr-1')
      .replace(':ticketId', BLOCK_ID)
      .replace(':listingId', LISTING_ID)
      .replace(':blockId', BLOCK_ID)
      .replace(':orderId', 'order_1');
    const res = await h.call(method, path, method === 'GET' ? {} : { body: {} });
    const payload = await res.json().catch(() => ({}));
    assertEquals(res.status === 404 && payload.error === 'API_ROUTE_NOT_FOUND', false, `${method} ${pattern} unregistered`);
    assert(res.status !== 500, `${method} ${pattern} returned 500 ${JSON.stringify(payload)}`);
  }
});

Deno.test('remaining payment history, billing and admin mutations refuse customers and strangers', async () => {
  const unauth = new Harness();
  assertEquals((await unauth.call('GET', '/api/payments/razorpay/history')).status, 401);
  assertEquals((await unauth.call('GET', '/api/payments/razorpay/order-status/order_1')).status, 401);
  assertEquals((await unauth.call('GET', '/api/billing/records')).status, 401);

  const customer = new Harness();
  customer.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customer.profile({ role: 'customer' })] : [];
  assertEquals((await customer.call('GET', '/api/billing/records', tok)).status, 403);
  assertEquals((await customer.call('POST', '/api/billing/run-cycle', { ...tok, body: {} })).status, 403);
  assertEquals((await customer.call('POST', '/api/admin/login-branding/publish', { ...tok, body: {} })).status, 403);
  const support = await customer.call('POST', '/api/movies/support', { ...tok, body: { category: 'other', message: 'Need help with a listing' } });
  assertEquals(support.status, 201);
  assertEquals((await customer.call('PATCH', `/api/movies/support/${BLOCK_ID}`, { ...tok, body: { status: 'resolved' } })).status, 403);
  assertEquals((await customer.call('GET', '/api/admin/movies/records', tok)).status, 403);
  assertEquals((await customer.call('GET', '/api/super-admin/audit-logs/verify', tok)).status, 403);
});
