import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, normalizeJson, hmacHex, timingSafeEqualText,
  authProviderOf,
} from './bulkShared.ts';

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const radians = (value: number) => value * Math.PI / 180;
  const dLat = radians(bLat - aLat);
  const dLng = radians(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(aLat)) * Math.cos(radians(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function locationDto(row: any): Record<string, unknown> {
  const kind = String(row.kind || row.location_type || 'city');
  const lat = row.latitude == null ? null : Number(row.latitude);
  const lng = row.longitude == null ? null : Number(row.longitude);
  const pincode = row.pincode ? String(row.pincode) : null;
  const mandal = String(row.mandal || '');
  const name = String(row.name || '');
  const district = String(row.district || '');
  const state = String(row.state || '');
  const label = kind === 'pincode' && pincode
    ? `${name} · PIN ${pincode}, ${state}`
    : mandal && kind === 'village'
      ? `${name}, ${mandal}, ${district}, ${state}`
      : name === district ? `${name}, ${state}` : `${name}, ${district || name}, ${state}`;
  return {
    id: row.id, name, district, state, stateCode: row.state_code || '', type: kind, kind, mandal, pincode,
    lat: Number.isFinite(lat) ? lat : null, lng: Number.isFinite(lng) ? lng : null,
    popular: Boolean(row.is_popular), aliases: Array.isArray(row.aliases) ? row.aliases : [],
    label, source: row.source || 'directory',
  };
}

async function locationNearest(ctx: any): Promise<Response> {
  const body = jsonBody<any>(ctx.raw?.text || '');
  const lat = Number(body.latitude);
  const lng = Number(body.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return json(ctx, 400, { ok: false, error: 'LOCATION_COORDINATES_INVALID' });
  }
  try {
    const rows = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
      const { rows: near } = await client.query<any>(
        `select id, name, district, state, state_code, location_type, latitude, longitude,
                is_popular, aliases, mandal, pincode, source
           from public.india_locations
          where latitude is not null and longitude is not null
          order by abs(latitude - $1::double precision) + abs(longitude - $2::double precision)
          limit 60`,
        [lat, lng],
      );
      return near;
    });
    const ranked = rows
      .map((row: any) => ({ row, km: haversineKm(lat, lng, Number(row.latitude), Number(row.longitude)) }))
      .filter((entry: any) => Number.isFinite(entry.km))
      .sort((a: any, b: any) => a.km - b.km);
    if (!ranked.length) return json(ctx, 404, { ok: false, error: 'LOCATION_CATALOG_EMPTY' });
    return json(ctx, 200, {
      ok: true,
      location: { ...locationDto(ranked[0].row), distanceKm: Math.round(ranked[0].km * 100) / 100 },
    }, { 'cache-control': 'public, max-age=60, stale-while-revalidate=120' });
  } catch {
    return json(ctx, 503, { ok: false, error: 'LOCATION_CATALOG_UNAVAILABLE' });
  }
}

async function mailStatus(ctx: any): Promise<Response> {
  const env = ctx.env || {};
  const providerRaw = String(env.BOS_TRANSACTIONAL_EMAIL_PROVIDER || '').trim().toLowerCase();
  const from = String(env.BOS_TRANSACTIONAL_EMAIL_FROM || '').trim();
  const resend = String(env.RESEND_API_KEY || '').trim().length >= 8;
  const smtp = ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD'].every((key) => String(env[key] || '').trim().length > 0);
  const provider = providerRaw === 'resend' && resend && from ? 'resend'
    : providerRaw === 'smtp' && smtp && from ? 'smtp' : '';
  return json(ctx, 200, { ok: true, configured: Boolean(provider), provider: provider || 'none' });
}

async function pspWebhook(ctx: any): Promise<Response> {
  const env = ctx.env || {};
  const sandboxSecret = String(env.BOS_PAYMENT_SANDBOX_SECRET || '');
  const localSandbox = (env.BOS_PAYMENT_SANDBOX === '1' || env.BOS_UPI_SANDBOX === '1')
    && String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && sandboxSecret.length >= 16;
  if (!localSandbox) return json(ctx, 503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const eventId = String(body.eventId || '').trim();
  const intentId = String(body.intentId || '').trim();
  const eventType = String(body.eventType || '').trim();
  const providerPaymentId = String(body.providerPaymentId || '').trim();
  const amountPaise = Number(body.amountPaise);
  if (!eventId || !intentId || !providerPaymentId) return json(ctx, 400, { ok: false, error: 'INVALID_PROVIDER_EVENT' });
  if (!['payment.captured', 'payment.failed', 'refund.succeeded'].includes(eventType)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_PROVIDER_EVENT_TYPE' });
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) return json(ctx, 400, { ok: false, error: 'INVALID_PROVIDER_EVENT' });
  const expected = await hmacHex(sandboxSecret, `${eventId}|${intentId}|${eventType}|${amountPaise}|${providerPaymentId}`);
  const provided = String(ctx.req?.headers?.get?.('x-bos-signature') || '');
  if (!timingSafeEqualText(provided, expected)) {
    return json(ctx, 401, { ok: false, error: 'INVALID_PROVIDER_SIGNATURE' });
  }
  try {
    if (eventType === 'payment.failed') {
      const outcome = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
        const recorded = await client.query<any>(
          `insert into public.payment_provider_events
             (event_id, provider, intent_id, event_type, payload_sha256, amount_paise, processed_at)
           values ($1,'upi_sandbox',$2,'payment.failed',$3,$4, now())
           on conflict (event_id) do nothing
           returning event_id`,
          [eventId, intentId, expected, amountPaise],
        );
        const result = await client.query<any>(
          `update public.payment_intents set status = 'failed', updated_at = now()
            where id = $1 and status in ('created','pending') returning id, booking_id`,
          [intentId],
        );
        const bookingId = result.rows[0]?.booking_id;
        if (bookingId) {
          await client.query(
            `update public.stay_allocations
                set status = 'released', updated_at = now()
              where booking_id = $1 and status in ('held','confirmed')`,
            [bookingId],
          );
          await client.query(
            `update public.bookings
                set payment_status = 'failed', status = 'cancelled', cancelled_at = now()
              where id = $1 and payment_status <> 'verified'`,
            [bookingId],
          );
          await client.query(
            `insert into public.notifications (recipient_user_id, title, message, notif_type, link_id)
             select user_id, 'Payment failed',
                    'The provider reported this payment as failed. No booking was confirmed and the room was released.',
                    'stay_payment', id
               from public.bookings where id = $1`,
            [bookingId],
          );
        }
        return { settled: result.rows.length === 1, replayed: recorded.rows.length === 0 };
      });
      return json(ctx, 200, { ok: true, status: outcome.settled ? 'failed' : 'unchanged', settled: false, replayed: outcome.replayed });
    }
    if (eventType === 'refund.succeeded') {
      const payload = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
        const query = await client.query<any>(
          `select public.refund_stay_payment($1,$2,$3,$4,$5) as payload`,
          [eventId, intentId, amountPaise, providerPaymentId, expected],
        );
        return normalizeJson<any>(query.rows[0]?.payload) || {};
      });
      return json(ctx, 200, { ...payload, refunded: true });
    }
    const payload = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
      const query = await client.query<any>(
        `select public.settle_stay_payment($1,$2,$3,$4,$5) as payload`,
        [eventId, intentId, providerPaymentId, amountPaise, expected],
      );
      return normalizeJson<any>(query.rows[0]?.payload) || {};
    });
    return json(ctx, 200, { ...payload, verified: true });
  } catch (error) {
    return mapError(ctx, error, 'PROVIDER_SETTLEMENT_FAILED');
  }
}

function jwtPayload(token: string): Record<string, any> | null {
  const part = String(token || '').split('.')[1];
  if (!part) return null;
  try {
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    return JSON.parse(atob(padded));
  } catch { return null; }
}

async function accountClose(ctx: any): Promise<Response> {
  const authTimeSec = Number(jwtPayload(ctx.token)?.auth_time);
  const nowSec = Math.floor((ctx.deps?.now ? ctx.deps.now() : Date.now()) / 1000);
  if (!ctx.auth || authProviderOf(ctx.auth) !== 'google' || !Number.isFinite(authTimeSec)
    || authTimeSec < nowSec - 600 || authTimeSec > nowSec + 60) {
    return json(ctx, 401, { ok: false, error: 'RECENT_GOOGLE_AUTHENTICATION_REQUIRED' }, { 'cache-control': 'no-store' });
  }
  const requestId = String(ctx.req?.headers?.get?.('x-request-id') || '').slice(0, 128) || null;
  try {
    const payload = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
      const result = await client.query<any>(
        `select public.close_account_server($1::uuid,$2::timestamptz,$3) as result`,
        [ctx.auth.id, new Date(authTimeSec * 1000).toISOString(), requestId],
      );
      return normalizeJson<any>(result.rows[0]?.result);
    });
    if (payload && payload.ok === false) {
      const forbidden = String(payload.error || '').includes('SUPER_ADMIN_CLOSURE_REQUIRES_SEPARATE_REVIEW');
      return json(ctx, forbidden ? 403 : 409, {
        ok: false, error: forbidden ? 'SUPER_ADMIN_CLOSURE_REQUIRES_SEPARATE_REVIEW' : 'ACCOUNT_CLOSURE_REJECTED',
      }, { 'cache-control': 'no-store' });
    }
    return json(ctx, 200, { ok: true }, { 'cache-control': 'no-store' });
  } catch (error) {
    const message = String((error as any)?.message || '');
    if (message.includes('SUPER_ADMIN_CLOSURE_REQUIRES_SEPARATE_REVIEW')) {
      return json(ctx, 403, { ok: false, error: 'SUPER_ADMIN_CLOSURE_REQUIRES_SEPARATE_REVIEW' }, { 'cache-control': 'no-store' });
    }
    if (message.includes('ACCOUNT_CLOSURE') || (error as any)?.code === 'P0001') {
      return json(ctx, 409, { ok: false, error: 'ACCOUNT_CLOSURE_REJECTED' }, { 'cache-control': 'no-store' });
    }
    if ((error as any)?.code === '42501') {
      return json(ctx, 403, { ok: false, error: 'SUPER_ADMIN_CLOSURE_REQUIRES_SEPARATE_REVIEW' }, { 'cache-control': 'no-store' });
    }
    return mapError(ctx, error, 'ACCOUNT_CLOSURE_SERVICE_UNAVAILABLE', 503);
  }
}

export const miscRoutes: BulkRoute[] = [
  { method: 'POST', pattern: /^\/api\/locations\/nearest\/?$/i, handler: locationNearest, names: [] },
  { method: 'GET', pattern: /^\/api\/mail\/status\/?$/i, handler: mailStatus, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/sandbox\/psp-webhook\/?$/i, handler: pspWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/account\/close\/?$/i, handler: accountClose, names: [] },
];
