import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway } from './handler.ts';
import { createRuntimeDeps, parseDbUrl } from './runtime.ts';

const dbUrl = Deno.env.get('BOS_EDGE_TEST_DATABASE_URL') || '';
const skip = !dbUrl;
const googleUser = 'e1111111-1111-4111-8111-111111111111';
const phoneUser = 'e2222222-2222-4222-8222-222222222222';
const adminUser = 'e3333333-3333-4333-8333-333333333333';
const requestId = 'f1111111-1111-4111-8111-111111111111';

function authFetch() {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith('/auth/v1/user')) return new Response('{}', { status: 404 });
    const rawHeaders = init?.headers;
    const token = String(rawHeaders instanceof Headers
      ? rawHeaders.get('authorization')
      : ((rawHeaders as Record<string, string> | undefined)?.authorization || (rawHeaders as Record<string, string> | undefined)?.Authorization || ''));
    if (token.includes('phone-provider-token')) {
      return new Response(JSON.stringify({
        id: phoneUser,
        aud: 'authenticated',
        role: 'authenticated',
        email: 'phone-provider@example.test',
        app_metadata: { provider: 'phone', providers: ['phone'] },
        user_metadata: {
          full_name: 'Spoofed Phone User',
          provider: 'google',
          provider_id: 'spoofed-google-id',
          sub: 'spoofed-sub',
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (token.includes('admin-token')) {
      return new Response(JSON.stringify({
        id: adminUser,
        aud: 'authenticated',
        role: 'authenticated',
        email: 'registration-admin@example.test',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: { full_name: 'Registration Admin' },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      id: googleUser,
      aud: 'authenticated',
      role: 'authenticated',
      email: 'google-provider@example.test',
      email_confirmed_at: '2026-12-15T00:00:00.000Z',
      app_metadata: { provider: 'google', providers: ['google'], provider_id: 'google-sub-trusted-123' },
      user_metadata: {
        full_name: 'Google Provider',
        avatar_url: 'https://example.test/avatar.png',
        provider: 'phone',
        provider_id: 'spoofed-user-metadata-id',
        sub: 'spoofed-sub',
      },
      identities: [{ provider: 'google', provider_id: 'google-sub-trusted-123' }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

Deno.test({
  name: 'Provider registration uses real auth metadata and the provision_google_profile RPC against PostgreSQL',
  ignore: skip,
  async fn() {
    const pool = new Pool(parseDbUrl(dbUrl), 4);
    const env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon',
      BOS_EDGE_DATABASE_URL: dbUrl, BOS_EDGE_PROXY_SECRET: 'provider-registration-proxy-secret-012345',
      BOS_SERVER_HMAC_SECRET: 'provider-registration-rate-limit-secret-0123456789',
      BOS_EDGE_RUNTIME_ENV: 'production',
    };
    const deps = createRuntimeDeps(env, { pool, fetch: authFetch() });
    const gateway = createGateway(deps);
    const sql = async (query: string, params: unknown[] = []): Promise<{ rows: any[] }> => {
      const client = await pool.connect();
      try { return { rows: ((await client.queryObject(query, params)).rows as any[]) }; } finally { client.release(); }
    };
    try {
      const request = (path: string, token: string, init: RequestInit = {}) => gateway(new Request(`https://edge.test${path}`, {
        ...init,
        headers: {
          authorization: `Bearer ${token}`,
          'x-bos-edge-proxy-secret': env.BOS_EDGE_PROXY_SECRET,
          ...(init.headers || {}),
        },
      }));
      const base = {
        requestId,
        providerType: 'services',
        businessName: 'Google Provider Services',
        contactPhone: '+919876543210',
        city: 'Hyderabad',
        area: 'Gachibowli',
        providerKind: 'individual',
        serviceCategories: ['cat-plumbing'],
        skills: ['pipes', 'taps'],
        experienceYears: 3,
        serviceArea: 'Hyderabad',
        pricingNote: 'Call before visit',
        availability: { days: ['mon', 'wed'] },
      };
      const post = (token: string, body: Record<string, unknown>) => request('/api/provider/registrations', token, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

      const spoofed = await post('phone-provider-token', base);
      assertEquals(spoofed.status, 403);
      assertEquals((await spoofed.json()).error, 'VERIFIED_GOOGLE_IDENTITY_REQUIRED');
      const spoofedProfiles = await sql(
        'select count(*)::int as count from public.profiles where id = $1 and google_sub = $2',
        [phoneUser, 'spoofed-google-id'],
      );
      assertEquals(spoofedProfiles.rows[0].count, 0);

      const created = await post('google-provider-token', base);
      if (created.status !== 201) console.log('registration response', created.status, await created.clone().text());
      assertEquals(created.status, 201);
      const createdBody = await created.json();
      assertEquals(createdBody.ok, true);
      assertEquals(createdBody.source, 'postgres');
      assertEquals(createdBody.idempotent, false);
      assertEquals(createdBody.registration.status, 'pending');
      assertEquals(createdBody.registration.businessName, 'Google Provider Services');

      const profile = await sql(
        `select email, full_name, role, account_status, google_sub, avatar_url
           from public.profiles where id = $1`,
        [googleUser],
      );
      assertEquals(profile.rows[0], {
        email: 'google-provider@example.test',
        full_name: 'Google Provider',
        role: 'customer',
        account_status: 'active',
        google_sub: 'google-sub-trusted-123',
        avatar_url: 'https://example.test/avatar.png',
      });
      const requests = await sql(
        'select id, user_id, request_id, provider_type, business_name, status from public.provider_registration_requests where user_id = $1',
        [googleUser],
      );
      assertEquals(requests.rows.length, 1);
      assertEquals(requests.rows[0].id, createdBody.registration.id);
      assertEquals(requests.rows[0].request_id, requestId);
      assertEquals(requests.rows[0].status, 'pending');

      const replay = await post('google-provider-token', base);
      assertEquals(replay.status, 200);
      const replayBody = await replay.json();
      assertEquals(replayBody.idempotent, true);
      assertEquals(replayBody.registration.id, createdBody.registration.id);
      const conflict = await post('google-provider-token', { ...base, businessName: 'Different Business Name' });
      assertEquals(conflict.status, 409);
      assertEquals((await conflict.json()).error, 'PROVIDER_REGISTRATION_REQUEST_ID_CONFLICT');

      const listed = await request('/api/admin/provider-registrations', 'admin-token');
      assertEquals(listed.status, 200);
      const listedBody = await listed.json();
      assertEquals(listedBody.registrations.some((row: any) => row.id === createdBody.registration.id), true);
      const reviewed = await request(`/api/admin/provider-registrations/${createdBody.registration.id}/review`, 'admin-token', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision: 'approved', reviewNote: 'Verified in disposable PostgreSQL' }),
      });
      if (reviewed.status !== 200) console.log('review response', reviewed.status, await reviewed.clone().text());
      assertEquals(reviewed.status, 200);
      assertEquals((await reviewed.json()).registration.status, 'approved');
      const activated = await sql('select role, account_status, google_sub from public.profiles where id = $1', [googleUser]);
      assertEquals(activated.rows[0], {
        role: 'provider',
        account_status: 'active',
        google_sub: 'google-sub-trusted-123',
      });
      const afterApproval = await post('google-provider-token', base);
      assertEquals(afterApproval.status, 409);
      assertEquals((await afterApproval.json()).error, 'PROVIDER_ALREADY_ACTIVE');
    } finally {
      await pool.end();
    }
  },
});
