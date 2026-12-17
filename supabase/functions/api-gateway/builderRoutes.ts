import {
  type BulkRoute, type SqlClient, json, jsonBody, normalizeJson, findEmbeddedDataUrl,
} from './bulkShared.ts';
import {
  BUILDER_COMPONENTS, BUILDER_METRICS, builderMetric,
} from './builderRegistry.ts';
import {
  BuilderValidationError, normalizeEntitySchema, normalizePageDocument, normalizeRecordData,
} from './builderValidate.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PAGE_KEY = /^[a-z][a-z0-9_]{1,40}$/;

class BuilderHttpError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message || code);
  }
}

const SQL_ERROR_STATUS: Record<string, number> = {
  BUILDER_ADMIN_REQUIRED: 403, BUILDER_SUPER_ADMIN_REQUIRED: 403, BUILDER_VERSION_CONFLICT: 409,
  BUILDER_VERSION_IMMUTABLE: 409, BUILDER_DRAFT_NOT_FOUND: 404, BUILDER_TARGET_VERSION_NOT_FOUND: 404,
  BUILDER_RECORD_NOT_FOUND: 404, BUILDER_ENTITY_NOT_PUBLISHED: 409, BUILDER_RELATION_TARGET_UNPUBLISHED: 409,
  BUILDER_UNKNOWN_COMPONENT: 400, BUILDER_UNKNOWN_FIELD_TYPE: 400, BUILDER_INVALID_KEY: 400,
  BUILDER_KEY_MISMATCH: 400, BUILDER_INVALID_DOCUMENT: 400, BUILDER_INVALID_RECORD: 400,
  BUILDER_TOO_MANY_BLOCKS: 400, BUILDER_TOO_MANY_FIELDS: 400, BUILDER_ENTITY_FIELDS_REQUIRED: 400,
  BUILDER_NESTING_TOO_DEEP: 400, BUILDER_SCHEMA_UNSUPPORTED: 400, BUILDER_PUBLISH_TIMESTAMP_INVALID: 409,
  BUILDER_AUDIT_IMMUTABLE: 409,
};

function sendError(ctx: any, error: unknown): Response {
  if (error instanceof BuilderHttpError) {
    return json(ctx, error.status, { ok: false, error: error.code, message: error.message });
  }
  if (error instanceof BuilderValidationError) {
    return json(ctx, 400, { ok: false, error: error.code, message: error.message });
  }
  const raw = String((error as any)?.message || '');
  for (const [code, status] of Object.entries(SQL_ERROR_STATUS)) {
    if (raw.includes(code)) return json(ctx, status, { ok: false, error: code, message: code });
  }
  if (raw.includes('23505') || String((error as any)?.code) === '23505') {
    return json(ctx, 409, { ok: false, error: 'BUILDER_CONFLICT', message: 'conflicting write' });
  }
  if (String((error as any)?.code) === '42501') {
    return json(ctx, 403, { ok: false, error: 'BUILDER_ADMIN_REQUIRED', message: 'BUILDER_ADMIN_REQUIRED' });
  }
  return json(ctx, 500, { ok: false, error: 'BUILDER_INTERNAL_ERROR', message: 'Builder operation failed.' });
}

interface BuilderActor { id: string; role: 'admin' | 'super_admin'; displayName: string }

async function resolveActor(ctx: any, client: SqlClient): Promise<BuilderActor> {
  if (!ctx.auth || !UUID.test(String(ctx.auth.id || ''))) throw new BuilderHttpError(401, 'BUILDER_AUTH_REQUIRED');
  const { rows } = await client.query<any>(
    `select id, role, account_status, is_super_admin, full_name, email
       from public.profiles where id = auth.uid() limit 1`,
  );
  const profile = rows[0];
  if (!profile) throw new BuilderHttpError(403, 'BUILDER_ADMIN_REQUIRED');
  if (profile.account_status !== 'active') throw new BuilderHttpError(403, 'BUILDER_ACCOUNT_INACTIVE');
  const role: BuilderActor['role'] | '' = profile.is_super_admin === true
    ? 'super_admin' : profile.role === 'admin' ? 'admin' : '';
  if (!role) throw new BuilderHttpError(403, 'BUILDER_ADMIN_REQUIRED');
  return {
    id: String(profile.id),
    role,
    displayName: String(profile.full_name || profile.email || 'Administrator'),
  };
}

function privateHeaders(ctx: any): Record<string, string> {
  return { 'cache-control': 'no-store', vary: 'authorization, x-bos-session-token' };
}

function mapPageRow(row: any) {
  return {
    pageKey: String(row.page_key),
    versionId: String(row.id),
    versionNumber: Number(row.version_number),
    status: row.status,
    document: normalizeJson(row.document) ?? row.document,
    summary: String(row.summary || ''),
    createdAt: new Date(row.created_at).toISOString(),
    publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
    publishedBy: row.published_by ?? null,
  };
}

function parseExpectedVersion(body: any): number | null {
  if (body?.expectedVersion === null || body?.expectedVersion === undefined) return null;
  const expected = Number(body.expectedVersion);
  if (!Number.isSafeInteger(expected) || expected < 0) throw new BuilderHttpError(400, 'BUILDER_INVALID_VERSION');
  return expected;
}

function rpcResult(row: any): any {
  if (!row) return null;
  const value = normalizeJson(row.result) ?? row.result;
  return value;
}

async function runActor(ctx: any, run: (client: SqlClient, actor: BuilderActor) => Promise<Response>, options: { serverRpc?: boolean } = {}): Promise<Response> {
  try {
    // Builder SECURITY DEFINER mutations intentionally revoke EXECUTE from browser
    // roles. The Edge gateway is the reviewed application-server boundary, so
    // invoke them with the narrowly scoped server role while retaining the
    // verified actor subject in the transaction claims and RPC argument.
    return await ctx.deps.withTransaction({ role: options.serverRpc ? 'service_role' : 'authenticated', sub: ctx.auth?.id }, async (client: SqlClient) => {
      const actor = await resolveActor(ctx, client);
      return run(client, actor);
    });
  } catch (error) {
    return sendError(ctx, error);
  }
}

async function pageDetail(client: SqlClient, pageKey: string) {
  if (!PAGE_KEY.test(pageKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
  const { rows } = await client.query<any>(
    `select * from public.platform_page_versions where page_key = $1
      order by version_number desc limit 2`,
    [pageKey],
  );
  const publishedRow = rows.find((row: any) => row.status === 'published') ?? null;
  const draftRow = rows.find((row: any) => row.status === 'draft') ?? null;
  return {
    published: publishedRow ? mapPageRow(publishedRow) : null,
    draft: draftRow ? mapPageRow(draftRow) : null,
  };
}

async function pageVersions(client: SqlClient, pageKey: string, limit = 30) {
  if (!PAGE_KEY.test(pageKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
  const { rows } = await client.query<any>(
    `select * from public.platform_page_versions where page_key = $1 order by version_number desc limit $2`,
    [pageKey, Math.min(Math.max(Number(limit) || 30, 1), 100)],
  );
  return rows.map(mapPageRow);
}

async function publishedPage(client: SqlClient, pageKey: string) {
  if (!PAGE_KEY.test(pageKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
  const { rows } = await client.query<any>(
    `select * from public.platform_page_versions
      where page_key = $1 and status = 'published' order by version_number desc limit 1`,
    [pageKey],
  );
  return rows[0] ? mapPageRow(rows[0]) : null;
}

async function publishedEntity(client: SqlClient, entityKey: string) {
  if (!PAGE_KEY.test(entityKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
  const { rows } = await client.query<any>(
    `select entity.key, version.schema, version.version_number
       from public.platform_entities entity
       join public.platform_entity_versions version on version.id = entity.current_version_id
      where entity.key = $1 and entity.status = 'published'`,
    [entityKey],
  );
  if (!rows[0]) return null;
  return { key: rows[0].key, schema: normalizeJson(rows[0].schema) ?? rows[0].schema, versionNumber: Number(rows[0].version_number) };
}

async function entityVersions(client: SqlClient, entityKey: string) {
  if (!PAGE_KEY.test(entityKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
  const { rows } = await client.query<any>(
    `select id, version_number, status, schema, summary, created_at, published_at
       from public.platform_entity_versions where entity_key = $1
      order by version_number desc limit 30`,
    [entityKey],
  );
  return rows.map((row: any) => ({
    versionId: row.id, versionNumber: Number(row.version_number), status: row.status,
    schema: normalizeJson(row.schema) ?? row.schema, summary: row.summary,
    createdAt: row.created_at, publishedAt: row.published_at,
  }));
}

async function entityDraft(client: SqlClient, entityKey: string) {
  if (!PAGE_KEY.test(entityKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
  const { rows } = await client.query<any>(
    `select id, version_number, schema, summary, created_at
       from public.platform_entity_versions
      where entity_key = $1 and status = 'draft' order by version_number desc limit 1`,
    [entityKey],
  );
  return rows[0] ?? null;
}

function registry(ctx: any): Promise<Response> {
  return Promise.resolve(json(ctx, 200, {
    ok: true,
    registry: { schemaVersion: 1, components: BUILDER_COMPONENTS, metrics: BUILDER_METRICS },
  }, { 'cache-control': 'public, max-age=300' }));
}

function listPages(ctx: any): Promise<Response> {
  return runActor(ctx, async (client) => {
    const { rows } = await client.query<any>(
      `select page_key, count(*)::int as version_count
         from public.platform_page_versions group by page_key order by page_key`,
    );
    const pages = [];
    for (const row of rows) {
      const detail = await pageDetail(client, String(row.page_key));
      pages.push({ pageKey: String(row.page_key), published: detail.published, draft: detail.draft, versionCount: Number(row.version_count) });
    }
    return json(ctx, 200, { ok: true, pages }, privateHeaders(ctx));
  });
}

function pageGet(ctx: any, params: Record<string, string>): Promise<Response> {
  const mode = String(ctx.url.searchParams.get('mode') || 'published');
  const pageKey = String(params.key || '');
  if (mode !== 'draft' && mode !== 'admin') {
    return ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth?.id }, async (client: SqlClient) => {
      const page = await publishedPage(client, pageKey);
      if (!page) return json(ctx, 404, { ok: false, error: 'BUILDER_PAGE_NOT_FOUND' });
      return json(ctx, 200, { ok: true, page }, {
        'cache-control': 'public, max-age=30, stale-while-revalidate=300',
        etag: `W/"builder-${page.versionNumber}"`,
      });
    }).catch((error: unknown) => sendError(ctx, error));
  }
  return runActor(ctx, async (client, actor) => {
    const detail = await pageDetail(client, pageKey);
    const versions = await pageVersions(client, pageKey);
    return json(ctx, 200, { ok: true, actor, ...detail, versions }, privateHeaders(ctx));
  });
}

function pageVersionsGet(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client) => {
    const versions = await pageVersions(client, String(params.key || ''));
    return json(ctx, 200, { ok: true, versions }, privateHeaders(ctx));
  });
}

function pageDraft(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const expected = parseExpectedVersion(body);
    const summary = typeof body.summary === 'string' ? body.summary : 'Saved draft';
    const pageKey = String(params.key || '');
    const inline = findEmbeddedDataUrl(body.document, 'page');
    if (inline) throw new BuilderHttpError(400, 'MEDIA_OBJECT_REFERENCE_REQUIRED', `Inline media is not stored in PostgreSQL (${inline}).`);
    const normalized = normalizePageDocument(body.document, pageKey);
    const { rows } = await client.query<any>(
      `select public.builder_save_page_draft($1,$2,$3::jsonb,$4,$5) as result`,
      [actor.id, pageKey, JSON.stringify(normalized), summary, expected],
    );
    const page = mapPageRow(rpcResult(rows[0]));
    return json(ctx, 200, { ok: true, page }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function pagePublish(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    if (actor.role !== 'super_admin') throw new BuilderHttpError(403, 'BUILDER_SUPER_ADMIN_REQUIRED');
    const body = jsonBody<any>(ctx.raw?.text || '');
    const versionId = String(body.versionId || '');
    if (!UUID.test(versionId)) throw new BuilderHttpError(400, 'BUILDER_INVALID_VERSION');
    const { rows } = await client.query<any>(
      `select public.builder_publish_page($1,$2,$3) as result`,
      [actor.id, String(params.key || ''), versionId],
    );
    return json(ctx, 200, { ok: true, page: mapPageRow(rpcResult(rows[0])) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function pageRollback(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    if (actor.role !== 'super_admin') throw new BuilderHttpError(403, 'BUILDER_SUPER_ADMIN_REQUIRED');
    const body = jsonBody<any>(ctx.raw?.text || '');
    const target = String(body.targetVersionId || '');
    if (!UUID.test(target)) throw new BuilderHttpError(400, 'BUILDER_INVALID_VERSION');
    const { rows } = await client.query<any>(
      `select public.builder_rollback_page($1,$2,$3) as result`,
      [actor.id, String(params.key || ''), target],
    );
    return json(ctx, 200, { ok: true, page: mapPageRow(rpcResult(rows[0])) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function entitiesList(ctx: any): Promise<Response> {
  return runActor(ctx, async (client) => {
    const { rows } = await client.query<any>(
      `select entity.key, entity.label, entity.module, entity.status, entity.updated_at,
              version.id as current_version_id, version.version_number,
              (select count(*)::int from public.platform_entity_records record
                where record.entity_key = entity.key and record.status = 'active') as record_count,
              (select count(*)::int from public.platform_entity_versions draft
                where draft.entity_key = entity.key and draft.status = 'draft') as draft_count
         from public.platform_entities entity
         left join public.platform_entity_versions version on version.id = entity.current_version_id
        order by entity.key`,
    );
    const entities = rows.map((row: any) => ({
      key: row.key, label: row.label, module: row.module, status: row.status,
      updatedAt: row.updated_at, currentVersionId: row.current_version_id,
      versionNumber: row.version_number, recordCount: Number(row.record_count),
      hasDraft: Number(row.draft_count) > 0,
    }));
    return json(ctx, 200, { ok: true, entities }, privateHeaders(ctx));
  });
}

function entityGet(ctx: any, params: Record<string, string>): Promise<Response> {
  const entityKey = String(params.key || '');
  const mode = String(ctx.url.searchParams.get('mode') || 'published');
  if (mode !== 'draft' && mode !== 'admin') {
    return ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth?.id }, async (client: SqlClient) => {
      const entity = await publishedEntity(client, entityKey);
      if (!entity) return json(ctx, 404, { ok: false, error: 'BUILDER_ENTITY_NOT_FOUND' });
      return json(ctx, 200, {
        ok: true,
        entity,
        recordsAllowed: ['public', 'authenticated'].includes(String((entity.schema as any)?.permissions?.read || 'authenticated')),
      }, {
        'cache-control': 'public, max-age=30, stale-while-revalidate=300',
        etag: `W/"builder-${entity.versionNumber}"`,
      });
    }).catch((error: unknown) => sendError(ctx, error));
  }
  return runActor(ctx, async (client) => {
    const draft = await entityDraft(client, entityKey);
    const published = await publishedEntity(client, entityKey);
    const versions = await entityVersions(client, entityKey);
    return json(ctx, 200, {
      ok: true,
      published,
      draft: draft ? {
        versionId: draft.id, versionNumber: Number(draft.version_number),
        schema: normalizeJson(draft.schema) ?? draft.schema, summary: draft.summary, createdAt: draft.created_at,
      } : null,
      versions,
    }, privateHeaders(ctx));
  });
}

function entityDraftSave(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    const body = jsonBody<any>(ctx.raw?.text || '');
    const expected = parseExpectedVersion(body);
    const entityKey = String(params.key || '');
    const inline = findEmbeddedDataUrl(body.schema, 'schema');
    if (inline) throw new BuilderHttpError(400, 'MEDIA_OBJECT_REFERENCE_REQUIRED', `Inline media is not stored in PostgreSQL (${inline}).`);
    const normalized = normalizeEntitySchema(body.schema, entityKey);
    const { rows } = await client.query<any>(
      `select public.builder_save_entity_draft($1,$2,$3::jsonb,$4,$5) as result`,
      [actor.id, entityKey, JSON.stringify(normalized), typeof body.summary === 'string' ? body.summary : 'Saved module draft', expected],
    );
    return json(ctx, 200, { ok: true, version: rpcResult(rows[0]) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function entityPublish(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    if (actor.role !== 'super_admin') throw new BuilderHttpError(403, 'BUILDER_SUPER_ADMIN_REQUIRED');
    const body = jsonBody<any>(ctx.raw?.text || '');
    const versionId = String(body.versionId || '');
    if (!UUID.test(versionId)) throw new BuilderHttpError(400, 'BUILDER_INVALID_VERSION');
    const { rows } = await client.query<any>(
      `select public.builder_publish_entity($1,$2,$3) as result`,
      [actor.id, String(params.key || ''), versionId],
    );
    return json(ctx, 200, { ok: true, version: rpcResult(rows[0]) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function entityRollback(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    if (actor.role !== 'super_admin') throw new BuilderHttpError(403, 'BUILDER_SUPER_ADMIN_REQUIRED');
    const entityKey = String(params.key || '');
    if (!PAGE_KEY.test(entityKey)) throw new BuilderHttpError(400, 'BUILDER_INVALID_KEY');
    const body = jsonBody<any>(ctx.raw?.text || '');
    const target = String(body.targetVersionId || '');
    if (!UUID.test(target)) throw new BuilderHttpError(400, 'BUILDER_INVALID_VERSION');
    const { rows } = await client.query<any>(
      `select public.builder_rollback_entity($1,$2,$3) as result`,
      [actor.id, entityKey, target],
    );
    return json(ctx, 200, { ok: true, version: rpcResult(rows[0]) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function recordsList(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    const entityKey = String(params.key || '');
    const entity = await publishedEntity(client, entityKey);
    if (!entity) throw new BuilderHttpError(409, 'BUILDER_ENTITY_NOT_PUBLISHED');
    const schema = normalizeEntitySchema(entity.schema, entityKey);
    if (schema.permissions.read === 'public' && actor.role !== 'super_admin' && actor.role !== 'admin') {
      throw new BuilderHttpError(403, 'BUILDER_ADMIN_REQUIRED');
    }
    const limit = Math.min(Math.max(Number(ctx.url.searchParams.get('limit') || 50) || 50, 1), 200);
    const { rows } = await client.query<any>(
      `select id, data, status, revision, created_at, updated_at
         from public.platform_entity_records
        where entity_key = $1 and status = 'active'
        order by created_at desc limit $2`,
      [entityKey, limit],
    );
    const records = rows.map((row: any) => ({
      id: row.id, data: normalizeJson(row.data) ?? row.data, status: row.status,
      revision: Number(row.revision), createdAt: row.created_at, updatedAt: row.updated_at,
    }));
    return json(ctx, 200, { ok: true, records }, privateHeaders(ctx));
  });
}

function recordUpsert(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    const entityKey = String(params.key || '');
    const body = jsonBody<any>(ctx.raw?.text || '');
    const inline = findEmbeddedDataUrl(body.data, 'record');
    if (inline) throw new BuilderHttpError(400, 'MEDIA_OBJECT_REFERENCE_REQUIRED', `Inline media is not stored in PostgreSQL (${inline}).`);
    const published = await publishedEntity(client, entityKey);
    if (!published) throw new BuilderHttpError(409, 'BUILDER_ENTITY_NOT_PUBLISHED');
    const schema = normalizeEntitySchema(published.schema, entityKey);
    const normalized = normalizeRecordData(schema, body.data);
    const recordId = body.recordId ? String(body.recordId) : null;
    if (recordId && !UUID.test(recordId)) throw new BuilderHttpError(400, 'BUILDER_INVALID_RECORD');
    const { rows } = await client.query<any>(
      `select public.builder_upsert_record($1,$2,$3,$4::jsonb) as result`,
      [actor.id, entityKey, recordId, JSON.stringify(normalized)],
    );
    return json(ctx, 200, { ok: true, record: rpcResult(rows[0]) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

function recordArchive(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    const recordId = String(params.id || '');
    if (!UUID.test(recordId)) throw new BuilderHttpError(400, 'BUILDER_INVALID_RECORD');
    const { rows } = await client.query<any>(
      `select public.builder_archive_record($1,$2,$3) as result`,
      [actor.id, String(params.key || ''), recordId],
    );
    return json(ctx, 200, { ok: true, record: rpcResult(rows[0]) }, privateHeaders(ctx));
  }, { serverRpc: true });
}

const REPORT_QUERIES: Record<string, string> = {
  listings_by_module: `select coalesce(category_id, 'uncategorised') as module, count(*)::int as listings
                         from public.listings where status = 'published'
                        group by 1 order by listings desc limit 50`,
  providers: `select coalesce(role, 'unknown') as role, coalesce(account_status, 'unknown') as status,
                     count(*)::int as accounts
                from public.profiles group by 1,2 order by accounts desc limit 50`,
  service_bookings: `select coalesce(status, 'unknown') as status, count(*)::int as bookings,
                            coalesce(sum(amount), 0)::numeric(14,2) as gross_amount
                       from public.service_bookings group by 1 order by bookings desc limit 50`,
  refunds: `select coalesce(payment_status, 'unknown') as payment_status, count(*)::int as bookings,
                   coalesce(sum(amount), 0)::numeric(14,2) as amount
              from public.service_bookings
             where payment_status in ('refunded','partially_refunded','refund_pending')
             group by 1 limit 50`,
  reviews: `select rating, count(*)::int as reviews from public.service_reviews
             where is_published = true group by 1 order by rating desc`,
  user_growth: `select to_char(date_trunc('month', created_at), 'YYYY-MM') as month,
                       coalesce(role, 'unknown') as role, count(*)::int as profiles
                  from public.profiles group by 1,2 order by month desc, role limit 120`,
  module_performance: `select coalesce(listing.category_id, 'uncategorised') as module,
                              count(distinct listing.id)::int as listings,
                              count(distinct listing.owner_id)::int as owners
                         from public.listings listing
                        where listing.status = 'published'
                        group by 1 order by listings desc limit 50`,
};

function reportGet(ctx: any, params: Record<string, string>): Promise<Response> {
  return runActor(ctx, async (client, actor) => {
    const metric = builderMetric(String(params.metric || ''));
    if (!metric) throw new BuilderHttpError(400, 'BUILDER_UNKNOWN_METRIC');
    const sql = REPORT_QUERIES[metric.id];
    if (!sql) throw new BuilderHttpError(400, 'BUILDER_UNKNOWN_METRIC');
    let rows;
    try {
      ({ rows } = await client.query(sql));
    } catch (error) {
      if (String((error as any)?.message || '').includes('does not exist')) {
        throw new BuilderHttpError(503, 'BUILDER_METRIC_UNAVAILABLE');
      }
      throw error;
    }
    return json(ctx, 200, {
      ok: true, actor,
      report: { metric: metric.id, generatedAt: new Date().toISOString(), rows },
    }, privateHeaders(ctx));
  });
}

function auditGet(ctx: any): Promise<Response> {
  return runActor(ctx, async (client) => {
    const requested = Number(ctx.url.searchParams.get('limit') || 100);
    const limit = Math.min(Math.max(Number.isFinite(requested) ? requested : 100, 1), 200);
    const { rows } = await client.query<any>(
      `select id, actor_id, actor_role, action, target_kind, target_key, version_number,
              summary, detail, created_at
         from public.platform_builder_audit order by id desc limit $1`,
      [limit],
    );
    return json(ctx, 200, { ok: true, entries: rows }, privateHeaders(ctx));
  });
}

export const builderRoutes: BulkRoute[] = [
  { method: 'GET', pattern: /^\/api\/builder\/registry\/?$/i, handler: registry, names: [] },
  { method: 'GET', pattern: /^\/api\/builder\/pages\/?$/i, handler: listPages, names: [] },
  { method: 'GET', pattern: /^\/api\/builder\/pages\/([^/]+)\/?$/i, handler: pageGet, names: ['key'] },
  { method: 'GET', pattern: /^\/api\/builder\/pages\/([^/]+)\/versions\/?$/i, handler: pageVersionsGet, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/pages\/([^/]+)\/draft\/?$/i, handler: pageDraft, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/pages\/([^/]+)\/publish\/?$/i, handler: pagePublish, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/pages\/([^/]+)\/rollback\/?$/i, handler: pageRollback, names: ['key'] },
  { method: 'GET', pattern: /^\/api\/builder\/entities\/?$/i, handler: entitiesList, names: [] },
  { method: 'GET', pattern: /^\/api\/builder\/entities\/([^/]+)\/?$/i, handler: entityGet, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/entities\/([^/]+)\/draft\/?$/i, handler: entityDraftSave, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/entities\/([^/]+)\/publish\/?$/i, handler: entityPublish, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/entities\/([^/]+)\/rollback\/?$/i, handler: entityRollback, names: ['key'] },
  { method: 'GET', pattern: /^\/api\/builder\/entities\/([^/]+)\/records\/?$/i, handler: recordsList, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/entities\/([^/]+)\/records\/?$/i, handler: recordUpsert, names: ['key'] },
  { method: 'POST', pattern: /^\/api\/builder\/entities\/([^/]+)\/records\/([^/]+)\/archive\/?$/i, handler: recordArchive, names: ['key', 'id'] },
  { method: 'GET', pattern: /^\/api\/builder\/reports\/([^/]+)\/?$/i, handler: reportGet, names: ['metric'] },
  { method: 'GET', pattern: /^\/api\/builder\/audit\/?$/i, handler: auditGet, names: [] },
];
