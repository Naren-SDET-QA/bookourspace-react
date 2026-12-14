import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { guardEdgeRequest } from '../_shared/edge-boundary.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY');
const admin = serviceKey ? createClient(supabaseUrl, serviceKey) : null;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  const boundary = await guardEdgeRequest(req, Deno.env.toObject(), { route: '/functions/v1/register-device-token', limit: 120, windowSeconds: 60 });
  if (boundary.response) return boundary.response;
  if (!admin || req.method !== 'POST') return json({ ok: false, error: 'NOT_AVAILABLE' }, 503);
  const authorization = req.headers.get('authorization') || '';
  const deviceBearer = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!deviceBearer) return json({ ok: false, error: 'AUTH_REQUIRED' }, 401);
  const { data: { user }, error: authError } = await admin.auth.getUser(deviceBearer);
  if (authError || !user) return json({ ok: false, error: 'AUTH_INVALID' }, 401);

  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  const provider = body?.provider === 'fcm' || body?.provider === 'apns' ? body.provider : null;
  const platform = body?.platform === 'android' || body?.platform === 'ios' ? body.platform : null;
  const deviceToken = typeof body?.token === 'string' ? body.token.trim() : '';
  const appId = body?.appId === 'com.bookourspace.app' ? body.appId : null;
  const action = body?.action === 'remove' ? 'remove' : 'upsert';
  if (!provider || !platform || !appId || deviceToken.length < 16 || deviceToken.length > 4096) {
    return json({ ok: false, error: 'TOKEN_INVALID' }, 400);
  }
  if ((provider === 'fcm' && platform !== 'android') || (provider === 'apns' && platform !== 'ios')) {
    return json({ ok: false, error: 'TOKEN_PLATFORM_MISMATCH' }, 400);
  }
  const tokenSha256 = await sha256(deviceToken);
  if (action === 'remove') {
    const { error } = await admin.from('push_device_tokens').delete().eq('user_id', user.id).eq('provider', provider).eq('token_sha256', tokenSha256);
    return error ? json({ ok: false, error: 'TOKEN_REMOVE_FAILED' }, 503) : json({ ok: true });
  }

  // A token can belong to only one account. Remove stale ownership before the
  // upsert, preventing account-switch delivery to the previous user.
  await admin.from('push_device_tokens').delete().eq('provider', provider).eq('token_sha256', tokenSha256).neq('user_id', user.id);
  const { error } = await admin.from('push_device_tokens').upsert({
    user_id: user.id, provider, platform, app_id: appId, token: deviceToken,
    token_sha256: tokenSha256, enabled: true, failure_count: 0, invalidated_at: null,
    last_seen_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  }, { onConflict: 'provider,token_sha256' });
  return error ? json({ ok: false, error: 'TOKEN_SAVE_FAILED' }, 503) : json({ ok: true });
});
