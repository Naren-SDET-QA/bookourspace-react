import { assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createGateway, __test, type AuthUser, type GatewayDeps, type GatewayEnv, type SqlClient } from './handler.ts';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '55555555-5555-4555-8555-555555555555';
const BOOKING_UUID = '22222222-2222-4222-8222-222222222222';
const HOLD_TOKEN = '33333333-3333-4333-8333-333333333333';
const ROOM_TYPE_ID = '44444444-4444-4444-8444-444444444444';
const DEAL_UUID = '66666666-6666-4666-8666-666666666666';
const LISTING_UUID = '77777777-7777-4777-8777-777777777777';
const BUSINESS_UUID = '88888888-8888-4888-8888-888888888888';
const HMAC_SECRET = 'test-rate-limit-hmac-secret-0123456789abcdef';
const SANDBOX_SECRET = 'sandbox-provider-secret-for-tests-0123456789';
const PROXY_SECRET = 'edge-proxy-secret-for-tests-0123456789';

type QueryCall = { sql: string; params: unknown[]; role: string; sub?: string; sqlText: string };

class Harness {
  env: GatewayEnv;
  deps: GatewayDeps;
  queries: QueryCall[] = [];
  roles: Array<{ role: string; sub?: string }> = [];
  sqlHandler: (sql: string, params: unknown[], role: string) => Promise<unknown[]> = async () => [];
  user: AuthUser = {
    id: USER_ID, email: 'customer@example.test', app_metadata: { provider: 'google' }, user_metadata: {},
  };

  constructor(env: Partial<GatewayEnv> = {}) {
    this.env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon-key-test',
      SUPABASE_PROJECT_ID: 'projectref123', BOS_SERVER_HMAC_SECRET: HMAC_SECRET,
      BOS_EDGE_PROXY_SECRET: PROXY_SECRET, BOS_EDGE_RUNTIME_ENV: 'production', ...env,
    };
    const self = this;
    this.deps = {
      env: this.env,
      fetch: (async () => new Response('{}')) as typeof fetch,
      now: () => Date.parse('2026-12-15T12:00:00.000Z'),
      async verifyUser(token: string) { return token === 'valid-token' ? self.user : null; },
      async logout() { return 'revoked'; },
      async consumeRateLimit() { return { allowed: true, retryAfterSeconds: 1, remaining: 99 }; },
      async withTransaction(ctx, run) {
        const client: SqlClient = {
          async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
            const role = self.roles.length ? self.roles[self.roles.length - 1].role : ctx.role;
            const sub = self.roles.length ? self.roles[self.roles.length - 1].sub : ctx.sub;
            self.queries.push({ sql, params, role, sub, sqlText: sql });
            return { rows: (await self.sqlHandler(sql, params, role)) as T[] };
          },
          async setRole(role, sub) { self.roles.push({ role, sub }); },
        };
        return run(client);
      },
    };
  }

  gateway() { return createGateway(this.deps); }

  async call(method: string, path: string, opts: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    const headers: Record<string, string> = { 'x-bos-edge-proxy-secret': PROXY_SECRET, ...(opts.headers || {}) };
    if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
    let body: BodyInit | undefined;
    if (opts.body !== undefined) { body = JSON.stringify(opts.body); headers['content-type'] = 'application/json'; }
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

Deno.test('mail/status reports provider configuration without auth or secrets', async () => {
  const h = new Harness();
  const res = await h.call('GET', '/api/mail/status');
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { ok: true, configured: false, provider: 'none' });
  const h2 = new Harness({
    BOS_TRANSACTIONAL_EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_test_1234567890',
    BOS_TRANSACTIONAL_EMAIL_FROM: 'no-reply@bookourspace.test',
  } as Partial<GatewayEnv>);
  const res2 = await h2.call('GET', '/api/mail/status');
  assertEquals(res2.status, 200);
  assertEquals(await res2.json(), { ok: true, configured: true, provider: 'resend' });
  const text = JSON.stringify(await h2.call('GET', '/api/mail/status').then((r) => r.json()));
  assertEquals(text.includes('re_test_1234567890'), false);
});

Deno.test('locations/nearest validates coordinates and ranks directory rows', async () => {
  const h = new Harness();
  const bad = await h.call('POST', '/api/locations/nearest', { body: { latitude: 999, longitude: 80 } });
  assertEquals(bad.status, 400);
  assertEquals((await bad.json()).error, 'LOCATION_COORDINATES_INVALID');
  h.sqlHandler = async (sql) => sql.includes('india_locations') ? [
    { id: 1, name: 'Far City', district: 'Far', state: 'Telangana', location_type: 'city', latitude: 18.5, longitude: 79.5, is_popular: false, aliases: [] },
    { id: 2, name: 'Hyderabad', district: 'Hyderabad', state: 'Telangana', location_type: 'city', latitude: 17.385, longitude: 78.4867, is_popular: true, aliases: ['Hyd'] },
  ] : [];
  const ok = await h.call('POST', '/api/locations/nearest', { body: { latitude: 17.39, longitude: 78.49 } });
  assertEquals(ok.status, 200);
  const body = await ok.json();
  assertEquals(body.location.name, 'Hyderabad');
  assertEquals(body.location.label, 'Hyderabad, Telangana');
  assertEquals(h.queries.at(-1)?.role, 'service_role');
  const empty = new Harness();
  const none = await empty.call('POST', '/api/locations/nearest', { body: { latitude: 17, longitude: 78 } });
  assertEquals(none.status, 404);
  assertEquals((await none.json()).error, 'LOCATION_CATALOG_EMPTY');
});

Deno.test('business routes require a verified Google identity and validate input', async () => {
  const h = new Harness();
  const noAuth = await h.call('GET', '/api/businesses');
  assertEquals(noAuth.status, 401);
  assertEquals((await noAuth.json()).error, 'UNAUTHORIZED_SESSION');
  h.user = { ...h.user, app_metadata: { provider: 'phone' } };
  const phone = await h.call('GET', '/api/businesses', tok);
  assertEquals(phone.status, 403);
  assertEquals((await phone.json()).error, 'VERIFIED_GOOGLE_IDENTITY_REQUIRED');
  const g = new Harness();
  const badName = await g.call('POST', '/api/businesses', { ...tok, body: { name: 'x', moduleType: 'pg_hostels' } });
  assertEquals(badName.status, 400);
  assertEquals((await badName.json()).error, 'INVALID_BUSINESS_NAME');
  const badModule = await g.call('POST', '/api/businesses', { ...tok, body: { name: 'Acme Stays', moduleType: 'unknown' } });
  assertEquals(badModule.status, 400);
  assertEquals((await badModule.json()).error, 'INVALID_BUSINESS_MODULE');
});

Deno.test('business creation scopes refs and ownership to the verified actor and lists member businesses', async () => {
  const h = new Harness();
  const businessRow = { id: DEAL_UUID, business_ref: 'BIZ-ABCDEF123456', name: 'Acme Stays', module_type: 'pg_hostels', approval_status: 'pending', is_enabled: false };
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('insert into public.businesses')) return [businessRow];
    if (sql.includes('from public.businesses b')) return [businessRow];
    return [];
  };
  const created = await h.call('POST', '/api/businesses', { ...tok, body: { name: 'Acme Stays', moduleType: 'pg_hostels' } });
  assertEquals(created.status, 201);
  assertEquals((await created.json()).business.approval_status, 'pending');
  const insert = h.queries.find((q) => q.sql.includes('insert into public.businesses'));
  assertMatch(String(insert?.params[0]), /^BIZ-[0-9A-F]{12}$/);
  assertEquals(insert?.params[3], USER_ID);
  assertEquals(insert?.role, 'authenticated');
  const listed = await h.call('GET', '/api/businesses', tok);
  assertEquals(listed.status, 200);
  const listQuery = h.queries.find((q) => q.sql.includes('from public.businesses b'));
  assertMatch(String(listQuery?.sql), /m\.user_id = \$1/);
  assertEquals(listQuery?.params[0], USER_ID);
});

Deno.test('business admin access requires an active super admin and audits the change', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: false }];
    return [];
  };
  const denied = await h.call('PATCH', `/api/admin/businesses/${DEAL_UUID}/access`, { ...tok, body: { approvalStatus: 'approved', enabled: true } });
  assertEquals(denied.status, 403);
  assertEquals((await denied.json()).error, 'SUPER_ADMIN_REQUIRED');
  h.sqlHandler = async (sql) => {
    if (sql.includes('is_current_user_super_admin')) return [{ ok: false }];
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'admin' })];
    return [];
  };
  const notSuper = await h.call('PATCH', `/api/admin/businesses/${DEAL_UUID}/access`, { ...tok, body: { approvalStatus: 'approved', enabled: true } });
  assertEquals(notSuper.status, 403);
  assertEquals((await notSuper.json()).error, 'SUPER_ADMIN_REQUIRED');
  const s = new Harness();
  const updatedRow = { id: DEAL_UUID, business_ref: 'BIZ-ABCDEF123456', name: 'Acme Stays', module_type: 'pg_hostels', approval_status: 'approved', is_enabled: true };
  s.sqlHandler = async (sql) => {
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('from public.profiles')) return [s.profile({ role: 'admin' })];
    if (sql.includes('update public.businesses')) return [updatedRow];
    return [];
  };
  const ok = await s.call('PATCH', `/api/admin/businesses/${DEAL_UUID}/access`, { ...tok, body: { approvalStatus: 'approved', enabled: true } });
  assertEquals(ok.status, 200);
  assertEquals((await ok.json()).business.approval_status, 'approved');
  const moduleUpdate = s.queries.find((q) => q.sql.includes('update public.business_module_access'));
  assertEquals(moduleUpdate?.role, 'service_role');
  assertEquals(s.queries.some((q) => q.sql.includes("'business.access_changed'")), true);
});

Deno.test('business invitation and ownership transfer acceptance verify token and email', async () => {
  const h = new Harness();
  const shortToken = await h.call('POST', '/api/business-invitations/accept', { ...tok, body: { token: 'short' } });
  assertEquals(shortToken.status, 400);
  assertEquals((await shortToken.json()).error, 'INVALID_INVITATION_TOKEN');
  h.user = { ...h.user, email: 'invitee@example.test' };
  const invite = {
    id: DEAL_UUID, business_id: LISTING_UUID, email: 'invitee@example.test', role: 'manager',
    invited_by: OTHER_ID, created_at: '2026-12-15T00:00:00Z', invited_email: 'invitee@example.test',
    actor_email: 'invitee@example.test',
  };
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ email: 'invitee@example.test' })];
    if (sql.includes('from public.business_invitations i')) return [invite];
    return [];
  };
  const accepted = await h.call('POST', '/api/business-invitations/accept', { ...tok, body: { token: 'x'.repeat(32) } });
  assertEquals(accepted.status, 200);
  assertEquals((await accepted.json()).businessId, LISTING_UUID);
  const memberInsert = h.queries.find((q) => q.sql.includes('insert into public.business_members'));
  assertEquals(memberInsert?.role, 'service_role');
  assertEquals(memberInsert?.params[1], USER_ID);
  const other = new Harness();
  other.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [other.profile({ email: 'someone@example.test' })];
    if (sql.includes('from public.business_ownership_transfers t')) return [{ id: DEAL_UUID, business_id: LISTING_UUID, from_user_id: OTHER_ID, to_email: 'target@example.test' }];
    return [];
  };
  const mismatch = await other.call('POST', '/api/business-ownership-transfers/accept', { ...tok, body: { token: 'y'.repeat(32) } });
  assertEquals(mismatch.status, 404);
  assertEquals((await mismatch.json()).error, 'TRANSFER_NOT_FOUND_OR_EMAIL_MISMATCH');
});

Deno.test('stay admin listings require admin and review requires super admin with reason rules', async () => {
  const h = new Harness();
  h.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [h.profile()] : [];
  const denied = await h.call('GET', '/api/stays/admin/listings', tok);
  assertEquals(denied.status, 403);
  const invalidAction = await h.call('POST', `/api/stays/admin/listings/${LISTING_UUID}/review`, { ...tok, body: { action: 'bogus' } });
  assertEquals(invalidAction.status, 400);
  const missingReason = await h.call('POST', `/api/stays/admin/listings/${LISTING_UUID}/review`, { ...tok, body: { action: 'reject', reason: 'short' } });
  assertEquals(missingReason.status, 400);
  assertEquals((await missingReason.json()).error, 'REVIEW_REASON_REQUIRED');
  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: false }];
    return [];
  };
  const notSuper = await admin.call('POST', `/api/stays/admin/listings/${LISTING_UUID}/review`, { ...tok, body: { action: 'approve' } });
  assertEquals(notSuper.status, 403);
  assertEquals((await notSuper.json()).error, 'SUPER_ADMIN_REQUIRED');
  const s = new Harness();
  s.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [s.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('from public.listings l where l.id = $1 for update')) {
      return [{ id: LISTING_UUID, owner_id: OTHER_ID, status: 'pending_approval', payload: { stayLifecycle: 'submitted' }, category_id: 'c1', entity_type: 'listing' }];
    }
    if (sql.includes('from public.listings l') && sql.includes('join public.stay_properties')) {
      return [{ listing_id: LISTING_UUID, status: 'pending_approval', payload: { stayLifecycle: 'submitted' } }];
    }
    if (sql.includes('from public.stay_listing_review_events')) return [];
    return [];
  };
  const approved = await s.call('POST', `/api/stays/admin/listings/${LISTING_UUID}/review`, { ...tok, body: { action: 'approve' } });
  assertEquals(approved.status, 200);
  const approvedBody = await approved.json();
  assertEquals(approvedBody.status, 'active');
  assertEquals(approvedBody.stayLifecycle, 'approved');
  assertEquals(approvedBody.propertyActive, true);
  assertEquals(s.queries.some((q) => q.sql.includes('bos.review_transition')), true);
  assertEquals(s.queries.some((q) => q.sql.includes('insert into public.stay_listing_review_events')), true);
  const self = new Harness();
  self.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [self.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('from public.listings l where l.id = $1 for update')) {
      return [{ id: LISTING_UUID, owner_id: USER_ID, status: 'pending_approval', payload: { stayLifecycle: 'submitted' }, category_id: 'c1', entity_type: 'listing' }];
    }
    return [];
  };
  const selfReview = await self.call('POST', `/api/stays/admin/listings/${LISTING_UUID}/review`, { ...tok, body: { action: 'approve' } });
  assertEquals(selfReview.status, 403);
  assertEquals((await selfReview.json()).error, 'STAY_SELF_APPROVAL_FORBIDDEN');
  const listOk = await s.call('GET', '/api/stays/admin/listings?status=queue', tok);
  assertEquals(listOk.status, 200);
  assertEquals((await listOk.json()).ok, true);
});

Deno.test('stay requests validate guest identity and use the atomic request RPC plus guest attach', async () => {
  const h = new Harness();
  const noAuth = await h.call('POST', '/api/stays/requests', { body: {} });
  assertEquals(noAuth.status, 401);
  assertEquals((await noAuth.json()).error, 'AUTH_REQUIRED');
  const base = {
    listingId: 'listing-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2026-12-20', checkOut: '2026-12-22',
    units: 1, paymentMode: 'upi', idempotencyKey: 'idem-key-12345', guestName: 'Test Guest',
    guestPhone: '9876543210', guests: 2, guestAddress: '12 Main Road',
  };
  const missing = await h.call('POST', '/api/stays/requests', { ...tok, body: { ...base, listingId: '' } });
  assertEquals(missing.status, 400);
  assertEquals((await missing.json()).error, 'MISSING_LISTING');
  const badGuest = await h.call('POST', '/api/stays/requests', { ...tok, body: { ...base, guestPhone: '12345' } });
  assertEquals(badGuest.status, 400);
  assertEquals((await badGuest.json()).error, 'INVALID_GUEST_DETAILS');
  const mismatch = await h.call('POST', '/api/stays/requests', { ...tok, body: { ...base, guestEmail: 'other@example.test' } });
  assertEquals(mismatch.status, 403);
  assertEquals((await mismatch.json()).error, 'GUEST_EMAIL_MISMATCH');
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.listings l') && sql.includes('join public.stay_properties')) {
      return [{ status: 'active', payload: { stayLifecycle: 'approved' }, is_active: true, is_verified: true, verified_by: USER_ID, owner_verified: true }];
    }
    if (sql.includes('create_stay_request')) return [{ payload: { ok: true, bookingId: BOOKING_UUID, replayed: false } }];
    return [];
  };
  const created = await h.call('POST', '/api/stays/requests', { ...tok, body: base });
  assertEquals(created.status, 201);
  const createdBody = await created.json();
  assertEquals(createdBody.bookingId, BOOKING_UUID);
  const attach = h.queries.find((q) => q.sql.includes('attach_stay_booking_guest_details'));
  assertEquals(attach?.params[0], BOOKING_UUID);
  assertEquals(attach?.params[1], 'customer@example.test');
  assertEquals(attach?.params[2], 2);
  const demo = new Harness();
  demo.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [demo.profile()];
    if (sql.includes('from public.listings l')) {
      return [{ status: 'active', payload: { stayLifecycle: 'approved', demo: true }, is_active: true, is_verified: true, verified_by: USER_ID, owner_verified: true }];
    }
    return [];
  };
  const demoRes = await demo.call('POST', '/api/stays/requests', { ...tok, body: base });
  assertEquals(demoRes.status, 409);
  assertEquals((await demoRes.json()).error, 'STAY_DEMO_NOT_BOOKABLE');
});

Deno.test('stay booking qr, receipt and review routes enforce ownership and booking state', async () => {
  const h = new Harness();
  const noAuth = await h.call('GET', `/api/stays/bookings/${BOOKING_UUID}/qr`);
  assertEquals(noAuth.status, 401);
  h.sqlHandler = async (sql) => {
    if (sql.includes('select id, check_out, status, payment_status from public.bookings')) {
      return [{ id: BOOKING_UUID, check_out: '2026-12-22', status: 'confirmed', payment_status: 'verified' }];
    }
    return [];
  };
  const qr = await h.call('GET', `/api/stays/bookings/${BOOKING_UUID}/qr`, tok);
  assertEquals(qr.status, 200);
  const qrBody = await qr.json();
  assertMatch(String(qrBody.token), /^bos1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assertEquals(qr.headers.get('cache-control'), 'private, no-store');
  h.sqlHandler = async () => [];
  const notMine = await h.call('GET', `/api/stays/bookings/${BOOKING_UUID}/qr`, tok);
  assertEquals(notMine.status, 404);
  assertEquals((await notMine.json()).error, 'BOOKING_NOT_FOUND');

  const receiptH = new Harness();
  receiptH.sqlHandler = async (sql) => {
    if (sql.includes('gc.guest_email')) {
      return [{
        id: BOOKING_UUID, status: 'confirmed', payment_status: 'verified', payment_mode: 'razorpay',
        customer_name: 'Test Guest', customer_phone: '+919876543210', check_in: '2026-12-20', check_out: '2026-12-22',
        created_at: '2026-12-15T00:00:00Z', total_paise: 500000, room_type_id: ROOM_TYPE_ID, payment_utr: null,
        property_name: 'Hotel Test', address: 'Road', city: 'Hyderabad', area: 'Gachibowli', cancellation_policy: 'moderate',
        guest_email: 'customer@example.test', guest_count: 2, guest_address: '12 Main Road', room_type_name: 'Deluxe',
        base_price_paise: 200000, provider: 'razorpay', provider_payment_id: 'pay_1', provider_order_id: 'order_1',
        verified_at: null, intent_status: 'verified', refund_paise: 0, units: 1,
      }];
    }
    if (sql.includes('stay_price_quote')) {
      return [{ nights: 2, base_price_paise: 200000, subtotal_paise: 500000, cleaning_fee_paise: 0, service_fee_paise: 0, taxes_paise: 0, tax_percent: 0, total_paise: 500000 }];
    }
    return [];
  };
  const receipt = await receiptH.call('GET', `/api/stays/bookings/${BOOKING_UUID}/receipt`, tok);
  assertEquals(receipt.status, 200);
  const receiptBody = await receipt.json();
  assertEquals(receiptBody.receipt.totalPaise, 500000);
  assertEquals(receiptBody.receipt.paid, true);
  assertEquals(receiptBody.receipt.hotelName, 'Hotel Test');
  assertMatch(String(receiptBody.qrToken), /^bos1\./);

  const reviewH = new Harness();
  const badRating = await reviewH.call('POST', `/api/stays/bookings/${BOOKING_UUID}/review`, { ...tok, body: { rating: 7, comment: 'A perfectly fine stay.' } });
  assertEquals(badRating.status, 400);
  assertEquals((await badRating.json()).error, 'INVALID_RATING');
  const draftH = new Harness();
  draftH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [draftH.profile()];
    if (sql.includes('from public.bookings b')) return [{ id: BOOKING_UUID, user_id: USER_ID, listing_id: 'listing-1', status: 'confirmed', customer_name: 'Test Guest' }];
    return [];
  };
  const notCompleted = await draftH.call('POST', `/api/stays/bookings/${BOOKING_UUID}/review`, { ...tok, body: { rating: 5, comment: 'A perfectly fine stay.' } });
  assertEquals(notCompleted.status, 409);
  assertEquals((await notCompleted.json()).error, 'STAY_NOT_COMPLETED');
  const okH = new Harness();
  okH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [okH.profile()];
    if (sql.includes('from public.bookings b')) return [{ id: BOOKING_UUID, user_id: USER_ID, listing_id: 'listing-1', status: 'completed', customer_name: 'Test Guest' }];
    if (sql.includes('from public.reviews')) return [];
    return [];
  };
  const reviewed = await okH.call('POST', `/api/stays/bookings/${BOOKING_UUID}/review`, { ...tok, body: { rating: 5, comment: 'A perfectly fine stay.' } });
  assertEquals(reviewed.status, 201);
  assertMatch(String((await reviewed.json()).reviewId), /^rev-/);
  assertEquals(okH.queries.some((q) => q.sql.includes('insert into public.reviews')), true);
  const dupH = new Harness();
  dupH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [dupH.profile()];
    if (sql.includes('from public.bookings b')) return [{ id: BOOKING_UUID, user_id: USER_ID, listing_id: 'listing-1', status: 'completed', customer_name: 'Test Guest' }];
    if (sql.includes('from public.reviews')) return [{ '?column?': 1 }];
    return [];
  };
  const dup = await dupH.call('POST', `/api/stays/bookings/${BOOKING_UUID}/review`, { ...tok, body: { rating: 5, comment: 'A perfectly fine stay.' } });
  assertEquals(dup.status, 409);
  assertEquals((await dup.json()).error, 'ALREADY_REVIEWED');
});

Deno.test('stays/holds alias accepts listingId in body and calls hold_units as service role', async () => {
  const h = new Harness();
  const noAuth = await h.call('POST', '/api/stays/holds', { body: {} });
  assertEquals(noAuth.status, 401);
  const missing = await h.call('POST', '/api/stays/holds', { ...tok, body: {} });
  assertEquals(missing.status, 400);
  assertEquals((await missing.json()).error, 'MISSING_LISTING');
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('from public.stay_room_types rt')) return [{ '?column?': 1 }];
    if (sql.includes('from public.stay_hold_units')) {
      return [{ allocation_id: DEAL_UUID, unit_id: LISTING_UUID, hold_token: HOLD_TOKEN, expires_at: '2026-12-15T12:15:00Z' }];
    }
    return [];
  };
  const held = await h.call('POST', '/api/stays/holds', {
    ...tok, body: { listingId: 'listing-1', roomTypeId: ROOM_TYPE_ID, checkIn: '2026-12-20', checkOut: '2026-12-22' },
  });
  assertEquals(held.status, 201);
  assertEquals((await held.json()).holds[0].holdToken, HOLD_TOKEN);
  const holdQuery = h.queries.find((q) => q.sql.includes('from public.stay_hold_units'));
  assertEquals(holdQuery?.role, 'service_role');
});

Deno.test('PG disputes, claims and invoices enforce validation and role rules', async () => {
  const h = new Harness();
  const badReason = await h.call('POST', '/api/pg/bookings/BK-1/disputes', { ...tok, body: { category: 'payment', reason: 'too short' } });
  assertEquals(badReason.status, 400);
  assertEquals((await badReason.json()).error, 'INVALID_DISPUTE_REASON');
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile()];
    if (sql.includes('pg_open_dispute')) return [{ result: { id: DEAL_UUID, bookingId: 'BK-1', status: 'open' } }];
    if (sql.includes('pg_review_dispute')) return [{ result: { id: DEAL_UUID, bookingId: 'BK-1', status: 'under_review' } }];
    if (sql.includes('from public.pg_booking_disputes')) return [{ id: DEAL_UUID, bookingId: 'BK-1', status: 'open' }];
    if (sql.includes('from public.pg_payment_claims')) return [{ id: DEAL_UUID, bookingId: 'BK-1', status: 'submitted' }];
    if (sql.includes('pg_issue_invoice')) return [{ result: { invoiceNumber: 'INV-1', totalPaise: 1000 } }];
    if (sql.includes('from public.pg_invoices')) return [{ invoiceNumber: 'INV-1' }];
    return [];
  };
  const opened = await h.call('POST', '/api/pg/bookings/BK-1/disputes', { ...tok, body: { category: 'payment', reason: 'The payment was collected twice.', evidence: [] } });
  assertEquals(opened.status, 201);
  assertEquals((await opened.json()).dispute.status, 'open');
  const listed = await h.call('GET', '/api/pg/bookings/BK-1/disputes', tok);
  assertEquals(listed.status, 200);
  assertEquals((await listed.json()).disputes[0].bookingId, 'BK-1');
  const reviewH = new Harness();
  reviewH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [reviewH.profile({ role: 'admin' })];
    if (sql.includes('pg_review_dispute')) return [{ result: { id: DEAL_UUID, bookingId: 'BK-1', status: 'under_review' } }];
    return [];
  };
  const review = await reviewH.call('POST', `/api/admin/pg/disputes/${DEAL_UUID}/review`, { ...tok, body: { note: 'Reviewing now' } });
  assertEquals(review.status, 200);
  assertEquals((await review.json()).dispute.id, DEAL_UUID);
  const reviewDenied = await h.call('POST', `/api/admin/pg/disputes/${DEAL_UUID}/review`, { ...tok, body: { note: 'Reviewing now' } });
  assertEquals(reviewDenied.status, 403);
  const adminH = new Harness();
  adminH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [adminH.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: false }];
    if (sql.includes('pg_resolve_dispute')) return [{ result: { id: DEAL_UUID, status: 'resolved' } }];
    return [];
  };
  const refundDenied = await adminH.call('POST', `/api/admin/pg/disputes/${DEAL_UUID}/resolve`, {
    ...tok, body: { resolution: 'Refund the full amount', refundPaise: 5000 },
  });
  assertEquals(refundDenied.status, 403);
  assertEquals((await refundDenied.json()).error, 'SUPER_ADMIN_REQUIRED');
  const badClaim = await h.call('POST', '/api/provider/pg/bookings/BK-1/payment-claim', { ...tok, body: { method: 'cash', reference: 'x', amountPaise: 0 } });
  assertEquals(badClaim.status, 400);
  assertEquals((await badClaim.json()).error, 'INVALID_CLAIM_REFERENCE');

  const claims = await h.call('GET', '/api/pg/bookings/BK-1/claims', tok);
  assertEquals(claims.status, 200);
  assertEquals((await claims.json()).claims[0].bookingId, 'BK-1');
  const claimH = new Harness();
  claimH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [claimH.profile({ role: 'provider' })];
    if (sql.includes('pg_submit_payment_claim')) return [{ result: { id: DEAL_UUID, status: 'submitted' } }];
    return [];
  };
  const claim = await claimH.call('POST', '/api/provider/pg/bookings/BK-1/payment-claim', {
    ...tok, body: { method: 'cash', reference: 'CASH-1234', note: 'Paid at desk', amountPaise: 5000 },
  });
  assertEquals(claim.status, 201);
  assertEquals((await claim.json()).claim.status, 'submitted');
  const decide = await h.call('POST', `/api/admin/pg/claims/${DEAL_UUID}/decision`, { ...tok, body: { decision: 'approved', note: 'Verified receipt' } });
  assertEquals(decide.status, 403);
  const invoice = await h.call('GET', `/api/pg/bookings/BK-1/invoice`, tok);
  assertEquals(invoice.status, 200);
  const invoiceBody = await invoice.json();
  assertEquals(invoiceBody.taxPercent, 0);
  assertEquals(invoiceBody.invoice.invoiceNumber, 'INV-1');
  const issueQuery = h.queries.find((q) => q.sql.includes('pg_issue_invoice'));
  assertEquals(issueQuery?.params[2] === 0 || issueQuery?.params[2] === '0', true);
  const invoices = await h.call('GET', `/api/pg/bookings/BK-1/invoices`, tok);
  assertEquals(invoices.status, 200);
  assertEquals((await invoices.json()).invoices[0].invoiceNumber, 'INV-1');
});
Deno.test('platform settings live page and module routes enforce admin roles and validation', async () => {
  const h = new Harness();
  const noAuth = await h.call('GET', '/api/admin/modules');
  assertEquals(noAuth.status, 401);
  assertEquals((await noAuth.json()).error, 'BUILDER_AUTH_REQUIRED');
  const draftH = new Harness();
  const draftRow = { id: DEAL_UUID, version_number: 1, state: 'draft', config: { hero: 'Welcome' }, summary: 'Saved draft changes', created_at: '2026-12-15T00:00:00Z', published_at: null, published_by: null, source_version_id: null };
  draftH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [draftH.profile({ role: 'admin' })];
    if (sql.includes('platform_live_page_save_draft')) return [{ result: draftRow }];
    if (sql.includes("state = 'draft'")) return [draftRow];
    if (sql.includes('from public.platform_live_page_config')) return [draftRow];
    return [];
  };
  const draft = await draftH.call('POST', '/api/live-page-config/draft', { ...tok, body: { config: { hero: 'Welcome' } } });
  assertEquals(draft.status, 200);
  const draftBody = await draft.json();
  assertEquals(draftBody.draft.hero, 'Welcome');
  assertEquals(draftBody.versionNumber, 1);
  const rpcCall = draftH.queries.find((q) => q.sql.includes('platform_live_page_save_draft'));
  assertEquals(rpcCall?.role, 'service_role');
  const inline = await draftH.call('POST', '/api/live-page-config/draft', { ...tok, body: { config: { logo: 'data:image/png;base64,AAAA' } } });
  assertEquals(inline.status, 400);
  assertEquals((await inline.json()).error, 'MEDIA_OBJECT_REFERENCE_REQUIRED');
  const publishDenied = await draftH.call('POST', '/api/live-page-config/publish', { ...tok, body: { versionId: DEAL_UUID } });
  assertEquals(publishDenied.status, 403);
  assertEquals((await publishDenied.json()).error, 'BUILDER_SUPER_ADMIN_REQUIRED');
  const supH = new Harness();
  supH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [supH.profile({ role: 'admin', is_super_admin: true })];
    if (sql.includes('platform_live_page_publish')) return [{ result: { ...draftRow, state: 'published', published_at: '2026-12-15T12:00:00Z' } }];
    if (sql.includes('platform_live_page_rollback')) return [{ result: { ...draftRow, state: 'published' } }];
    if (sql.includes("state = 'published'")) return [{ ...draftRow, state: 'published', published_at: '2026-12-15T12:00:00Z' }];
    if (sql.includes('from public.platform_live_page_config')) return [{ ...draftRow, state: 'published', published_at: '2026-12-15T12:00:00Z' }];
    return [];
  };
  const published = await supH.call('POST', '/api/live-page-config/publish', { ...tok, body: { versionId: DEAL_UUID } });
  assertEquals(published.status, 200);
  assertEquals((await published.json()).versionId, DEAL_UUID);
  const badRollback = await supH.call('POST', '/api/live-page-config/rollback', { ...tok, body: { versionId: 'nope' } });
  assertEquals(badRollback.status, 400);
  assertEquals((await badRollback.json()).error, 'BUILDER_INVALID_VERSION');
  const rollback = await supH.call('POST', '/api/live-page-config/rollback', { ...tok, body: { versionId: DEAL_UUID } });
  assertEquals(rollback.status, 200);
  const badStyles = await supH.call('POST', '/api/live-page-config/section-styles', { ...tok, body: { styles: { pg: 'style9' } } });
  assertEquals(badStyles.status, 400);
  assertEquals((await badStyles.json()).error, 'SECTION_STYLES_INVALID');
  const styles = await supH.call('POST', '/api/live-page-config/section-styles', { ...tok, body: { styles: { pg: 'style2', stay: 'airbnb' } } });
  assertEquals(styles.status, 200);
  assertEquals((await styles.json()).sectionStyles.pg, 'style3');
  const badVisibility = await supH.call('POST', '/api/live-page-config/visibility', { ...tok, body: { visibility: { badKey: ['x'] } } });
  assertEquals(badVisibility.status, 400);
  assertEquals((await badVisibility.json()).error, 'MARKETPLACE_VISIBILITY_INVALID');
  const visibility = await supH.call('POST', '/api/live-page-config/visibility', { ...tok, body: { visibility: { disabledSubcategories: ['movies'] } } });
  assertEquals(visibility.status, 200);
  assertEquals((await visibility.json()).visibility.disabledSubcategories[0], 'movies');

  const flagH = new Harness();
  const invalidFlag = await flagH.call('PATCH', '/api/platform-settings/module-flags/hotels', { ...tok, body: {} });
  assertEquals(invalidFlag.status, 400);
  assertEquals((await invalidFlag.json()).error, 'MODULE_FLAG_PATCH_INVALID');
  const unknownFlag = await flagH.call('PATCH', '/api/platform-settings/module-flags/unknown', { ...tok, body: { is_enabled: false } });
  assertEquals(unknownFlag.status, 404);
  assertEquals((await unknownFlag.json()).error, 'MODULE_FLAG_UNKNOWN');
  flagH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [flagH.profile({ role: 'admin', is_super_admin: true })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('from public.platform_module_flags where module_key = $1 for update')) return [{ module_key: 'hotels' }];
    if (sql.includes('update public.platform_module_flags')) {
      return [{ module_key: 'hotels', is_enabled: false, allow_contact_owner: true, allow_online_booking: false, requires_owner_approval: true, booking_approved_at: null }];
    }
    return [];
  };
  const flagSaved = await flagH.call('PATCH', '/api/platform-settings/module-flags/hotels', { ...tok, body: { is_enabled: false } });
  assertEquals(flagSaved.status, 200);
  assertEquals((await flagSaved.json()).module.is_enabled, false);
  assertEquals(flagH.queries.some((q) => q.sql.includes('platform_builder_audit')), true);

  const policyH = new Harness();
  policyH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [policyH.profile({ role: 'admin' })];
    if (sql.includes('from public.platform_admin_module_registry')) {
      return [{ module_key: 'app_settings', payload: { policies: { payment: { methods: ['upi'] } } }, revision: 2, updated_at: '2026-12-15T00:00:00Z', full_name: 'Admin', email: 'admin@example.test' }];
    }
    if (sql.includes('platform_admin_save_module_settings')) return [{ result: { payload: {}, revision: 3, updated_at: '2026-12-15T00:00:00Z' } }];
    return [];
  };
  const policies = await policyH.call('GET', '/api/admin/policies', tok);
  assertEquals(policies.status, 200);
  const policiesBody = await policies.json();
  assertEquals(policiesBody.policies.payment.methods, ['upi']);
  assertEquals(policiesBody.policies.inventory.holdMinutes, 15);
  const badPolicy = await policyH.call('PUT', '/api/admin/policies', { ...tok, body: { policies: { payment: { methods: ['bitcoin'] } } } });
  assertEquals(badPolicy.status, 400);
  assertEquals((await badPolicy.json()).error, 'POLICY_INVALID');
  const savedPolicy = await policyH.call('PUT', '/api/admin/policies', { ...tok, body: { policies: { payment: { methods: ['upi', 'card'] } } } });
  assertEquals(savedPolicy.status, 200);
  assertEquals((await savedPolicy.json()).revision, 3);
  const modules = await policyH.call('GET', '/api/admin/modules', tok);
  assertEquals(modules.status, 200);
  assertEquals((await modules.json()).supportedModules[0], 'app_settings');
  const badModuleKey = await policyH.call('PUT', '/api/admin/modules/BAD-KEY', { ...tok, body: { payload: {} } });
  assertEquals(badModuleKey.status, 400);
  assertEquals((await badModuleKey.json()).error, 'INVALID_MODULE_KEY');
  const savedModule = await policyH.call('PUT', '/api/admin/modules/app_settings', { ...tok, body: { payload: { theme: 'light' } } });
  assertEquals(savedModule.status, 200);
  assertEquals((await savedModule.json()).moduleState.revision, 3);
});

Deno.test('PSP sandbox webhook fails closed outside local sandbox and verifies HMAC before settlement', async () => {
  const prod = new Harness();
  const disabled = await prod.call('POST', '/api/payments/sandbox/psp-webhook', { body: {} });
  assertEquals(disabled.status, 503);
  assertEquals((await disabled.json()).error, 'PAYMENT_PROVIDER_NOT_CONFIGURED');
  const h = new Harness({
    BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET, BOS_EDGE_RUNTIME_ENV: 'local',
  } as Partial<GatewayEnv>);
  const body = {
    eventId: 'evt_1', intentId: 'intent_1', eventType: 'payment.captured',
    providerPaymentId: 'pay_1', amountPaise: 5000,
  };
  const bad = await h.call('POST', '/api/payments/sandbox/psp-webhook', { body, headers: { 'x-bos-signature': 'deadbeef' } });
  assertEquals(bad.status, 401);
  assertEquals((await bad.json()).error, 'INVALID_PROVIDER_SIGNATURE');
  const sig = await __test.hmacHex(SANDBOX_SECRET, `${body.eventId}|${body.intentId}|${body.eventType}|${body.amountPaise}|${body.providerPaymentId}`);
  h.sqlHandler = async (sql) => {
    if (sql.includes('settle_stay_payment')) return [{ payload: { ok: true, status: 'verified', bookingId: BOOKING_UUID } }];
    if (sql.includes('settle_stay_payment') || sql.includes('refund_stay_payment')) return [{ payload: { ok: true } }];
    return [];
  };
  const settled = await h.call('POST', '/api/payments/sandbox/psp-webhook', { body, headers: { 'x-bos-signature': sig } });
  assertEquals(settled.status, 200);
  const settledBody = await settled.json();
  assertEquals(settledBody.verified, true);
  const settleQuery = h.queries.find((q) => q.sql.includes('settle_stay_payment'));
  assertEquals(settleQuery?.role, 'service_role');
  const failedH = new Harness({
    BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET, BOS_EDGE_RUNTIME_ENV: 'local',
  } as Partial<GatewayEnv>);
  const failedBody = { ...body, eventType: 'payment.failed' };
  const failedSig = await __test.hmacHex(SANDBOX_SECRET, `${failedBody.eventId}|${failedBody.intentId}|${failedBody.eventType}|${failedBody.amountPaise}|${failedBody.providerPaymentId}`);
  failedH.sqlHandler = async (sql) => {
    if (sql.includes('insert into public.payment_provider_events')) return [{ event_id: 'evt_1' }];
    if (sql.includes('update public.payment_intents')) return [{ id: 'intent_1', booking_id: BOOKING_UUID }];
    return [];
  };
  const failed = await failedH.call('POST', '/api/payments/sandbox/psp-webhook', { body: failedBody, headers: { 'x-bos-signature': failedSig } });
  assertEquals(failed.status, 200);
  const failedResult = await failed.json();
  assertEquals(failedResult.status, 'failed');
  assertEquals(failedResult.settled, false);
  assertEquals(failedResult.replayed, false);
});

Deno.test('account/close requires a recent Google authentication and calls close_account_server', async () => {
  const nowSec = Math.floor(Date.parse('2026-12-15T12:00:00.000Z') / 1000);
  const freshJwt = `x.${btoa(JSON.stringify({ auth_time: nowSec }))}.y`;
  const staleJwt = `x.${btoa(JSON.stringify({ auth_time: nowSec - 3600 }))}.y`;
  const h = new Harness();
  h.deps.verifyUser = async (t: string) => (t === freshJwt || t === staleJwt) ? h.user : null;
  const noAuth = await h.call('POST', '/api/account/close');
  assertEquals(noAuth.status, 401);
  const stale = await h.call('POST', '/api/account/close', { token: staleJwt });
  assertEquals(stale.status, 401);
  assertEquals((await stale.json()).error, 'RECENT_GOOGLE_AUTHENTICATION_REQUIRED');
  h.sqlHandler = async (sql) => {
    if (sql.includes('close_account_server')) return [{ result: { ok: true } }];
    return [];
  };
  const closed = await h.call('POST', '/api/account/close', { token: freshJwt, headers: { 'x-request-id': 'req-close-1' } });
  assertEquals(closed.status, 200);
  assertEquals((await closed.json()).ok, true);
  const rpc = h.queries.find((q) => q.sql.includes('close_account_server'));
  assertEquals(rpc?.role, 'service_role');
  assertEquals(rpc?.params[0], USER_ID);
  assertEquals(rpc?.params[2], 'req-close-1');
});

Deno.test('Movies V1 routes remain disabled and cannot be reached through the gateway', async () => {
  const h = new Harness();
  const disabled: Array<[string, string, unknown?]> = [
    ['POST', '/api/movies/bookings/123/cancel', {}],
    ['GET', '/api/movies/inventory'],
    ['GET', '/api/movies/my-bookings'],
    ['POST', '/api/seats/hold', {}],
    ['GET', '/api/seats/locks'],
    ['POST', '/api/seats/release', {}],
  ];
  for (const [method, path, body] of disabled) {
    const res = await h.call(method, path, { ...tok, body });
    assertEquals(res.status, 404, `${method} ${path} must stay disabled`);
    assertEquals((await res.json()).error, 'API_ROUTE_NOT_FOUND');
  }
});

Deno.test('builder routes enforce admin/super-admin roles, validation and reviewed RPCs', async () => {
  const reg = new Harness();
  const registry = await reg.call('GET', '/api/builder/registry');
  assertEquals(registry.status, 200);
  const regBody = await registry.json();
  assertEquals(regBody.registry.components.length > 0, true);
  assertEquals(regBody.registry.metrics.length, 7);

  const noAuth = await reg.call('GET', '/api/builder/pages');
  assertEquals(noAuth.status, 401);
  assertEquals((await noAuth.json()).error, 'BUILDER_AUTH_REQUIRED');

  const h = new Harness();
  h.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [h.profile()] : [];
  const customer = await h.call('GET', '/api/builder/pages', tok);
  assertEquals(customer.status, 403);
  assertEquals((await customer.json()).error, 'BUILDER_ADMIN_REQUIRED');

  const row = {
    id: DEAL_UUID, page_key: 'home_page', version_number: 1, status: 'draft',
    document: { schemaVersion: 1, pageKey: 'home_page' }, summary: 'Saved', created_at: '2026-12-15T00:00:00Z',
    published_at: null, published_by: null,
  };
  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ is_super_admin: false }];
    if (sql.includes('builder_save_page_draft')) return [{ result: row }];
    return [];
  };
  const documentBody = { schemaVersion: 1, pageKey: 'home_page', title: 'Home', module: 'platform', description: '', theme: {}, navigation: [], blocks: [] };
  const inline = await admin.call('POST', '/api/builder/pages/home_page/draft', { ...tok, body: { document: { ...documentBody, theme: { primaryColor: 'data:image/png;base64,AAAA' } } } });
  assertEquals(inline.status, 400);
  assertEquals((await inline.json()).error, 'MEDIA_OBJECT_REFERENCE_REQUIRED');
  const mismatch = await admin.call('POST', '/api/builder/pages/other_page/draft', { ...tok, body: { document: documentBody } });
  assertEquals(mismatch.status, 400);
  assertEquals((await mismatch.json()).error, 'BUILDER_KEY_MISMATCH');
  const invalidDoc = await admin.call('POST', '/api/builder/pages/home_page/draft', { ...tok, body: { document: { ...documentBody, blocks: [{ id: 'abcdef', type: 'script' }] } } });
  assertEquals(invalidDoc.status, 400);
  assertEquals((await invalidDoc.json()).error, 'BUILDER_UNKNOWN_COMPONENT');
  const saved = await admin.call('POST', '/api/builder/pages/home_page/draft', { ...tok, body: { document: documentBody, summary: 'Saved' } });
  assertEquals(saved.status, 200);
  assertEquals((await saved.json()).page.pageKey, 'home_page');
  const draftRpc = admin.queries.find((q) => q.sql.includes('builder_save_page_draft'));
  assertEquals(draftRpc?.params[0], USER_ID);
  assertEquals(draftRpc?.params[1], 'home_page');
  const publishDenied = await admin.call('POST', '/api/builder/pages/home_page/publish', { ...tok, body: { versionId: DEAL_UUID } });
  assertEquals(publishDenied.status, 403);
  assertEquals((await publishDenied.json()).error, 'BUILDER_SUPER_ADMIN_REQUIRED');

  const sup = new Harness();
  sup.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [sup.profile({ role: 'admin', is_super_admin: true })];
    if (sql.includes('builder_publish_page')) return [{ result: { ...row, status: 'published' } }];
    if (sql.includes('builder_publish_entity')) return [{ result: { versionId: DEAL_UUID, versionNumber: 2 } }];
    if (sql.includes('builder_upsert_record')) return [{ result: { id: DEAL_UUID } }];
    if (sql.includes('from public.platform_entities entity')) {
      return [{ key: 'inventory', schema: { key: 'inventory', label: 'Inventory', module: 'platform', fields: [{ key: 'name', label: 'Name', type: 'text', required: true }], relations: [], listView: { columns: [], searchFields: [] }, permissions: { read: 'admin', write: 'admin' } }, version_number: 2 }];
    }
    return [];
  };
  const published = await sup.call('POST', '/api/builder/pages/home_page/publish', { ...tok, body: { versionId: DEAL_UUID } });
  assertEquals(published.status, 200);
  assertEquals((await published.json()).page.status, 'published');
  const badVersion = await sup.call('POST', '/api/builder/pages/home_page/rollback', { ...tok, body: { targetVersionId: 'bad' } });
  assertEquals(badVersion.status, 400);
  assertEquals((await badVersion.json()).error, 'BUILDER_INVALID_VERSION');
  const record = await sup.call('POST', '/api/builder/entities/inventory/records', { ...tok, body: { data: { name: 'Widget' } } });
  assertEquals(record.status, 200);
  assertEquals((await record.json()).record.id, DEAL_UUID);
  const badField = await sup.call('POST', '/api/builder/entities/inventory/records', { ...tok, body: { data: { unknown: 'x' } } });
  assertEquals(badField.status, 400);
  assertEquals((await badField.json()).error, 'BUILDER_UNKNOWN_FIELD');
  const missingEntity = await admin.call('POST', '/api/builder/entities/nope/records', { ...tok, body: { data: {} } });
  assertEquals(missingEntity.status, 409);
  assertEquals((await missingEntity.json()).error, 'BUILDER_ENTITY_NOT_PUBLISHED');

  const report = new Harness();
  report.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [report.profile({ role: 'admin' })];
    if (sql.includes('from public.listings where status')) return [{ module: 'pg', listings: 3 }];
    return [];
  };
  const unknownMetric = await report.call('GET', '/api/builder/reports/drop_table', tok);
  assertEquals(unknownMetric.status, 400);
  assertEquals((await unknownMetric.json()).error, 'BUILDER_UNKNOWN_METRIC');
  const reportOk = await report.call('GET', '/api/builder/reports/listings_by_module', tok);
  assertEquals(reportOk.status, 200);
  assertEquals((await reportOk.json()).report.rows[0].listings, 3);
});

Deno.test('provider registration routes enforce Google identity, validation, admin review and idempotency', async () => {
  const h = new Harness();
  h.user = { ...h.user, app_metadata: { provider: 'phone' } };
  const phone = await h.call('POST', '/api/provider/registrations', { ...tok, body: {} });
  assertEquals(phone.status, 403);
  assertEquals((await phone.json()).error, 'VERIFIED_GOOGLE_IDENTITY_REQUIRED');
  const spoof = new Harness();
  spoof.user = { ...spoof.user, app_metadata: { provider: 'phone' }, user_metadata: { provider: 'google', provider_id: 'spoofed' } };
  const spoofRes = await spoof.call('POST', '/api/provider/registrations', { ...tok, body: {} });
  assertEquals(spoofRes.status, 403);
  assertEquals((await spoofRes.json()).error, 'VERIFIED_GOOGLE_IDENTITY_REQUIRED');

  const g = new Harness();
  g.user = {
    ...g.user,
    app_metadata: { provider: 'google', provider_id: 'google-sub-verified' },
    user_metadata: { provider_id: 'spoofed-provider-id', sub: 'spoofed-sub' },
  };
  const badRequest = await g.call('POST', '/api/provider/registrations', { ...tok, body: { requestId: 'bad' } });
  assertEquals(badRequest.status, 400);
  assertEquals((await badRequest.json()).error, 'INVALID_REGISTRATION_REQUEST_ID');
  const base = {
    requestId: DEAL_UUID, providerType: 'services', businessName: 'Acme Services',
    contactPhone: '+919876543210', city: 'Hyderabad', area: 'Gachibowli',
    providerKind: 'individual', serviceCategories: ['cat-plumbing'], skills: ['pipes'],
    experienceYears: 3, serviceArea: 'Hyderabad', pricingNote: 'x', availability: { days: ['mon'] },
  };
  const badModule = await g.call('POST', '/api/provider/registrations', { ...tok, body: { ...base, providerType: 'unknown' } });
  assertEquals(badModule.status, 400);
  assertEquals((await badModule.json()).error, 'INVALID_PROVIDER_REGISTRATION');
  const row = {
    id: DEAL_UUID, request_id: DEAL_UUID, user_id: USER_ID, provider_type: 'services',
    business_name: 'Acme Services', contact_phone: '+919876543210', city: 'Hyderabad', area: 'Gachibowli',
    provider_kind: 'individual', service_categories: ['cat-plumbing'], skills: ['pipes'], experience_years: 3,
    service_area: 'Hyderabad', pricing_note: 'x', availability: { days: ['mon'] }, status: 'pending',
    review_note: null, reviewed_by: null, reviewed_at: null, created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z',
  };
  g.sqlHandler = async (sql) => {
    if (sql.includes('private.provision_google_profile')) {
      assertEquals(sql.includes('profile_id as id'), true);
      return [{ id: USER_ID, email: 'customer@example.test', full_name: 'Test User', role: 'customer', account_status: 'active', avatar_url: '' }];
    }
    if (sql.includes('insert into public.provider_registration_requests')) return [row];
    return [];
  };
  const created = await g.call('POST', '/api/provider/registrations', { ...tok, body: base });
  assertEquals(created.status, 201);
  const createdBody = await created.json();
  assertEquals(createdBody.idempotent, false);
  assertEquals(createdBody.registration.providerType, 'services');
  const insert = g.queries.find((q) => q.sql.includes('insert into public.provider_registration_requests'));
  assertEquals(insert?.role, 'authenticated');
  const provision = g.queries.find((q) => q.sql.includes('private.provision_google_profile'));
  assertEquals(provision?.params[2], 'google-sub-verified');

  const active = new Harness();
  active.sqlHandler = async (sql) => {
    if (sql.includes('private.provision_google_profile')) return [{ id: USER_ID, role: 'provider', account_status: 'active' }];
    return [];
  };
  const already = await active.call('POST', '/api/provider/registrations', { ...tok, body: base });
  assertEquals(already.status, 409);
  assertEquals((await already.json()).error, 'PROVIDER_ALREADY_ACTIVE');

  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('from public.provider_registration_requests order by')) return [row];
    if (sql.includes('from public.provider_registration_requests where id = $1 for update')) return [row];
    if (sql.includes('private.review_provider_registration')) return [{ ...row, status: 'approved', reviewed_by: USER_ID }];
    return [];
  };
  const listDenied = await g.call('GET', '/api/admin/provider-registrations', tok);
  assertEquals(listDenied.status, 403);
  const listed = await admin.call('GET', '/api/admin/provider-registrations', tok);
  assertEquals(listed.status, 200);
  assertEquals((await listed.json()).registrations.length, 1);
  const badDecision = await admin.call('PATCH', `/api/admin/provider-registrations/${DEAL_UUID}/review`, { ...tok, body: { decision: 'maybe' } });
  assertEquals(badDecision.status, 400);
  const badId = await admin.call('PATCH', '/api/admin/provider-registrations/not-a-uuid/review', { ...tok, body: { decision: 'approved' } });
  assertEquals(badId.status, 400);
  assertEquals((await badId.json()).error, 'INVALID_REGISTRATION_ID');
  const reviewed = await admin.call('PATCH', `/api/admin/provider-registrations/${DEAL_UUID}/review`, { ...tok, body: { decision: 'approved', reviewNote: 'Checks passed' } });
  assertEquals(reviewed.status, 200);
  const reviewCall = admin.queries.find((q) => q.sql.includes('private.review_provider_registration'));
  assertEquals(reviewCall?.params[1], 'approved');
  assertEquals(reviewCall?.params[0], DEAL_UUID);
});

Deno.test('provider listing routes enforce ownership, admin assignment, state rules and Movies display-only', async () => {
  const listingRow = {
    id: LISTING_UUID, owner_id: USER_ID, business_id: BUSINESS_UUID, title: 'My Room', category_id: 'pg-boys', subcategory: 'Single',
    entity_type: 'property', price: 5000, price_unit: 'month', status: 'pending_approval', is_verified: false,
    provider_availability_status: 'not_reported', created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z',
    payload: { provider: { name: 'Test Provider' } }, provider_name: 'Test Provider', provider_phone: '+919876543210', public_media_images: [],
  };
  const h = new Harness();
  h.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('from public.listings l') && sql.includes('public_media_images')) return [listingRow];
    return [];
  };
  const customerList = await h.call('GET', '/api/provider/listings', { ...tok, body: undefined });
  assertEquals(customerList.status, 200);
  assertEquals((await h.call('GET', '/api/provider/listings?limit=101', tok)).status, 400);
  assertEquals((await h.call('GET', '/api/provider/listings?cursor=bad', tok)).status, 400);
  assertEquals((await h.call('GET', `/api/provider/listings?q=${'x'.repeat(121)}`, tok)).status, 400);
  const listBody = await customerList.json();
  assertEquals(listBody.listings[0].providerPhone, undefined);
  assertEquals(listBody.listings[0].providerId, undefined);
  const customerH = new Harness();
  customerH.sqlHandler = async (sql) => sql.includes('from public.profiles') ? [customerH.profile()] : [];
  const forbiddenList = await customerH.call('GET', '/api/provider/listings', tok);
  assertEquals(forbiddenList.status, 403);
  assertEquals((await forbiddenList.json()).error, 'FORBIDDEN_PROVIDER_ROLE_REQUIRED');
  const adminListDenied = await h.call('GET', '/api/admin/provider/listings', tok);
  assertEquals(adminListDenied.status, 403);
  assertEquals((await adminListDenied.json()).error, 'FORBIDDEN_ADMIN_REQUIRED');
  const ownersDenied = await h.call('GET', '/api/admin/provider-listing-owners', tok);
  assertEquals(ownersDenied.status, 403);

  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('is_current_user_super_admin')) return [{ is_super_admin: false }];
    if (sql.includes('from public.profiles p') && sql.includes("role = 'provider'")) return [{ id: OTHER_ID, full_name: 'Other', email: 'other@example.test' }];
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('from public.listings l') && sql.includes('public_media_images')) return [listingRow];
    return [];
  };
  const owners = await admin.call('GET', '/api/admin/provider-listing-owners', tok);
  assertEquals(owners.status, 200);
  assertEquals((await owners.json()).providers[0].id, OTHER_ID);
  const ownersQuery = admin.queries.find((q) => q.sql.includes('from public.profiles p'));
  assertEquals(ownersQuery?.sql.includes('live_edit_admin_can_edit'), true);
  assertEquals(ownersQuery?.params[0], false);
  const superOwners = new Harness();
  superOwners.sqlHandler = async (sql) => {
    if (sql.includes('is_current_user_super_admin')) return [{ is_super_admin: true }];
    if (sql.includes('from public.profiles p')) return [{ id: OTHER_ID, full_name: 'Other', email: 'other@example.test' }];
    if (sql.includes('from public.profiles')) return [superOwners.profile({ role: 'admin' })];
    return [];
  };
  const superOwnersRes = await superOwners.call('GET', '/api/admin/provider-listing-owners', tok);
  assertEquals(superOwnersRes.status, 200);
  assertEquals(superOwners.queries.find((q) => q.sql.includes('from public.profiles p'))?.params[0], true);

  const createH = new Harness();
  createH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [createH.profile({ role: 'provider', full_name: 'Test Provider' })];
    if (sql.includes('insert into public.listings')) return [listingRow];
    if (sql.includes('from public.listings l') && sql.includes('where l.id = $1')) return [listingRow];
    return [];
  };
  const badCreate = await createH.call('POST', '/api/provider/listings', { ...tok, body: { title: 'x', categoryId: 'pg-boys', subcategory: 'Single' } });
  assertEquals(badCreate.status, 400);
  assertEquals((await badCreate.json()).error, 'INVALID_LISTING_FIELDS');
  const movieCreate = await createH.call('POST', '/api/provider/listings', { ...tok, body: { title: 'Movie Night', categoryId: 'movies', subcategory: 'Action' } });
  assertEquals(movieCreate.status, 409);
  assertEquals((await movieCreate.json()).error, 'MOVIES_MODULE_DISPLAY_ONLY');
  const validCreate = await createH.call('POST', '/api/provider/listings', { ...tok, body: { title: 'My Room', categoryId: 'pg-boys', subcategory: 'Single', price: 5000, priceUnit: 'month' } });
  assertEquals(validCreate.status, 201);
  const insert = createH.queries.find((q) => q.sql.includes('insert into public.listings'));
  assertEquals(insert?.params[1], USER_ID);
  assertEquals(insert?.params[8], 'pending_approval');

  const patchOther = new Harness();
  patchOther.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [patchOther.profile({ role: 'provider' })];
    if (sql.includes('from public.listings where id = $1 for update')) return [{ ...listingRow, owner_id: OTHER_ID }];
    return [];
  };
  const notOwner = await patchOther.call('PATCH', `/api/provider/listings/${LISTING_UUID}`, { ...tok, body: { title: 'Hijack' } });
  assertEquals(notOwner.status, 403);
  assertEquals((await notOwner.json()).error, 'FORBIDDEN_NOT_LISTING_OWNER');

  const patchH = new Harness();
  patchH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [patchH.profile({ role: 'provider' })];
    if (sql.includes('from public.businesses b')) return [{ id: BUSINESS_UUID, module_type: 'pg_hostels', approval_status: 'approved', is_enabled: true, role: 'owner', module_enabled: true, module_approval_status: 'approved', member_modules: [] }];
    if (sql.includes('from public.listings where id = $1 for update')) return [listingRow];
    if (sql.includes('update public.listings')) return [listingRow];
    if (sql.includes('from public.listings l') && sql.includes('where l.id = $1')) return [listingRow];
    return [];
  };
  const selfPublish = await patchH.call('PATCH', `/api/provider/listings/${LISTING_UUID}`, { ...tok, headers: { 'x-business-id': BUSINESS_UUID }, body: { title: 'My Room 2', status: 'active' } });
  assertEquals(selfPublish.status, 403);
  assertEquals((await selfPublish.json()).error, 'FORBIDDEN_ADMIN_APPROVAL_REQUIRED');

  const reviewH = new Harness();
  reviewH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [reviewH.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ is_super_admin: false }];
    if (sql.includes('live_edit_admin_can_edit')) return [{ allowed: false }];
    if (sql.includes('from public.listings where id = $1 for update')) return [listingRow];
    return [];
  };
  const assignmentDenied = await reviewH.call('PATCH', `/api/admin/provider/listings/${LISTING_UUID}/review`, { ...tok, body: { decision: 'active' } });
  assertEquals(assignmentDenied.status, 403);
  assertEquals((await assignmentDenied.json()).error, 'LISTING_ASSIGNMENT_REQUIRED');

  const superReview = new Harness();
  superReview.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [superReview.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ is_super_admin: true }];
    if (sql.includes('from public.listings where id = $1 for update')) return [listingRow];
    if (sql.includes('update public.listings set status')) return [{ id: LISTING_UUID }];
    if (sql.includes('from public.listings l') && sql.includes('where l.id = $1')) return [{ ...listingRow, status: 'active' }];
    return [];
  };
  const reviewed = await superReview.call('PATCH', `/api/admin/provider/listings/${LISTING_UUID}/review`, { ...tok, body: { decision: 'active' } });
  assertEquals(reviewed.status, 200);
  const reviewedBody = await reviewed.json();
  assertEquals(reviewedBody.listing.status, 'active');
  assertEquals('providerPhone' in reviewedBody.listing, false);
  assertEquals('providerName' in reviewedBody.listing, false);
  assertEquals(superReview.queries.some((q) => q.sql.includes('bos.review_transition')), true);
  const archiveDenied = await patchOther.call('DELETE', `/api/provider/listings/${LISTING_UUID}`, tok);
  assertEquals(archiveDenied.status, 403);
});

Deno.test('provider listing reads enforce P0.18.5 projection, payload and media sanitization', async () => {
  const dirtyRow = {
    id: LISTING_UUID, owner_id: USER_ID, business_id: BUSINESS_UUID, title: 'My Room', category_id: 'pg-boys', subcategory: 'Single',
    entity_type: 'property', price: 5000, price_unit: 'month', status: 'pending_approval', is_verified: false,
    provider_availability_status: 'not_reported', created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z',
    payload: {
      description: 'Safe description',
      email: 'hidden@example.test', phone: '+91999', contactPhone: '+91888', whatsapp: '+91777',
      paymentStatus: 'paid', bookingId: 'booking-1', credentials: 'secret',
      nested: { phone: 'nested-phone', safe: 'kept' },
      provider: { id: 'client-provider', name: 'Client Name', phone: '+91000' },
      images: ['storage://bos-public-media/room.jpg', 'storage://bos-public-media/not-ready.jpg', 'https://evil.example/x.jpg'],
    },
    provider_name: 'Leaked Name', provider_phone: '+919876543210',
    public_media_images: ['storage://bos-public-media/room.jpg'],
  };
  const provider = new Harness();
  provider.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [provider.profile({ role: 'provider' })];
    if (sql.includes('from public.listings l') && sql.includes('public_media_images')) return [dirtyRow];
    return [];
  };
  const res = await provider.call('GET', '/api/provider/listings', tok);
  assertEquals(res.status, 200);
  const listing = (await res.json()).listings[0];
  assertEquals(listing.ownerUserId, undefined);
  assertEquals(listing.providerId, undefined);
  assertEquals(listing.providerName, undefined);
  assertEquals(listing.providerPhone, undefined);
  assertEquals(listing.payload.description, 'Safe description');
  assertEquals('email' in listing.payload, false);
  assertEquals('phone' in listing.payload, false);
  assertEquals('contactPhone' in listing.payload, false);
  assertEquals('whatsapp' in listing.payload, false);
  assertEquals('paymentStatus' in listing.payload, false);
  assertEquals('bookingId' in listing.payload, false);
  assertEquals('credentials' in listing.payload, false);
  assertEquals('phone' in listing.payload.nested, false);
  assertEquals(listing.payload.nested.safe, 'kept');
  assertEquals('provider' in listing.payload, false);
  assertEquals(listing.payload.images, ['storage://bos-public-media/room.jpg']);
  const listQuery = provider.queries.find((q) => q.sql.includes('from public.listings l') && q.sql.includes('public_media_images'));
  assertEquals(listQuery?.sql.includes('public.profiles'), false);

  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('from public.listings l') && sql.includes('public_media_images')) return [dirtyRow];
    return [];
  };
  const adminRes = await admin.call('GET', '/api/admin/provider/listings', tok);
  assertEquals(adminRes.status, 200);
  const adminListing = (await adminRes.json()).listings[0];
  assertEquals(adminListing.ownerUserId, USER_ID);
  assertEquals(adminListing.providerId, 'prov-11111111');
  assertEquals(adminListing.providerName, undefined);
  assertEquals(adminListing.providerPhone, undefined);
  assertEquals('email' in adminListing.payload, false);
  assertEquals(adminListing.payload.images, ['storage://bos-public-media/room.jpg']);
});

Deno.test('provider listing writes enforce approved business context and sanitized payloads', async () => {
  const businessRow = {
    id: BUSINESS_UUID, module_type: 'pg_hostels', approval_status: 'approved', is_enabled: true,
    role: 'owner', module_enabled: true, module_approval_status: 'approved', member_modules: [],
  };
  const listingRow = {
    id: LISTING_UUID, owner_id: USER_ID, business_id: BUSINESS_UUID, title: 'My Room', category_id: 'pg-boys', subcategory: 'Single',
    entity_type: 'property', price: 5000, price_unit: 'month', status: 'pending_approval', is_verified: false,
    provider_availability_status: 'not_reported', created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z',
    payload: {}, provider_name: 'Leaked', provider_phone: '+919876543210',
    public_media_images: ['storage://bos-public-media/room.jpg'],
  };
  const body = {
    id: LISTING_UUID, title: 'My Room', categoryId: 'pg-boys', subcategory: 'Single', price: 5000, priceUnit: 'month',
    payload: {
      description: 'Safe description', email: 'x@example.test', phone: '+91 99999 99999',
      contactPhone: '+91 88888 88888', whatsapp: '+91 77777 77777',
      nested: { phone: 'nested-phone', safe: 'kept' },
      paymentStatus: 'paid', bookingId: 'booking-1', credentials: 'secret',
      images: ['storage://bos-public-media/room.jpg', 'https://evil.example/x.jpg', 'storage://private-bucket/secret.jpg'],
    },
  };
  const create = new Harness();
  create.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [create.profile({ role: 'provider', full_name: 'Test Provider' })];
    if (sql.includes('from public.businesses b')) return [businessRow];
    if (sql.includes('insert into public.listings')) return [listingRow];
    if (sql.includes('from public.listings l') && sql.includes('where l.id = $1')) return [listingRow];
    return [];
  };
  const created = await create.call('POST', '/api/provider/listings', { ...tok, headers: { 'x-business-id': BUSINESS_UUID }, body });
  assertEquals(created.status, 201);
  const insert = create.queries.find((q) => q.sql.includes('insert into public.listings'));
  assertEquals(insert?.params[11], BUSINESS_UUID);
  const stored = JSON.parse(String(insert?.params[9]));
  assertEquals(stored.description, 'Safe description');
  assertEquals('email' in stored, false);
  assertEquals('phone' in stored, false);
  assertEquals('contactPhone' in stored, false);
  assertEquals('whatsapp' in stored, false);
  assertEquals('phone' in stored.nested, false);
  assertEquals(stored.nested.safe, 'kept');
  assertEquals('paymentStatus' in stored, false);
  assertEquals('bookingId' in stored, false);
  assertEquals('credentials' in stored, false);
  assertEquals(stored.images, ['storage://bos-public-media/room.jpg']);
  const createdListing = (await created.json()).listing;
  assertEquals(createdListing.ownerUserId, undefined);
  assertEquals(createdListing.providerId, undefined);
  assertEquals(createdListing.providerName, undefined);
  assertEquals(createdListing.providerPhone, undefined);
  assertEquals(createdListing.payload.images, ['storage://bos-public-media/room.jpg']);

  const missing = new Harness();
  missing.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [missing.profile({ role: 'provider' })];
    if (sql.includes('has_business')) return [{ has_business: true }];
    return [];
  };
  const missingRes = await missing.call('POST', '/api/provider/listings', { ...tok, body });
  assertEquals(missingRes.status, 403);
  assertEquals((await missingRes.json()).error, 'BUSINESS_CONTEXT_REQUIRED');

  const pending = new Harness();
  pending.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [pending.profile({ role: 'provider' })];
    if (sql.includes('from public.businesses b')) return [{ ...businessRow, approval_status: 'pending' }];
    return [];
  };
  const pendingRes = await pending.call('POST', '/api/provider/listings', { ...tok, headers: { 'x-business-id': BUSINESS_UUID }, body });
  assertEquals(pendingRes.status, 403);
  assertEquals((await pendingRes.json()).error, 'BUSINESS_ACCESS_DENIED');

  const mismatch = new Harness();
  mismatch.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [mismatch.profile({ role: 'provider' })];
    if (sql.includes('from public.businesses b')) return [businessRow];
    if (sql.includes('from public.listings where id = $1 for update')) return [{ ...listingRow, business_id: null }];
    return [];
  };
  const updateRes = await mismatch.call('PATCH', `/api/provider/listings/${LISTING_UUID}`, { ...tok, headers: { 'x-business-id': BUSINESS_UUID }, body: { title: 'Changed' } });
  assertEquals(updateRes.status, 403);
  assertEquals((await updateRes.json()).error, 'FORBIDDEN_BUSINESS_CONTEXT');
  const deleteRes = await mismatch.call('DELETE', `/api/provider/listings/${LISTING_UUID}`, { ...tok, headers: { 'x-business-id': BUSINESS_UUID } });
  assertEquals(deleteRes.status, 403);
  assertEquals((await deleteRes.json()).error, 'FORBIDDEN_BUSINESS_CONTEXT');

  const ok = new Harness();
  ok.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [ok.profile({ role: 'provider' })];
    if (sql.includes('from public.businesses b')) return [businessRow];
    if (sql.includes('from public.listings where id = $1 for update')) return [listingRow];
    if (sql.includes('update public.listings')) return [{ id: LISTING_UUID }];
    if (sql.includes('from public.listings l') && sql.includes('where l.id = $1')) return [listingRow];
    return [];
  };
  const updated = await ok.call('PATCH', `/api/provider/listings/${LISTING_UUID}`, { ...tok, headers: { 'x-business-id': BUSINESS_UUID }, body: { title: 'Changed' } });
  assertEquals(updated.status, 200);
  const updatedListing = (await updated.json()).listing;
  assertEquals(updatedListing.providerPhone, undefined);
  assertEquals(updatedListing.providerName, undefined);
  assertEquals(updatedListing.ownerUserId, undefined);
  const archived = await ok.call('DELETE', `/api/provider/listings/${LISTING_UUID}`, { ...tok, headers: { 'x-business-id': BUSINESS_UUID } });
  assertEquals(archived.status, 200);
  assertEquals((await archived.json()).listing.providerPhone, undefined);
});

Deno.test('stay host inventory routes enforce host role, ownership and input validation', async () => {
  const noAuth = new Harness();
  const denied = await noAuth.call('PUT', '/api/stays/host/properties', { body: {} });
  assertEquals(denied.status, 401);
  const customer = new Harness();
  customer.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [customer.profile({ role: 'customer' })];
    return [];
  };
  const noOwned = await customer.call('PUT', '/api/stays/host/properties', { ...tok, body: {} });
  assertEquals(noOwned.status, 403);
  assertEquals((await noOwned.json()).error, 'ACTIVE_PROVIDER_REQUIRED');

  const listing = { id: LISTING_UUID, title: 'Hotel', status: 'pending_approval', payload: { stayLifecycle: 'draft' } };
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('from public.listings l') && sql.includes('owner_id = auth.uid()')) return (params[0] === LISTING_UUID ? [listing] : []);
    if (sql.includes('from public.listings') && sql.includes('where id = $1 and owner_id = auth.uid()')) return (params[0] === LISTING_UUID ? [listing] : []);
    if (sql.includes('insert into public.stay_properties')) return [{ listing_id: LISTING_UUID, name: 'Hotel', city: 'Hyderabad', is_active: false }];
    if (sql.includes('insert into public.stay_room_types')) return [{ id: DEAL_UUID, name: 'Deluxe' }];
    if (sql.includes('insert into public.stay_units')) return [{ id: DEAL_UUID, label: '101' }];
    if (sql.includes('insert into public.stay_blocks')) return [{ id: DEAL_UUID, unit_id: DEAL_UUID }];
    return [];
  };
  const notOwned = await h.call('PUT', '/api/stays/host/properties', { ...tok, body: { listingId: 'other', name: 'Hotel', city: 'Hyderabad' } });
  assertEquals(notOwned.status, 404);
  assertEquals((await notOwned.json()).error, 'OWNED_STAY_LISTING_REQUIRED');
  const badOption = await h.call('PUT', '/api/stays/host/properties', { ...tok, body: { listingId: LISTING_UUID, name: 'Hotel', city: 'Hyderabad', propertyType: 'spaceship' } });
  assertEquals(badOption.status, 400);
  assertEquals((await badOption.json()).error, 'INVALID_PROPERTY_OPTIONS');
  const saved = await h.call('PUT', '/api/stays/host/properties', { ...tok, body: { listingId: LISTING_UUID, name: 'Hotel', city: 'Hyderabad', basePricePaise: 250000, bedrooms: 2, beds: 3, maxGuests: 4 } });
  assertEquals(saved.status, 200);
  const propInsert = h.queries.find((q) => q.sql.includes('insert into public.stay_properties'));
  assertEquals(propInsert?.params[1], USER_ID);
  assertEquals(propInsert?.params[29], false, 'unapproved listing must stay inactive');

  const badProp = await h.call('POST', '/api/stays/host/room-types', { ...tok, body: { propertyId: 'bad', name: 'Deluxe', basePricePaise: 1000 } });
  assertEquals(badProp.status, 400);
  assertEquals((await badProp.json()).error, 'INVALID_PROPERTY_ID');
  const room = await h.call('POST', '/api/stays/host/room-types', { ...tok, body: { propertyId: DEAL_UUID, name: 'Deluxe', basePricePaise: 1000 } });
  assertEquals(room.status, 201);
  const badUnit = await h.call('POST', '/api/stays/host/units', { ...tok, body: { roomTypeId: ROOM_TYPE_ID, label: '' } });
  assertEquals(badUnit.status, 400);
  assertEquals((await badUnit.json()).error, 'UNIT_LABEL_REQUIRED');
  const unit = await h.call('POST', '/api/stays/host/units', { ...tok, body: { roomTypeId: ROOM_TYPE_ID, label: '101' } });
  assertEquals(unit.status, 201);
  const badBlock = await h.call('POST', '/api/stays/host/blocks', { ...tok, body: { unitId: LISTING_UUID, startsOn: '2026-12-22', endsOn: '2026-12-20' } });
  assertEquals(badBlock.status, 400);
  assertEquals((await badBlock.json()).error, 'INVALID_DATE_RANGE');
  const block = await h.call('POST', '/api/stays/host/blocks', { ...tok, body: { unitId: LISTING_UUID, startsOn: '2026-12-20', endsOn: '2026-12-22' } });
  assertEquals(block.status, 201);
});

Deno.test('stay host media ordering, QR scan and booking actions verify ownership and state', async () => {
  const listing = { id: LISTING_UUID, title: 'Hotel', status: 'active', payload: { stayLifecycle: 'approved' } };
  const h = new Harness();
  h.sqlHandler = async (sql, params) => {
    if (sql.includes('from public.profiles')) return [h.profile({ role: 'provider' })];
    if (sql.includes('from public.listings') && sql.includes('owner_id = auth.uid()')) return (params[0] === LISTING_UUID ? [listing] : []);
    if (sql.includes('public.media_assets')) {
      if (sql.includes('select id,')) {
        const ids = Array.isArray(params[0]) ? params[0] : [];
        return ids.includes(DEAL_UUID) ? [{ id: DEAL_UUID, reference: 'storage://bos-public-media/a.jpg' }] : [];
      }
      return [{ id: DEAL_UUID }];
    }
    if (sql.includes('update public.listings set payload')) return [{ id: LISTING_UUID }];
    return [];
  };
  const badOrder = await h.call('PUT', '/api/stays/host/media-order', { ...tok, body: { listingId: LISTING_UUID, mediaIds: ['bad'] } });
  assertEquals(badOrder.status, 400);
  assertEquals((await badOrder.json()).error, 'INVALID_MEDIA_ORDER');
  const missingMedia = await h.call('PUT', '/api/stays/host/media-order', { ...tok, body: { listingId: LISTING_UUID, mediaIds: [BOOKING_UUID] } });
  assertEquals(missingMedia.status, 403);
  assertEquals((await missingMedia.json()).error, 'OWNED_READY_MEDIA_REQUIRED');
  const ordered = await h.call('PUT', '/api/stays/host/media-order', { ...tok, body: { listingId: LISTING_UUID, mediaIds: [DEAL_UUID] } });
  assertEquals(ordered.status, 200);
  assertEquals((await ordered.json()).images[0], 'storage://bos-public-media/a.jpg');

  const booking = { id: BOOKING_UUID, status: 'checked_in', check_in: '2026-12-15', user_id: USER_ID, payment_mode: 'pay_after_service', payment_status: 'pay_later', owner_user_id: USER_ID };
  const scanH = new Harness();
  scanH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [scanH.profile({ role: 'provider' })];
    if (sql.includes('from public.bookings b') && sql.includes('p.owner_user_id = $2')) {
      return [{ id: BOOKING_UUID, status: 'confirmed', check_in: '2026-12-15', customer_name: 'Guest', property_name: 'Hotel' }];
    }
    if (sql.includes("set status='checked_in'")) return [{ id: BOOKING_UUID, status: 'checked_in' }];
    return [];
  };
  const noToken = await scanH.call('POST', '/api/stays/host/bookings/scan', { ...tok, body: {} });
  assertEquals(noToken.status, 400);
  assertEquals((await noToken.json()).error, 'QR_TOKEN_REQUIRED');
  const badToken = await scanH.call('POST', '/api/stays/host/bookings/scan', { ...tok, body: { token: 'not-a-token' } });
  assertEquals(badToken.status, 400);
  assertEquals((await badToken.json()).error, 'QR_INVALID');
  const encoded = btoa(JSON.stringify({ v: 1, b: BOOKING_UUID, exp: Date.parse('2026-12-16T00:00:00Z') }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(HMAC_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded)));
  let binary = '';
  for (const byte of sig) binary += String.fromCharCode(byte);
  const token = `bos1.${encoded}.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')}`;
  const scanned = await scanH.call('POST', '/api/stays/host/bookings/scan', { ...tok, body: { token } });
  assertEquals(scanned.status, 200);
  const scannedBody = await scanned.json();
  assertEquals(scannedBody.status, 'checked_in');
  assertEquals(scannedBody.bookingId, BOOKING_UUID);

  const actionH = new Harness();
  actionH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [actionH.profile({ role: 'provider' })];
    if (sql.includes('from public.bookings b') && sql.includes('p.owner_user_id = $2')) return [booking];
    if (sql.includes('sweep_stay_requests')) return [];
    if (sql.includes('set status = \'completed\'')) return [];
    return [];
  };
  const badAction = await actionH.call('POST', `/api/stays/host/bookings/${BOOKING_UUID}/action`, { ...tok, body: { action: 'bogus' } });
  assertEquals(badAction.status, 400);
  assertEquals((await badAction.json()).error, 'INVALID_BOOKING_ACTION');
  const checkout = await actionH.call('POST', `/api/stays/host/bookings/${BOOKING_UUID}/action`, { ...tok, body: { action: 'check_out' } });
  assertEquals(checkout.status, 200);
  assertEquals((await checkout.json()).status, 'completed');
  const collect = await actionH.call('POST', `/api/stays/host/bookings/${BOOKING_UUID}/action`, { ...tok, body: { action: 'collect_payment' } });
  assertEquals(collect.status, 200);
  assertEquals((await collect.json()).paymentStatus, 'collected_offline');

  const notOwnerH = new Harness();
  notOwnerH.sqlHandler = async (sql) => {
    if (sql.includes('from public.profiles')) return [notOwnerH.profile({ role: 'provider' })];
    if (sql.includes('from public.bookings b')) return [];
    return [];
  };
  const forbidden = await notOwnerH.call('POST', `/api/stays/host/bookings/${BOOKING_UUID}/action`, { ...tok, body: { action: 'check_in' } });
  assertEquals(forbidden.status, 403);
  assertEquals((await forbidden.json()).error, 'FORBIDDEN');
});

Deno.test('super-admin operational routes require super admin, audit reasons and fail closed on manual money paths', async () => {
  const noAuth = new Harness();
  const denied = await noAuth.call('GET', '/api/super-admin/overview');
  assertEquals(denied.status, 401);
  const admin = new Harness();
  admin.sqlHandler = async (sql) => {
    if (sql.includes('as users_total')) return [];
    if (sql.includes('from public.profiles')) return [admin.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: false }];
    return [];
  };
  const notSuper = await admin.call('GET', '/api/super-admin/overview', tok);
  assertEquals(notSuper.status, 403);
  assertEquals((await notSuper.json()).error, 'SUPER_ADMIN_REQUIRED');
  const badReason = await admin.call('POST', '/api/super-admin/users/action', { ...tok, body: { userId: USER_ID, action: 'promote', reason: 'x' } });
  assertEquals(badReason.status, 400);
  assertEquals((await badReason.json()).error, 'AUDIT_REASON_REQUIRED');

  const sup = new Harness();
  sup.sqlHandler = async (sql) => {
    if (sql.includes('as users_total')) {
      return [{ users_total: 10, users_active: 8, users_providers: 3, users_admins: 1, listings_total: 5, listings_active: 4, listings_pending: 1, listings_archived: 0, bookings_total: 6, bookings_confirmed: 2, bookings_cancelled: 1, bookings_completed: 3, bookings_gross_amount: 120000, payments_intents: 4, payments_verified: 2 }];
    }
    if (sql.includes('from public.profiles')) return [sup.profile({ role: 'admin' })];
    if (sql.includes('is_current_user_super_admin')) return [{ ok: true }];
    if (sql.includes('manage_user_access')) return [{ id: OTHER_ID, email: 'other@example.test', role: 'provider', account_status: 'active', verified: true }];
    if (sql.includes('from public.listings where id = $1 for update')) return [{ id: LISTING_UUID, title: 'My Room', category_id: 'pg-boys', entity_type: 'property', status: 'pending_approval', price: 5000 }];
    if (sql.includes('update public.listings set status')) return [{ id: LISTING_UUID }];
    if (sql.includes('select * from public.listings where id = $1 for update')) return [{ id: LISTING_UUID, title: 'My Room', category_id: 'pg-boys', entity_type: 'property', status: 'pending_approval', price: 5000 }];
    return [];
  };
  const overview = await sup.call('GET', '/api/super-admin/overview', tok);
  assertEquals(overview.status, 200);
  const overviewBody = await overview.json();
  assertEquals(overviewBody.stats.users.total, 10);
  assertEquals(overviewBody.stats.bookings.grossAmount, 120000);
  assertEquals(overviewBody.auditIntegrity.chainValid, false);

  const noReason = await sup.call('POST', '/api/super-admin/users/action', { ...tok, body: { userId: USER_ID, action: 'promote', reason: '' } });
  assertEquals(noReason.status, 400);
  assertEquals((await noReason.json()).error, 'AUDIT_REASON_REQUIRED');
  const unsupported = await sup.call('POST', '/api/super-admin/users/action', { ...tok, body: { userId: USER_ID, action: 'delete_all', reason: 'Cleanup request' } });
  assertEquals(unsupported.status, 400);
  assertEquals((await unsupported.json()).error, 'UNSUPPORTED_USER_ACTION');
  const promoted = await sup.call('POST', '/api/super-admin/users/action', { ...tok, body: { userId: OTHER_ID, action: 'promote', reason: 'Approved by owner' } });
  assertEquals(promoted.status, 200);
  const rpc = sup.queries.find((q) => q.sql.includes('manage_user_access'));
  assertEquals(rpc?.params[1], 'promote');
  assertEquals(rpc?.params[2], 'Approved by owner');

  const archived = await sup.call('POST', '/api/super-admin/listings/action', { ...tok, body: { listingId: LISTING_UUID, action: 'archive', reason: 'Policy review' } });
  assertEquals(archived.status, 200);
  assertEquals((await archived.json()).listing.status, 'archived');
  assertEquals(sup.queries.some((q) => q.sqlText.includes('insert into public.live_edit_audit_events') && q.sqlText.includes('super_admin_gateway')), true);
  assertEquals(sup.queries.some((q) => q.sqlText.includes('update public.listings set status')), true);
  assertEquals(sup.queries.some((q) => q.role === 'service_role'), true);

  const notSuperMoney = new Harness();
  notSuperMoney.sqlHandler = async (sql) => {
    if (sql.includes("from public.profiles")) return [notSuperMoney.profile({ role: "admin" })];
    if (sql.includes("is_current_user_super_admin")) return [{ ok: false }];
    return [];
  };
  const paymentsDenied = await notSuperMoney.call('POST', '/api/super-admin/payments/action', { ...tok, body: { action: 'approve', reason: 'Manual request' } });
  assertEquals(paymentsDenied.status, 503);
  assertEquals(notSuperMoney.queries.some((q) => q.sql.includes('insert into public.super_admin_audit_events')), true);
  assertEquals(notSuperMoney.queries.some((q) => String(q.params[3] || '').includes('Manual request')), true);
  const refundDenied = await notSuperMoney.call('POST', `/api/refunds/${DEAL_UUID}/reconcile-manual`, { ...tok, body: { reason: 'Manual request' } });
  assertEquals(refundDenied.status, 503);
  assertEquals(notSuperMoney.queries.filter((q) => q.sql.includes('insert into public.super_admin_audit_events')).length, 2);
  assertEquals(notSuperMoney.queries.some((q) => q.sql.includes('delete from public.listings') || q.sql.includes('update public.bookings')), false);
  const badRefundReason = await notSuperMoney.call('POST', `/api/refunds/${DEAL_UUID}/reconcile-manual`, { ...tok, body: { reason: 'x' } });
  assertEquals(badRefundReason.status, 400);
  assertEquals((await badRefundReason.json()).error, 'AUDIT_REASON_REQUIRED');
  assertEquals(notSuperMoney.queries.filter((q) => q.sql.includes('insert into public.super_admin_audit_events')).length, 2);
  const movieArchive = await sup.call('POST', '/api/super-admin/listings/action', { ...tok, body: { listingId: LISTING_UUID, action: 'force_approve', reason: 'Policy review' } });
  assertEquals(movieArchive.status, 200);
  assertEquals(sup.queries.some((q) => q.sqlText.includes('bos.review_transition')), true);

  const payments = await sup.call('POST', '/api/super-admin/payments/action', { ...tok, body: { action: 'approve', reason: 'Manual request' } });
  assertEquals(payments.status, 503);
  assertEquals((await payments.json()).error, 'MANUAL_SETTLEMENT_REQUIRES_PROVIDER_EVIDENCE');
  const refund = await sup.call('POST', `/api/refunds/${DEAL_UUID}/reconcile-manual`, { ...tok, body: { reason: 'Manual request' } });
  assertEquals(refund.status, 503);
  assertEquals((await refund.json()).error, 'REFUND_PROVIDER_NOT_CONFIGURED');
  const createUser = await sup.call('POST', '/api/admin/users', { ...tok, body: { name: 'X', phone: '+919876543210' } });
  assertEquals(createUser.status, 409);
  assertEquals((await createUser.json()).error, 'GOOGLE_SIGNUP_REQUIRED');
});
