import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { guardEdgeRequest } from '../_shared/edge-boundary.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

const operations = new Set([
  'create_stay_checkout',
  'pg_create_booking',
  'pg_create_payment_intent',
  'stay_hold_units',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringArg(args: Record<string, unknown>, name: string, max = 256): string | null {
  const value = args[name];
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max ? value.trim() : null;
}

function idempotencyArg(args: Record<string, unknown>): string | null {
  const value = stringArg(args, 'p_idempotency_key', 128);
  return value && value.length >= 8 ? value : null;
}

function buildRpcArgs(operation: string, args: Record<string, unknown>): Record<string, unknown> | null {
  if (operation === 'create_stay_checkout') {
    const listing = stringArg(args, 'p_listing_id');
    const room = stringArg(args, 'p_room_type_id');
    const checkIn = stringArg(args, 'p_check_in', 10);
    const checkOut = stringArg(args, 'p_check_out', 10);
    const mode = stringArg(args, 'p_payment_mode', 32);
    const key = idempotencyArg(args);
    const vpa = stringArg(args, 'p_merchant_vpa', 128);
    const merchant = stringArg(args, 'p_merchant_name', 160);
    if (!listing || !room || !checkIn || !checkOut || !mode || !key || !vpa || !merchant) return null;
    return {
      p_listing_id: listing, p_room_type_id: room, p_check_in: checkIn, p_check_out: checkOut,
      p_units: Number.isInteger(args.p_units) ? args.p_units : 1, p_payment_mode: mode,
      p_idempotency_key: key, p_merchant_vpa: vpa, p_merchant_name: merchant,
      p_guest: isRecord(args.p_guest) ? args.p_guest : {},
    };
  }
  if (operation === 'pg_create_booking') {
    const listing = stringArg(args, 'p_listing_id');
    const room = stringArg(args, 'p_room_type_id');
    const moveIn = stringArg(args, 'p_move_in', 10);
    const key = idempotencyArg(args);
    if (!listing || !room || !moveIn || !key) return null;
    return {
      p_listing_id: listing, p_room_type_id: room, p_move_in: moveIn,
      p_months: args.p_months, p_beds: args.p_beds, p_occupants: args.p_occupants,
      p_idempotency_key: key,
    };
  }
  if (operation === 'pg_create_payment_intent') {
    const booking = stringArg(args, 'p_booking_id');
    const mode = stringArg(args, 'p_payment_mode', 32);
    const key = idempotencyArg(args);
    const vpa = stringArg(args, 'p_merchant_vpa', 128);
    const merchant = stringArg(args, 'p_merchant_name', 160);
    if (!booking || !mode || !key || !vpa || !merchant) return null;
    return { p_booking_id: booking, p_payment_mode: mode, p_idempotency_key: key, p_merchant_vpa: vpa, p_merchant_name: merchant };
  }
  if (operation === 'stay_hold_units') {
    const room = stringArg(args, 'p_room_type_id');
    const from = stringArg(args, 'p_from', 10);
    const to = stringArg(args, 'p_to', 10);
    if (!room || !from || !to) return null;
    return { p_room_type_id: room, p_from: from, p_to: to, p_units: args.p_units, p_hold_minutes: args.p_hold_minutes ?? 10 };
  }
  return null;
}

const executableOperations = new Set(['pg_create_booking']);

Deno.serve(async (req) => {
  const boundary = await guardEdgeRequest(req, Deno.env.toObject(), { route: '/functions/v1/booking-command', limit: 120, windowSeconds: 60 });
  if (boundary.response) return boundary.response;
  if (!supabaseUrl || !anonKey || req.method !== 'POST') return json({ ok: false, error: 'NOT_AVAILABLE' }, 503);
  const bearer = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(bearer)) return json({ ok: false, error: 'AUTH_REQUIRED' }, 401);
  const client = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: bearer } } });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return json({ ok: false, error: 'AUTH_INVALID' }, 401);
  const body = await req.json().catch(() => null);
  if (!isRecord(body) || typeof body.operation !== 'string' || !operations.has(body.operation) || !isRecord(body.args)) {
    return json({ ok: false, error: 'COMMAND_INVALID' }, 400);
  }
  if (!executableOperations.has(body.operation)) {
    // create_stay_checkout / pg_create_payment_intent / stay_hold_units are
    // service-role-only after the security boundary audit; use api-gateway.
    return json({ ok: false, error: 'OPERATION_REQUIRES_GATEWAY' }, 403);
  }
  const rpcArgs = buildRpcArgs(body.operation, body.args);
  if (!rpcArgs) return json({ ok: false, error: 'ARGUMENTS_INVALID' }, 400);
  const { data, error } = await client.rpc(body.operation, rpcArgs);
  if (error) return json({ ok: false, error: error.code === '42501' ? 'FORBIDDEN' : 'COMMAND_REJECTED' }, error.code === '42501' ? 403 : 409);
  return json({ ok: true, operation: body.operation, data });
});
