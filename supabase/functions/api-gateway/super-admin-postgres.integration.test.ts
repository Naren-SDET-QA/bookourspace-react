import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway } from './handler.ts';
import { createRuntimeDeps, parseDbUrl } from './runtime.ts';

const dbUrl = Deno.env.get('BOS_EDGE_TEST_DATABASE_URL') || '';
const skip = !dbUrl;
const superAdmin = 'f1111111-1111-4111-8111-111111111111';
const plainAdmin = 'f2222222-2222-4222-8222-222222222222';
const plainUser = 'f3333333-3333-4333-8333-333333333333';
const refundId = 'f4444444-4444-4444-8444-444444444444';

function authFetch() {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).endsWith('/auth/v1/user')) return new Response('{}', { status: 404 });
    const rawHeaders = init?.headers;
    const token = String(rawHeaders instanceof Headers
      ? rawHeaders.get('authorization')
      : ((rawHeaders as Record<string, string> | undefined)?.authorization || (rawHeaders as Record<string, string> | undefined)?.Authorization || ''));
    const id = token.includes('plain-admin') ? plainAdmin : token.includes('plain-user') ? plainUser : superAdmin;
    const email = `${id}@example.test`;
    return new Response(JSON.stringify({
      id, aud: 'authenticated', role: 'authenticated', email,
      app_metadata: { provider: 'google', providers: ['google'], provider_id: `trusted-${id}` },
      user_metadata: { full_name: 'Fixture User' },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
}

Deno.test({
  name: 'Super-admin listing reason persists and manual money attempts fail closed with audit rows in PostgreSQL',
  ignore: skip,
  async fn() {
    const pool = new Pool(parseDbUrl(dbUrl), 4);
    const env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon',
      BOS_EDGE_DATABASE_URL: dbUrl, BOS_EDGE_PROXY_SECRET: 'super-admin-pg-proxy-secret-012345',
      BOS_SERVER_HMAC_SECRET: 'super-admin-pg-rate-limit-secret-0123456789',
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
      const post = (path: string, token: string, body: Record<string, unknown>) => request(path, token, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payment = await post('/api/super-admin/payments/action', 'super-admin-token', {
        action: 'approve', reason: 'Manual settlement review', paymentId: 'pay-manual-1',
      });
      assertEquals(payment.status, 503, await payment.clone().text());
      assertEquals((await payment.json()).error, 'MANUAL_SETTLEMENT_REQUIRES_PROVIDER_EVIDENCE');
      const paymentAudit = await sql(
        'select action, outcome, target_id, reason, detail from public.super_admin_audit_events where action = $1',
        ['payment.action.attempted'],
      );
      assertEquals(paymentAudit.rows.length, 1);
      assertEquals(paymentAudit.rows[0].outcome, 'rejected');
      assertEquals(paymentAudit.rows[0].target_id, 'pay-manual-1');
      assertEquals(paymentAudit.rows[0].reason, 'Manual settlement review');

      const deniedPayment = await post('/api/super-admin/payments/action', 'plain-admin-token', {
        action: 'approve', reason: 'Plain admin money attempt',
      });
      assertEquals(deniedPayment.status, 503);
      const lockedPaymentAudit = await sql(
        'select count(*)::int as count from public.super_admin_audit_events where actor_user_id = $1',
        [plainAdmin],
      );
      assertEquals(lockedPaymentAudit.rows[0].count, 0);

      const refund = await post(`/api/refunds/${refundId}/reconcile-manual`, 'super-admin-token', {
        reason: 'Refund reconciliation check',
      });
      assertEquals(refund.status, 503);
      assertEquals((await refund.json()).error, 'REFUND_PROVIDER_NOT_CONFIGURED');
      const refundAudit = await sql(
        `select action, outcome, target_id, reason from public.super_admin_audit_events
          where action = $1 order by created_at desc limit 1`,
        ['refund.reconcile_manual.attempted'],
      );
      assertEquals(refundAudit.rows[0], {
        action: 'refund.reconcile_manual.attempted',
        outcome: 'rejected',
        target_id: refundId,
        reason: 'Refund reconciliation check',
      });

      const badReason = await post('/api/super-admin/payments/action', 'super-admin-token', {
        action: 'approve', reason: 'x',
      });
      assertEquals(badReason.status, 400);
      assertEquals((await badReason.json()).error, 'AUDIT_REASON_REQUIRED');
      const auditCount = await sql('select count(*)::int as count from public.super_admin_audit_events where actor_user_id = $1', [superAdmin]);
      assertEquals(auditCount.rows[0].count, 2);

      const archived = await post('/api/super-admin/listings/action', 'super-admin-token', {
        listingId: 'p01905-listing', action: 'archive', reason: 'Policy breach review',
      });
      if (archived.status !== 200) console.log('listing action response', archived.status, await archived.clone().text());
      assertEquals(archived.status, 200);
      assertEquals((await archived.json()).listing.status, 'archived');
      const listing = await sql('select status from public.listings where id = $1', ['p01905-listing']);
      assertEquals(listing.rows[0].status, 'archived');
      const listingAudits = await sql(
        `select summary, before_state, after_state from public.live_edit_audit_events
          where listing_id = $1 order by occurred_at desc`,
        ['p01905-listing'],
      );
      const audit = listingAudits.rows.find((row: any) => JSON.stringify(row.before_state).includes('Policy breach review'));
      assertEquals(Boolean(audit), true);
      assertEquals(JSON.stringify(audit?.after_state).includes('Policy breach review'), true);

      const triggerRejected = await sql(
        `select count(*)::int as count from public.super_admin_audit_events where actor_user_id = $1`,
        [superAdmin],
      );
      assertEquals(triggerRejected.rows[0].count, 2);
    } finally {
      await pool.end();
    }
  },
});
