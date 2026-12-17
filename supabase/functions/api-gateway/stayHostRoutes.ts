import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError,
  normalizeJson, base64UrlFromText, hmacBase64Url, timingSafeEqualText,
  loadProfile, UUID, DATE,
} from './bulkShared.ts';

const PROPERTY_TYPES = new Set(['hotel', 'resort', 'homestay', 'apartment', 'villa', 'guesthouse', 'guest_house', 'house', 'flat', 'lodge', 'temple_stay']);
const PLACE_TYPES = new Set(['entire_home', 'private_room', 'shared_room']);
const CANCELLATION_POLICIES = new Set(['flexible', 'moderate', 'strict', 'non_refundable']);

const text = (value: unknown, max: number, fallback = '') =>
  typeof value === 'string' ? value.trim().slice(0, max) : fallback;

function int(value: unknown, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) throw new BulkHttpError(400, 'INVALID_INPUT');
  return parsed;
}

function stayPayload(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};
}

function stayLifecycleOf(payload: Record<string, any>): string {
  const raw = String(payload?.stayLifecycle || '').trim();
  if (['draft', 'submitted', 'changes_requested', 'approved', 'rejected', 'suspended'].includes(raw)) return raw;
  return 'approved';
}

function isPersistableImage(value: string): boolean {
  if (!value) return false;
  if (value.includes('data:') || /^javascript:/i.test(value)) return false;
  if (value.startsWith('storage://') || value.startsWith('/assets/')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !/\/storage\/v1\/object\//.test(url.pathname);
  } catch {
    return false;
  }
}

function persistableStayImages(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map((item: unknown) => text(item, 600)).filter((item: string) => isPersistableImage(item)).slice(0, 16);
}

async function requireHost(client: SqlClient, actorId: string) {
  const { rows } = await client.query<any>(
    `select id, email, full_name, phone, role, account_status from public.profiles where id = auth.uid() limit 1`,
  );
  const row = rows[0];
  if (!row || row.account_status !== 'active') throw new BulkHttpError(403, 'ACTIVE_PROVIDER_REQUIRED');
  if (['provider', 'admin'].includes(String(row.role))) return row;
  if (String(row.role) === 'customer') {
    const owned = await client.query<any>(
      `select 1 from public.listings
        where owner_id = auth.uid()
          and public.live_edit_listing_module(category_id, entity_type) = 'hotel_stay'
        limit 1`,
    );
    if (owned.rows[0]) return row;
  }
  throw new BulkHttpError(403, 'ACTIVE_PROVIDER_REQUIRED');
}

async function requireOwnedStayListing(client: SqlClient, listingId: string) {
  const { rows } = await client.query<any>(
    `select id, title, status, payload from public.listings
      where id = $1 and owner_id = auth.uid()
        and public.live_edit_listing_module(category_id, entity_type) = 'hotel_stay'
        and status in ('active', 'pending_approval', 'rejected', 'expired')
      limit 1`,
    [listingId],
  );
  if (!rows[0]) throw new BulkHttpError(404, 'OWNED_STAY_LISTING_REQUIRED');
  return rows[0];
}

function hostError(ctx: any, error: unknown): Response {
  if (error instanceof BulkHttpError) return json(ctx, error.status, { ok: false, error: error.code });
  const code = String((error as any)?.code || '');
  const message = String((error as any)?.message || '');
  if (code === '23P01' || code === '23505') return json(ctx, 409, { ok: false, error: 'INVENTORY_CONFLICT' });
  if (code === '40001') return json(ctx, 409, { ok: false, error: 'NO_UNITS_AVAILABLE' });
  if (code === '42501') return json(ctx, 403, { ok: false, error: 'INVENTORY_FORBIDDEN' });
  if (code === '42P01' || code === '42703') return json(ctx, 503, { ok: false, error: 'STAY_HOST_SCHEMA_NOT_READY' });
  if (message.includes('STAY_PROFILE_INCOMPLETE') || message.includes('STAY_PHOTOS_REQUIRED') || message.includes('STAY_NOT_SUBMITTABLE')) {
    return json(ctx, 400, { ok: false, error: 'STAY_PROFILE_INCOMPLETE' });
  }
  const known = Object.keys(HOST_ERROR_STATUS).find((candidate) => message.includes(candidate));
  if (known) return json(ctx, HOST_ERROR_STATUS[known], { ok: false, error: known });
  return mapError(ctx, error, 'STAY_HOST_REQUEST_FAILED');
}

const HOST_ERROR_STATUS: Record<string, number> = {
  ACTIVE_PROVIDER_REQUIRED: 403, ACTIVE_PROFILE_REQUIRED: 403, OWNED_STAY_LISTING_REQUIRED: 404,
  PROPERTY_NAME_AND_CITY_REQUIRED: 400, INVALID_PROPERTY_OPTIONS: 400, INVALID_BATHROOM_COUNT: 400,
  INVALID_PROPERTY_ID: 400, INVALID_ROOM_TYPE: 400, INVALID_ROOM_TYPE_ID: 400, INVALID_UNIT_ID: 400,
  INVALID_BLOCK_ID: 400, INVALID_DATE_RANGE: 400, UNIT_LABEL_REQUIRED: 400, INVALID_INPUT: 400,
  OWNED_PROPERTY_REQUIRED: 404, OWNED_ROOM_TYPE_REQUIRED: 404, OWNED_BLOCK_REQUIRED: 404,
  OWNED_UNIT_REQUIRED: 404, PROPERTY_OWNERSHIP_REQUIRED: 403, INVALID_MEDIA_ORDER: 400,
  OWNED_READY_MEDIA_REQUIRED: 403, MEDIA_ORDER_UPDATE_FORBIDDEN: 403, LISTING_UPDATE_FORBIDDEN: 403,
  QR_TOKEN_REQUIRED: 400, QR_INVALID: 400, BOOKING_NOT_FOUND: 404, ALREADY_CHECKED_IN: 409,
  INVALID_STATE: 409, TOO_EARLY: 409, BOOKING_REQUIRED: 400, INVALID_BOOKING_ACTION: 400,
  FORBIDDEN: 403, NOT_PENDING: 409, REQUEST_EXPIRED: 409, INVALID_MODE: 409, ALREADY_PAID: 409,
  INTENT_NOT_FOUND: 409, AMOUNT_MISMATCH: 409, ALLOCATION_MISSING: 409,
  MANUAL_APPROVAL_FORBIDDEN: 403, SIMULATED_SETTLEMENT_FORBIDDEN: 403,
  MERCHANT_VPA_NOT_CONFIGURED: 503, PAYMENT_PROVIDER_NOT_CONFIGURED: 503,
  RAZORPAY_NOT_CONFIGURED: 503, RAZORPAY_UNREACHABLE: 502, RAZORPAY_ORDER_FAILED: 502,
  RAZORPAY_UPI_QR_FAILED: 502,
};

async function withHost(ctx: any, run: (client: SqlClient, actorId: string) => Promise<Response>): Promise<Response> {
  if (!ctx.auth || !UUID.test(String(ctx.auth.id || ''))) {
    return json(ctx, ctx.auth ? 403 : 401, { ok: false, error: ctx.auth ? 'AUTH_REQUIRED' : 'AUTH_REQUIRED' });
  }
  const actorId = String(ctx.auth.id);
  try {
    return await ctx.deps.withTransaction({ role: 'authenticated', sub: actorId }, async (client: SqlClient) => {
      await requireHost(client, actorId);
      return run(client, actorId);
    });
  } catch (error) {
    return hostError(ctx, error);
  }
}

function hostProperties(ctx: any): Promise<Response> {
  return withHost(ctx, async (client, actorId) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const listingId = text(body.listingId, 128);
    const listing = await requireOwnedStayListing(client, listingId);
    const approved = listing.status === 'active' && stayLifecycleOf(stayPayload(listing.payload)) === 'approved';
    const isActive = approved && body.isActive !== false;
    const name = text(body.name, 160);
    const city = text(body.city, 120);
    if (!name || !city) throw new BulkHttpError(400, 'PROPERTY_NAME_AND_CITY_REQUIRED');
    const propertyType = String(body.propertyType || 'hotel');
    const placeType = String(body.placeType || 'entire_home');
    const policy = body.cancellationPolicy === undefined ? null : String(body.cancellationPolicy || 'moderate');
    if (!PROPERTY_TYPES.has(propertyType) || !PLACE_TYPES.has(placeType) || (policy !== null && !CANCELLATION_POLICIES.has(policy))) {
      throw new BulkHttpError(400, 'INVALID_PROPERTY_OPTIONS');
    }
    const taxPercent = body.taxPercent === undefined || body.taxPercent === null || body.taxPercent === ''
      ? null : Math.min(100, Math.max(0, Number(body.taxPercent)));
    const amenities = Array.isArray(body.amenities) ? body.amenities.map((item: unknown) => text(item, 60)).filter(Boolean).slice(0, 40) : [];
    const languages = Array.isArray(body.hostLanguages) ? body.hostLanguages.map((item: unknown) => text(item, 40)).filter(Boolean).slice(0, 20) : [];
    const accessibility = Array.isArray(body.accessibility) ? body.accessibility.map((item: unknown) => text(item, 60)).filter(Boolean).slice(0, 30) : [];
    const price = int(body.basePricePaise ?? 0, 0, 100_000_000);
    const bedrooms = int(body.bedrooms ?? 0, 0, 100);
    const beds = int(body.beds ?? 0, 0, 200);
    const maxGuests = int(body.maxGuests ?? 0, 0, 500);
    const bathrooms = Number(body.bathrooms ?? 0);
    if (!Number.isFinite(bathrooms) || bathrooms < 0 || bathrooms > 100) throw new BulkHttpError(400, 'INVALID_BATHROOM_COUNT');
    const result = await client.query<any>(
      `insert into public.stay_properties
         (listing_id, owner_user_id, name, property_type, place_type, city, area, address,
          latitude, longitude, check_in_time, check_out_time, base_price_paise, tax_percent,
          description, amenities, bedrooms, beds, bathrooms, max_guests, instant_book,
          self_check_in, pets_allowed, host_languages, accessibility, cancellation_policy,
          cancellation_free_hours, cleaning_fee_paise, service_fee_bps, is_active)
       values ($1,$2,$3,$4,$5,$6,
         coalesce($7, (select area from public.stay_properties where listing_id=$1)),
         coalesce($8, (select address from public.stay_properties where listing_id=$1)),
         coalesce($9, (select latitude from public.stay_properties where listing_id=$1)),
         coalesce($10, (select longitude from public.stay_properties where listing_id=$1)),
         $11,$12,$13,
         coalesce($14, (select tax_percent from public.stay_properties where listing_id=$1), 12),
         $15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,
         coalesce($26, (select cancellation_policy from public.stay_properties where listing_id=$1), 'moderate'),
         $27,$28,$29,$30)
       on conflict (listing_id) do update set
         name=excluded.name, property_type=excluded.property_type, place_type=excluded.place_type,
         city=excluded.city, area=excluded.area, address=excluded.address, latitude=excluded.latitude,
         longitude=excluded.longitude, check_in_time=excluded.check_in_time, check_out_time=excluded.check_out_time,
         base_price_paise=excluded.base_price_paise, tax_percent=excluded.tax_percent,
         description=excluded.description, amenities=excluded.amenities, bedrooms=excluded.bedrooms,
         beds=excluded.beds, bathrooms=excluded.bathrooms, max_guests=excluded.max_guests,
         instant_book=excluded.instant_book, self_check_in=excluded.self_check_in,
         pets_allowed=excluded.pets_allowed, host_languages=excluded.host_languages,
         accessibility=excluded.accessibility, cancellation_policy=excluded.cancellation_policy,
         cancellation_free_hours=excluded.cancellation_free_hours,
         cleaning_fee_paise=excluded.cleaning_fee_paise, service_fee_bps=excluded.service_fee_bps,
         is_active=excluded.is_active,
         updated_at=now()
       where public.stay_properties.owner_user_id = $2 returning *`,
      [listingId, actorId, name, propertyType, placeType, city, text(body.area, 120) || null,
        text(body.address, 400) || null, body.latitude ?? null, body.longitude ?? null,
        text(body.checkInTime, 5, '14:00'), text(body.checkOutTime, 5, '11:00'), price, taxPercent,
        text(body.description, 5000) || null, amenities, bedrooms, beds, bathrooms, maxGuests,
        body.instantBook === true, body.selfCheckIn === true, body.petsAllowed === true,
        languages, accessibility, policy, int(body.cancellationFreeHours ?? 48, 0, 720),
        int(body.cleaningFeePaise ?? 0, 0, 100_000_000), int(body.serviceFeeBps ?? 0, 0, 3000), isActive],
    );
    if (!result.rows[0]) throw new BulkHttpError(403, 'PROPERTY_OWNERSHIP_REQUIRED');
    return json(ctx, 200, { ok: true, property: result.rows[0] });
  });
}

function hostRoomTypes(ctx: any): Promise<Response> {
  return withHost(ctx, async (client, actorId) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const propertyId = text(body.propertyId, 40);
    if (!UUID.test(propertyId)) throw new BulkHttpError(400, 'INVALID_PROPERTY_ID');
    const room = {
      name: text(body.name, 120),
      adults: int(body.maxAdults ?? 2, 1, 100),
      children: int(body.maxChildren ?? 0, 0, 100),
      price: int(body.basePricePaise, 0, 100_000_000),
      bedrooms: int(body.bedrooms ?? 1, 0, 100),
      beds: int(body.beds ?? 1, 0, 200),
      bathrooms: Number(body.bathrooms ?? 1),
    };
    if (!room.name || !Number.isFinite(room.bathrooms) || room.bathrooms < 0 || room.bathrooms > 100) {
      throw new BulkHttpError(400, 'INVALID_ROOM_TYPE');
    }
    const amenities = Array.isArray(body.amenities) ? body.amenities.map((item: unknown) => text(item, 60)).filter(Boolean).slice(0, 40) : [];
    const roomId = text(body.roomTypeId, 40);
    let result;
    if (roomId) {
      if (!UUID.test(roomId)) throw new BulkHttpError(400, 'INVALID_ROOM_TYPE_ID');
      result = await client.query<any>(
        `update public.stay_room_types rt set name=$3,max_adults=$4,max_children=$5,base_price_paise=$6,
           amenities=$7,bedrooms=$8,beds=$9,bathrooms=$10,is_active=$11
         from public.stay_properties p where rt.property_id=p.id and p.owner_user_id=$1 and p.id=$2 and rt.id=$12 returning rt.*`,
        [actorId, propertyId, room.name, room.adults, room.children, room.price, amenities,
          room.bedrooms, room.beds, room.bathrooms, body.isActive !== false, roomId],
      );
    } else {
      result = await client.query<any>(
        `insert into public.stay_room_types (property_id,name,max_adults,max_children,base_price_paise,amenities,bedrooms,beds,bathrooms)
         select p.id,$3,$4,$5,$6,$7,$8,$9,$10 from public.stay_properties p where p.id=$2 and p.owner_user_id=$1 returning *`,
        [actorId, propertyId, room.name, room.adults, room.children, room.price, amenities,
          room.bedrooms, room.beds, room.bathrooms],
      );
    }
    if (!result.rows[0]) throw new BulkHttpError(404, 'OWNED_PROPERTY_REQUIRED');
    return json(ctx, roomId ? 200 : 201, { ok: true, roomType: result.rows[0] });
  });
}

function hostUnits(ctx: any): Promise<Response> {
  return withHost(ctx, async (client, actorId) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const roomTypeId = text(body.roomTypeId, 40);
    if (!UUID.test(roomTypeId)) throw new BulkHttpError(400, 'INVALID_ROOM_TYPE_ID');
    const label = text(body.label, 80);
    if (!label) throw new BulkHttpError(400, 'UNIT_LABEL_REQUIRED');
    if (body.unitId) {
      if (!UUID.test(String(body.unitId))) throw new BulkHttpError(400, 'INVALID_UNIT_ID');
      const result = await client.query<any>(
        `update public.stay_units u set label=$4,floor=$5,is_active=$6 from public.stay_room_types rt
          join public.stay_properties p on p.id=rt.property_id
         where u.room_type_id=rt.id and p.owner_user_id=$1 and rt.id=$2 and u.id=$3 returning u.*`,
        [actorId, roomTypeId, body.unitId, label, text(body.floor, 40) || null, body.isActive !== false],
      );
      if (!result.rows[0]) throw new BulkHttpError(404, 'OWNED_ROOM_TYPE_REQUIRED');
      return json(ctx, 200, { ok: true, unit: result.rows[0] });
    }
    const result = await client.query<any>(
      `insert into public.stay_units(room_type_id,label,floor)
       select rt.id,$3,$4 from public.stay_room_types rt join public.stay_properties p on p.id=rt.property_id
        where rt.id=$2 and p.owner_user_id=$1 returning *`,
      [actorId, roomTypeId, label, text(body.floor, 40) || null],
    );
    if (!result.rows[0]) throw new BulkHttpError(404, 'OWNED_ROOM_TYPE_REQUIRED');
    return json(ctx, 201, { ok: true, unit: result.rows[0] });
  });
}

function hostBlocks(ctx: any): Promise<Response> {
  return withHost(ctx, async (client, actorId) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const unitId = text(body.unitId, 40);
    if (!UUID.test(unitId)) throw new BulkHttpError(400, 'INVALID_UNIT_ID');
    const startsOn = text(body.startsOn, 10);
    const endsOn = text(body.endsOn, 10);
    if (!DATE.test(startsOn) || !DATE.test(endsOn) || endsOn <= startsOn) throw new BulkHttpError(400, 'INVALID_DATE_RANGE');
    if (body.blockId) {
      if (!UUID.test(String(body.blockId))) throw new BulkHttpError(400, 'INVALID_BLOCK_ID');
      const result = await client.query<any>(
        `update public.stay_blocks b set stay_dates=daterange($4::date,$5::date,'[)'), reason=$6, is_active=$7
          from public.stay_units u join public.stay_room_types rt on rt.id=u.room_type_id
          join public.stay_properties p on p.id=rt.property_id
         where p.owner_user_id=$1 and b.unit_id=u.id and b.unit_id=$2 and b.id=$3 returning b.*`,
        [actorId, unitId, body.blockId, startsOn, endsOn, text(body.reason, 500) || null, body.isActive !== false],
      );
      if (!result.rows[0]) throw new BulkHttpError(404, 'OWNED_BLOCK_REQUIRED');
      return json(ctx, 200, { ok: true, block: result.rows[0] });
    }
    const result = await client.query<any>(
      `insert into public.stay_blocks(unit_id,stay_dates,reason,created_by)
       select u.id,daterange($3::date,$4::date,'[)'),$5,$1 from public.stay_units u
       join public.stay_room_types rt on rt.id=u.room_type_id join public.stay_properties p on p.id=rt.property_id
       where p.owner_user_id=$1 and u.id=$2 returning *`,
      [actorId, unitId, startsOn, endsOn, text(body.reason, 500) || null],
    );
    if (!result.rows[0]) throw new BulkHttpError(404, 'OWNED_UNIT_REQUIRED');
    return json(ctx, 201, { ok: true, block: result.rows[0] });
  });
}

function hostMediaOrder(ctx: any): Promise<Response> {
  return withHost(ctx, async (client, actorId) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const listingId = text(body.listingId, 128);
    await requireOwnedStayListing(client, listingId);
    const ids = Array.isArray(body.mediaIds) ? body.mediaIds.map((id: unknown) => String(id)) : [];
    if (ids.length > 20 || ids.some((id: string) => !UUID.test(id)) || new Set(ids).size !== ids.length) {
      throw new BulkHttpError(400, 'INVALID_MEDIA_ORDER');
    }
    const owned = await client.query<any>(
      `select id, 'storage://' || bucket_id || '/' || object_path as reference from public.media_assets
        where id = any($1::uuid[]) and owner_id=$2 and module_key='stays' and parent_type='provider_listing'
          and parent_id=$3 and bucket_id='bos-public-media' and privacy='public' and processing_status='ready'`,
      [ids, actorId, listingId],
    );
    if (owned.rows.length !== ids.length) throw new BulkHttpError(403, 'OWNED_READY_MEDIA_REQUIRED');
    for (let index = 0; index < ids.length; index += 1) {
      const changed = await client.query<any>(
        `update public.media_assets set display_order=$3 where id=$1 and owner_id=$2 and parent_id=$4 and processing_status='ready'`,
        [ids[index], actorId, index, listingId],
      );
      if (changed.rows.length !== 1) throw new BulkHttpError(403, 'MEDIA_ORDER_UPDATE_FORBIDDEN');
    }
    const referenceById = new Map(owned.rows.map((row: any) => [String(row.id), row.reference]));
    const images = ids.map((id: string) => referenceById.get(id));
    const listing = await client.query<any>(
      `update public.listings set payload=jsonb_set(coalesce(payload,'{}'::jsonb),'{images}',$2::jsonb,true),updated_at=now()
        where id=$1 and owner_id=$3 returning id`,
      [listingId, JSON.stringify(images), actorId],
    );
    if (!listing.rows.length) throw new BulkHttpError(403, 'LISTING_UPDATE_FORBIDDEN');
    return json(ctx, 200, { ok: true, images });
  });
}

async function verifyQrToken(ctx: any, token: string): Promise<{ v: number; b: string; exp: number } | null> {
  const parts = String(token || '').trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'bos1') return null;
  const secret = String(ctx.env?.BOS_BOOKING_QR_SECRET || ctx.env?.BOS_SERVER_HMAC_SECRET || '').trim();
  if (secret.length < 16) return null;
  const [, encoded, provided] = parts;
  const expected = await hmacBase64Url(secret, encoded);
  if (!timingSafeEqualText(provided, expected)) return null;
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(encoded.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { v?: number; b?: string; exp?: number };
    if (payload?.v !== 1 || typeof payload.b !== 'string' || !payload.b || !Number.isFinite(payload.exp)) return null;
    const now = typeof ctx.deps?.now === 'function' ? Number(ctx.deps.now()) : Date.now();
    if (Number(payload.exp) < now) return null;
    return { v: 1, b: payload.b, exp: Number(payload.exp) };
  } catch {
    return null;
  }
}

function todayIst(ctx: any): string {
  const now = typeof ctx.deps?.now === 'function' ? Number(ctx.deps.now()) : Date.now();
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(now));
}

async function hostBookingScan(ctx: any): Promise<Response> {
  if (!ctx.auth || !UUID.test(String(ctx.auth.id || ''))) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const actorId = String(ctx.auth.id);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const token = text(body.token, 500);
  if (!token) return json(ctx, 400, { ok: false, error: 'QR_TOKEN_REQUIRED' });
  return verifyQrToken(ctx, token).then(async (qr) => {
    if (!qr) return json(ctx, 400, { ok: false, error: 'QR_INVALID' });
    const today = todayIst(ctx);
    try {
      return await ctx.deps.withTransaction({ role: 'authenticated', sub: actorId }, async (client: SqlClient) => {
        await requireHost(client, actorId);
        await client.setRole('service_role', actorId);
        const result = await client.query<any>(
          `select b.id, b.status, b.check_in::text as check_in, b.customer_name,
                  p.name as property_name, p.owner_user_id
             from public.bookings b
             join public.stay_properties p on p.listing_id = b.listing_id
            where b.id = $1 and p.owner_user_id = $2 limit 1`,
          [qr.b, actorId],
        );
        const row = result.rows[0];
        if (!row) return json(ctx, 404, { ok: false, error: 'BOOKING_NOT_FOUND' });
        if (row.status === 'checked_in') return json(ctx, 409, { ok: false, error: 'ALREADY_CHECKED_IN' });
        if (row.status !== 'confirmed') return json(ctx, 409, { ok: false, error: 'INVALID_STATE' });
        if (row.check_in && today < String(row.check_in).slice(0, 10)) return json(ctx, 409, { ok: false, error: 'TOO_EARLY' });
        const updated = await client.query<any>(
          `update public.bookings set status='checked_in',
              payload = jsonb_set(jsonb_set(coalesce(payload,'{}'::jsonb), '{checkedInAt}', to_jsonb(now()::text)), '{qrVerifiedAt}', to_jsonb(now()::text))
            where id=$1 and status='confirmed' returning id, status`,
          [qr.b],
        );
        if (!updated.rows[0]) return json(ctx, 409, { ok: false, error: 'ALREADY_CHECKED_IN' });
        return json(ctx, 200, {
          ok: true, bookingId: updated.rows[0].id, status: updated.rows[0].status,
          propertyName: row.property_name, customerName: row.customer_name, checkIn: row.check_in,
        });
      });
    } catch (error) {
      return hostError(ctx, error);
    }
  });
}

function bookingActionError(ctx: any, code: string): Response {
  const [status, error] = ({
    FORBIDDEN: [403, 'FORBIDDEN'], INVALID_STATE: [409, 'INVALID_STATE'], TOO_EARLY: [409, 'TOO_EARLY'],
    INVALID_MODE: [409, 'INVALID_MODE'], ALREADY_PAID: [409, 'ALREADY_PAID'],
    MANUAL_APPROVAL_FORBIDDEN: [403, 'MANUAL_APPROVAL_FORBIDDEN'],
    INTENT_NOT_FOUND: [409, 'INTENT_NOT_FOUND'], AMOUNT_MISMATCH: [409, 'AMOUNT_MISMATCH'],
    ALLOCATION_MISSING: [409, 'ALLOCATION_MISSING'], NOT_PENDING: [409, 'NOT_PENDING'],
    REQUEST_EXPIRED: [409, 'REQUEST_EXPIRED'], MERCHANT_VPA_NOT_CONFIGURED: [503, 'MERCHANT_VPA_NOT_CONFIGURED'],
    PAYMENT_PROVIDER_NOT_CONFIGURED: [503, 'PAYMENT_PROVIDER_NOT_CONFIGURED'],
    RAZORPAY_NOT_CONFIGURED: [503, 'RAZORPAY_NOT_CONFIGURED'], RAZORPAY_UNREACHABLE: [502, 'RAZORPAY_UNREACHABLE'],
    RAZORPAY_ORDER_FAILED: [502, 'RAZORPAY_ORDER_FAILED'],
    SIMULATED_SETTLEMENT_FORBIDDEN: [403, 'SIMULATED_SETTLEMENT_FORBIDDEN'],
  } as Record<string, [number, string]>)[code] || [400, 'BOOKING_ACTION_FAILED'];
  return json(ctx, status, { ok: false, error });
}

async function hostBookingAction(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth || !UUID.test(String(ctx.auth.id || ''))) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const actorId = String(ctx.auth.id);
  const bookingId = text(params.bookingId, 120);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = text(body.action, 40);
  if (!bookingId) return json(ctx, 400, { ok: false, error: 'BOOKING_REQUIRED' });
  if (!['check_in', 'check_out', 'collect_payment', 'approve_online', 'cancel', 'approve_request', 'reject_request'].includes(action)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ACTION' });
  }
  const today = todayIst(ctx);
  const env = ctx.env || {};
  const allowOwnerApproval = String(env.BOS_ALLOW_OWNER_MANUAL_SETTLEMENT || '') === '1';
  return (async () => {
    try {
      return await ctx.deps.withTransaction({ role: 'authenticated', sub: actorId }, async (client: SqlClient) => {
        const profile = await requireHost(client, actorId);
        const actorIsAdmin = String(profile.role) === 'admin';
        await client.setRole('service_role', actorId);
        const found = await client.query<any>(
          `select b.*, p.owner_user_id, a.id as allocation_id, a.status as allocation_status,
                  a.hold_token, a.expires_at
             from public.bookings b
             join public.stay_properties p on p.listing_id = b.listing_id
             left join public.stay_allocations a on a.booking_id = b.id
            where b.id = $1 and (p.owner_user_id = $2 or $3::boolean)
            for update of b`,
          [bookingId, actorId, actorIsAdmin],
        );
        const booking = found.rows[0];
        if (!booking) return json(ctx, 403, { ok: false, error: 'FORBIDDEN' });
        await client.query('select public.sweep_stay_requests()');

        if (action === 'approve_request' || action === 'reject_request') {
          if (booking.status !== 'pending_approval') return bookingActionError(ctx, 'NOT_PENDING');
          if (booking.request_expires_at && new Date(booking.request_expires_at).getTime() <= Date.now()) {
            return bookingActionError(ctx, 'REQUEST_EXPIRED');
          }
          if (action === 'reject_request') {
            await client.query(`update public.bookings set status='rejected', responded_at=now(), payment_status='not_due' where id=$1`, [bookingId]);
            await client.query(`update public.stay_allocations set status='released', updated_at=now() where booking_id=$1 and status in ('held','confirmed')`, [bookingId]);
            await client.query(
              `insert into public.notifications (recipient_user_id, title, message, notif_type, link_id)
               values ($1, 'Stay request declined', 'The host could not accept these dates. No money was collected.', 'stay_request', $2)`,
              [booking.user_id, bookingId],
            );
            return json(ctx, 200, { ok: true, status: 'rejected' });
          }
          if (booking.payment_mode === 'pay_after_service') {
            const confirmedUnit = await client.query<any>(
              `update public.stay_allocations set status='confirmed', expires_at=null, updated_at=now()
                where booking_id=$1 and status='held' returning id`,
              [bookingId],
            );
            if (!confirmedUnit.rows.length) return bookingActionError(ctx, 'REQUEST_EXPIRED');
            await client.query(`update public.bookings set status='confirmed', payment_status='pay_later', responded_at=now(), request_expires_at=null where id=$1`, [bookingId]);
            await client.query(
              `insert into public.notifications (recipient_user_id, title, message, notif_type, link_id)
               values ($1, 'Stay request approved', 'The host approved your stay. Pay at the property after your stay.', 'stay_request', $2)`,
              [booking.user_id, bookingId],
            );
            return json(ctx, 200, { ok: true, status: 'confirmed', paymentStatus: 'pay_later' });
          }
          const intentId = `pi_${crypto.randomUUID().replace(/-/g, '')}`;
          const intentExpires = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
          if (booking.payment_mode === 'razorpay') {
            const keyId = String(env.RAZORPAY_KEY_ID || '').trim();
            const keySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
            if (!keyId || !keySecret) return bookingActionError(ctx, 'RAZORPAY_NOT_CONFIGURED');
            let orderId = '';
            try {
              const auth = btoa(`${keyId}:${keySecret}`);
              const resp = await ctx.deps.fetch('https://api.razorpay.com/v1/orders', {
                method: 'POST',
                headers: { authorization: `Basic ${auth}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                  amount: Number(booking.total_paise), currency: 'INR',
                  receipt: `stay_req_${String(bookingId).slice(0, 24)}`,
                }),
              });
              if (!resp.ok) return bookingActionError(ctx, 'RAZORPAY_ORDER_FAILED');
              const order = await resp.json() as { id?: string };
              orderId = String(order?.id || '');
              if (!orderId) return bookingActionError(ctx, 'RAZORPAY_ORDER_FAILED');
            } catch {
              return bookingActionError(ctx, 'RAZORPAY_UNREACHABLE');
            }
            await client.query(
              `insert into public.payment_intents
                 (id, user_id, purpose, listing_id, room_type_id, booking_id, amount_paise,
                  payment_mode, provider, status, idempotency_key, expires_at, provider_order_id)
               values ($1,$2,'stay_booking',$3,$4,$5,$6,'razorpay','razorpay','pending',$7,$8,$9)`,
              [intentId, booking.user_id, booking.listing_id, booking.room_type_id, bookingId,
                booking.total_paise, `request-${bookingId}-${Date.now()}`, intentExpires, orderId],
            );
            const extended = await client.query<any>(
              `update public.stay_allocations set expires_at=$2::timestamptz, updated_at=now()
                where booking_id=$1 and status='held' returning id`,
              [bookingId, intentExpires],
            );
            if (!extended.rows.length) return bookingActionError(ctx, 'REQUEST_EXPIRED');
            await client.query(
              `update public.bookings set status='approved', payment_status='pending_verification',
                  responded_at=now(), request_expires_at=$2::timestamptz where id=$1`,
              [bookingId, intentExpires],
            );
            await client.query(
              `insert into public.notifications (recipient_user_id, title, message, notif_type, link_id)
               values ($1, 'Stay request approved — payment due',
                       'The host approved your dates. Complete Razorpay Checkout before the payment window closes.',
                       'stay_request', $2)`,
              [booking.user_id, bookingId],
            );
            return json(ctx, 200, {
              ok: true, status: 'approved', paymentStatus: 'pending_verification',
              intentId, razorpayOrderId: orderId, expiresAt: intentExpires,
            });
          }
          const sandboxEnabled = String(env.BOS_STAY_PAYMENT_SANDBOX || '').toLowerCase() === 'true';
          const razorpayReady = Boolean(String(env.RAZORPAY_KEY_ID || '').trim() && String(env.RAZORPAY_KEY_SECRET || '').trim());
          if (!sandboxEnabled && !razorpayReady) return bookingActionError(ctx, 'RAZORPAY_NOT_CONFIGURED');
          const vpa = String(env.BOS_UPI_MERCHANT_VPA || '').trim();
          const merchantName = String(env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim();
          if (!vpa || !vpa.includes('@')) return bookingActionError(ctx, 'MERCHANT_VPA_NOT_CONFIGURED');
          const upiUri = `upi://pay?pa=${encodeURIComponent(vpa)}&pn=${encodeURIComponent(merchantName)}&am=${(Number(booking.total_paise) / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(`BookOurSpace stay ${String(bookingId).slice(0, 18)}`)}&tr=${encodeURIComponent(intentId)}`;
          await client.query(
            `insert into public.payment_intents
               (id, user_id, purpose, listing_id, room_type_id, booking_id, amount_paise,
                merchant_vpa, upi_uri, payment_mode, status, idempotency_key, expires_at)
             values ($1,$2,'stay_booking',$3,$4,$5,$6,$7,$8,'upi','pending',$9,$10)`,
            [intentId, booking.user_id, booking.listing_id, booking.room_type_id, bookingId,
              booking.total_paise, vpa, upiUri, `request-${bookingId}-${Date.now()}`, intentExpires],
          );
          const extended = await client.query<any>(
            `update public.stay_allocations set expires_at=$2::timestamptz, updated_at=now()
              where booking_id=$1 and status='held' returning id`,
            [bookingId, intentExpires],
          );
          if (!extended.rows.length) return bookingActionError(ctx, 'REQUEST_EXPIRED');
          await client.query(
            `update public.bookings set status='approved', payment_status='pending_verification',
                responded_at=now(), request_expires_at=$2::timestamptz where id=$1`,
            [bookingId, intentExpires],
          );
          await client.query(
            `insert into public.notifications (recipient_user_id, title, message, notif_type, link_id)
             values ($1, 'Stay request approved — payment due',
                     'The host approved your dates. Complete the UPI payment before the payment window closes.',
                     'stay_request', $2)`,
            [booking.user_id, bookingId],
          );
          return json(ctx, 200, {
            ok: true, status: 'approved', paymentStatus: 'pending_verification',
            intentId, upiUri, qrImageUrl: null, expiresAt: intentExpires,
          });
        }

        if (action === 'cancel') {
          const cancelled = await client.query<any>(`select public.stay_cancel_booking($1, $2) as result`, [bookingId, actorId]);
          return json(ctx, 200, { ok: true, cancellation: normalizeJson(cancelled.rows[0]?.result) ?? cancelled.rows[0]?.result });
        }
        if (action === 'check_in') {
          if (booking.status !== 'confirmed') return bookingActionError(ctx, 'INVALID_STATE');
          if (booking.check_in && today < String(booking.check_in).slice(0, 10)) return bookingActionError(ctx, 'TOO_EARLY');
          await client.query(
            `update public.bookings set status = 'checked_in',
                payload = jsonb_set(coalesce(payload, '{}'::jsonb), '{checkedInAt}', to_jsonb(now()::text))
              where id = $1`,
            [bookingId],
          );
          return json(ctx, 200, { ok: true, status: 'checked_in' });
        }
        if (action === 'check_out') {
          if (booking.status !== 'checked_in') return bookingActionError(ctx, 'INVALID_STATE');
          await client.query(
            `update public.bookings set status = 'completed',
                payload = jsonb_set(coalesce(payload, '{}'::jsonb), '{checkedOutAt}', to_jsonb(now()::text))
              where id = $1`,
            [bookingId],
          );
          return json(ctx, 200, { ok: true, status: 'completed' });
        }
        if (action === 'collect_payment') {
          if (booking.payment_mode !== 'pay_after_service') return bookingActionError(ctx, 'INVALID_MODE');
          if (['verified', 'collected_offline'].includes(String(booking.payment_status))) return bookingActionError(ctx, 'ALREADY_PAID');
          await client.query(
            `update public.bookings set payment_status = 'collected_offline',
                payload = jsonb_set(coalesce(payload, '{}'::jsonb), '{paymentCollectedAt}', to_jsonb(now()::text))
              where id = $1`,
            [bookingId],
          );
          return json(ctx, 200, { ok: true, paymentStatus: 'collected_offline' });
        }
        // Local/admin manual settlement only. Production money moves via provider evidence.
        if (String(env.BOS_EDGE_RUNTIME_ENV || 'production') === 'production') {
          return bookingActionError(ctx, 'SIMULATED_SETTLEMENT_FORBIDDEN');
        }
        if (!actorIsAdmin && !allowOwnerApproval) return bookingActionError(ctx, 'MANUAL_APPROVAL_FORBIDDEN');
        if (booking.payment_mode !== 'upi' || booking.payment_status !== 'pending_verification') return bookingActionError(ctx, 'INVALID_STATE');
        const intent = await client.query<any>(
          `select * from public.payment_intents where booking_id = $1 and payment_mode = 'upi'
            and status in ('created','pending') for update`,
          [bookingId],
        );
        const intentRow = intent.rows[0];
        if (!intentRow) return bookingActionError(ctx, 'INTENT_NOT_FOUND');
        if (Number(intentRow.amount_paise) !== Number(booking.total_paise)) return bookingActionError(ctx, 'AMOUNT_MISMATCH');
        const eventId = `manual-${crypto.randomUUID()}`;
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${eventId}|${intentRow.id}|${intentRow.amount_paise}|${actorId}`));
        const payloadHash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
        await client.query(
          `insert into public.payment_provider_events
             (event_id, provider, intent_id, event_type, payload_sha256, amount_paise, processed_at)
           values ($1, 'manual_approval', $2, 'payment.captured', $3, $4, now())`,
          [eventId, intentRow.id, payloadHash, intentRow.amount_paise],
        );
        await client.query(
          `update public.payment_intents set status = 'verified', provider = 'manual_approval',
              verified_at = now(), provider_payment_id = $2, updated_at = now() where id = $1`,
          [intentRow.id, eventId],
        );
        await client.query(
          `update public.bookings set payment_status = 'verified',
              payload = jsonb_set(coalesce(payload, '{}'::jsonb), '{manualSettlement}',
                jsonb_build_object('eventId', $2::text, 'actor', $3::text, 'approvedAt', now()::text))
            where id = $1`,
          [bookingId, eventId, actorId],
        );
        const allocation = await client.query<any>(
          `select id, status, hold_token, expires_at from public.stay_allocations
            where booking_id = $1 order by created_at desc limit 1 for update`,
          [bookingId],
        );
        const alloc = allocation.rows[0];
        if (!alloc) return bookingActionError(ctx, 'ALLOCATION_MISSING');
        if (alloc.status === 'held') {
          if (!alloc.expires_at || new Date(alloc.expires_at).getTime() <= Date.now()) {
            throw new BulkHttpError(409, 'HOLD_EXPIRED');
          }
          await client.query(`select public.stay_confirm_booking_for_actor($1, $2, $3)`, [alloc.hold_token, bookingId, String(booking.user_id)]);
        }
        return json(ctx, 200, { ok: true, paymentStatus: 'verified', eventId });
      });
    } catch (error) {
      return hostError(ctx, error);
    }
  })();
}

export const stayHostRoutes: BulkRoute[] = [
  { method: 'PUT', pattern: /^\/api\/stays\/host\/properties\/?$/i, handler: hostProperties, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/room-types\/?$/i, handler: hostRoomTypes, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/units\/?$/i, handler: hostUnits, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/blocks\/?$/i, handler: hostBlocks, names: [] },
  { method: 'PUT', pattern: /^\/api\/stays\/host\/media-order\/?$/i, handler: hostMediaOrder, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/bookings\/scan\/?$/i, handler: hostBookingScan, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/bookings\/([^/]+)\/action\/?$/i, handler: hostBookingAction, names: ['bookingId'] },
];
