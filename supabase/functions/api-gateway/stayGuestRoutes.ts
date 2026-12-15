import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, normalizeJson,
  loadProfile, authProviderOf, UUID, DATE, base64UrlFromText, hmacBase64Url,
} from './bulkShared.ts';

function validateGuestLocal(nameInput: unknown, emailInput: unknown, phoneInput: unknown) {
  const name = String(nameInput ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const email = String(emailInput ?? '').trim().toLowerCase();
  const digits = String(phoneInput ?? '').replace(/[^\d]/g, '');
  const national = digits.length === 12 && digits.startsWith('91')
    ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  const phone = national.length === 10 ? `+91${national}` : '';
  const nameOk = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{1,59}$/u.test(name);
  const emailOk = email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const phoneOk = phone.length > 0 && /^[6-9]\d{9}$/.test(phone.slice(3));
  if (!name || !nameOk || !emailOk || !phoneOk) return { ok: false as const };
  return { ok: true as const, name, email, phone };
}

function stayPayloadOf(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};
}

function stayUnbookableReason(row: any, allowDemo: boolean): string | null {
  if (!row) return 'STAY_NOT_APPROVED';
  const payload = stayPayloadOf(normalizeJson<Record<string, any>>(row.payload) || row.payload);
  const demo = payload?.demo === true || payload?.demo === 'true';
  if (demo && !allowDemo) return 'STAY_DEMO_NOT_BOOKABLE';
  if (String(row.status || '') !== 'active') return 'STAY_NOT_APPROVED';
  if (!(row.is_verified === true && Boolean(row.verified_by))) return 'STAY_NOT_APPROVED';
  if (row.owner_verified !== true) return 'STAY_OWNER_NOT_VERIFIED';
  if (row.is_active !== true) return 'STAY_NOT_ACTIVE';
  const rawLife = String(payload?.stayLifecycle || '').trim();
  if (rawLife !== 'approved') return 'STAY_NOT_APPROVED';
  const availability = payload?.availability;
  if (availability && typeof availability === 'object' && !Array.isArray(availability)) {
    if (String((availability as any).status || '') === 'sold_out') return 'STAY_NOT_AVAILABLE';
  }
  return null;
}

async function issueQrToken(ctx: any, bookingId: string, checkOut: string | null) {
  const secret = String(ctx.env?.BOS_BOOKING_QR_SECRET || ctx.env?.BOS_SERVER_HMAC_SECRET || '').trim();
  if (secret.length < 16) throw new BulkHttpError(503, 'BOOKING_QR_SECRET_NOT_CONFIGURED');
  const checkOutMs = checkOut ? Date.parse(`${String(checkOut).slice(0, 10)}T00:00:00Z`) : Date.now();
  const exp = Number.isFinite(checkOutMs) ? checkOutMs + 30 * 86_400_000 : Date.now() + 30 * 86_400_000;
  const encoded = base64UrlFromText(JSON.stringify({ v: 1, b: bookingId, exp }));
  const signature = await hmacBase64Url(secret, encoded);
  return { token: `bos1.${encoded}.${signature}`, expiresAt: new Date(exp).toISOString() };
}

async function stayHoldLegacy(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = String(body.listingId || '').trim();
  if (!listingId) return json(ctx, 400, { ok: false, error: 'MISSING_LISTING' });
  const checkIn = String(body.checkIn || '');
  const checkOut = String(body.checkOut || '');
  const roomTypeId = String(body.roomTypeId || '');
  const units = Math.min(5, Math.max(1, Number(body.units) || 1));
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) {
    return json(ctx, 400, { ok: false, error: 'INVALID_DATES' });
  }
  if (!UUID.test(roomTypeId)) return json(ctx, 400, { ok: false, error: 'INVALID_ROOM_TYPE' });
  const allowDemo = String(ctx.env?.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production' && ctx.env?.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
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
      if (!owned.rows.length) throw new BulkHttpError(404, 'ROOM_TYPE_NOT_FOUND');
      await client.setRole('service_role', ctx.auth.id);
      const { rows } = await client.query<any>(
        `select allocation_id, unit_id, hold_token, expires_at
           from public.stay_hold_units($1, $2, $3, $4, 15)`,
        [roomTypeId, checkIn, checkOut, units],
      );
      if (!rows.length) throw new BulkHttpError(409, 'NO_UNITS_AVAILABLE');
      return rows;
    });
    return json(ctx, 201, {
      ok: true,
      holds: result.map((row: any) => ({
        allocationId: row.allocation_id, unitId: row.unit_id, holdToken: row.hold_token, expiresAt: row.expires_at,
      })),
    });
  } catch (error) {
    return mapError(ctx, error, 'NO_UNITS_AVAILABLE');
  }
}

async function stayRequests(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  if (authProviderOf(ctx.auth) !== 'google' || !UUID.test(ctx.auth.id)) {
    return json(ctx, 403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' });
  }
  const actorId = String(ctx.auth.id);
  const actorEmail = String(ctx.auth.email || '').trim().toLowerCase();
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = String(body.listingId || '');
  const roomTypeId = String(body.roomTypeId || '');
  const checkIn = String(body.checkIn || '');
  const checkOut = String(body.checkOut || '');
  const units = Math.min(5, Math.max(1, Number(body.units) || 1));
  const mode = body.paymentMode === 'pay_after_service' ? 'pay_after_service' : body.paymentMode === 'razorpay' ? 'razorpay' : 'upi';
  const idempotencyKey = String(body.idempotencyKey || ctx.req?.headers?.get?.('x-idempotency-key') || '').trim();
  if (!listingId) return json(ctx, 400, { ok: false, error: 'MISSING_LISTING' });
  if (!UUID.test(roomTypeId)) return json(ctx, 400, { ok: false, error: 'INVALID_ROOM_TYPE' });
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) {
    return json(ctx, 400, { ok: false, error: 'INVALID_DATES' });
  }
  if (idempotencyKey.length < 8) return json(ctx, 400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' });
  const guest = validateGuestLocal(body.guestName, body.guestEmail || ctx.auth.email, body.guestPhone);
  if (!guest.ok) return json(ctx, 400, { ok: false, error: 'INVALID_GUEST_DETAILS' });
  if (!actorEmail || guest.email !== actorEmail) return json(ctx, 403, { ok: false, error: 'GUEST_EMAIL_MISMATCH' });
  const requestedGuests = Number(body.guests ?? 1);
  if (!Number.isInteger(requestedGuests) || requestedGuests < 1 || requestedGuests > 20) {
    return json(ctx, 400, { ok: false, error: 'INVALID_GUEST_COUNT' });
  }
  const guestAddress = String(body.guestAddress || '').trim();
  if (guestAddress.length > 250) return json(ctx, 400, { ok: false, error: 'INVALID_GUEST_ADDRESS' });
  const allowDemo = String(ctx.env?.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production' && ctx.env?.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  try {
    const payload = await ctx.deps.withTransaction({ role: 'authenticated', sub: actorId }, async (client: SqlClient) => {
      await loadProfile(client);
      const gate = await client.query<any>(
        `select l.status, l.payload, p.is_active, l.is_verified, l.verified_by,
                (owner.role = 'provider' and owner.account_status = 'active' and owner.verified is true) as owner_verified
           from public.listings l
           join public.stay_properties p on p.listing_id = l.id
           join public.profiles owner on owner.id = p.owner_user_id and owner.id = l.owner_id
          where l.id = $1 limit 1`,
        [listingId],
      );
      const reason = stayUnbookableReason(gate.rows[0], allowDemo);
      if (!gate.rows[0] || reason) throw new BulkHttpError(409, reason || 'STAY_NOT_APPROVED');
      const query = await client.query<any>(
        `select public.create_stay_request($1,$2,$3::date,$4::date,$5,$6,$7,$8::jsonb,$9) as payload`,
        [
          listingId, roomTypeId, checkIn, checkOut, units, mode, idempotencyKey,
          JSON.stringify({ name: guest.name, phone: guest.phone }),
          Math.min(168, Math.max(1, Number(body.expiryHours) || 24)),
        ],
      );
      const result = normalizeJson<any>(query.rows[0]?.payload) || {};
      if (result.ok !== false && result.bookingId) {
        await client.query(
          'select public.attach_stay_booking_guest_details($1,$2,$3,$4)',
          [String(result.bookingId), guest.email, requestedGuests, guestAddress || null],
        );
      }
      return result;
    });
    if (payload?.ok === false) return json(ctx, 409, { ok: false, error: String(payload.error || 'REQUEST_FAILED') });
    return json(ctx, payload?.replayed ? 200 : 201, payload);
  } catch (error) {
    const message = String((error as any)?.message || '');
    if (message.includes('INSUFFICIENT_AVAILABILITY') || (error as any)?.code === '23P01') {
      return json(ctx, 409, { ok: false, error: 'NO_UNITS_AVAILABLE' });
    }
    if (message.includes('CHECK_IN_IN_PAST')) return json(ctx, 400, { ok: false, error: 'CHECK_IN_IN_PAST' });
    return mapError(ctx, error, 'STAY_REQUEST_FAILED');
  }
}

async function stayQr(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const bookingId = String(params.bookingId || '');
  if (!bookingId || bookingId.length > 80) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  try {
    const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const { rows } = await client.query<any>(
        `select id, check_out, status, payment_status from public.bookings where id=$1 and user_id=$2 limit 1`,
        [bookingId, ctx.auth.id],
      );
      return rows[0] || null;
    });
    if (!booking) return json(ctx, 404, { ok: false, error: 'BOOKING_NOT_FOUND' });
    const qr = await issueQrToken(ctx, bookingId, booking.check_out ? String(booking.check_out).slice(0, 10) : null);
    return json(ctx, 200, {
      ok: true, bookingId, token: qr.token, expiresAt: qr.expiresAt,
      status: booking.status, paymentStatus: booking.payment_status,
    }, { 'cache-control': 'private, no-store' });
  } catch (error) {
    return mapError(ctx, error, 'BOOKING_QR_FAILED');
  }
}

async function stayReceipt(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const bookingId = String(params.bookingId || '');
  if (!bookingId || bookingId.length > 80) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ID' });
  try {
    const data = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const result = await client.query<any>(
        `select b.id, b.status, b.payment_status, b.payment_mode, b.customer_name, b.customer_phone,
                b.check_in::text as check_in, b.check_out::text as check_out, b.created_at,
                b.total_paise, b.room_type_id, b.payment_utr,
                p.name as property_name, p.address, p.city, p.area, p.cancellation_policy,
                gc.guest_email, gc.guest_count, gc.guest_address,
                rt.name as room_type_name, rt.base_price_paise,
                pi.provider, pi.provider_payment_id, pi.provider_order_id, pi.verified_at, pi.status as intent_status, pi.refund_paise,
                (select count(*)::int from public.stay_allocations a
                  where a.booking_id=b.id and a.guest_user_id=b.user_id and a.status <> 'released') as units
           from public.bookings b
           join public.stay_properties p on p.listing_id=b.listing_id
           left join public.stay_booking_guest_contacts gc on gc.booking_id=b.id and gc.guest_user_id=b.user_id
           left join public.stay_room_types rt on rt.id=b.room_type_id
           left join lateral (
             select provider, provider_payment_id, provider_order_id, verified_at, status, refund_paise
               from public.payment_intents where booking_id=b.id
              order by created_at desc limit 1
           ) pi on true
          where b.id=$1 and b.user_id=$2 limit 1`,
        [bookingId, ctx.auth.id],
      );
      const row = result.rows[0];
      if (!row) return null;
      let quote: any = null;
      if (row.room_type_id && row.check_in && row.check_out) {
        const units = Math.max(1, Number(row.units) || 1);
        const q = await client.query<any>(
          `select * from public.stay_price_quote($1,$2::date,$3::date,$4)`,
          [row.room_type_id, row.check_in, row.check_out, units],
        );
        quote = q.rows[0] || null;
      }
      return { row, quote };
    });
    if (!data) return json(ctx, 404, { ok: false, error: 'BOOKING_NOT_FOUND' });
    const { row, quote } = data;
    const total = Number(row.total_paise || quote?.total_paise || 0);
    const breakdownMatches = Boolean(quote && Number(quote.total_paise) === total);
    const paid = ['verified', 'collected_offline'].includes(String(row.payment_status));
    const refunded = row.payment_status === 'refunded';
    const reference = row.provider_payment_id || row.provider_order_id || row.payment_utr || null;
    const qr = await issueQrToken(ctx, bookingId, row.check_out);
    const env = ctx.env || {};
    const taxesPaise = Number(quote?.taxes_paise || 0);
    const taxPercent = Number(quote?.tax_percent || 0);
    const gstin = String(env.BOS_GSTIN || '').trim().toUpperCase();
    const gstLegalName = String(env.BOS_GST_LEGAL_NAME || '').trim();
    const placeOfSupply = String(env.BOS_GST_PLACE_OF_SUPPLY || '').trim();
    const supplierAddress = String(env.BOS_GST_SUPPLIER_ADDRESS || '').trim();
    const sacCode = String(env.BOS_GST_SAC_CODE || '').trim();
    const igst = String(env.BOS_GST_IGST || '').trim() === '1';
    const half = Math.floor(taxesPaise / 2);
    const year = new Date().getFullYear();
    const invoiceReady = String(env.BOS_GST_SUPPLIER_VERIFIED || '') === '1'
      && String(env.BOS_GST_TAX_RULES_VERIFIED || '') === '1'
      && String(env.BOS_GST_INVOICE_REQUIREMENTS_VERIFIED || '') === '1'
      && /^[0-9A-Z]{15}$/.test(gstin)
      && gstLegalName.length >= 2 && supplierAddress.length >= 8 && Boolean(row.guest_address)
      && placeOfSupply.length >= 2
      && /^\d{6}$/.test(sacCode);
    const taxInvoice = invoiceReady && paid && !refunded && taxesPaise > 0;
    const invoiceNumber = taxInvoice ? `BOS/STAY/${year}/${String(bookingId).replace(/-/g, '').slice(0, 10).toUpperCase()}` : undefined;
    return json(ctx, 200, {
      ok: true,
      receipt: {
        bookingId,
        status: row.status,
        paymentStatus: row.payment_status,
        paymentMode: row.payment_mode,
        paid: paid && !refunded,
        refunded,
        refundPaise: Number(row.refund_paise || 0),
        duePaise: refunded || paid ? 0 : total,
        paidPaise: refunded ? 0 : paid ? total : 0,
        totalPaise: total,
        createdAt: row.created_at,
        checkIn: row.check_in,
        checkOut: row.check_out,
        guestName: row.customer_name,
        guestEmail: row.guest_email || '',
        guestPhone: row.customer_phone,
        guests: Math.max(1, Number(row.guest_count) || 1),
        cancellationPolicy: row.cancellation_policy || 'moderate',
        guestAddress: taxInvoice ? row.guest_address : undefined,
        hotelName: row.property_name,
        address: [row.address, row.area, row.city].filter(Boolean).join(', '),
        roomType: row.room_type_name || 'Room',
        units: Math.max(1, Number(row.units) || 1),
        nights: Number(quote?.nights || 0),
        basePricePaise: Number(quote?.base_price_paise || row.base_price_paise || 0),
        subtotalPaise: Number(quote?.subtotal_paise || total),
        cleaningFeePaise: Number(quote?.cleaning_fee_paise || 0),
        serviceFeePaise: Number(quote?.service_fee_paise || 0),
        taxesPaise,
        taxPercent,
        discountPaise: 0,
        breakdownExact: breakdownMatches,
        paymentReference: reference,
        provider: row.provider || null,
        verifiedAt: row.verified_at || null,
        issuedAt: new Date().toISOString(),
        invoiceNumber,
        gstin: taxInvoice ? gstin : '',
        gstLegalName: taxInvoice ? gstLegalName : '',
        gstSupplierAddress: taxInvoice ? supplierAddress : '',
        placeOfSupply: taxInvoice ? placeOfSupply : '',
        sacCode: taxInvoice ? sacCode : '',
        taxInvoice,
        cgstPaise: taxInvoice && !igst ? half : 0,
        sgstPaise: taxInvoice && !igst ? taxesPaise - half : 0,
        igstPaise: taxInvoice && igst ? taxesPaise : 0,
      },
      qrToken: qr.token,
      qrExpiresAt: qr.expiresAt,
    }, { 'cache-control': 'private, no-store' });
  } catch (error) {
    return mapError(ctx, error, 'RECEIPT_FAILED');
  }
}

async function stayReview(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  if (authProviderOf(ctx.auth) !== 'google' || !UUID.test(ctx.auth.id)) {
    return json(ctx, 403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' });
  }
  const bookingId = String(params.bookingId || '').trim();
  const body = jsonBody<any>(ctx.raw?.text || '');
  const rating = Number(body.rating);
  const comment = String(body.comment || '').trim();
  if (!bookingId || bookingId.length > 80) return json(ctx, 400, { ok: false, error: 'BOOKING_REQUIRED' });
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json(ctx, 400, { ok: false, error: 'INVALID_RATING' });
  if (comment.length < 10 || comment.length > 2000) return json(ctx, 400, { ok: false, error: 'INVALID_COMMENT' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client);
      await client.setRole('service_role', ctx.auth.id);
      const booking = await client.query<any>(
        `select b.id, b.user_id, b.listing_id, b.status, b.customer_name
           from public.bookings b
          where b.id = $1 and b.user_id = $2::uuid
          for update`,
        [bookingId, ctx.auth.id],
      );
      const row = booking.rows[0];
      if (!row) throw new BulkHttpError(404, 'BOOKING_NOT_FOUND');
      if (String(row.status) !== 'completed') throw new BulkHttpError(409, 'STAY_NOT_COMPLETED');
      const existing = await client.query<any>(
        `select 1 from public.reviews where listing_id = $1 and payload ->> 'bookingId' = $2 limit 1`,
        [row.listing_id, bookingId],
      );
      if (existing.rows.length) throw new BulkHttpError(409, 'ALREADY_REVIEWED');
      const id = `rev-${crypto.randomUUID()}`;
      await client.query(
        `insert into public.reviews (id, user_id, listing_id, customer_name, rating, comment, payload)
         values ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [id, ctx.auth.id, row.listing_id, String(row.customer_name || 'Guest'), rating, comment, JSON.stringify({ bookingId, kind: 'stay' })],
      );
      return { ok: true, reviewId: id };
    });
    return json(ctx, 201, result);
  } catch (error) {
    if ((error as any)?.code === '23505') return json(ctx, 409, { ok: false, error: 'ALREADY_REVIEWED' });
    return mapError(ctx, error, 'STAY_REVIEW_FAILED');
  }
}

export const stayGuestRoutes: BulkRoute[] = [
  { method: 'POST', pattern: /^\/api\/stays\/holds\/?$/i, handler: stayHoldLegacy, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/requests\/?$/i, handler: stayRequests, names: [] },
  { method: 'GET', pattern: /^\/api\/stays\/bookings\/([^/]+)\/qr\/?$/i, handler: stayQr, names: ['bookingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/bookings\/([^/]+)\/receipt\/?$/i, handler: stayReceipt, names: ['bookingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/bookings\/([^/]+)\/review\/?$/i, handler: stayReview, names: ['bookingId'] },
];
