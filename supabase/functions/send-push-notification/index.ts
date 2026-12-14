import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { guardEdgeRequest } from '../_shared/edge-boundary.ts';

const url = Deno.env.get('SUPABASE_URL')!;
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
const db = key ? createClient(url, key) : null;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

Deno.serve(async (req) => {
  const boundary = await guardEdgeRequest(req, Deno.env.toObject(), { route: '/functions/v1/send-push-notification', limit: 60, windowSeconds: 60 });
  if (boundary.response) return boundary.response;
  if (!db || req.method !== 'POST') return json({ ok: false, error: 'NOT_AVAILABLE' }, 503);
  const auth = req.headers.get('authorization') || '';
  const accessToken = auth.replace(/^Bearer\s+/i, '').trim();
  const { data: { user } } = await db.auth.getUser(accessToken);
  if (!user) return json({ ok: false, error: 'AUTH_INVALID' }, 401);
  const { data: profile } = await db.from('profiles').select('role,account_status').eq('id', user.id).maybeSingle();
  if (!profile || profile.account_status !== 'active' || !['admin', 'super_admin'].includes(profile.role)) return json({ ok: false, error: 'ADMIN_REQUIRED' }, 403);
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const recipientUserId = typeof body?.recipientUserId === 'string' ? body.recipientUserId : '';
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 500) : '';
  if (!recipientUserId || !title || !message) return json({ ok: false, error: 'PAYLOAD_INVALID' }, 400);
  const { data: tokens, error } = await db.from('push_device_tokens').select('id,provider,token,token_sha256,failure_count').eq('user_id', recipientUserId).eq('enabled', true).is('invalidated_at', null).limit(20);
  if (error) return json({ ok: false, error: 'TOKEN_LOOKUP_FAILED' }, 503);
  // Provider delivery is deliberately injected/configured server-side. Until
  // FCM/APNs credentials exist, report an honest unavailable result.
  const configured = Boolean(Deno.env.get('FCM_SERVER_CREDENTIAL') || Deno.env.get('APNS_KEY_ID'));
  if (!configured) return json({ ok: false, error: 'PUSH_PROVIDER_NOT_CONFIGURED', tokenCount: tokens?.length || 0 }, 503);
  return json({ ok: false, error: 'PUSH_PROVIDER_ADAPTER_REQUIRED', tokenCount: tokens?.length || 0 }, 503);
});
