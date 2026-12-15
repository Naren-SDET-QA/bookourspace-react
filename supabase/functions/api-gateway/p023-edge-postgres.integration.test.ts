import { assert, assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway } from './handler.ts';
import { createRuntimeDeps, parseDbUrl } from './runtime.ts';

const dbUrl = Deno.env.get('BOS_EDGE_TEST_DATABASE_URL') || '';
const skip = !dbUrl;
const providerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const providerB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const admin = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

function authFetch() {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/auth/v1/user')) {
      const rawHeaders = init?.headers;
      const token = String(rawHeaders instanceof Headers ? rawHeaders.get('authorization') : ((rawHeaders as Record<string, string> | undefined)?.authorization || (rawHeaders as Record<string, string> | undefined)?.Authorization || ''));
      const id = token.includes('provider-a') ? providerA : token.includes('admin') ? admin : providerB;
      return new Response(JSON.stringify({
        id, email: `${id}@example.test`, app_metadata: { provider: 'google', provider_id: `trusted-${id}` },
        user_metadata: { full_name: 'Fixture User', provider_id: 'mutable-attacker-value' },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
}

Deno.test({
  name: 'P0.24 real Edge/PostgreSQL Provider isolation and Builder server RPC boundary',
  ignore: skip,
  async fn() {
    const pool = new Pool(parseDbUrl(dbUrl), 4);
    const env = {
      SUPABASE_URL: 'https://project.supabase.co', SUPABASE_ANON_KEY: 'anon',
      BOS_EDGE_DATABASE_URL: dbUrl, BOS_EDGE_PROXY_SECRET: 'p023-edge-proxy-secret-012345',
      BOS_SERVER_HMAC_SECRET: 'p023-rate-limit-secret-0123456789',
      BOS_EDGE_RUNTIME_ENV: 'production',
    };
    const deps = createRuntimeDeps(env, { pool, fetch: authFetch() });
    const gateway = createGateway(deps);
    const sql = async (query: string, params: unknown[] = []) => deps.withTransaction({ role: 'service_role' }, (client) => client.query(query, params));
    try {
      const request = (path: string, token: string, init: RequestInit = {}) => gateway(new Request(`https://edge.test${path}`, {
        ...init, headers: { authorization: `Bearer ${token}`, 'x-bos-edge-proxy-secret': env.BOS_EDGE_PROXY_SECRET!, ...(init.headers || {}) },
      }));
      const owner = await request('/api/provider/listings?limit=100', 'provider-a-token');
      if (owner.status !== 200) console.log('provider owner response', owner.status, await owner.clone().text());
      assertEquals(owner.status, 200);
      const ownerBody = await owner.json();
      assertEquals(ownerBody.listings.map((row: any) => row.id), ['p023-a']);
      assertEquals(ownerBody.listings[0].providerPhone, undefined);
      assertEquals(ownerBody.listings[0].ownerUserId, undefined);
      assertEquals(ownerBody.listings[0].payload.email, undefined);
      assertEquals(ownerBody.listings[0].payload.images, ['storage://bos-public-media/ok/a.jpg']);

      const other = await request('/api/provider/listings', 'provider-b-token');
      assertEquals(other.status, 200);
      assertEquals((await other.json()).listings.map((row: any) => row.id), ['p023-b']);

      const adminRead = await request('/api/admin/provider/listings?limit=1', 'admin-token');
      if (adminRead.status !== 200) console.log('admin response', adminRead.status, await adminRead.clone().text());
      assertEquals(adminRead.status, 200);
      const adminBody = await adminRead.json();
      assertEquals(adminBody.listings.length, 1);
      assertEquals(adminBody.listings[0].id, 'p023-a');
      assertEquals(adminBody.listings[0].providerPhone, undefined);

      const draft = await request('/api/builder/pages/pg_hostels/draft', 'admin-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ document: { pageKey: 'pg_hostels', schemaVersion: 1, title: 'P0.24 fixture', blocks: [] }, summary: 'P0.24 fixture' }),
      });
      if (draft.status !== 200) console.log('builder response', draft.status, await draft.clone().text());
      assertEquals(draft.status, 200);
      const draftBody = await draft.json();
      assertMatch(JSON.stringify(draftBody), /pg_hostels/);
      const rejectedBuilder = await request('/api/builder/pages/pg_hostels/draft', 'provider-b-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ document: { pageKey: 'pg_hostels', schemaVersion: 1, title: 'Denied', blocks: [] } }),
      });
      assertEquals(rejectedBuilder.status, 403);
      const published = await request('/api/builder/pages/pg_hostels/publish', 'admin-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ versionId: draftBody.page.versionId }),
      });
      assertEquals(published.status, 200);
      const publishedBody = await published.json();
      const rolledBack = await request('/api/builder/pages/pg_hostels/rollback', 'admin-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ targetVersionId: publishedBody.page.versionId }),
      });
      assertEquals(rolledBack.status, 200);

      const entitySchema = {
        key: 'p023_entity', label: 'P0.26 Entity', module: 'platform', fields: [
          { key: 'name', label: 'Name', type: 'text', required: true },
        ], relations: [], listView: { columns: ['name'], searchFields: ['name'] },
        permissions: { read: 'authenticated' },
      };
      const entityDraft = await request('/api/builder/entities/p023_entity/draft', 'admin-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ schema: entitySchema, summary: 'P0.26 entity' }),
      });
      assertEquals(entityDraft.status, 200);
      const entityDraftBody = await entityDraft.json();
      const entityPublish = await request('/api/builder/entities/p023_entity/publish', 'admin-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ versionId: entityDraftBody.version.id }),
      });
      if (entityPublish.status !== 200) console.log('entity publish', entityPublish.status, await entityPublish.clone().text());
      assertEquals(entityPublish.status, 200);
      const upsert = await request('/api/builder/entities/p023_entity/records', 'admin-token', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ data: { name: 'record-a' } }),
      });
      if (upsert.status !== 200) console.log('entity upsert', upsert.status, await upsert.clone().text());
      assertEquals(upsert.status, 200);
      const recordId = (await upsert.json()).record.id;
      const archive = await request(`/api/builder/entities/p023_entity/records/${recordId}/archive`, 'admin-token', { method: 'POST' });
      assertEquals(archive.status, 200);
      const deniedUpsert = await request('/api/builder/entities/p023_entity/records', 'provider-b-token', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: { name: 'denied' } }),
      });
      assertEquals(deniedUpsert.status, 403);

      const privileges = await sql(`select
        has_function_privilege('service_role','public.builder_save_page_draft(uuid,text,jsonb,text,bigint)','execute') as server_ok,
        has_function_privilege('authenticated','public.builder_save_page_draft(uuid,text,jsonb,text,bigint)','execute') as auth_ok,
        has_function_privilege('anon','public.builder_save_page_draft(uuid,text,jsonb,text,bigint)','execute') as anon_ok`);
      assertEquals(privileges.rows[0], { server_ok: true, auth_ok: false, anon_ok: false });
    } finally {
      await pool.end();
    }
  },
});
