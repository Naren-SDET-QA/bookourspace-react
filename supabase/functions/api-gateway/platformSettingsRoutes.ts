import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, normalizeJson, record,
  isoOrNull, findEmbeddedDataUrl, UUID, requireAdminProfile,
} from './bulkShared.ts';

const MODULE_KEY = /^[a-z][a-z0-9_]{1,40}$/;
const PLATFORMS = ['Web SPA', 'Android APK/Bundle (OTA)', 'iOS IPA (OTA)'];
const FLAG_MODULES = new Set(['services', 'hotels', 'pg', 'function_hall', 'classes', 'movies', 'ecommerce']);

interface BuilderActor { id: string; role: 'admin' | 'super_admin'; displayName: string }

async function psActor(client: SqlClient, actorId: string, superRequired = false): Promise<BuilderActor> {
  const { rows } = await client.query<any>(
    `select id, role, account_status, is_super_admin, full_name, email
       from public.profiles where id = $1 limit 1`,
    [actorId],
  );
  const profile = rows[0];
  if (!profile) throw new BulkHttpError(403, 'BUILDER_ADMIN_REQUIRED');
  if (profile.account_status !== 'active') throw new BulkHttpError(403, 'BUILDER_ACCOUNT_INACTIVE');
  const role = profile.is_super_admin === true ? 'super_admin' : profile.role === 'admin' ? 'admin' : '';
  if (!role) throw new BulkHttpError(403, 'BUILDER_ADMIN_REQUIRED');
  if (superRequired && role !== 'super_admin') throw new BulkHttpError(403, 'BUILDER_SUPER_ADMIN_REQUIRED');
  return { id: String(profile.id), role, displayName: String(profile.full_name || profile.email || 'Administrator') };
}

async function psRpc(client: SqlClient, sql: string, params: unknown[]): Promise<any> {
  const { rows } = await client.query<any>(sql, params);
  return normalizeJson<any>(rows[0]?.result) || {};
}

function psMapVersion(row: any): Record<string, any> {
  return {
    versionId: String(row.id), versionNumber: Number(row.version_number),
    publishedAt: isoOrNull(row.published_at), publishedBy: row.published_by ?? null,
    summary: String(row.summary ?? ''), platforms: PLATFORMS,
    configSnapshot: record(row.config),
  };
}

function psMapPublished(row: any): Record<string, any> | null {
  if (!row) return null;
  return {
    ...record(row.config),
    versionId: String(row.id), lastPublishedAt: isoOrNull(row.published_at),
    publishedBy: row.published_by ?? null,
  };
}

async function psLiveState(client: SqlClient) {
  const published = await client.query<any>(
    `select * from public.platform_live_page_config where state = 'published' order by version_number desc limit 1`,
  );
  const draft = await client.query<any>(`select * from public.platform_live_page_config where state = 'draft' limit 1`);
  const versions = await client.query<any>(
    `select * from public.platform_live_page_config order by version_number desc limit 50`,
  );
  const audit = await client.query<any>(
    `select id, actor_id, actor_role, action, summary, version_number, created_at
       from public.platform_builder_audit
      where target_key = 'live_page_config'
      order by id desc limit 50`,
  );
  return {
    published: psMapPublished(published.rows[0]),
    draft: draft.rows[0] ? record(draft.rows[0].config) : null,
    versions: versions.rows.map(psMapVersion),
    auditLogs: audit.rows.map((row: any) => ({
      id: String(row.id), timestamp: isoOrNull(row.created_at), actor: row.actor_id,
      role: row.actor_role, action: row.action, pageId: 'all_pages',
      details: row.summary, versionNumber: row.version_number === null ? null : Number(row.version_number),
    })),
  };
}

async function psModuleSettings(client: SqlClient) {
  const { rows } = await client.query<any>(
    `select registry.module_key, settings.payload, settings.revision,
            settings.updated_at, settings.updated_by,
            profile.full_name, profile.email
       from public.platform_admin_module_registry registry
       left join public.platform_admin_module_settings settings
              on settings.module_key = registry.module_key
       left join public.profiles profile on profile.id = settings.updated_by
      order by registry.sort_order`,
  );
  const modules: Record<string, { payload: Record<string, unknown>; updatedBy: string | null; updatedAt: string | null; revision: number }> = {};
  for (const row of rows) {
    if (!row.payload) continue;
    modules[String(row.module_key)] = {
      payload: record(row.payload),
      updatedBy: row.full_name || row.email || null,
      updatedAt: isoOrNull(row.updated_at),
      revision: Number(row.revision ?? 0),
    };
  }
  return { supportedModules: rows.map((row: any) => String(row.module_key)), modules };
}

// ---- policies (presentation-only, server-validated) ------------------------
const POLICY_METHODS = ['upi', 'card', 'netbanking', 'wallet'];
const POLICY_CYCLES = ['T+1', 'T+2', 'weekly'];
const POLICY_RANGES = ['7d', '30d', '90d'];
const POLICY_SECTIONS = ['pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies', 'bookings', 'provider_portal'];
const POLICY_METRICS = ['bookings', 'revenue', 'occupancy', 'listings', 'users', 'refunds'];
const DEFAULT_POLICIES = {
  payment: { methods: ['upi', 'card', 'netbanking'], depositDisplayPercent: 20, refundWindowDays: 7, manualReviewAbove: 0, settlementCycle: 'T+1' },
  inventory: { holdMinutes: 15, overbookingBuffer: 0, minNoticeHours: 2, autoRelease: true },
  roles: {
    customerSections: ['pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies'],
    providerSections: ['provider_portal'],
    adminSections: ['bookings', 'provider_portal'],
  },
  reports: { defaultRange: '30d', metrics: ['bookings', 'revenue', 'occupancy'], exportEnabled: true },
};

function policyFail(): never { throw new BulkHttpError(400, 'POLICY_INVALID'); }
function pObj(value: unknown): Record<string, any> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) policyFail();
  return value as Record<string, any>;
}
function pOnly(value: Record<string, any>, allowed: string[]): void {
  for (const key of Object.keys(value)) if (!allowed.includes(key)) policyFail();
}
function pNum(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) policyFail();
  return Math.round(value * 100) / 100;
}
function pBool(value: unknown): boolean {
  if (typeof value !== 'boolean') policyFail();
  return value;
}
function pOneOf(value: unknown, allowed: string[]): string {
  if (typeof value !== 'string' || !allowed.includes(value)) policyFail();
  return value;
}
function pSubset(value: unknown, allowed: string[], minimum = 1): string[] {
  if (!Array.isArray(value)) policyFail();
  const unique = [...new Set(value)];
  if (unique.length < minimum) policyFail();
  for (const entry of unique) {
    if (typeof entry !== 'string' || !allowed.includes(entry)) policyFail();
  }
  return unique as string[];
}

function normalizePoliciesLocal(input: unknown): typeof DEFAULT_POLICIES {
  const root = pObj(input);
  pOnly(root, ['payment', 'inventory', 'roles', 'reports']);
  const paymentIn = root.payment === undefined ? {} : pObj(root.payment);
  pOnly(paymentIn, ['methods', 'depositDisplayPercent', 'refundWindowDays', 'manualReviewAbove', 'settlementCycle']);
  const payment = {
    methods: paymentIn.methods === undefined ? [...DEFAULT_POLICIES.payment.methods] : pSubset(paymentIn.methods, POLICY_METHODS),
    depositDisplayPercent: paymentIn.depositDisplayPercent === undefined ? DEFAULT_POLICIES.payment.depositDisplayPercent : pNum(paymentIn.depositDisplayPercent, 0, 100),
    refundWindowDays: paymentIn.refundWindowDays === undefined ? DEFAULT_POLICIES.payment.refundWindowDays : pNum(paymentIn.refundWindowDays, 0, 60),
    manualReviewAbove: paymentIn.manualReviewAbove === undefined ? DEFAULT_POLICIES.payment.manualReviewAbove : pNum(paymentIn.manualReviewAbove, 0, 10_000_000),
    settlementCycle: paymentIn.settlementCycle === undefined ? DEFAULT_POLICIES.payment.settlementCycle : pOneOf(paymentIn.settlementCycle, POLICY_CYCLES),
  };
  const inventoryIn = root.inventory === undefined ? {} : pObj(root.inventory);
  pOnly(inventoryIn, ['holdMinutes', 'overbookingBuffer', 'minNoticeHours', 'autoRelease']);
  const inventory = {
    holdMinutes: inventoryIn.holdMinutes === undefined ? DEFAULT_POLICIES.inventory.holdMinutes : pNum(inventoryIn.holdMinutes, 1, 240),
    overbookingBuffer: inventoryIn.overbookingBuffer === undefined ? DEFAULT_POLICIES.inventory.overbookingBuffer : pNum(inventoryIn.overbookingBuffer, 0, 20),
    minNoticeHours: inventoryIn.minNoticeHours === undefined ? DEFAULT_POLICIES.inventory.minNoticeHours : pNum(inventoryIn.minNoticeHours, 0, 168),
    autoRelease: inventoryIn.autoRelease === undefined ? DEFAULT_POLICIES.inventory.autoRelease : pBool(inventoryIn.autoRelease),
  };
  const rolesIn = root.roles === undefined ? {} : pObj(root.roles);
  pOnly(rolesIn, ['customerSections', 'providerSections', 'adminSections']);
  const roles = {
    customerSections: rolesIn.customerSections === undefined ? [...DEFAULT_POLICIES.roles.customerSections] : pSubset(rolesIn.customerSections, POLICY_SECTIONS, 0),
    providerSections: rolesIn.providerSections === undefined ? [...DEFAULT_POLICIES.roles.providerSections] : pSubset(rolesIn.providerSections, POLICY_SECTIONS, 0),
    adminSections: rolesIn.adminSections === undefined ? [...DEFAULT_POLICIES.roles.adminSections] : pSubset(rolesIn.adminSections, POLICY_SECTIONS, 0),
  };
  const reportsIn = root.reports === undefined ? {} : pObj(root.reports);
  pOnly(reportsIn, ['defaultRange', 'metrics', 'exportEnabled']);
  const reports = {
    defaultRange: reportsIn.defaultRange === undefined ? DEFAULT_POLICIES.reports.defaultRange : pOneOf(reportsIn.defaultRange, POLICY_RANGES),
    metrics: reportsIn.metrics === undefined ? [...DEFAULT_POLICIES.reports.metrics] : pSubset(reportsIn.metrics, POLICY_METRICS),
    exportEnabled: reportsIn.exportEnabled === undefined ? DEFAULT_POLICIES.reports.exportEnabled : pBool(reportsIn.exportEnabled),
  };
  return { payment, inventory, roles, reports };
}

function visibilityPatch(value: unknown): Record<string, string[]> {
  const input = pObj(value);
  const allowed = ['popularCategoriesDisabledCities', 'disabledSubcategories'];
  if (Object.keys(input).length === 0 || Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new BulkHttpError(400, 'MARKETPLACE_VISIBILITY_INVALID');
  }
  const result: Record<string, string[]> = {};
  for (const key of allowed) {
    if (!(key in input)) continue;
    const values = input[key];
    const maxItems = key === 'disabledSubcategories' ? 300 : 100;
    if (!Array.isArray(values) || values.length > maxItems || values.some((item: unknown) => (
      typeof item !== 'string' || item.trim().length === 0 || item.trim().length > 100
    ))) throw new BulkHttpError(400, 'MARKETPLACE_VISIBILITY_INVALID');
    result[key] = [...new Set((values as string[]).map((item) => item.trim()))];
  }
  return result;
}

async function runPs<T>(ctx: any, run: (client: SqlClient) => Promise<T>): Promise<T> {
  if (!ctx.auth) throw new BulkHttpError(401, 'BUILDER_AUTH_REQUIRED');
  return ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
    await client.setRole('service_role', ctx.auth.id);
    return run(client);
  });
}

// ---- live page config -------------------------------------------------------
async function psLiveDraft(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const document = record(body.config);
  const summary = typeof body.summary === 'string' && body.summary.trim() ? body.summary.trim().slice(0, 500) : 'Saved draft changes';
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id);
      await client.setRole('service_role', ctx.auth.id);
      if (!Object.keys(document).length) throw new BulkHttpError(400, 'LIVE_PAGE_CONFIG_INVALID');
      if (findEmbeddedDataUrl(document, 'config')) throw new BulkHttpError(400, 'MEDIA_OBJECT_REFERENCE_REQUIRED');
      const saved = psMapVersion(await psRpc(client, 'select public.platform_live_page_save_draft($1,$2::jsonb,$3) as result', [ctx.auth.id, JSON.stringify(document), summary]));
      const state = await psLiveState(client);
      return {
        ok: true, draft: state.draft, versions: state.versions, auditLogs: state.auditLogs,
        savedAt: saved.publishedAt ?? new Date().toISOString(), versionNumber: saved.versionNumber,
      };
    });
    return json(ctx, 200, result, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psLivePublish(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id, true);
      await client.setRole('service_role', ctx.auth.id);
      let version: Record<string, any>;
      if (body.config && typeof body.config === 'object' && !Array.isArray(body.config)) {
        if (!Object.keys(body.config).length) throw new BulkHttpError(400, 'LIVE_PAGE_CONFIG_INVALID');
        if (findEmbeddedDataUrl(body.config, 'config')) throw new BulkHttpError(400, 'MEDIA_OBJECT_REFERENCE_REQUIRED');
        const summary = typeof body.summary === 'string' && body.summary.trim()
          ? body.summary.trim().slice(0, 500) : 'Published live page updates to Web, Android & iOS';
        const saved = psMapVersion(await psRpc(client, 'select public.platform_live_page_save_draft($1,$2::jsonb,$3) as result', [ctx.auth.id, JSON.stringify(body.config), summary]));
        version = psMapVersion(await psRpc(client, 'select public.platform_live_page_publish($1,$2::uuid) as result', [ctx.auth.id, saved.versionId]));
      } else {
        const versionId = body.versionId ? String(body.versionId) : null;
        if (versionId && !UUID.test(versionId)) throw new BulkHttpError(400, 'BUILDER_INVALID_VERSION');
        version = psMapVersion(await psRpc(client, 'select public.platform_live_page_publish($1,$2::uuid) as result', [ctx.auth.id, versionId]));
      }
      const state = await psLiveState(client);
      return {
        ok: true, published: state.published, draft: state.draft, versions: state.versions, auditLogs: state.auditLogs,
        versionId: version.versionId, publishedAt: version.publishedAt,
      };
    });
    return json(ctx, 200, result, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psLiveRollback(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const versionId = String(body.versionId || '');
  if (!versionId || !UUID.test(versionId)) return json(ctx, 400, { ok: false, error: 'BUILDER_INVALID_VERSION' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id, true);
      await client.setRole('service_role', ctx.auth.id);
      const version = psMapVersion(await psRpc(client, 'select public.platform_live_page_rollback($1,$2::uuid) as result', [ctx.auth.id, versionId]));
      const state = await psLiveState(client);
      return {
        ok: true, published: state.published, draft: state.draft, versions: state.versions, auditLogs: state.auditLogs,
        versionId: version.versionId, publishedAt: version.publishedAt,
      };
    });
    return json(ctx, 200, result, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psSectionStyles(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const styles = body.styles && typeof body.styles === 'object' && !Array.isArray(body.styles) ? { ...body.styles } : null;
  const allowed: Record<string, string[]> = {
    pg: ['style1', 'style2', 'style3'], stay: ['old', 'airbnb', 'style3'],
    services: ['old', 'triangle', 'noddyy'], classes: ['cards', 'timetable', 'style3', 'style4', 'style5'],
    venues: ['showcase', 'agenda', 'style3'], movies: ['experience', 'classic', 'style3'],
  };
  if (!styles) return json(ctx, 400, { ok: false, error: 'SECTION_STYLES_INVALID' });
  for (const key of Object.keys(styles)) {
    if (!(key in allowed) || !allowed[key].includes(String(styles[key]))) {
      return json(ctx, 400, { ok: false, error: 'SECTION_STYLES_INVALID' });
    }
  }
  if ('pg' in styles) styles.pg = 'style3';
  if ('venues' in styles) styles.venues = 'agenda';
  if ('services' in styles) styles.services = 'triangle';
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id, true);
      await client.setRole('service_role', ctx.auth.id);
      const current = await client.query<any>(
        `select config from public.platform_live_page_config where state = 'published' order by version_number desc limit 1`,
      );
      const base = record(current.rows[0]?.config);
      const merged = {
        ...base, sectionStylesVersion: 2,
        sectionStyles: { ...record(base.sectionStyles), ...styles },
      };
      const saved = psMapVersion(await psRpc(client, 'select public.platform_live_page_save_draft($1,$2::jsonb,$3) as result', [ctx.auth.id, JSON.stringify(merged), 'Super Admin section display styles']));
      const version = psMapVersion(await psRpc(client, 'select public.platform_live_page_publish($1,$2::uuid) as result', [ctx.auth.id, saved.versionId]));
      return { ok: true, okStyles: true, sectionStyles: merged.sectionStyles, versionId: version.versionId, publishedAt: version.publishedAt };
    });
    return json(ctx, 200, result, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psVisibility(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  let patch: Record<string, string[]>;
  try { patch = visibilityPatch(body.visibility); } catch (error) { return mapError(ctx, error, 'MARKETPLACE_VISIBILITY_INVALID'); }
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id, true);
      await client.setRole('service_role', ctx.auth.id);
      const current = await client.query<any>(
        `select config from public.platform_live_page_config where state = 'published' order by version_number desc limit 1`,
      );
      const base = record(current.rows[0]?.config);
      const visibility = { ...record(base.visibility), ...patch };
      const config = { ...base, visibility };
      const saved = psMapVersion(await psRpc(client, 'select public.platform_live_page_save_draft($1,$2::jsonb,$3) as result', [ctx.auth.id, JSON.stringify(config), 'Super Admin marketplace visibility']));
      const version = psMapVersion(await psRpc(client, 'select public.platform_live_page_publish($1,$2::uuid) as result', [ctx.auth.id, saved.versionId]));
      return { ok: true, visibility, versionId: version.versionId, versionNumber: version.versionNumber, publishedAt: version.publishedAt };
    });
    return json(ctx, 200, result, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

// ---- module flags -----------------------------------------------------------
async function psModuleFlagPatch(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = record(jsonBody<any>(ctx.raw?.text || ''));
  const allowed = ['is_enabled', 'allow_contact_owner'];
  if (Object.keys(body).length === 0 || Object.keys(body).some((key) => !allowed.includes(key))) {
    return json(ctx, 400, { ok: false, error: 'MODULE_FLAG_PATCH_INVALID' });
  }
  const patch: Record<string, boolean> = {};
  for (const key of allowed) {
    if (key in body) {
      if (typeof body[key] !== 'boolean') return json(ctx, 400, { ok: false, error: 'MODULE_FLAG_PATCH_INVALID' });
      patch[key] = body[key];
    }
  }
  const moduleKey = String(params.moduleKey || '');
  if (!FLAG_MODULES.has(moduleKey)) return json(ctx, 404, { ok: false, error: 'MODULE_FLAG_UNKNOWN' });
  try {
    const saved = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id, true);
      await client.setRole('service_role', ctx.auth.id);
      const old = await client.query<any>(`select module_key from public.platform_module_flags where module_key = $1 for update`, [moduleKey]);
      if (!old.rows[0]) throw new BulkHttpError(404, 'MODULE_FLAG_UNKNOWN');
      const entries = Object.entries(patch);
      const columns = entries.map(([key], index) => `${key} = $${index + 1}`).join(', ');
      const values = entries.map(([, value]) => value);
      const update = await client.query<any>(
        `update public.platform_module_flags
            set ${columns}, updated_by = $${values.length + 1}, updated_at = now()
          where module_key = $${values.length + 2}
          returning module_key, is_enabled, allow_contact_owner, allow_online_booking,
                    requires_owner_approval, booking_approved_at`,
        [...values, ctx.auth.id, moduleKey],
      );
      await client.query(
        `insert into public.platform_builder_audit
          (actor_id, actor_role, action, target_kind, target_key, summary, detail)
         values ($1,'super_admin','module_visibility_updated','settings','platform_module_flags',$2,$3::jsonb)`,
        [ctx.auth.id, `Updated ${moduleKey} visibility/contact settings`, JSON.stringify({ moduleKey, patch })],
      );
      return update.rows[0];
    });
    return json(ctx, 200, { ok: true, module: saved }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

// ---- admin modules and policies --------------------------------------------
async function psAdminModules(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id);
      await client.setRole('service_role', ctx.auth.id);
      return psModuleSettings(client);
    });
    return json(ctx, 200, { ok: true, supportedModules: result.supportedModules, moduleCount: result.supportedModules.length, modules: result.modules }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psAdminModuleSave(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const moduleKey = String(params.moduleKey || '');
  if (!MODULE_KEY.test(moduleKey)) return json(ctx, 400, { ok: false, error: 'INVALID_MODULE_KEY' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const payload = body.payload !== undefined ? body.payload : body;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return json(ctx, 400, { ok: false, error: 'ADMIN_MODULE_PAYLOAD_INVALID' });
  }
  if (findEmbeddedDataUrl(payload, 'settings')) return json(ctx, 400, { ok: false, error: 'MEDIA_OBJECT_REFERENCE_REQUIRED' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const actor = await psActor(client, ctx.auth.id);
      await client.setRole('service_role', ctx.auth.id);
      const row = await psRpc(client, 'select public.platform_admin_save_module_settings($1,$2,$3::jsonb) as result', [ctx.auth.id, moduleKey, JSON.stringify(payload)]);
      return {
        ok: true, moduleKey,
        moduleState: {
          payload: record(row.payload), updatedBy: actor.displayName,
          updatedAt: isoOrNull(row.updated_at), revision: Number(row.revision ?? 1),
        },
      };
    });
    return json(ctx, 200, result, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psAdminPolicies(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  try {
    const policies = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id);
      await client.setRole('service_role', ctx.auth.id);
      const settings = await psModuleSettings(client);
      const stored = (settings.modules.app_settings?.payload as Record<string, any> | undefined)?.policies;
      try { return normalizePoliciesLocal(stored ?? {}); } catch { return normalizePoliciesLocal({}); }
    });
    return json(ctx, 200, { ok: true, policies }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

async function psAdminPoliciesSave(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'BUILDER_AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  let policies: typeof DEFAULT_POLICIES;
  try { policies = normalizePoliciesLocal(body.policies); } catch (error) { return mapError(ctx, error, 'POLICY_INVALID'); }
  try {
    const revision = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await psActor(client, ctx.auth.id);
      await client.setRole('service_role', ctx.auth.id);
      const settings = await psModuleSettings(client);
      const existing = (settings.modules.app_settings?.payload as Record<string, any> | undefined) ?? {};
      const row = await psRpc(client, 'select public.platform_admin_save_module_settings($1,$2,$3::jsonb) as result', [
        ctx.auth.id, 'app_settings', JSON.stringify({ ...existing, policies }),
      ]);
      return Number(row.revision ?? 1);
    });
    return json(ctx, 200, { ok: true, policies, revision }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_SETTINGS_ERROR');
  }
}

export const platformSettingsRoutes: BulkRoute[] = [
  { method: 'GET', pattern: /^\/api\/admin\/modules\/?$/i, handler: psAdminModules, names: [] },
  { method: 'PUT', pattern: /^\/api\/admin\/modules\/([^/]+)\/?$/i, handler: psAdminModuleSave, names: ['moduleKey'] },
  { method: 'GET', pattern: /^\/api\/admin\/policies\/?$/i, handler: psAdminPolicies, names: [] },
  { method: 'PUT', pattern: /^\/api\/admin\/policies\/?$/i, handler: psAdminPoliciesSave, names: [] },
  { method: 'POST', pattern: /^\/api\/live-page-config\/draft\/?$/i, handler: psLiveDraft, names: [] },
  { method: 'POST', pattern: /^\/api\/live-page-config\/publish\/?$/i, handler: psLivePublish, names: [] },
  { method: 'POST', pattern: /^\/api\/live-page-config\/rollback\/?$/i, handler: psLiveRollback, names: [] },
  { method: 'POST', pattern: /^\/api\/live-page-config\/section-styles\/?$/i, handler: psSectionStyles, names: [] },
  { method: 'POST', pattern: /^\/api\/live-page-config\/visibility\/?$/i, handler: psVisibility, names: [] },
  { method: 'PATCH', pattern: /^\/api\/platform-settings\/module-flags\/([^/]+)\/?$/i, handler: psModuleFlagPatch, names: ['moduleKey'] },
];
