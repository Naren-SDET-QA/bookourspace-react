/**
 * Disposable PostgreSQL 17.11 integration for the P0.4/P0.5 service, venue and
 * class routes added to the Edge gateway. Run via
 * `node scripts/no-gcp-p0-routes-integration.mjs`.
 */
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway } from './handler.ts';
import { createRuntimeDeps, parseDbUrl } from './runtime.ts';

const dbUrl = Deno.env.get('BOS_EDGE_TEST_DATABASE_URL') || '';
const skip = !dbUrl;
const ids = {
  customer: '11111111-1111-4111-8111-111111111111',
  provider: '22222222-2222-4222-8222-222222222222',
  admin: '55555555-5555-4555-8555-555555555555',
  otherCustomer: '33333333-3333-4333-8333-333333333333',
  otherProvider: '44444444-4444-4444-8444-444444444444',
};
const tokens = {
  customer: 'token-p0-customer', provider: 'token-p0-provider', admin: 'token-p0-admin',
  otherCustomer: 'token-p0-other-customer', otherProvider: 'token-p0-other-provider',
};
const completedBooking = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const trackingBooking = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const otherTrackingBooking = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const listingService = 'svc-p0-listing';
const listingVenue = 'venue-p0-listing';
const listingCourse = 'course-p0-listing';
const stayListing = 'stay-p0-lifecycle';
const stayRoom = '99999999-9999-4999-8999-999999999999';
const stayRoomSuite = '88888888-8888-4888-8888-888888888888';
const stayUnitOne = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const stayUnitTwo = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const staySuiteUnit = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

Deno.test({
  name: 'P0.4/P0.5 service, catalog, venue and class gateway routes use reviewed RPCs and RLS-backed reads',
  ignore: skip,
  async fn(t) {
    const pool = new Pool(parseDbUrl(dbUrl), 8);
    const q = async (sql: string, params: unknown[] = []) => {
      const client = await pool.connect();
      try { return await client.queryObject(sql, params); } finally { client.release(); }
    };
    const runAs = async <T>(uid: string, role: string, run: (client: any) => Promise<T>): Promise<T> => {
      const client = await pool.connect();
      try {
        await client.queryObject('begin');
        await client.queryObject(`select set_config('request.jwt.claim.sub',$1,true) as sub_claim, set_config('request.jwt.claims',$2,true) as claims`, [uid, JSON.stringify({ sub: uid, role })]);
        const result = await run(client);
        await client.queryObject('commit');
        return result;
      } catch (error) {
        await client.queryObject('rollback');
        throw error;
      } finally { client.release(); }
    };
      const lifecycle = async () => {
        const client = await pool.connect();
        try {
          await client.queryObject('begin');
          await client.queryObject(`select set_config('request.jwt.claim.sub',$1,true) as sub_claim, set_config('request.jwt.claims',$2,true) as claims`, [ids.provider, JSON.stringify({ sub: ids.provider, role: 'provider' })]);
          const draft = await client.queryObject<{ result: any }>(`select public.create_stay_owner_draft('P0 Stay','P0 Stay','Hyderabad','hotel','Test Area','Test address') as result`);
          const created = draft.rows[0].result;
          await client.queryObject(`insert into public.stay_room_types (id, property_id, name, max_adults, max_children, base_price_paise, amenities, is_active) values ($1,$2,'Deluxe',2,1,800000,'{"wifi"}',true)`, [stayRoom, created.propertyId]);
          await client.queryObject(`insert into public.stay_room_types (id, property_id, name, max_adults, max_children, base_price_paise, amenities, is_active) values ($1,$2,'Suite',4,2,1200000,'{"wifi","ac"}',true)`, [stayRoomSuite, created.propertyId]);
          await client.queryObject(`insert into public.stay_units (id,room_type_id,label,is_active) values ($1,$2,'A-101',true),($3,$2,'A-102',true)`, [stayUnitOne, stayRoom, stayUnitTwo]);
          await client.queryObject(`insert into public.stay_units (id,room_type_id,label,is_active) values ($1,$2,'S-201',true)`, [staySuiteUnit, stayRoomSuite]);
          await client.queryObject(`select public.save_stay_listing_documents($1,$2::jsonb)`, [created.listingId, JSON.stringify({ images: ['https://example.test/stay.jpg'], verificationDocuments: [{ kind: 'gst_certificate' }, { kind: 'property_ownership' }, { kind: 'government_id' }] })]);
          await client.queryObject(`update public.stay_properties set base_price_paise=800000, is_active=true where listing_id=$1`, [created.listingId]);
          await client.queryObject(`select public.submit_stay_listing_for_review($1)`, [created.listingId]);
          await client.queryObject(`select set_config('request.jwt.claim.sub',$1,true) as sub_claim, set_config('request.jwt.claims',$2,true) as claims`, [ids.admin, JSON.stringify({ sub: ids.admin, role: 'admin' })]);
          await client.queryObject(`select public.review_stay_listing($1,'approve','P0 disposable approval',null)`, [created.listingId]);
          await client.queryObject('commit');
          return created.listingId;
        } catch (error) {
          await client.queryObject('rollback');
          throw error;
        } finally { client.release(); }
      };
    const proxySecret = 'p0-routes-proxy-secret-0123456789abcdef';
    const hmacSecret = 'p0-routes-rate-secret-0123456789abcdef';
    const env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_PROJECT_ID: 'projectref123',
      BOS_EDGE_DATABASE_URL: dbUrl, BOS_SERVER_HMAC_SECRET: hmacSecret, BOS_EDGE_PROXY_SECRET: proxySecret,
      BOS_EDGE_RUNTIME_ENV: 'test', BOS_SERVICE_TENANT_ID: 'default',
      BOS_VENUE_PAYMENT_SANDBOX: '1', BOS_VENUE_PAYMENT_SANDBOX_SECRET: 'venue-sandbox-secret-0123456789',
    };
    const authUsers = new Map<string, any>([
      [tokens.customer, { id: ids.customer, email: 'p0-customer@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'P0 Customer' } }],
      [tokens.provider, { id: ids.provider, email: 'p0-provider@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'P0 Provider' } }],
      [tokens.admin, { id: ids.admin, email: 'p0-admin@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'P0 Admin' } }],
      [tokens.otherCustomer, { id: ids.otherCustomer, email: 'p0-other-customer@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'P0 Other Customer' } }],
      [tokens.otherProvider, { id: ids.otherProvider, email: 'p0-other-provider@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'P0 Other Provider' } }],
    ]);
    const deps = createRuntimeDeps(env, {
      pool,
      fetch: (async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith('/auth/v1/user')) {
          const header = String((init?.headers as Record<string, string> | undefined)?.Authorization || '');
          const user = authUsers.get(header.replace(/^Bearer\s+/i, ''));
          return user ? new Response(JSON.stringify(user), { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('{}', { status: 401 });
        }
        throw new Error(`unexpected outbound fetch in offline integration: ${String(input)}`);
      }) as typeof fetch,
    });
    const gateway = createGateway(deps);
    const call = async (token: string | null, method: string, path: string, body?: unknown) => gateway(new Request(`https://edge.test${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'x-bos-edge-proxy-secret': proxySecret,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));

    try {
      for (const [id, email, name, role] of [
        [ids.customer, 'p0-customer@example.test', 'P0 Customer', 'customer'],
        [ids.provider, 'p0-provider@example.test', 'P0 Provider', 'provider'],
        [ids.admin, 'p0-admin@example.test', 'P0 Admin', 'admin'],
        [ids.otherCustomer, 'p0-other-customer@example.test', 'P0 Other Customer', 'customer'],
        [ids.otherProvider, 'p0-other-provider@example.test', 'P0 Other Provider', 'provider'],
      ] as Array<[string, string, string, string]>) {
        await q('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3::jsonb) on conflict (id) do nothing', [id, email, '{}']);
        await q(
          `insert into public.profiles (id,email,full_name,role,account_status,is_super_admin)
           values ($1,$2,$3,$4,'active',$5)
           on conflict (id) do update set role=excluded.role, account_status='active', is_super_admin=excluded.is_super_admin`,
          [id, email, name, role, role === 'admin'],
        );
      }
      await q(
        `insert into public.platform_module_flags (module_key,is_enabled,allow_online_booking)
         values ('function_hall',true,true), ('classes',true,true), ('services',true,true), ('pg',true,true)
         on conflict (module_key) do update set is_enabled=true, allow_online_booking=true`,
      );
      await q(
        `insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, status, price, price_unit)
         values ($1,$2,'P0 Service','human_help','','service','active',1500,'per visit'),
                ($3,$2,'P0 Venue','venue-halls','','venue','active',1500,'per hour'),
                ($4,$2,'P0 Course','classes','','course','active',1500,'per course')
         on conflict (id) do nothing`,
        [listingService, ids.provider, listingVenue, listingCourse],
      );
      const lifecycleListing = await lifecycle();
      assert(lifecycleListing.startsWith('stay-'));
      await q(
        `insert into public.service_bookings
          (id, idempotency_key, listing_id, customer_id, provider_id, category_id, subcategory, scheduled_date,
           time_slot, service_address, customer_phone, status, payment_mode, payment_status, amount)
         values ($1, gen_random_uuid(), $2, $3, $4, 'human_help', '', current_date + 2,
                 '09:00', '12 Test Street, Hyderabad', '9876543210', 'completed', 'pay_after_service', 'due', 1500),
                ($5, gen_random_uuid(), $2, $3, $4, 'human_help', '', current_date + 3,
                 '10:00', '12 Test Street, Hyderabad', '9876543210', 'accepted', 'pay_after_service', 'due', 500),
                ($6, gen_random_uuid(), $2, $3, $4, 'human_help', '', current_date + 4,
                 '11:00', '12 Test Street, Hyderabad', '9876543210', 'accepted', 'pay_after_service', 'due', 500)
         on conflict (id) do nothing`,
        [completedBooking, listingService, ids.customer, ids.provider, trackingBooking, otherTrackingBooking],
      );
      await q(
        `update public.service_delivery_profiles
            set tracking_enabled = true, live_map_enabled = true, otp_enabled = false
          where booking_id in ($1, $2)`, [trackingBooking, otherTrackingBooking],
      );
      await q(
        `insert into public.service_payment_intents
          (id, booking_id, customer_id, amount, merchant_vpa, upi_uri, provider, status, idempotency_key, expires_at)
         values ('spi-p0-test', $1, $2, 1500, 'merchant@upi', 'upi://pay?pa=merchant@upi&am=1500', 'upi_sandbox', 'pending', gen_random_uuid()::text, now() + interval '1 day')
         on conflict (id) do nothing`, [completedBooking, ids.customer],
      );
      await q(
        `insert into public.service_booking_documents
          (booking_id, document_key, document_reference, status, uploaded_by)
         values ($1, 'p0doc', 'https://example.test/p0doc.pdf', 'pending', $2)`, [completedBooking, ids.customer],
      );
      await q(
        `insert into public.service_provider_credentials
          (tenant_id, provider_id, category_id, credential_type, license_number,
           issuing_authority, expires_on, document_reference, status)
         values ('default', $1, 'human_help', 'professional_license', 'LIC-P0-12345',
                 'Local board', '2027-12-31', 'https://example.test/licence.pdf', 'pending')
         on conflict (provider_id, credential_type, coalesce(category_id, '')) do nothing`,
        [ids.provider],
      );

      await t.step('service booking list, tracking, claims, review, earnings and provider operations', async () => {
        const list = await call(tokens.customer, 'GET', '/api/services/bookings');
        assertEquals(list.status, 200);
        assert((await list.json()).bookings.some((row: any) => row.id === completedBooking));

        const location = await call(tokens.provider, 'POST', `/api/services/bookings/${trackingBooking}/tracking/location`, {
          latitude: 17.385, longitude: 78.4867, accuracyMeters: 12, capturedAt: new Date().toISOString(),
        });
        assertEquals(location.status, 201, JSON.stringify(await location.clone().json()));
        const tracking = await call(tokens.customer, 'GET', `/api/services/bookings/${trackingBooking}/tracking`);
        assertEquals(tracking.status, 200);
        const snapshot = (await tracking.json()).snapshot;
        assertEquals(snapshot.bookingId, trackingBooking);
        assert(snapshot.latestLocation && snapshot.latestLocation.latitude === 17.385);

        const claim = await call(tokens.provider, 'POST', `/api/services/bookings/${completedBooking}/payment-claim`, {
          method: 'upi', reference: 'UTR-P0-123456', evidenceNote: 'Local collection proof record',
        });
        assertEquals(claim.status, 201, JSON.stringify(await claim.clone().json()));
        const claimBody = await claim.json();
        const claims = await call(tokens.provider, 'GET', '/api/services/payment-claims');
        assertEquals(claims.status, 200);
        assert((await claims.json()).claims.some((row: any) => row.id === claimBody.claim.id));
        const decision = await call(tokens.admin, 'POST', `/api/admin/services/payment-claims/${claimBody.claim.id}/decision`, {
          decision: 'approved', reviewNote: 'Verified against provider receipt',
        });
        assertEquals(decision.status, 200, JSON.stringify(await decision.clone().json()));
        const decided = await decision.json();
        assertEquals(decided.claim.status, 'approved');
        assertEquals(decided.booking.paymentStatus, 'settled');

        const review = await call(tokens.customer, 'POST', `/api/services/bookings/${completedBooking}/review`, {
          rating: 5, comment: 'P0 route integration review',
        });
        assertEquals(review.status, 201, JSON.stringify(await review.clone().json()));
        const earnings = await call(tokens.provider, 'GET', '/api/services/earnings');
        assertEquals(earnings.status, 200);
        assert((await earnings.json()).earnings.completedJobs >= 1);

        const intent = await call(tokens.customer, 'GET', '/api/services/payment-intents/spi-p0-test');
        assertEquals(intent.status, 200);
        assertEquals((await intent.json()).paid, false);

        const schedule = await call(tokens.provider, 'PUT', '/api/services/provider/schedule', {
          workingDays: [1, 2, 3, 4, 5], dayStart: '09:00', dayEnd: '18:00', slotMinutes: 60,
          serviceAreas: ['Madhapur'], travelRadiusKm: 10,
        });
        assertEquals(schedule.status, 200, JSON.stringify(await schedule.clone().json()));
        const blackout = await call(tokens.provider, 'POST', '/api/services/provider/blackouts', {
          date: '2027-01-15', reason: 'Training day',
        });
        assertEquals(blackout.status, 201);

        const credentials = await call(tokens.provider, 'GET', '/api/services/provider/credentials');
        assertEquals(credentials.status, 200);
        assert((await credentials.json()).credentials.some((row: any) => row.credentialType === 'professional_license'));
      });

      await t.step('service catalog public/admin reads, draft, publish, rollback, enable, audit and decisions', async () => {
        const publicList = await call(null, 'GET', '/api/service-catalog');
        assertEquals(publicList.status, 200);
        const publicCategories = (await publicList.json()).categories;
        assert(publicCategories.some((row: any) => row.id === 'human_help'));
        const publicDetail = await call(null, 'GET', '/api/service-catalog/human_help');
        assertEquals(publicDetail.status, 200);

        const adminList = await call(tokens.admin, 'GET', '/api/admin/service-catalog');
        assertEquals(adminList.status, 200, JSON.stringify(await adminList.clone().json()));
        const adminDetail = await call(tokens.admin, 'GET', '/api/admin/service-catalog/human_help');
        assertEquals(adminDetail.status, 200);
        const adminDetailBody = await adminDetail.json();
        const initialPublishedId = adminDetailBody.category.published.versionId;
        const config = adminDetailBody.category.published.config;

        const draft = await call(tokens.admin, 'POST', '/api/admin/service-catalog/human_help/draft', {
          config, summary: 'P0 integration draft', expectedVersion: adminDetailBody.category.currentVersionNumber,
        });
        assertEquals(draft.status, 200, JSON.stringify(await draft.clone().json()));
        const draftBody = await draft.json();
        const publish = await call(tokens.admin, 'POST', '/api/admin/service-catalog/human_help/publish', { versionId: draftBody.version.versionId });
        assertEquals(publish.status, 200, JSON.stringify(await publish.clone().json()));
        const rollback = await call(tokens.admin, 'POST', '/api/admin/service-catalog/human_help/rollback', { targetVersionId: initialPublishedId });
        assertEquals(rollback.status, 200, JSON.stringify(await rollback.clone().json()));
        const enabled = await call(tokens.admin, 'POST', '/api/admin/service-catalog/human_help/enabled', { enabled: true, reason: 'P0 integration review' });
        assertEquals(enabled.status, 200, JSON.stringify(await enabled.clone().json()));
        const audit = await call(tokens.admin, 'GET', '/api/admin/service-catalog/audit?limit=20');
        assertEquals(audit.status, 200);
        assert((await audit.json()).audit.length > 0);

        const verifications = await call(tokens.admin, 'GET', '/api/admin/service-catalog/verifications');
        assertEquals(verifications.status, 200);
        const verificationBody = await verifications.json();
        assert(verificationBody.documents.some((row: any) => row.documentKey === 'p0doc'));
        const credentialRow = verificationBody.credentials.find((row: any) => row.licenseNumber === 'LIC-P0-12345');
        assert(credentialRow, 'submitted credential must be pending verification');
        const credentialList = await call(tokens.admin, `GET`, `/api/admin/service-catalog/credentials?providerId=${ids.provider}`);
        assertEquals(credentialList.status, 200);
        const credentialDecision = await call(tokens.admin, 'POST', `/api/admin/service-catalog/credentials/${credentialRow.id}/decision`, {
          status: 'verified', note: 'Checked against issuing board register',
        });
        assertEquals(credentialDecision.status, 200, JSON.stringify(await credentialDecision.clone().json()));
        const documentRow = verificationBody.documents.find((row: any) => row.documentKey === 'p0doc');
        const documentDecision = await call(tokens.admin, 'POST', `/api/admin/service-catalog/documents/${documentRow.id}/decision`, {
          status: 'verified', note: 'Document matches uploaded evidence',
        });
        assertEquals(documentDecision.status, 200, JSON.stringify(await documentDecision.clone().json()));
      });

      await t.step('venue settings, categories, calendar, quote, blocks, seasonal rates and booking listing', async () => {
        const settings = await call(tokens.provider, 'PUT', `/api/provider/venues/${listingVenue}/booking-settings`, {
          capacity: 100, hourlyRate: 1500, halfDayRate: 5000, fullDayRate: 9000, perGuestRate: 100,
          includedGuests: 2, deposit: 2000, taxPercent: 18, setupBufferMinutes: 30,
          cleanupBufferMinutes: 30, advanceBookingDays: 365, minimumAdvanceMinutes: 120,
          requiresOwnerApproval: false, bookingEnabled: true,
          addons: { projector: { label: 'Projector', priceRupees: 500 } },
          cancellationPolicy: { fullRefundHours: 48 }, timeZone: 'Asia/Kolkata',
        });
        assertEquals(settings.status, 200, JSON.stringify(await settings.clone().json()));
        const publicSettings = await call(null, 'GET', `/api/venues/${listingVenue}/booking-settings`);
        assertEquals(publicSettings.status, 200, JSON.stringify(await publicSettings.clone().json()));
        assertEquals((await publicSettings.json()).settings.capacity, 100);

        const category = await call(tokens.admin, 'PUT', '/api/admin/venues/categories/venue-p0-test', {
          label: 'P0 Test Venue', emoji: '🏛️', subcategories: ['Hall', 'Lawn'], active: true, sortOrder: 1,
        });
        assertEquals(category.status, 200, JSON.stringify(await category.clone().json()));
        const categories = await call(null, 'GET', '/api/venues/categories');
        assertEquals(categories.status, 200);
        assert((await categories.json()).categories.some((row: any) => row.id === 'venue-p0-test'));
        const adminCategories = await call(tokens.admin, 'GET', '/api/admin/venues/categories');
        assertEquals(adminCategories.status, 200);

        const futureStart = new Date(Date.now() + 10 * 86400000).toISOString();
        const futureEnd = new Date(Date.now() + 10 * 86400000 + 3 * 3600000).toISOString();
        const quote = await call(tokens.customer, 'POST', `/api/venues/${listingVenue}/quote`, {
          startsAt: futureStart, endsAt: futureEnd, slotType: 'hourly', guests: 2, addons: [],
        });
        assertEquals(quote.status, 200, JSON.stringify(await quote.clone().json()));
        const calendar = await call(null, 'GET', `/api/venues/${listingVenue}/calendar?from=${encodeURIComponent(futureStart)}&to=${encodeURIComponent(futureEnd)}`);
        assertEquals(calendar.status, 200);

        const block = await call(tokens.provider, 'POST', `/api/provider/venues/${listingVenue}/blocks`, {
          startsAt: new Date(Date.now() + 20 * 86400000).toISOString(),
          endsAt: new Date(Date.now() + 20 * 86400000 + 3600000).toISOString(),
          reason: 'P0 maintenance block',
        });
        assertEquals(block.status, 201, JSON.stringify(await block.clone().json()));
        const blockId = (await block.json()).block.id;
        const blocks = await call(tokens.provider, 'GET', `/api/provider/venues/${listingVenue}/blocks`);
        assertEquals(blocks.status, 200);
        assert((await blocks.json()).blocks.some((row: any) => row.id === blockId));
        const deleted = await call(tokens.provider, 'DELETE', `/api/provider/venues/${listingVenue}/blocks/${blockId}`);
        assertEquals(deleted.status, 200);

        const seasonal = await call(tokens.provider, 'PUT', `/api/provider/venues/${listingVenue}/seasonal-rate`, {
          startDate: '2027-01-01', endDate: '2027-01-05', rateRupees: 2000, slotType: 'hourly',
        });
        assertEquals(seasonal.status, 200, JSON.stringify(await seasonal.clone().json()));

        const booking = await call(tokens.customer, 'POST', '/api/venue-bookings', {
          listingId: listingVenue, startsAt: futureStart, endsAt: futureEnd, slotType: 'hourly',
          guests: 2, addons: [], paymentMode: 'pay_at_venue', idempotencyKey: crypto.randomUUID(),
        });
        assertEquals(booking.status, 201, JSON.stringify(await booking.clone().json()));
        const venueBookings = await call(tokens.customer, 'GET', '/api/venue-bookings?scope=mine');
        assertEquals(venueBookings.status, 200);
        assert((await venueBookings.json()).bookings.some((row: any) => row.listingId === listingVenue));

        const capabilities = await call(null, 'GET', '/api/venues/payment-capabilities');
        assertEquals(capabilities.status, 200);
        assertEquals((await capabilities.json()).payAtVenue, true);
      });

      await t.step('class batch creation/review, public batches, enrollment and role-scoped listings', async () => {
        const created = await call(tokens.provider, 'POST', `/api/provider/classes/listings/${listingCourse}/batches`, {
          title: 'P0 Evening Batch', deliveryMode: 'offline', feeUnit: 'course',
          onlineFee: 0, offlineFee: 1200, capacity: 20, waitlistCapacity: 5,
          startDate: '2027-02-01', endDate: '2027-02-28', startTime: '18:00', endTime: '19:30',
          timezone: 'Asia/Kolkata', facultyName: 'P0 Trainer', area: 'Hyderabad',
        });
        assertEquals(created.status, 201, JSON.stringify(await created.clone().json()));
        const batchId = (await created.json()).batch.id;

        const pendingPublicBatches = await call(null, 'GET', `/api/classes/listings/${listingCourse}/batches`);
        assertEquals(pendingPublicBatches.status, 200);
        assert(!(await pendingPublicBatches.json()).batches.some((row: any) => row.id === batchId));

        const providerBatches = await call(tokens.provider, 'GET', '/api/provider/classes/batches');
        assertEquals(providerBatches.status, 200);
        assert((await providerBatches.json()).batches.some((row: any) => row.id === batchId));
        const adminBatches = await call(tokens.admin, 'GET', '/api/admin/classes/batches');
        assertEquals(adminBatches.status, 200);

        const review = await call(tokens.admin, 'PATCH', `/api/admin/classes/batches/${batchId}/review`, {
          decision: 'active', reason: 'Batch schedule and fee verified',
        });
        assertEquals(review.status, 200, JSON.stringify(await review.clone().json()));
        assertEquals((await review.json()).batch.status, 'active');

        const publicBatches = await call(null, 'GET', `/api/classes/listings/${listingCourse}/batches`);
        assertEquals(publicBatches.status, 200);
        assert((await publicBatches.json()).batches.some((row: any) => row.id === batchId));

        const enrollment = await call(tokens.customer, 'POST', '/api/classes/enrollments', {
          batchId, deliveryMode: 'offline', paymentMode: 'pay_at_institute', requestId: crypto.randomUUID(),
        });
        assertEquals(enrollment.status, 201, JSON.stringify(await enrollment.clone().json()));
        const enrollmentBody = await enrollment.json();
        assertEquals(enrollmentBody.enrollment.batchId, batchId);
        assertEquals(enrollmentBody.enrollment.paymentStatus, 'obligation_recorded');

        for (const [token, path] of [
          [tokens.customer, '/api/classes/enrollments'],
          [tokens.provider, '/api/provider/classes/enrollments'],
          [tokens.admin, '/api/admin/classes/enrollments'],
        ] as Array<[string, string]>) {
          const response = await call(token, 'GET', path);
          assertEquals(response.status, 200);
          assert((await response.json()).enrollments.some((row: any) => row.batchId === batchId));
        }

        const paused = await call(tokens.provider, 'PATCH', `/api/provider/classes/batches/${batchId}`, { status: 'paused' });
        assertEquals(paused.status, 200, JSON.stringify(await paused.clone().json()));
      });

      await t.step('P0.7 stay quote/wishlist/bookings, PG inventory/list/cancel/payment and payment capabilities', async () => {
        const invalidQuote = await call(null, 'GET', `/api/stays/${lifecycleListing}/quote?roomTypeId=bad&checkIn=2027-01-10&checkOut=2027-01-12`);
        assertEquals(invalidQuote.status, 400);
        const missingQuote = await call(null, 'GET', `/api/stays/${lifecycleListing}/quote?roomTypeId=${stayRoom}&checkIn=2027-01-10&checkOut=2027-01-12`);
        assertEquals(missingQuote.status, 200, JSON.stringify(await missingQuote.clone().json()));
        const quoteBody = await missingQuote.json();
        assertEquals(quoteBody.serverComputed, true);
        assertEquals(quoteBody.roomTypeId, stayRoom);
        assert(quoteBody.totalPaise > 0);
        const unpublishedQuote = await call(null, 'GET', `/api/stays/does-not-exist/quote?roomTypeId=${stayRoom}&checkIn=2027-01-10&checkOut=2027-01-12`);
        assertEquals(unpublishedQuote.status, 404);

        assertEquals((await call(null, 'GET', '/api/stays/bookings')).status, 401);
        const bookings = await call(tokens.customer, 'GET', '/api/stays/bookings');
        assertEquals(bookings.status, 200);
        assertEquals((await bookings.json()).bookings, []);
        const otherBookings = await call(tokens.otherCustomer, 'GET', '/api/stays/bookings');
        assertEquals(otherBookings.status, 200);
        assertEquals((await otherBookings.json()).bookings, []);

        assertEquals((await call(null, 'GET', '/api/stays/wishlists')).status, 401);
        const saved = await call(tokens.customer, 'PUT', `/api/stays/wishlists/${lifecycleListing}`);
        assertEquals(saved.status, 200, JSON.stringify(await saved.clone().json()));
        const listed = await call(tokens.customer, 'GET', '/api/stays/wishlists');
        assertEquals(listed.status, 200);
        assertEquals((await listed.json()).listingIds.includes(lifecycleListing), true);
        const foreignWishlist = await call(tokens.otherCustomer, 'GET', '/api/stays/wishlists');
        assertEquals(foreignWishlist.status, 200);
        assertEquals((await foreignWishlist.json()).listingIds.includes(lifecycleListing), false);
        const removed = await call(tokens.customer, 'DELETE', `/api/stays/wishlists/${lifecycleListing}`);
        assertEquals(removed.status, 200);
        const listedAfter = await call(tokens.customer, 'GET', '/api/stays/wishlists');
        assertEquals((await listedAfter.json()).listingIds.includes(lifecycleListing), false);

        const inventory = await call(null, 'GET', '/api/pg/listings/missing-pg/inventory?moveIn=2027-01-10&months=1');
        assertEquals(inventory.status, 200, JSON.stringify(await inventory.clone().json()));
        assertEquals((await inventory.json()).roomTypes, []);
        assertEquals((await call(null, 'GET', '/api/pg/listings/missing-pg/inventory?moveIn=bad&months=1')).status, 400);
        assertEquals((await call(null, 'GET', '/api/pg/bookings')).status, 401);
        const pgList = await call(tokens.customer, 'GET', '/api/pg/bookings');
        assertEquals(pgList.status, 200);
        assertEquals((await pgList.json()).bookings, []);
        const cancelUnknown = await call(tokens.customer, 'POST', `/api/pg/bookings/${stayRoom}/cancel`);
        assertEquals(cancelUnknown.status, 404);
        const paymentUnknown = await call(tokens.customer, 'GET', `/api/pg/bookings/${stayRoom}/payment`);
        assert([404, 403, 400].includes(paymentUnknown.status));
        const ownerActionDenied = await call(tokens.customer, 'POST', `/api/provider/pg/bookings/${stayRoom}/check_in`);
        assertEquals(ownerActionDenied.status, 403);
        const capabilities = await call(null, 'GET', '/api/payments/capabilities');
        assertEquals(capabilities.status, 200);
        const capabilityBody = await capabilities.json();
        assertEquals(capabilityBody.payAfterService, true);
        assertEquals(capabilityBody.razorpay, false);
        assertEquals(capabilityBody.merchantVpa, null);
      });

      await t.step('P0.9 stay host listings/bookings/onboard/submit and public host profile', async () => {
        assertEquals((await call(null, 'GET', '/api/stays/host/listings')).status, 401);
        assertEquals((await call(tokens.customer, 'GET', '/api/stays/host/listings')).status, 403);
        const hostList = await call(tokens.provider, 'GET', '/api/stays/host/listings');
        assertEquals(hostList.status, 200, JSON.stringify(await hostList.clone().json()));
        const hostListBody = await hostList.json();
        assert(hostListBody.listings.some((row: any) => row.listing_id === lifecycleListing));
        const foreignHost = await call(tokens.otherProvider, 'GET', '/api/stays/host/listings');
        assertEquals(foreignHost.status, 200);
        assertEquals((await foreignHost.json()).listings.some((row: any) => row.listing_id === lifecycleListing), false);

        const detail = await call(tokens.provider, 'GET', `/api/stays/host/listings/${lifecycleListing}`);
        assertEquals(detail.status, 200, JSON.stringify(await detail.clone().json()));
        assertEquals((await detail.json()).listing.id, lifecycleListing);
        const foreignDetail = await call(tokens.otherProvider, 'GET', `/api/stays/host/listings/${lifecycleListing}`);
        assertEquals(foreignDetail.status, 404);

        const hostBookings = await call(tokens.provider, 'GET', '/api/stays/host/bookings');
        assertEquals(hostBookings.status, 200);
        assertEquals(Array.isArray((await hostBookings.json()).bookings), true);

        const onboard = await call(tokens.customer, 'POST', '/api/stays/host/onboard', { name: 'P0 Customer Stay', city: 'Hyderabad' });
        assertEquals(onboard.status, 201, JSON.stringify(await onboard.clone().json()));
        const onboardBody = await onboard.json();
        assert(String(onboardBody.listingId || '').startsWith('stay-'));
        const customerList = await call(tokens.customer, 'GET', '/api/stays/host/listings');
        assertEquals(customerList.status, 200);
        assert((await customerList.json()).listings.some((row: any) => row.listing_id === onboardBody.listingId));
        const submitIncomplete = await call(tokens.customer, 'POST', `/api/stays/host/listings/${onboardBody.listingId}/submit`);
        assertEquals(submitIncomplete.status, 400);
        const savedDocs = await call(tokens.customer, 'PUT', `/api/stays/host/listings/${onboardBody.listingId}/documents`, {
          images: ['https://example.test/stay.jpg', 'data:image/png;base64,abc'],
          documents: [
            { kind: 'gst_certificate', reference: 'https://example.test/gst.pdf' },
            { kind: 'property_ownership', reference: 'https://example.test/own.pdf' },
            { kind: 'government_id', reference: 'https://example.test/id.pdf' },
          ],
          gstin: '27AAAAA0000A1Z5',
          legalName: 'P0 Customer Stay',
        });
        assertEquals(savedDocs.status, 200, JSON.stringify(await savedDocs.clone().json()));
        const foreignDocs = await call(tokens.otherProvider, 'PUT', `/api/stays/host/listings/${onboardBody.listingId}/documents`, { images: ['https://example.test/stay.jpg'] });
        assertEquals(foreignDocs.status, 404);

        await q(`update public.profiles set verified = true, role = 'provider', account_status = 'active' where id = $1`, [ids.provider]);
        const publicHost = await call(null, 'GET', `/api/stays/hosts/${ids.provider}`);
        assertEquals(publicHost.status, 200, JSON.stringify(await publicHost.clone().json()));
        const publicHostBody = await publicHost.json();
        assertEquals(publicHostBody.host.id, ids.provider);
        assert(publicHostBody.listings.some((row: any) => row.listingId === lifecycleListing));
        const missingHost = await call(null, 'GET', `/api/stays/hosts/${ids.otherCustomer}`);
        assertEquals(missingHost.status, 404);
        assertEquals((await call(null, 'GET', '/api/stays/hosts/not-a-uuid')).status, 400);
      });

      await t.step('P0.6 public stay calendar/reviews and PG capability reads use safe public boundaries', async () => {
        const invalidCalendar = await call(null, 'GET', '/api/stays/missing-stay/calendar?from=bad&to=also-bad');
        assertEquals(invalidCalendar.status, 400);
        const missingCalendar = await call(null, 'GET', '/api/stays/missing-stay/calendar?from=2027-01-01&to=2027-01-03');
        assertEquals(missingCalendar.status, 404, JSON.stringify(await missingCalendar.clone().json()));

        const reviews = await call(null, 'GET', '/api/stays/missing-stay/reviews');
        assertEquals(reviews.status, 200);
        assertEquals((await reviews.json()).reviews.length, 0);

        const capabilities = await call(null, 'GET', '/api/pg/payment-capabilities');
        assertEquals(capabilities.status, 200);
        const capabilityBody = await capabilities.json();
        assertEquals(capabilityBody.razorpay, false);
        assertEquals(capabilityBody.payAfterService, true);
      });

      await t.step('P0.8 room types use the approved public field boundary and RLS transaction context', async () => {
        const publicResponse = await call(null, 'GET', `/api/stays/${lifecycleListing}/room-types`);
        assertEquals(publicResponse.status, 200, JSON.stringify(await publicResponse.clone().json()));
        const publicBody = await publicResponse.json();
        assertEquals(publicBody.roomTypes.length, 2);
        assertEquals(Object.keys(publicBody.roomTypes[0]).sort(), ['amenities', 'base_price_paise', 'id', 'max_adults', 'max_children', 'name']);
        const customerResponse = await call(tokens.customer, 'GET', `/api/stays/${lifecycleListing}/room-types`);
        assertEquals(customerResponse.status, 200);
        assertEquals((await customerResponse.json()).roomTypes.length, 2);
        const otherOwnerResponse = await call(tokens.otherProvider, 'GET', `/api/stays/${lifecycleListing}/room-types`);
        assertEquals(otherOwnerResponse.status, 200);
        assertEquals((await otherOwnerResponse.json()).roomTypes.length, 2);
        const adminResponse = await call(tokens.admin, 'GET', `/api/stays/${lifecycleListing}/room-types`);
        assertEquals(adminResponse.status, 200);
        const unpublished = await call(null, 'GET', '/api/stays/does-not-exist/room-types');
        assertEquals(unpublished.status, 200);
        assertEquals((await unpublished.json()).roomTypes, []);
        const invalid = await call(null, 'GET', '/api/stays/%20/room-types');
        assertEquals(invalid.status, 400);
      });

      await t.step('P0.11 stay search proves approved visibility, scalar availability, pricing and pagination', async () => {
        const search = await call(null, 'GET', `/api/stays/search?destination=Hyderabad&checkIn=2027-01-10&checkOut=2027-01-12&guests=5&page=0&pageSize=1&sort=price_asc`);
        assertEquals(search.status, 200, JSON.stringify(await search.clone().json()));
        const body = await search.json();
        assertEquals(body.total, 1);
        assertEquals(body.items.length, 1);
        assertEquals(body.items[0].priceFromPaise, 1200000);
        assertEquals(body.items[0].availableUnits, 1);
        assertEquals(Object.keys(body.items[0]).sort(), ['amenities', 'area', 'availableUnits', 'city', 'description', 'listingId', 'maxGuests', 'name', 'priceFromPaise', 'propertyType']);
        const empty = await call(null, 'GET', '/api/stays/search?destination=does-not-exist');
        assertEquals(empty.status, 200);
        assertEquals((await empty.json()).items, []);
        const concurrent = await Promise.all(Array.from({ length: 6 }, () => call(null, 'GET', `/api/stays/search?listingIds=${encodeURIComponent(lifecycleListing)}`)));
        for (const response of concurrent) assertEquals(response.status, 200);
      });

      await t.step('P0.13 allocation insert preserves audit with transaction-local claims', async () => {
        const before = await q(`select count(*)::int as count from public.stay_audit_events where event='allocation_created'`);
        await runAs(ids.customer, 'customer', async (client) => {
          await client.queryObject(`insert into public.stay_allocations (id,unit_id,status,stay_dates,guest_user_id,expires_at) values (gen_random_uuid(),$1,'confirmed',daterange('2027-01-10','2027-01-12','[)'),$2,null)`, [stayUnitOne, ids.customer]);
        });
        const after = await q(`select count(*)::int as count from public.stay_audit_events where event='allocation_created'`);
        assertEquals(Number((after.rows[0] as any).count), Number((before.rows[0] as any).count) + 1);
        const response = await call(null, 'GET', `/api/stays/${lifecycleListing}/availability?checkIn=2027-01-10&checkOut=2027-01-12`);
        assertEquals(response.status, 200);
        assertEquals(Number((await response.json()).roomTypes[0].availableUnits), 1);
        await q(`delete from public.stay_allocations where unit_id in ($1,$2)`, [stayUnitOne, stayUnitTwo]);
      });

      await t.step('P0.13 availability matrix covers holds, blocks and half-open boundaries', async () => {
        const availability = async (roomTypeId = stayRoom) => {
          const response = await call(null, 'GET', `/api/stays/${lifecycleListing}/availability?checkIn=2027-01-10&checkOut=2027-01-12`);
          assertEquals(response.status, 200);
          const room = (await response.json()).roomTypes.find((item: any) => item.roomTypeId === roomTypeId);
          return Number(room?.availableUnits ?? -1);
        };
        await q('delete from public.stay_allocations where unit_id in ($1,$2,$3)', [stayUnitOne, stayUnitTwo, staySuiteUnit]);
        await q('delete from public.stay_blocks where unit_id in ($1,$2,$3)', [stayUnitOne, stayUnitTwo, staySuiteUnit]);
        assertEquals(await availability(), 2);
        assertEquals(await availability(stayRoomSuite), 1);
        const concurrent = await Promise.all(Array.from({ length: 8 }, () => availability(stayRoomSuite)));
        assertEquals(concurrent, Array(8).fill(1));
        const capacities = await q(`select max_adults + max_children as capacity from public.stay_room_types where id = any($1::uuid[]) order by capacity`, [[stayRoom, stayRoomSuite]]);
        assertEquals(capacities.rows.map((row: any) => Number(row.capacity)), [3, 6]);
        await runAs(ids.customer, 'customer', (client) => client.queryObject(`insert into public.stay_allocations (id,unit_id,status,stay_dates,guest_user_id,expires_at) values (gen_random_uuid(),$1,'confirmed',daterange('2027-01-10','2027-01-12','[)'),$2,null)`, [stayUnitOne, ids.customer]));
        assertEquals(await availability(), 1);
        await runAs(ids.customer, 'customer', (client) => client.queryObject("insert into public.stay_allocations (id,unit_id,status,stay_dates,guest_user_id,expires_at) values (gen_random_uuid(),$1,'held',daterange('2027-01-10','2027-01-12','[)'),$2,now() - interval '1 minute')", [stayUnitTwo, ids.customer]));
        assertEquals(await availability(), 1);
        await runAs(ids.customer, 'customer', (client) => client.queryArray('select public.sweep_expired_stay_holds()'));
        await runAs(ids.customer, 'customer', (client) => client.queryObject(`insert into public.stay_allocations (id,unit_id,status,stay_dates,guest_user_id,expires_at) values (gen_random_uuid(),$1,'held',daterange('2027-01-10','2027-01-12','[)'),$2,now() + interval '1 hour')`, [stayUnitTwo, ids.customer]));
        assertEquals(await availability(), 0);
        await q('delete from public.stay_allocations where unit_id in ($1,$2,$3)', [stayUnitOne, stayUnitTwo, staySuiteUnit]);
        await runAs(ids.provider, 'provider', (client) => client.queryObject(`insert into public.stay_blocks (unit_id,stay_dates,reason,created_by) values ($1,daterange('2027-01-10','2027-01-12','[)'), 'maintenance',$2)`, [stayUnitTwo, ids.provider]));
        assertEquals(await availability(), 1);
        await q('update public.stay_blocks set is_active=false where unit_id=$1', [stayUnitTwo]);
        assertEquals(await availability(), 2);
        await q('delete from public.stay_blocks where unit_id=$1', [stayUnitTwo]);
        await runAs(ids.customer, 'customer', (client) => client.queryObject(`insert into public.stay_allocations (id,unit_id,status,stay_dates,guest_user_id,expires_at) values (gen_random_uuid(),$1,'confirmed',daterange('2027-01-12','2027-01-14','[)'),$2,null)`, [stayUnitOne, ids.customer]));
        assertEquals(await availability(), 2);
        await q('delete from public.stay_allocations where unit_id in ($1,$2,$3)', [stayUnitOne, stayUnitTwo, staySuiteUnit]);
      });

      await t.step('route-level negative contracts: auth, roles, public validation and ownership/RLS', async () => {
        const serviceBookingId = completedBooking;
        const unknownClaimId = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
        const unknownDocumentId = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
        const unknownBlockId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

        const unauthenticated: Array<[string, string]> = [
          ['GET', '/api/services/bookings'],
          ['GET', `/api/services/bookings/${trackingBooking}/tracking`],
          ['POST', `/api/services/bookings/${trackingBooking}/tracking/location`],
          ['GET', '/api/services/earnings'],
          ['POST', `/api/services/bookings/${serviceBookingId}/payment-claim`],
          ['GET', '/api/services/payment-claims'],
          ['POST', `/api/admin/services/payment-claims/${unknownClaimId}/decision`],
          ['POST', `/api/services/bookings/${serviceBookingId}/review`],
          ['GET', '/api/services/payment-intents/spi-p0-test'],
          ['PUT', '/api/services/provider/schedule'],
          ['POST', '/api/services/provider/blackouts'],
          ['GET', '/api/services/provider/credentials'],
          ['GET', '/api/admin/service-catalog'],
          ['GET', '/api/admin/service-catalog/human_help'],
          ['GET', '/api/admin/service-catalog/audit'],
          ['GET', '/api/admin/service-catalog/verifications'],
          ['GET', `/api/admin/service-catalog/credentials?providerId=${ids.provider}`],
          ['POST', `/api/admin/service-catalog/credentials/${unknownClaimId}/decision`],
          ['POST', `/api/admin/service-catalog/documents/${unknownDocumentId}/decision`],
          ['POST', '/api/admin/service-catalog/human_help/draft'],
          ['POST', '/api/admin/service-catalog/human_help/publish'],
          ['POST', '/api/admin/service-catalog/human_help/rollback'],
          ['POST', '/api/admin/service-catalog/human_help/enabled'],
          ['GET', '/api/admin/venues/categories'],
          ['PUT', '/api/admin/venues/categories/venue-p0-test'],
          ['PUT', `/api/provider/venues/${listingVenue}/booking-settings`],
          ['GET', `/api/provider/venues/${listingVenue}/blocks`],
          ['POST', `/api/provider/venues/${listingVenue}/blocks`],
          ['DELETE', `/api/provider/venues/${listingVenue}/blocks/${unknownBlockId}`],
          ['PUT', `/api/provider/venues/${listingVenue}/seasonal-rate`],
          ['GET', '/api/venue-bookings'],
          ['POST', '/api/classes/enrollments'],
          ['GET', '/api/classes/enrollments'],
          ['GET', '/api/provider/classes/enrollments'],
          ['GET', '/api/admin/classes/enrollments'],
          ['PATCH', `/api/admin/classes/batches/${unknownClaimId}/review`],
          ['GET', '/api/provider/classes/batches'],
          ['GET', '/api/admin/classes/batches'],
          ['POST', `/api/provider/classes/listings/${listingCourse}/batches`],
          ['PATCH', `/api/provider/classes/batches/${unknownClaimId}`],
          ['GET', '/api/stays/host/listings'],
          ['GET', `/api/stays/host/listings/${listingCourse}`],
          ['POST', `/api/stays/host/listings/${listingCourse}/submit`],
          ['GET', '/api/stays/host/bookings'],
          ['POST', '/api/stays/host/onboard'],
          ['PUT', `/api/stays/host/listings/${listingCourse}/documents`],
        ];
        assertEquals(unauthenticated.length, 46);
        for (const [method, path] of unauthenticated) {
          const response = await call(null, method, path, method === 'GET' || method === 'DELETE' ? undefined : {});
          assertEquals(response.status, 401, `${method} ${path} should require authentication`);
        }

        const publicNegatives: Array<[string, string, unknown, number]> = [
          ['POST', '/api/service-catalog', {}, 405],
          ['GET', '/api/service-catalog/missing_category', undefined, 404],
          ['POST', '/api/venues/categories', {}, 405],
          ['GET', '/api/venues/missing-listing/booking-settings', undefined, 404],
          ['GET', `/api/venues/${listingVenue}/calendar?from=bad&to=also-bad`, undefined, 400],
          ['POST', `/api/venues/${listingVenue}/quote`, {}, 400],
          ['POST', '/api/venues/payment-capabilities', {}, 405],
          ['POST', `/api/classes/listings/${listingCourse}/batches`, {}, 405],
        ];
        assertEquals(publicNegatives.length, 8);
        for (const [method, path, body, status] of publicNegatives) {
          const response = await call(null, method, path, body);
          assertEquals(response.status, status, `${method} ${path} should reject invalid public use`);
        }

        const roleNegatives: Array<[string, string, string, number, unknown?]> = [
          [tokens.customer, 'PUT', '/api/services/provider/schedule', 403, {}],
          [tokens.customer, 'POST', '/api/services/provider/blackouts', 403, { date: '2027-04-01' }],
          [tokens.customer, 'GET', '/api/services/provider/credentials', 403],
          [tokens.customer, 'GET', '/api/services/earnings', 403],
          [tokens.customer, 'POST', `/api/services/bookings/${serviceBookingId}/payment-claim`, 403, {
            method: 'cash', evidenceNote: 'Role denial fixture',
          }],
          [tokens.provider, 'POST', `/api/admin/services/payment-claims/${unknownClaimId}/decision`, 403, {
            decision: 'approved', reviewNote: 'Role denial fixture',
          }],
          [tokens.provider, 'GET', '/api/admin/service-catalog', 403],
          [tokens.provider, 'GET', '/api/admin/service-catalog/human_help', 403],
          [tokens.provider, 'GET', '/api/admin/service-catalog/audit', 403],
          [tokens.provider, 'GET', '/api/admin/service-catalog/verifications', 403],
          [tokens.provider, 'GET', `/api/admin/service-catalog/credentials?providerId=${ids.provider}`, 403],
          [tokens.provider, 'POST', `/api/admin/service-catalog/credentials/${unknownClaimId}/decision`, 403, {
            status: 'verified', note: 'Role denial fixture',
          }],
          [tokens.provider, 'POST', `/api/admin/service-catalog/documents/${unknownDocumentId}/decision`, 403, {
            status: 'verified', note: 'Role denial fixture',
          }],
          [tokens.provider, 'POST', '/api/admin/service-catalog/human_help/draft', 403, { config: {} }],
          [tokens.provider, 'POST', '/api/admin/service-catalog/human_help/publish', 403, { versionId: unknownClaimId }],
          [tokens.provider, 'POST', '/api/admin/service-catalog/human_help/rollback', 403, { targetVersionId: unknownClaimId }],
          [tokens.provider, 'POST', '/api/admin/service-catalog/human_help/enabled', 403, {
            enabled: true, reason: 'Role denial fixture',
          }],
          [tokens.provider, 'GET', '/api/admin/venues/categories', 403],
          [tokens.provider, 'PUT', '/api/admin/venues/categories/venue-p0-test', 403, {
            label: 'Role Denied', emoji: '🏛️', subcategories: [], active: true, sortOrder: 2,
          }],
          [tokens.provider, 'GET', '/api/admin/classes/enrollments', 403],
          [tokens.provider, 'PATCH', `/api/admin/classes/batches/${unknownClaimId}/review`, 403, {
            decision: 'active', reason: 'Role denial fixture',
          }],
          [tokens.provider, 'GET', '/api/admin/classes/batches', 403],
          [tokens.customer, 'PUT', `/api/provider/venues/${listingVenue}/booking-settings`, 403, {
            capacity: 1, hourlyRate: 1, halfDayRate: 1, fullDayRate: 1, perGuestRate: 1,
            includedGuests: 0, deposit: 0, taxPercent: 0, setupBufferMinutes: 0, cleanupBufferMinutes: 0,
            advanceBookingDays: 1, minimumAdvanceMinutes: 0, bookingEnabled: true, addons: {}, cancellationPolicy: {},
          }],
          [tokens.customer, 'GET', `/api/provider/venues/${listingVenue}/blocks`, 403],
          [tokens.customer, 'POST', `/api/provider/venues/${listingVenue}/blocks`, 403, {
            startsAt: new Date(Date.now() + 40 * 86400000).toISOString(),
            endsAt: new Date(Date.now() + 40 * 86400000 + 3600000).toISOString(), reason: 'Role denial fixture',
          }],
          [tokens.customer, 'DELETE', `/api/provider/venues/${listingVenue}/blocks/${unknownBlockId}`, 403],
          [tokens.customer, 'PUT', `/api/provider/venues/${listingVenue}/seasonal-rate`, 403, {
            startDate: '2027-05-01', endDate: '2027-05-02', rateRupees: 1, slotType: 'hourly',
          }],
          [tokens.customer, 'GET', '/api/provider/classes/enrollments', 403],
          [tokens.customer, 'GET', '/api/provider/classes/batches', 403],
          [tokens.customer, 'POST', `/api/provider/classes/listings/${listingCourse}/batches`, 403, {
            title: 'Role Denied Batch', deliveryMode: 'offline', feeUnit: 'course', onlineFee: 0, offlineFee: 100,
            capacity: 1, waitlistCapacity: 0, startTime: '10:00', endTime: '11:00',
          }],
          [tokens.customer, 'PATCH', `/api/provider/classes/batches/${unknownClaimId}`, 403, { status: 'paused' }],
          [tokens.provider, 'POST', '/api/classes/enrollments', 403, {
            batchId: unknownClaimId, deliveryMode: 'offline', paymentMode: 'pay_at_institute', requestId: unknownClaimId,
          }],
          [tokens.provider, 'POST', `/api/services/bookings/${serviceBookingId}/review`, 403, { rating: 5 }],
        ];
        assertEquals(roleNegatives.length, 33);
        for (const [token, method, path, status, body] of roleNegatives) {
          const response = await call(token, method, path, body);
          assertEquals(response.status, status, `${method} ${path} should reject the wrong server-derived role`);
        }

        const otherCustomerList = await call(tokens.otherCustomer, 'GET', '/api/services/bookings');
        assertEquals(otherCustomerList.status, 200);
        assertEquals((await otherCustomerList.json()).bookings.some((row: any) => row.id === serviceBookingId), false);
        const otherTracking = await call(tokens.otherCustomer, 'GET', `/api/services/bookings/${trackingBooking}/tracking`);
        assertEquals(otherTracking.status, 404);
        const otherLocation = await call(tokens.otherProvider, 'POST', `/api/services/bookings/${otherTrackingBooking}/tracking/location`, {
          latitude: 17.4, longitude: 78.5, accuracyMeters: 10, capturedAt: new Date().toISOString(),
        });
        assertEquals(otherLocation.status, 409);
        const otherClaim = await call(tokens.otherProvider, 'POST', `/api/services/bookings/${serviceBookingId}/payment-claim`, {
          method: 'cash', evidenceNote: 'Foreign claim attempt',
        });
        assertEquals(otherClaim.status, 404);
        const otherClaims = await call(tokens.otherProvider, 'GET', '/api/services/payment-claims');
        assertEquals(otherClaims.status, 200);
        assertEquals((await otherClaims.json()).claims.length, 0);
        const otherReview = await call(tokens.otherCustomer, 'POST', `/api/services/bookings/${serviceBookingId}/review`, { rating: 4 });
        assertEquals(otherReview.status, 404);
        const otherEarnings = await call(tokens.otherProvider, 'GET', '/api/services/earnings');
        assertEquals(otherEarnings.status, 200);
        assertEquals((await otherEarnings.json()).earnings.completedJobs, 0);
        const otherIntent = await call(tokens.otherCustomer, 'GET', '/api/services/payment-intents/spi-p0-test');
        assertEquals(otherIntent.status, 404);
        const otherCredentials = await call(tokens.otherProvider, 'GET', '/api/services/provider/credentials');
        assertEquals(otherCredentials.status, 200);
        assertEquals((await otherCredentials.json()).credentials.length, 0);
        const otherVenueSettings = await call(tokens.otherProvider, 'PUT', `/api/provider/venues/${listingVenue}/booking-settings`, {
          capacity: 1, hourlyRate: 1, halfDayRate: 1, fullDayRate: 1, perGuestRate: 1,
          includedGuests: 0, deposit: 0, taxPercent: 0, setupBufferMinutes: 0, cleanupBufferMinutes: 0,
          advanceBookingDays: 1, minimumAdvanceMinutes: 0, bookingEnabled: true, addons: {}, cancellationPolicy: {},
        });
        assertEquals(otherVenueSettings.status, 403);
        const otherVenueBlock = await call(tokens.otherProvider, 'POST', `/api/provider/venues/${listingVenue}/blocks`, {
          startsAt: new Date(Date.now() + 30 * 86400000).toISOString(),
          endsAt: new Date(Date.now() + 30 * 86400000 + 3600000).toISOString(), reason: 'Foreign block',
        });
        assertEquals(otherVenueBlock.status, 403);
        const ownBlock = await call(tokens.provider, 'POST', `/api/provider/venues/${listingVenue}/blocks`, {
          startsAt: new Date(Date.now() + 31 * 86400000).toISOString(),
          endsAt: new Date(Date.now() + 31 * 86400000 + 3600000).toISOString(), reason: 'Ownership check block',
        });
        assertEquals(ownBlock.status, 201);
        const ownBlockId = (await ownBlock.json()).block.id;
        const otherBlockDelete = await call(tokens.otherProvider, 'DELETE', `/api/provider/venues/${listingVenue}/blocks/${ownBlockId}`);
        assertEquals(otherBlockDelete.status, 404);
        const otherBlockList = await call(tokens.otherProvider, 'GET', `/api/provider/venues/${listingVenue}/blocks`);
        assertEquals(otherBlockList.status, 200);
        assertEquals((await otherBlockList.json()).blocks.some((row: any) => row.id === ownBlockId), false);
        const otherSeasonal = await call(tokens.otherProvider, 'PUT', `/api/provider/venues/${listingVenue}/seasonal-rate`, {
          startDate: '2027-03-01', endDate: '2027-03-02', rateRupees: 1, slotType: 'hourly',
        });
        assertEquals(otherSeasonal.status, 403);
        const otherVenueBookings = await call(tokens.otherProvider, 'GET', '/api/venue-bookings?scope=owner');
        assertEquals(otherVenueBookings.status, 200);
        assertEquals((await otherVenueBookings.json()).bookings.some((row: any) => row.listingId === listingVenue), false);
        const otherClassBatchCreate = await call(tokens.otherProvider, 'POST', `/api/provider/classes/listings/${listingCourse}/batches`, {
          title: 'Foreign Batch', deliveryMode: 'offline', feeUnit: 'course', onlineFee: 0, offlineFee: 100,
          capacity: 1, waitlistCapacity: 0, startTime: '10:00', endTime: '11:00',
        });
        assertEquals(otherClassBatchCreate.status, 403);
        const otherClassBatches = await call(tokens.otherProvider, 'GET', '/api/provider/classes/batches');
        assertEquals(otherClassBatches.status, 200);
        assertEquals((await otherClassBatches.json()).batches.length, 0);
        const otherClassBatchUpdate = await call(tokens.otherProvider, 'PATCH', `/api/provider/classes/batches/${unknownClaimId}`, { status: 'paused' });
        assertEquals(otherClassBatchUpdate.status, 404);
        const otherClassEnrollments = await call(tokens.otherProvider, 'GET', '/api/provider/classes/enrollments');
        assertEquals(otherClassEnrollments.status, 200);
        assertEquals((await otherClassEnrollments.json()).enrollments.length, 0);
        const otherCustomerEnrollments = await call(tokens.otherCustomer, 'GET', '/api/classes/enrollments');
        assertEquals(otherCustomerEnrollments.status, 200);
        assertEquals((await otherCustomerEnrollments.json()).enrollments.length, 0);
      });
    } finally {
      await pool.end();
    }
  },
});
