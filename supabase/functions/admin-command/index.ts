import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { guardEdgeRequest } from '../_shared/edge-boundary.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_PUBLISHABLE_KEY');

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

const operations = new Set(['pg_admin_adjust_booking', 'pg_admin_approve_refund', 'platform_admin_save_module_settings']);

function record(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function textArg(args: Record<string, unknown>, key: string, max = 512): string | null {
  const value = args[key];
  return typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null;
}

function rpcArgs(operation: string, args: Record<string, unknown>, actor: string): Record<string, unknown> | null {
  if (operation === 'pg_admin_adjust_booking') {
    const booking = textArg(args, 'p_booking_id');
    const action = textArg(args, 'p_action', 64);
    const reason = textArg(args, 'p_reason', 1000);
    return booking && action && reason ? { p_booking_id: booking, p_action: action, p_reason: reason } : null;
  }
  if (operation === 'pg_admin_approve_refund') {
    const booking = textArg(args, 'p_booking_id');
    const reason = textArg(args, 'p_reason', 1000);
    const amount = typeof args.p_amount_paise === 'number' ? args.p_amount_paise : NaN;
    return booking && reason && Number.isSafeInteger(amount) && amount > 0
      ? { p_booking_id: booking, p_amount_paise: amount, p_reason: reason } : null;
  }
  if (operation === 'platform_admin_save_module_settings') {
    const moduleKey = textArg(args, 'p_module_key', 100);
    return moduleKey && record(args.p_payload)
      ? { p_actor: actor, p_module_key: moduleKey, p_payload: args.p_payload } : null;
  }
  return null;
}

Deno.serve(async (req) => {
  const boundary = await guardEdgeRequest(req, Deno.env.toObject(), { route: '/functions/v1/admin-command', limit: 120, windowSeconds: 60 });
  if (boundary.response) return boundary.response;
  if (!supabaseUrl || !anonKey || req.method !== 'POST') return json({ ok: false, error: 'NOT_AVAILABLE' }, 503);
  const authorization = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json({ ok: false, error: 'AUTH_REQUIRED' }, 401);
  const client = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return json({ ok: false, error: 'AUTH_INVALID' }, 401);
  const body = await req.json().catch(() => null);
  if (!record(body) || typeof body.operation !== 'string' || !operations.has(body.operation) || !record(body.args)) {
    return json({ ok: false, error: 'COMMAND_INVALID' }, 400);
  }
  if (body.operation === 'platform_admin_save_module_settings') {
    // Revoked from authenticated after the security boundary audit; this RPC
    // requires the service-role transaction path, not a browser JWT client.
    return json({ ok: false, error: 'OPERATION_REQUIRES_SERVICE_TRANSACTION' }, 503);
  }
  const args = rpcArgs(body.operation, body.args, user.id);
  if (!args) return json({ ok: false, error: 'ARGUMENTS_INVALID' }, 400);
  const { data, error } = await client.rpc(body.operation, args);
  if (error) return json({ ok: false, error: error.code === '42501' ? 'FORBIDDEN' : 'COMMAND_REJECTED' }, error.code === '42501' ? 403 : 409);
  return json({ ok: true, operation: body.operation, data });
});
