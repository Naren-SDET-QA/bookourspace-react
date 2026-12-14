/**
 * Local disposable-PostgreSQL integration for the gateway runtime adapter.
 * Run via `node scripts/no-gcp-edge-integration.mjs` (starts a loopback cluster).
 * Skips cleanly when BOS_EDGE_TEST_DATABASE_URL is unset.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway } from './handler.ts';
import { createRuntimeDeps, parseDbUrl } from './runtime.ts';

const dbUrl = Deno.env.get('BOS_EDGE_TEST_DATABASE_URL') || '';
const userId = Deno.env.get('BOS_EDGE_TEST_USER_ID') || '';
const skip = !dbUrl || !userId;

Deno.test({
  name: 'runtime adapter: real authenticated claims/RLS, anon availability query and service-role rate limit',
  ignore: skip,
  async fn() {
    const pool = new Pool(parseDbUrl(dbUrl), 4);
    const hmacSecret = 'integration-rate-limit-secret-0123456789abcdef';
    const integrationBearer = 'edge-integration-token';
    const proxySecret = 'integration-edge-proxy-secret-0123456789';
    const authUser = { id: userId, email: 'edge@example.test', phone: '', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Edge User' } };
    const env = {
      SUPABASE_URL: 'https://project.supabase.co',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_PROJECT_ID: 'projectref123',
      BOS_EDGE_DATABASE_URL: dbUrl,
      BOS_SERVER_HMAC_SECRET: hmacSecret,
      BOS_EDGE_PROXY_SECRET: proxySecret,
      BOS_EDGE_RUNTIME_ENV: 'production',
    };
    const deps = createRuntimeDeps(env, {
      pool,
      fetch: (async (input: RequestInfo | URL) => {
        if (String(input).endsWith('/auth/v1/user')) {
          return new Response(JSON.stringify(authUser), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        return new Response('{}', { status: 404 });
      }) as typeof fetch,
    });
    const gateway = createGateway(deps);
    try {
      const me = await gateway(new Request('https://edge.test/api/auth/me', { headers: { Authorization: `Bearer ${integrationBearer}`, 'x-bos-edge-proxy-secret': proxySecret } }));
      assertEquals(me.status, 200);
      const body = await me.json();
      assertEquals(body.user.id, userId);
      assertEquals(body.claims.supabaseUserId, userId);
      assertEquals(body.user.role, 'customer');
      assertEquals(body.claims.authProvider, 'google');
      assertEquals(me.headers.get('cache-control'), 'no-store');

      // Direct Edge invocation without the Pages proxy secret is refused even for the same token.
      const direct = await gateway(new Request('https://edge.test/api/auth/me', { headers: { Authorization: `Bearer ${integrationBearer}` } }));
      assertEquals(direct.status, 403);

      // Health is public and not rate-limited/proxy-secret-gated.
      const live = await gateway(new Request('https://edge.test/api/health/live'));
      assertEquals(live.status, 200);

      // Real anon RLS role + stay availability query (no listings → empty safe result).
      const availability = await gateway(new Request('https://edge.test/api/stays/nonexistent/availability?checkIn=2026-12-20&checkOut=2026-12-21', { headers: { 'x-bos-edge-proxy-secret': proxySecret } }));
      assertEquals(availability.status, 200);
      const avail = await availability.json();
      assertEquals(avail.roomTypes, []);
      assertEquals(avail.listingId, 'nonexistent');

      // A second authenticated call exercises the real service-role rate-limit RPC.
      const me2 = await gateway(new Request('https://edge.test/api/auth/me', { headers: { Authorization: `Bearer ${integrationBearer}`, 'x-bos-edge-proxy-secret': proxySecret } }));
      assertEquals(me2.status, 200);
      assertEquals(me2.headers.get('ratelimit-limit'), '20');
      assertEquals(Number(me2.headers.get('ratelimit-remaining')) < 20, true);
    } finally {
      await pool.end();
    }
  },
});
