/**
 * Disposable PostgreSQL 17.11 integration for the P0.4 service-booking
 * transition RPC. Run via `node scripts/no-gcp-service-lifecycle-integration.mjs`.
 * Skips when BOS_EDGE_TEST_DATABASE_URL is unset.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway } from './handler.ts';
import { createRuntimeDeps, parseDbUrl } from './runtime.ts';

const dbUrl = Deno.env.get('BOS_EDGE_TEST_DATABASE_URL') || '';
const skip = !dbUrl;

const customerId = '11111111-1111-4111-8111-111111111111';
const providerId = '22222222-2222-4222-8222-222222222222';
const otherCustomerId = '33333333-3333-4333-8333-333333333333';
const otherProviderId = '44444444-4444-4444-8444-444444444444';
const adminId = '55555555-5555-4555-8555-555555555555';
const listingA = 'svc-listing-a';
const listingB = 'svc-listing-b';
const tokens = {
  customer: 'token-customer', provider: 'token-provider', otherCustomer: 'token-other-customer',
  otherProvider: 'token-other-provider', admin: 'token-admin',
};

Deno.test({
  name: 'service booking transition RPC: auth, state machine, OTP/delivery, reschedule conflicts, concurrency, audit and refunds',
  ignore: skip,
  async fn(t) {
    const pool = new Pool(parseDbUrl(dbUrl), 8);
    const q = async (sql: string, params: unknown[] = []) => {
      const client = await pool.connect();
      try { return await client.queryObject(sql, params); } finally { client.release(); }
    };
    const proxySecret = 'svc-integration-proxy-secret-0123456789';
    const hmacSecret = 'svc-integration-rate-secret-0123456789abcdef';
    const env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_PROJECT_ID: 'projectref123',
      BOS_EDGE_DATABASE_URL: dbUrl, BOS_SERVER_HMAC_SECRET: hmacSecret, BOS_EDGE_PROXY_SECRET: proxySecret,
      BOS_EDGE_RUNTIME_ENV: 'test', BOS_PAYMENT_SANDBOX: '1', BOS_PAYMENT_SANDBOX_SECRET: 'svc-sandbox-secret-0123456789',
    };
    const authUsers = new Map<string, any>([
      [tokens.customer, { id: customerId, email: 'customer@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Customer' } }],
      [tokens.provider, { id: providerId, email: 'provider@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Provider' } }],
      [tokens.otherCustomer, { id: otherCustomerId, email: 'other-customer@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Other Customer' } }],
      [tokens.otherProvider, { id: otherProviderId, email: 'other-provider@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Other Provider' } }],
      [tokens.admin, { id: adminId, email: 'admin@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Admin' } }],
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
    const call = async (token: string, method: string, path: string, body?: unknown) => gateway(new Request(`https://edge.test${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'x-bos-edge-proxy-secret': proxySecret, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }));

    let counter = 0;
    const nextDate = () => {
      counter += 1;
      const month = 6 + Math.floor((counter - 1) / 28);
      const day = 1 + ((counter - 1) % 28);
      return `2027-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    };
    const seedBooking = async (opts: {
      customer?: string; provider?: string; listing?: string; status?: string; paymentStatus?: string;
      scheduledDate?: string; timeSlot?: string; slotKey?: string; categoryId?: string; amount?: number;
      config?: Record<string, unknown> | null; documents?: Array<{ key: string; status: string }>; paymentMode?: string;
      delivery?: { delivery_confirmation_enabled?: boolean; otp_enabled?: boolean; prescription_required?: boolean; prescription_status?: string };
      credential?: boolean; paymentIntent?: boolean;
    } = {}) => {
      const id = crypto.randomUUID();
      const date = opts.scheduledDate || nextDate();
      const timeSlot = opts.timeSlot || '08:00';
      const slotKey = opts.slotKey || '08:00';
      const categoryId = opts.categoryId || 'home_cleaning';
      const config = opts.config || null;
      const client = await pool.connect();
      try {
        await client.queryArray('begin');
        await client.queryArray(
          `insert into public.service_bookings
            (id, idempotency_key, listing_id, customer_id, provider_id, category_id, subcategory, scheduled_date,
             time_slot, slot_key, service_address, customer_phone, status, payment_mode, payment_status, amount, config_snapshot)
           values ($1,$2,$3,$4,$5,$6,'',$7::date,$8,$9,'12 Test Street, Hyderabad','9876543210',$10,$11,$12,$13,$14::jsonb)`,
          [id, crypto.randomUUID(), opts.listing || listingA, opts.customer || customerId, opts.provider || providerId,
            categoryId, date, timeSlot, slotKey, opts.status || 'requested', opts.paymentMode || 'pay_after_service',
            opts.paymentStatus || 'due', opts.amount ?? 500, config ? JSON.stringify(config) : null],
        );
        if (opts.credential || categoryId === 'medicine_delivery') {
          await client.queryArray(
            `insert into public.service_provider_credentials
              (tenant_id, provider_id, credential_type, license_number, status, reviewed_by, reviewed_at, expires_on)
             values ('default',$1,'pharmacy_license',$2,'verified',$3,now(),current_date + 30)
             on conflict do nothing`,
            [opts.provider || providerId, `PH-${id.slice(0, 8)}`, adminId],
          );
        }
        if (categoryId === 'medicine_delivery') {
          await client.queryArray(
            `insert into public.service_booking_documents (booking_id, document_key, document_reference, status, uploaded_by, reviewed_by, reviewed_at)
             values ($1,'prescription','https://example.test/prescription.pdf','verified',$2,$3,now())`, [id, opts.customer || customerId, adminId],
          );
        }
        for (const doc of opts.documents || []) {
          const verified = doc.status === 'verified';
          await client.queryArray(
            `insert into public.service_booking_documents (booking_id, document_key, document_reference, status, uploaded_by, reviewed_by, reviewed_at)
             values ($1,$2,'https://example.test/doc.pdf',$3,$4,$5,$6)`,
            [id, doc.key, doc.status, opts.customer || customerId, verified ? adminId : null, verified ? new Date().toISOString() : null],
          );
        }
        if (opts.delivery) {
          await client.queryArray(
            `update public.service_delivery_profiles set
               delivery_confirmation_enabled = coalesce($2, delivery_confirmation_enabled),
               otp_enabled = coalesce($3, otp_enabled),
               prescription_required = coalesce($4, prescription_required),
               prescription_status = coalesce($5, prescription_status)
             where booking_id = $1`,
            [id, opts.delivery.delivery_confirmation_enabled ?? null, opts.delivery.otp_enabled ?? null,
              opts.delivery.prescription_required ?? null, opts.delivery.prescription_status ?? null],
          );
        }
        if (opts.paymentIntent) {
          await client.queryArray(
            `insert into public.service_payment_intents
              (id, booking_id, customer_id, amount, merchant_vpa, upi_uri, provider, status, idempotency_key, expires_at, verified_at)
             values ($1,$2,$3,$4,'merchant@upi','upi://pay?pa=merchant@upi&am=500','upi_sandbox','verified',$5,now() + interval '1 day',now())`,
            [`svc-intent-${id.slice(0, 8)}`, id, opts.customer || customerId, opts.amount ?? 500, crypto.randomUUID()],
          );
        }
        await client.queryArray('commit');
        return { id, date, timeSlot, slotKey };
      } catch (error) {
        try { await client.queryArray('rollback'); } catch { /* preserve */ }
        throw error;
      } finally {
        client.release();
      }
    };
    const auditRows = async (bookingId: string) => (await q(
      `select actor_id, actor_role, action, from_status, to_status, reason, note, created_at
         from public.service_booking_events where booking_id = $1 order by created_at, id`, [bookingId],
    )).rows as any[];
    const bookingRow = async (bookingId: string) => (await q('select * from public.service_bookings where id = $1', [bookingId])).rows[0] as any;

    try {
      // Seed profiles and listings.
      const users = [
        [customerId, 'customer@example.test', 'Customer', 'customer'],
        [providerId, 'provider@example.test', 'Provider', 'provider'],
        [otherCustomerId, 'other-customer@example.test', 'Other Customer', 'customer'],
        [otherProviderId, 'other-provider@example.test', 'Other Provider', 'provider'],
        [adminId, 'admin@example.test', 'Admin', 'admin'],
      ];
      for (const [id, email, name, role] of users) {
        await q('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3::jsonb) on conflict (id) do nothing', [id, email, '{}']);
        await q(
          `insert into public.profiles (id,email,full_name,role,account_status) values ($1,$2,$3,$4,'active')
           on conflict (id) do update set role = excluded.role, account_status = 'active'`, [id, email, name, role],
        );
      }
      await q(
        `insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, status)
         values ($1,$2,'Service Listing A','home_cleaning','','service','active'),
                ($3,$4,'Service Listing B','home_cleaning','','service','active')`,
        [listingA, providerId, listingB, otherProviderId],
      );

      await t.step('authorization, cross-user/cross-provider denial and permitted transitions', async () => {
        const b1 = await seedBooking();
        assertEquals((await call(tokens.customer, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'accept' })).status, 403);
        assertEquals((await call(tokens.otherProvider, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'accept' })).status, 403);
        assertEquals((await call(tokens.otherCustomer, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'cancel', reason: 'not mine' })).status, 403);
        const accepted = await call(tokens.provider, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'accept' });
        assertEquals(accepted.status, 200);
        assertEquals((await accepted.json()).booking.status, 'accepted');
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'start' })).status, 200);
        assertEquals((await call(tokens.customer, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'cancel', reason: 'too late' })).status, 409);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'cancel', reason: 'too late' })).status, 409);
        const completed = await call(tokens.provider, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'complete' });
        assertEquals(completed.status, 200);
        assertEquals((await completed.json()).booking.status, 'completed');
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b1.id}/actions`, { action: 'cancel', reason: 'done' })).status, 409);
        const events = await auditRows(b1.id);
        assertEquals(events.map((e) => e.action), ['accept', 'start', 'complete']);
        assertEquals(events.map((e) => [e.from_status, e.to_status]), [['requested', 'accepted'], ['accepted', 'in_progress'], ['in_progress', 'completed']]);
        assertEquals(events.every((e) => e.actor_id === providerId && e.actor_role === 'provider' && e.created_at), true);

        const b2 = await seedBooking();
        const rejected = await call(tokens.provider, 'POST', `/api/services/bookings/${b2.id}/actions`, { action: 'reject', reason: 'not available' });
        assertEquals(rejected.status, 200);
        assertEquals((await rejected.json()).booking.status, 'rejected');
        const replay = await call(tokens.provider, 'POST', `/api/services/bookings/${b2.id}/actions`, { action: 'reject', reason: 'not available' });
        assertEquals(replay.status, 200);
        assertEquals((await replay.json()).idempotent, true);
        assertEquals((await auditRows(b2.id)).length, 1);

        const b3 = await seedBooking();
        const cancelled = await call(tokens.customer, 'POST', `/api/services/bookings/${b3.id}/actions`, { action: 'cancel', reason: 'plans changed' });
        assertEquals(cancelled.status, 200);
        assertEquals((await cancelled.json()).booking.status, 'cancelled');

        const b4 = await seedBooking({ status: 'in_progress' });
        assertEquals((await call(tokens.customer, 'POST', `/api/services/bookings/${b4.id}/actions`, { action: 'cancel', reason: 'wrong window' })).status, 409);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b4.id}/actions`, { action: 'cancel', reason: 'wrong window' })).status, 409);
        const adminCancel = await call(tokens.admin, 'POST', `/api/services/bookings/${b4.id}/actions`, { action: 'cancel', reason: 'admin safety cancel' });
        assertEquals(adminCancel.status, 200);
        assertEquals((await auditRows(b4.id))[0].actor_role, 'admin');

        const b6 = await seedBooking();
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b6.id}/actions`, { action: 'start' })).status, 409);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b6.id}/actions`, { action: 'complete' })).status, 409);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b6.id}/actions`, { action: 'reject', reason: '' })).status, 400);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b6.id}/actions`, { action: 'explode' })).status, 400);
        assertEquals((await auditRows(b6.id)).length, 0);
      });

      await t.step('reschedule validates dates/slots, conflicts, idempotency and concurrency', async () => {
        const b = await seedBooking();
        assertEquals((await call(tokens.otherProvider, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '10:00' })).status, 403);
        assertEquals((await call(tokens.customer, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '10:00' })).status, 403);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: '2020-01-01', timeSlot: '10:00' })).status, 400);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '25:99' })).status, 400);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: 'not-a-date', timeSlot: '10:00' })).status, 400);
        const moved = await call(tokens.provider, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '10:00' });
        assertEquals(moved.status, 200);
        const movedBody = await moved.json();
        assertEquals(movedBody.booking.scheduledDate, '2027-08-01');
        assertEquals(movedBody.booking.timeSlot, '10:00');
        assertEquals(movedBody.booking.slotKey, '10:00');
        const same = await call(tokens.provider, 'POST', `/api/services/bookings/${b.id}/actions`, { action: 'reschedule', scheduledDate: '2027-08-01', timeSlot: '10:00' });
        assertEquals(same.status, 200);
        assertEquals((await same.json()).idempotent, true);
        assertEquals((await auditRows(b.id)).length, 1, 'idempotent reschedule must not append another audit row');

        const conflictTarget = await seedBooking({ scheduledDate: '2027-12-20', timeSlot: '11:00', slotKey: '11:00' });
        const conflictBooking = await seedBooking();
        const conflict = await call(tokens.provider, 'POST', `/api/services/bookings/${conflictBooking.id}/actions`, { action: 'reschedule', scheduledDate: '2027-12-20', timeSlot: '11:00' });
        assertEquals(conflict.status, 409);
        assertEquals((await conflict.json()).error, 'SERVICE_SLOT_ALREADY_BOOKED');
        assertEquals((await bookingRow(conflictBooking.id)).scheduled_date.toISOString().slice(0, 10), conflictBooking.date);
        assertEquals((await auditRows(conflictBooking.id)).length, 0);
        assertEquals((await bookingRow(conflictTarget.id)).status, 'requested');

        // Concurrent reschedule of two bookings into the same slot: exactly one wins.
        const c1 = await seedBooking();
        const c2 = await seedBooking();
        const [r1, r2] = await Promise.all([
          call(tokens.provider, 'POST', `/api/services/bookings/${c1.id}/actions`, { action: 'reschedule', scheduledDate: '2027-12-21', timeSlot: '12:00' }),
          call(tokens.provider, 'POST', `/api/services/bookings/${c2.id}/actions`, { action: 'reschedule', scheduledDate: '2027-12-21', timeSlot: '12:00' }),
        ]);
        assertEquals([r1.status, r2.status].sort(), [200, 409]);
        const winner = r1.status === 200 ? c1.id : c2.id;
        const loser = r1.status === 200 ? c2.id : c1.id;
        assertEquals((await auditRows(winner)).length, 1);
        assertEquals((await auditRows(loser)).length, 0);
      });

      await t.step('OTP, delivery confirmation, prescription and document prerequisites', async () => {
        const otpBooking = await seedBooking({ status: 'in_progress', delivery: { delivery_confirmation_enabled: true, otp_enabled: true } });
        const beforeOtp = await call(tokens.provider, 'POST', `/api/services/bookings/${otpBooking.id}/actions`, { action: 'complete' });
        assertEquals(beforeOtp.status, 409);
        assertEquals((await beforeOtp.json()).error, 'OTP_REQUIRED_FOR_CONFIRMATION');
        const otpRes = await call(tokens.customer, 'POST', `/api/services/bookings/${otpBooking.id}/otp`, {});
        assertEquals(otpRes.status, 201);
        const code = String((await otpRes.json()).code || '');
        assertEquals(/^\d{6}$/.test(code), true);
        // Expired OTP must be rejected and must not consume the verification path.
        await q(`update public.service_delivery_otps set expires_at = now() - interval '1 minute' where booking_id = $1`, [otpBooking.id]);
        const expiredOtp = await call(tokens.provider, 'POST', `/api/services/bookings/${otpBooking.id}/verify-otp`, { code });
        assertEquals(expiredOtp.status, 409);
        const freshOtp = await call(tokens.customer, 'POST', `/api/services/bookings/${otpBooking.id}/otp`, {});
        const freshCode = String((await freshOtp.json()).code || '');
        const wrongOtp = await call(tokens.provider, 'POST', `/api/services/bookings/${otpBooking.id}/verify-otp`, { code: freshCode === '000000' ? '111111' : '000000' });
        assertEquals(wrongOtp.status, 200);
        assertEquals((await wrongOtp.json()).verified, false);
        const verifiedOtp = await call(tokens.provider, 'POST', `/api/services/bookings/${otpBooking.id}/verify-otp`, { code: freshCode });
        assertEquals(verifiedOtp.status, 200);
        assertEquals((await verifiedOtp.json()).verified, true);
        const completedOtp = await call(tokens.provider, 'POST', `/api/services/bookings/${otpBooking.id}/actions`, { action: 'complete' });
        assertEquals(completedOtp.status, 200);
        assertEquals((await completedOtp.json()).booking.status, 'completed');

        const deliveryBooking = await seedBooking({ status: 'in_progress', delivery: { delivery_confirmation_enabled: true, otp_enabled: false } });
        const beforeConfirm = await call(tokens.provider, 'POST', `/api/services/bookings/${deliveryBooking.id}/actions`, { action: 'complete' });
        assertEquals(beforeConfirm.status, 409);
        assertEquals((await beforeConfirm.json()).error, 'DELIVERY_CONFIRMATION_REQUIRED');
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${deliveryBooking.id}/confirm-delivery`, {})).status, 200);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${deliveryBooking.id}/actions`, { action: 'complete' })).status, 200);

        // Medicine: booking create requires prescription + licence; removing the licence blocks accept.
        const medicineAccept = await seedBooking({ categoryId: 'medicine_delivery', config: { name: 'Medicine Delivery', deliveryKind: 'medicine_delivery' } });
        await q(`delete from public.service_provider_credentials where provider_id = $1`, [providerId]);
        const noLicence = await call(tokens.provider, 'POST', `/api/services/bookings/${medicineAccept.id}/actions`, { action: 'accept' });
        assertEquals(noLicence.status, 409);
        assertEquals((await noLicence.json()).error, 'LICENSED_PHARMACY_REQUIRED');
        await q(
          `insert into public.service_provider_credentials (tenant_id, provider_id, credential_type, license_number, status, reviewed_by, reviewed_at, expires_on)
           values ('default',$1,'pharmacy_license','PH-RESTORED','verified',$2,now(),current_date + 30)`, [providerId, adminId],
        );
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${medicineAccept.id}/actions`, { action: 'accept' })).status, 200);

        const medicine = await seedBooking({ status: 'in_progress', categoryId: 'medicine_delivery', config: { name: 'Medicine Delivery', deliveryKind: 'medicine_delivery' }, delivery: { prescription_required: true, prescription_status: 'pending', otp_enabled: false, delivery_confirmation_enabled: false } });
        const unverifiedRx = await call(tokens.provider, 'POST', `/api/services/bookings/${medicine.id}/actions`, { action: 'complete' });
        assertEquals(unverifiedRx.status, 409);
        assertEquals((await unverifiedRx.json()).error, 'PRESCRIPTION_NOT_VERIFIED');
        await q(`update public.service_delivery_profiles set prescription_status = 'verified' where booking_id = $1`, [medicine.id]);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${medicine.id}/actions`, { action: 'complete' })).status, 200);

        const docConfig = {
          approvalWorkflow: { requiresDocumentVerification: true },
          documents: [{ key: 'id_proof', required: true, verificationRequired: true }],
        };
        const docsBooking = await seedBooking({ status: 'in_progress', config: docConfig, documents: [{ key: 'id_proof', status: 'pending' }] });
        const unverifiedDocs = await call(tokens.provider, 'POST', `/api/services/bookings/${docsBooking.id}/actions`, { action: 'complete' });
        assertEquals(unverifiedDocs.status, 409);
        assertEquals((await unverifiedDocs.json()).error, 'SERVICE_DOCUMENTS_NOT_VERIFIED');
        await q(`update public.service_booking_documents set status = 'verified', reviewed_by = $2, reviewed_at = now() where booking_id = $1 and document_key = 'id_proof'`, [docsBooking.id, adminId]);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${docsBooking.id}/actions`, { action: 'complete' })).status, 200);
      });

      await t.step('expired bookings, invalid transitions and explicit transaction rollback', async () => {
        const expired = await seedBooking({ scheduledDate: '2020-01-01' });
        const expiredAccept = await call(tokens.provider, 'POST', `/api/services/bookings/${expired.id}/actions`, { action: 'accept' });
        assertEquals(expiredAccept.status, 409);
        assertEquals((await expiredAccept.json()).error, 'BOOKING_EXPIRED');
        assertEquals((await bookingRow(expired.id)).status, 'requested');
        const movedFuture = await call(tokens.provider, 'POST', `/api/services/bookings/${expired.id}/actions`, { action: 'reschedule', scheduledDate: '2027-09-09', timeSlot: '09:00' });
        assertEquals(movedFuture.status, 200);
        assertEquals((await call(tokens.provider, 'POST', `/api/services/bookings/${expired.id}/actions`, { action: 'accept' })).status, 200);

        // Rollback a successful-looking RPC call at the transaction boundary: no state or audit persists.
        const rollbackBooking = await seedBooking();
        const client = await pool.connect();
        try {
          await client.queryArray('begin');
          await client.queryArray('set local role authenticated');
          await client.queryArray("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claim.role','authenticated',true), set_config('request.jwt.claims',$2,true)",
            [providerId, JSON.stringify({ sub: providerId, role: 'authenticated' })]);
          await client.queryObject('select public.service_booking_transition_for_actor($1::uuid,$2,$3,$4::date,$5) as result', [rollbackBooking.id, 'accept', null, null, null]);
          await client.queryArray('rollback');
        } finally {
          client.release();
        }
        assertEquals((await bookingRow(rollbackBooking.id)).status, 'requested');
        assertEquals((await auditRows(rollbackBooking.id)).length, 0);
      });

      await t.step('duplicate and concurrent accept/reject; concurrent cancel retries are idempotent', async () => {
        const race = await seedBooking();
        const [acceptRes, rejectRes] = await Promise.all([
          call(tokens.provider, 'POST', `/api/services/bookings/${race.id}/actions`, { action: 'accept' }),
          call(tokens.provider, 'POST', `/api/services/bookings/${race.id}/actions`, { action: 'reject', reason: 'race rejection' }),
        ]);
        assertEquals([acceptRes.status, rejectRes.status].sort(), [200, 409]);
        const finalStatus = (await bookingRow(race.id)).status;
        assertEquals(['accepted', 'rejected'].includes(finalStatus), true);
        assertEquals((await auditRows(race.id)).length, 1, 'only the winning concurrent transition is audited');
        const winningAction = acceptRes.status === 200 ? 'accept' : 'reject';
        const retry = await call(tokens.provider, 'POST', `/api/services/bookings/${race.id}/actions`, { action: winningAction, reason: 'race rejection' });
        assertEquals(retry.status, 200);
        assertEquals((await retry.json()).idempotent, true);
        assertEquals((await auditRows(race.id)).length, 1);

        const cancelRace = await seedBooking();
        const [c1, c2] = await Promise.all([
          call(tokens.customer, 'POST', `/api/services/bookings/${cancelRace.id}/actions`, { action: 'cancel', reason: 'duplicate cancel' }),
          call(tokens.customer, 'POST', `/api/services/bookings/${cancelRace.id}/actions`, { action: 'cancel', reason: 'duplicate cancel' }),
        ]);
        assertEquals([c1.status, c2.status], [200, 200]);
        const bodies = [await c1.json(), await c2.json()];
        assertEquals(bodies.filter((b) => b.idempotent === false).length, 1);
        assertEquals(bodies.filter((b) => b.idempotent === true).length, 1);
        assertEquals((await auditRows(cancelRace.id)).length, 1);
      });

      await t.step('cancellation preserves payment integrity/refund eligibility and composes with service refund', async () => {
        const refundBooking = await seedBooking({ status: 'accepted', paymentStatus: 'settled', paymentIntent: true, amount: 500 });
        const intentBefore = (await q(`select status, refund_amount from public.service_payment_intents where booking_id = $1`, [refundBooking.id])).rows[0] as any;
        assertEquals(intentBefore.status, 'verified');
        const cancelled = await call(tokens.customer, 'POST', `/api/services/bookings/${refundBooking.id}/actions`, { action: 'cancel', reason: 'changed mind' });
        assertEquals(cancelled.status, 200);
        const cancelBody = await cancelled.json();
        assertEquals(cancelBody.booking.status, 'cancelled');
        assertEquals(cancelBody.booking.paymentStatus, 'settled');
        assertEquals(cancelBody.refundEligible, true);
        const afterCancel = await bookingRow(refundBooking.id);
        assertEquals(afterCancel.payment_status, 'settled', 'cancellation must not mark money refunded or settled by itself');
        assertEquals(afterCancel.cancellation_reason, 'changed mind');
        const intentAfter = (await q(`select status, refund_amount from public.service_payment_intents where booking_id = $1`, [refundBooking.id])).rows[0] as any;
        assertEquals(intentAfter.status, 'verified');
        assertEquals(intentAfter.refund_amount, null);
        const refundEventsBefore = ((await q(`select count(*)::int as c from public.service_payment_events where intent_id = $1`, [`svc-intent-${refundBooking.id.slice(0, 8)}`])).rows[0] as any).c;
        assertEquals(refundEventsBefore, 0);

        const refund = await call(tokens.admin, 'POST', `/api/services/bookings/${refundBooking.id}/refund`, {});
        assertEquals(refund.status, 200);
        const intentRefunded = (await q(`select status, refund_amount from public.service_payment_intents where booking_id = $1`, [refundBooking.id])).rows[0] as any;
        assertEquals(intentRefunded.status, 'refunded');
        assertEquals(Number(intentRefunded.refund_amount), 500);
        const afterRefund = await bookingRow(refundBooking.id);
        assertEquals(afterRefund.status, 'cancelled');
        assertEquals(afterRefund.payment_status, 'refunded');
        const duplicate = await call(tokens.admin, 'POST', `/api/services/bookings/${refundBooking.id}/refund`, {});
        assertEquals(duplicate.status, 409);
        assertEquals((await duplicate.json()).error, 'PAYMENT_NOT_VERIFIED');
        const refundEvent = (await q(`select event_type, processed_at from public.service_payment_events where intent_id = $1`, [`svc-intent-${refundBooking.id.slice(0, 8)}`])).rows[0] as any;
        assertEquals(refundEvent.event_type, 'refund.succeeded');
        assertEquals(Boolean(refundEvent.processed_at), true);
      });
    } finally {
      await pool.end();
    }
  },
});
