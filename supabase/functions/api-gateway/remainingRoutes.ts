/**
 * Remaining no-GCP Edge routes. Each handler is route-specific business logic
 * on existing RLS, RPCs or fail-closed production contracts. Ads use the
 * NOLOGIN bookourspace_ads_server role after an authenticated admin check.
 * Movies V1 paid booking/seat routes stay unregistered.
 */
import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError, normalizeJson,
  record, hmacHex, timingSafeEqualHex, timingSafeEqualText, loadProfile, UUID, DATE, authProviderOf,
} from './bulkShared.ts';

const AD_PLACEMENTS = ['top_spotlight', 'mid_feed_banner', 'category_sponsor', 'footer_promo'] as const;
const AD_SECTIONS = ['all', 'pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies'] as const;
const AD_AUDIENCES = ['all_users', 'students_pg', 'event_planners', 'homeowners', 'travelers'] as const;
const LIFECYCLE: Record<string, Record<string, string>> = {
  publish: { draft: 'published', paused: 'published' },
  pause: { published: 'paused' },
  archive: { draft: 'archived', published: 'archived', paused: 'archived' },
  restore: { archived: 'draft' },
};
const TIME_PATTERN = /^(0?[1-9]|1[0-2]):[0-5]\d\s?(AM|PM)$/i;
const SUPPORT_CATEGORIES = ['refund_status', 'payment_deducted', 'seat_issue', 'qr_scan_help', 'other'];
const LOGIN_BRANDING_DEFAULTS = {
  heading: 'Login with Mobile Number',
  subtitle: 'Get OTP to continue',
  tagline: 'Book Stays • Venues • Classes • Movies & More',
  supportingText: '',
  topArtworkUrl: '/assets/brand/bos-login-top.webp',
  skylineUrl: '/assets/brand/bos-login-skyline.webp',
  backgroundImageUrl: '',
  logoLightUrl: '',
  logoDarkUrl: '',
  logoVariant: 'light',
  logoSize: 55,
  logoPosition: 'center',
  logoOffsetY: 16,
  backgroundColorStart: '#eef8ff',
  backgroundColorMid: '#e9f6ff',
  backgroundColorEnd: '#d7ecff',
  buttonColorStart: '#1685ef',
  buttonColorEnd: '#0a5ccc',
  showTopArtwork: true,
  showSubtitle: true,
  showTagline: false,
  showShieldIcon: true,
  showSupportingText: false,
};

function envStr(env: Record<string, unknown> | undefined, ...keys: string[]): string {
  for (const key of keys) {
    const value = String((env as any)?.[key] || '').trim();
    if (value) return value;
  }
  return '';
}

function isProduction(env: Record<string, unknown> | undefined): boolean {
  return String((env as any)?.BOS_EDGE_RUNTIME_ENV || 'production').toLowerCase() !== 'development';
}

function missingTable(error: unknown): boolean {
  const code = String((error as any)?.code || '');
  const message = String((error as any)?.message || '');
  return code === '42P01' || /does not exist|undefined_table|LOGIN_BRANDING_NOT_MIGRATED/i.test(message);
}

function text(value: unknown, max: number): string | null {
  if (value == null) return null;
  const cleaned = String(value).trim();
  if (!cleaned) return null;
  return cleaned.slice(0, max);
}

function showtimesOf(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const times = value.map((item) => String(item || '').trim()).filter(Boolean);
  if (times.length === 0 || times.length > 20) return null;
  if (times.some((time) => !TIME_PATTERN.test(time))) return null;
  return times;
}

function mapScreen(row: Record<string, any>) {
  return {
    id: String(row.id),
    screenId: String(row.id),
    cinemaListingId: row.cinema_listing_id,
    cinemaTitle: row.cinema_title,
    cinemaName: row.cinema_title,
    movieTitle: row.movie_title || null,
    movieId: row.movie_id || null,
    showDate: row.show_date ? String(row.show_date).slice(0, 10) : null,
    screenName: row.screen_name,
    city: row.city || null,
    area: row.area || null,
    pincode: row.pincode || null,
    showtimes: Array.isArray(row.showtimes) ? row.showtimes : [],
    format: row.format,
    soundSystem: row.sound_system,
    isVisible: row.is_visible === true,
    updatedAt: row.updated_at,
    syncedAt: row.showtimes_synced_at || null,
    source: row.showtime_source || null,
  };
}

function iso(value: unknown): string {
  return new Date(String(value)).toISOString();
}

function mapPublicAd(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    placement: String(row.placement),
    targetSection: String(row.target_section),
    headline: String(row.headline),
    subheadline: String(row.subheadline),
    ctaText: String(row.cta_text),
    ctaUrlOrQuery: String(row.cta_url_or_query),
    imageRef: String(row.image_ref),
    badgeText: row.badge_text == null ? null : String(row.badge_text),
    targetCity: row.target_city == null ? null : String(row.target_city),
  };
}

function mapAdminAd(row: Record<string, unknown>) {
  return {
    ...mapPublicAd(row),
    campaignName: String(row.campaign_name),
    advertiserName: String(row.advertiser_name),
    targetAudience: String(row.target_audience),
    startAt: iso(row.start_at),
    endAt: iso(row.end_at),
    status: String(row.status),
    revision: Number(row.revision),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    publishedAt: row.published_at ? iso(row.published_at) : null,
    archivedAt: row.archived_at ? iso(row.archived_at) : null,
  };
}

function allowlisted<T extends string>(value: unknown, allowed: readonly T[], code: string): T {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!allowed.includes(trimmed as T)) throw new BulkHttpError(422, code);
  return trimmed as T;
}

function requiredText(value: unknown, max: number, code: string): string {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || trimmed.length > max) throw new BulkHttpError(422, code);
  return trimmed;
}

function parseInstant(value: unknown, boundary: 'start' | 'end'): Date {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) throw new BulkHttpError(422, 'CAMPAIGN_VALIDATION_FAILED');
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const start = new Date(`${raw}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime())) throw new BulkHttpError(422, 'CAMPAIGN_VALIDATION_FAILED');
    if (boundary === 'end') start.setUTCDate(start.getUTCDate() + 1);
    return start;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) throw new BulkHttpError(422, 'CAMPAIGN_VALIDATION_FAILED');
  return parsed;
}

function validateCta(value: unknown): string {
  const destination = requiredText(value, 512, 'CREATIVE_REFERENCE_INVALID');
  const lower = destination.toLowerCase();
  if (lower.startsWith('javascript:') || lower.startsWith('data:') || lower.startsWith('http:')) {
    throw new BulkHttpError(422, 'CREATIVE_REFERENCE_INVALID');
  }
  if (/^#[a-z][a-z0-9_/-]{0,80}$/i.test(destination) || /^\/[a-z0-9/_-]{0,120}$/i.test(destination) || /^[a-z0-9][a-z0-9 .,'&-]{0,80}$/i.test(destination)) {
    return destination;
  }
  try {
    const url = new URL(destination);
    if (url.protocol === 'https:' && ['bookourspace.in', 'www.bookourspace.in'].includes(url.hostname.toLowerCase()) && !url.username && !url.password) {
      return destination;
    }
  } catch { /* fall through */ }
  throw new BulkHttpError(422, 'CREATIVE_REFERENCE_INVALID');
}

function validateImageRef(value: unknown): string {
  const imageRef = requiredText(value, 512, 'CREATIVE_REFERENCE_INVALID');
  if (imageRef.startsWith('data:') || imageRef.toLowerCase().startsWith('javascript:')) {
    throw new BulkHttpError(422, 'CREATIVE_REFERENCE_INVALID');
  }
  if (imageRef.startsWith('storage://bos-public-media/') || imageRef.startsWith('/assets/')) return imageRef;
  try {
    const url = new URL(imageRef);
    if (url.protocol === 'https:' && url.hostname.toLowerCase() === 'images.unsplash.com') return imageRef;
  } catch { /* fall through */ }
  throw new BulkHttpError(422, 'CREATIVE_REFERENCE_INVALID');
}

function parseCampaignInput(body: Record<string, unknown>) {
  const startAt = parseInstant(body.startAt ?? body.startDate, 'start');
  const endAt = parseInstant(body.endAt ?? body.endDate, 'end');
  if (!(endAt.getTime() > startAt.getTime())) throw new BulkHttpError(422, 'CAMPAIGN_VALIDATION_FAILED');
  return {
    campaignName: requiredText(body.campaignName, 80, 'CAMPAIGN_VALIDATION_FAILED'),
    advertiserName: requiredText(body.advertiserName, 80, 'CAMPAIGN_VALIDATION_FAILED'),
    placement: allowlisted(body.placement, AD_PLACEMENTS, 'TARGETING_INVALID'),
    targetSection: allowlisted(body.targetSection, AD_SECTIONS, 'TARGETING_INVALID'),
    targetCity: typeof body.targetCity === 'string' && body.targetCity.trim() ? body.targetCity.trim().toLowerCase().slice(0, 80) : null,
    targetAudience: allowlisted(body.targetAudience, AD_AUDIENCES, 'TARGETING_INVALID'),
    headline: requiredText(body.headline, 120, 'CAMPAIGN_VALIDATION_FAILED'),
    subheadline: requiredText(body.subheadline, 240, 'CAMPAIGN_VALIDATION_FAILED'),
    ctaText: requiredText(body.ctaText, 40, 'CAMPAIGN_VALIDATION_FAILED'),
    ctaUrlOrQuery: validateCta(body.ctaUrlOrQuery),
    imageRef: validateImageRef(body.imageUrl ?? body.imageRef),
    badgeText: typeof body.badgeText === 'string' && body.badgeText.trim() ? body.badgeText.trim().slice(0, 40) : null,
    startAt,
    endAt,
  };
}

function parseExpectedRevision(value: unknown): number {
  const revision = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(revision) || revision < 1) throw new BulkHttpError(422, 'CAMPAIGN_VALIDATION_FAILED');
  return revision;
}

async function requireActiveAdmin(ctx: any, superRequired = false) {
  if (!ctx.auth) throw new BulkHttpError(401, 'UNAUTHORIZED_SESSION');
  return ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
    const profile = await loadProfile(client, ['admin']);
    const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
    const isSuper = rows[0]?.ok === true;
    if (superRequired && !isSuper) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
    return { profile, isSuper, client };
  });
}

async function withAdsRole<T>(ctx: any, work: (client: SqlClient) => Promise<T>): Promise<T> {
  return ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth?.id }, async (client: SqlClient) => {
    try {
      await client.query('set local role bookourspace_ads_server');
    } catch (error) {
      throw new BulkHttpError(503, 'AD_STORE_UNAVAILABLE');
    }
    return work(client);
  });
}

async function adsPublic(ctx: any): Promise<Response> {
  const sectionRaw = String(ctx.url.searchParams.get('section') || '').trim();
  let section: string | null = null;
  if (sectionRaw) {
    try { section = allowlisted(sectionRaw, AD_SECTIONS, 'TARGETING_INVALID'); } catch { return json(ctx, 422, { ok: false, error: 'TARGETING_INVALID' }); }
    if (section === 'all') section = null;
  }
  const city = String(ctx.url.searchParams.get('city') || '').trim().toLowerCase().slice(0, 80) || null;
  try {
    const campaigns = await withAdsRole(ctx, async (client) => {
      const { rows } = await client.query<any>(
        `select id, placement, target_section, headline, subheadline, cta_text,
                cta_url_or_query, image_ref, badge_text, target_city
           from public.ad_campaigns
          where status = 'published' and start_at <= now() and now() < end_at
            and ($1::text is null or target_section in ('all', $1))
            and ($2::text is null or target_city is null or target_city = $2)
          order by updated_at desc limit 20`,
        [section, city],
      );
      return rows.map(mapPublicAd);
    });
    return json(ctx, 200, { ok: true, campaigns }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'AD_STORE_UNAVAILABLE', 503);
  }
}

async function adsAdminList(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    await requireActiveAdmin(ctx);
    const campaigns = await withAdsRole(ctx, async (client) => {
      const { rows } = await client.query<any>(`select * from public.ad_campaigns order by updated_at desc limit 200`);
      return rows.map(mapAdminAd);
    });
    return json(ctx, 200, { ok: true, campaigns }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'AD_STORE_UNAVAILABLE', 503);
  }
}

async function adsCreate(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const { isSuper } = await requireActiveAdmin(ctx);
    const input = parseCampaignInput(jsonBody(ctx.raw?.text || ''));
    const campaign = await withAdsRole(ctx, async (client) => {
      const inserted = await client.query<any>(
        `insert into public.ad_campaigns (
            campaign_name, advertiser_name, placement, target_section, target_city,
            target_audience, headline, subheadline, cta_text, cta_url_or_query,
            image_ref, badge_text, start_at, end_at, status, revision, created_by, updated_by
          ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'draft',1,$15,$15)
          returning *`,
        [input.campaignName, input.advertiserName, input.placement, input.targetSection, input.targetCity,
          input.targetAudience, input.headline, input.subheadline, input.ctaText, input.ctaUrlOrQuery,
          input.imageRef, input.badgeText, input.startAt.toISOString(), input.endAt.toISOString(), ctx.auth.id],
      );
      const row = inserted.rows[0];
      await client.query(
        `insert into public.ad_campaign_audit (campaign_id, actor_id, actor_role, action, from_status, to_status, revision)
         values ($1,$2,$3,'create',null,'draft',1)`,
        [row.id, ctx.auth.id, isSuper ? 'super_admin' : 'admin'],
      );
      return mapAdminAd(row);
    });
    return json(ctx, 200, { ok: true, campaign, revision: campaign.revision });
  } catch (error) {
    return mapError(ctx, error, 'AD_STORE_UNAVAILABLE', 503);
  }
}

async function adsPatch(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const id = String(params.id || '');
  if (!UUID.test(id)) return json(ctx, 404, { ok: false, error: 'CAMPAIGN_NOT_FOUND' });
  try {
    const { isSuper } = await requireActiveAdmin(ctx);
    const body = jsonBody<any>(ctx.raw?.text || '');
    const expectedRevision = parseExpectedRevision(body.expectedRevision);
    const input = parseCampaignInput(body);
    const campaign = await withAdsRole(ctx, async (client) => {
      const current = await client.query<any>(`select * from public.ad_campaigns where id = $1 for update`, [id]);
      if (!current.rows[0]) throw new BulkHttpError(404, 'CAMPAIGN_NOT_FOUND');
      const status = String(current.rows[0].status);
      if (status !== 'draft' && status !== 'paused') throw new BulkHttpError(409, 'INVALID_LIFECYCLE_TRANSITION');
      if (Number(current.rows[0].revision) !== expectedRevision) throw new BulkHttpError(409, 'REVISION_CONFLICT');
      const updated = await client.query<any>(
        `update public.ad_campaigns
            set campaign_name=$1, advertiser_name=$2, placement=$3, target_section=$4,
                target_city=$5, target_audience=$6, headline=$7, subheadline=$8,
                cta_text=$9, cta_url_or_query=$10, image_ref=$11, badge_text=$12,
                start_at=$13, end_at=$14, updated_by=$15, updated_at=now(), revision = revision + 1
          where id=$16 and revision=$17 returning *`,
        [input.campaignName, input.advertiserName, input.placement, input.targetSection, input.targetCity,
          input.targetAudience, input.headline, input.subheadline, input.ctaText, input.ctaUrlOrQuery,
          input.imageRef, input.badgeText, input.startAt.toISOString(), input.endAt.toISOString(),
          ctx.auth.id, id, expectedRevision],
      );
      if (!updated.rows[0]) throw new BulkHttpError(409, 'REVISION_CONFLICT');
      const campaignRow = mapAdminAd(updated.rows[0]);
      await client.query(
        `insert into public.ad_campaign_audit (campaign_id, actor_id, actor_role, action, from_status, to_status, revision)
         values ($1,$2,$3,'update',$4,$5,$6)`,
        [id, ctx.auth.id, isSuper ? 'super_admin' : 'admin', status, campaignRow.status, campaignRow.revision],
      );
      return campaignRow;
    });
    return json(ctx, 200, { ok: true, campaign, revision: campaign.revision });
  } catch (error) {
    return mapError(ctx, error, 'AD_STORE_UNAVAILABLE', 503);
  }
}

function adsTransition(action: 'publish' | 'pause' | 'archive' | 'restore') {
  return async (ctx: any, params: Record<string, string>): Promise<Response> => {
    if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
    const id = String(params.id || '');
    if (!UUID.test(id)) return json(ctx, 404, { ok: false, error: 'CAMPAIGN_NOT_FOUND' });
    try {
      const superRequired = action === 'archive' || action === 'restore';
      const { isSuper } = await requireActiveAdmin(ctx, superRequired);
      const expectedRevision = parseExpectedRevision(jsonBody<any>(ctx.raw?.text || '').expectedRevision);
      const campaign = await withAdsRole(ctx, async (client) => {
        const current = await client.query<any>(`select * from public.ad_campaigns where id = $1 for update`, [id]);
        if (!current.rows[0]) throw new BulkHttpError(404, 'CAMPAIGN_NOT_FOUND');
        if (Number(current.rows[0].revision) !== expectedRevision) throw new BulkHttpError(409, 'REVISION_CONFLICT');
        const fromStatus = String(current.rows[0].status);
        const nextStatus = LIFECYCLE[action]?.[fromStatus];
        if (!nextStatus) throw new BulkHttpError(409, 'INVALID_LIFECYCLE_TRANSITION');
        if (nextStatus === 'published' && new Date(String(current.rows[0].end_at)).getTime() <= Date.now()) {
          throw new BulkHttpError(422, 'CAMPAIGN_VALIDATION_FAILED');
        }
        const updated = await client.query<any>(
          `update public.ad_campaigns
              set status = $1, revision = revision + 1, updated_by = $2, updated_at = now(),
                  published_at = case when $1 = 'published' then coalesce(published_at, now()) else published_at end,
                  archived_at = case when $1 = 'archived' then now() when $1 = 'draft' then null else archived_at end
            where id = $3 and revision = $4 returning *`,
          [nextStatus, ctx.auth.id, id, expectedRevision],
        );
        if (!updated.rows[0]) throw new BulkHttpError(409, 'REVISION_CONFLICT');
        const campaignRow = mapAdminAd(updated.rows[0]);
        await client.query(
          `insert into public.ad_campaign_audit (campaign_id, actor_id, actor_role, action, from_status, to_status, revision)
           values ($1,$2,$3,$4,$5,$6,$7)`,
          [id, ctx.auth.id, isSuper ? 'super_admin' : 'admin', action, fromStatus, nextStatus, campaignRow.revision],
        );
        return campaignRow;
      });
      return json(ctx, 200, { ok: true, campaign, revision: campaign.revision });
    } catch (error) {
      return mapError(ctx, error, 'AD_STORE_UNAVAILABLE', 503);
    }
  };
}

async function adsAudit(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const id = String(params.id || '');
  if (!UUID.test(id)) return json(ctx, 404, { ok: false, error: 'CAMPAIGN_NOT_FOUND' });
  try {
    await requireActiveAdmin(ctx, true);
    const events = await withAdsRole(ctx, async (client) => {
      const { rows } = await client.query<any>(
        `select id, campaign_id, actor_role, action, from_status, to_status, revision, created_at
           from public.ad_campaign_audit where campaign_id = $1 order by created_at desc limit 100`,
        [id],
      );
      return rows.map((row: any) => ({
        id: String(row.id), campaignId: String(row.campaign_id), actorRole: String(row.actor_role),
        action: String(row.action), fromStatus: row.from_status == null ? null : String(row.from_status),
        toStatus: String(row.to_status), revision: Number(row.revision), createdAt: iso(row.created_at),
      }));
    });
    return json(ctx, 200, { ok: true, events }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'AD_STORE_UNAVAILABLE', 503);
  }
}

function brandingPublicMeta(row: any, source: 'database' | 'defaults') {
  return {
    version: Number(row?.version || 0),
    updatedAt: row?.updated_at ? iso(row.updated_at) : null,
    publishedAt: row?.published_at ? iso(row.published_at) : null,
    updatedBy: null,
    publishedBy: null,
    source,
  };
}

function resolveBranding(value: unknown) {
  const published = record(value);
  if (!published.heading) return { ...LOGIN_BRANDING_DEFAULTS };
  return { ...LOGIN_BRANDING_DEFAULTS, ...published };
}

function validateBranding(input: unknown): { ok: true; config: Record<string, unknown> } | { ok: false } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false };
  const source = input as Record<string, unknown>;
  const config: Record<string, unknown> = { ...LOGIN_BRANDING_DEFAULTS };
  const heading = String(source.heading ?? config.heading).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 80);
  if (!heading) return { ok: false };
  config.heading = heading;
  for (const field of ['subtitle', 'tagline', 'supportingText'] as const) {
    if (source[field] !== undefined) config[field] = String(source[field] ?? '').replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 240);
  }
  for (const field of ['topArtworkUrl', 'skylineUrl', 'backgroundImageUrl', 'logoLightUrl', 'logoDarkUrl'] as const) {
    if (source[field] === undefined) continue;
    const value = String(source[field] ?? '').trim();
    if (value && (value.startsWith('data:') || value.toLowerCase().startsWith('javascript:') || value.toLowerCase().startsWith('http:'))) return { ok: false };
    if (value && !value.startsWith('/assets/brand/') && !value.includes('/storage/v1/object/public/bos-login-branding/')) return { ok: false };
    config[field] = value;
  }
  return { ok: true, config };
}

async function loginBrandingPublic(ctx: any): Promise<Response> {
  try {
    const row = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
      const { rows } = await client.query<any>(
        `select published, version, updated_at, published_at from public.login_branding_config where id = 'default' limit 1`,
      );
      return rows[0] || null;
    });
    const published = resolveBranding(row?.published);
    return json(ctx, 200, {
      ok: true, published, meta: brandingPublicMeta(row, row ? 'database' : 'defaults'), source: row ? 'database' : 'defaults',
    }, { 'cache-control': 'public, max-age=30, stale-while-revalidate=120' });
  } catch (error) {
    if (missingTable(error)) {
      return json(ctx, 200, {
        ok: true, published: { ...LOGIN_BRANDING_DEFAULTS },
        meta: brandingPublicMeta(null, 'defaults'), source: 'defaults',
      }, { 'cache-control': 'public, max-age=30, stale-while-revalidate=120' });
    }
    return json(ctx, 200, {
      ok: true, published: { ...LOGIN_BRANDING_DEFAULTS },
      meta: brandingPublicMeta(null, 'defaults'), source: 'defaults',
    }, { 'cache-control': 'public, max-age=30, stale-while-revalidate=120' });
  }
}

async function loginBrandingAdminGet(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
  try {
    const state = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const { rows } = await client.query<any>(
        `select draft, published, version, updated_at, published_at, updated_by, published_by
           from public.login_branding_config where id = 'default' limit 1`,
      );
      return rows[0] || null;
    });
    if (!state) {
      return json(ctx, 200, {
        ok: true, draft: { ...LOGIN_BRANDING_DEFAULTS }, published: { ...LOGIN_BRANDING_DEFAULTS },
        meta: { version: 0, updatedAt: null, updatedBy: null, publishedAt: null, publishedBy: null }, source: 'defaults',
      }, { 'cache-control': 'no-store' });
    }
    return json(ctx, 200, {
      ok: true,
      draft: resolveBranding(state.draft),
      published: resolveBranding(state.published),
      meta: {
        version: Number(state.version || 0),
        updatedAt: state.updated_at ? iso(state.updated_at) : null,
        updatedBy: state.updated_by || null,
        publishedAt: state.published_at ? iso(state.published_at) : null,
        publishedBy: state.published_by || null,
      },
      source: 'database',
    }, { 'cache-control': 'no-store' });
  } catch (error) {
    if (missingTable(error)) return json(ctx, 503, { ok: false, error: 'LOGIN_BRANDING_NOT_MIGRATED' });
    return mapError(ctx, error, 'LOGIN_BRANDING_UNAVAILABLE', 503);
  }
}

async function upsertBranding(ctx: any, mutator: (current: any) => { draft: unknown; published: unknown; publish: boolean }): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
  try {
    const state = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      await client.setRole('service_role', ctx.auth.id);
      const current = await client.query<any>(`select * from public.login_branding_config where id = 'default' for update`);
      const next = mutator(current.rows[0] || null);
      const publishedAt = next.publish ? new Date().toISOString() : current.rows[0]?.published_at || null;
      const { rows } = await client.query<any>(
        `insert into public.login_branding_config (id, draft, published, version, updated_by, updated_at, published_by, published_at)
         values ('default', $1::jsonb, $2::jsonb, 1, $3, now(), $4, $5)
         on conflict (id) do update set
           draft = excluded.draft,
           published = excluded.published,
           version = public.login_branding_config.version + 1,
           updated_by = excluded.updated_by,
           updated_at = now(),
           published_by = coalesce(excluded.published_by, public.login_branding_config.published_by),
           published_at = coalesce(excluded.published_at, public.login_branding_config.published_at)
         returning *`,
        [JSON.stringify(next.draft), next.published ? JSON.stringify(next.published) : null, ctx.auth.id,
          next.publish ? ctx.auth.id : null, next.publish ? publishedAt : null],
      );
      return rows[0];
    });
    return json(ctx, 200, {
      ok: true,
      draft: resolveBranding(state.draft),
      published: resolveBranding(state.published),
      meta: {
        version: Number(state.version || 0),
        updatedAt: state.updated_at ? iso(state.updated_at) : null,
        updatedBy: state.updated_by || null,
        publishedAt: state.published_at ? iso(state.published_at) : null,
        publishedBy: state.published_by || null,
      },
      source: 'database',
    });
  } catch (error) {
    if (missingTable(error)) return json(ctx, 503, { ok: false, error: 'LOGIN_BRANDING_NOT_MIGRATED' });
    return mapError(ctx, error, 'LOGIN_BRANDING_FAILED', 500);
  }
}

async function loginBrandingPut(ctx: any): Promise<Response> {
  const validation = validateBranding(jsonBody<any>(ctx.raw?.text || '').config);
  if (!validation.ok) return json(ctx, 400, { ok: false, error: 'LOGIN_BRANDING_INVALID' });
  return upsertBranding(ctx, (current) => ({
    draft: validation.config,
    published: current?.published || null,
    publish: false,
  }));
}

async function loginBrandingPublish(ctx: any): Promise<Response> {
  const body = jsonBody<any>(ctx.raw?.text || '');
  let config: Record<string, unknown> | undefined;
  if (body.config !== undefined) {
    const validation = validateBranding(body.config);
    if (!validation.ok) return json(ctx, 400, { ok: false, error: 'LOGIN_BRANDING_INVALID' });
    config = validation.config;
  }
  return upsertBranding(ctx, (current) => {
    const draft = config || resolveBranding(current?.draft);
    return { draft, published: draft, publish: true };
  });
}

async function loginBrandingRestore(ctx: any): Promise<Response> {
  return upsertBranding(ctx, () => ({ draft: { ...LOGIN_BRANDING_DEFAULTS }, published: { ...LOGIN_BRANDING_DEFAULTS }, publish: true }));
}

async function loginBrandingUpload(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'ADMIN_AUTHORIZATION_REQUIRED' });
  try {
    await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
    });
  } catch (error) {
    return mapError(ctx, error, 'ADMIN_AUTHORIZATION_REQUIRED', 403);
  }
  return json(ctx, 503, { ok: false, error: 'LOGIN_BRANDING_STORAGE_UNAVAILABLE' });
}

async function moviesShowtimesGet(ctx: any): Promise<Response> {
  const includeHidden = String(ctx.url.searchParams.get('includeHidden') || '') === '1';
  const city = text(ctx.url.searchParams.get('city'), 80);
  const area = text(ctx.url.searchParams.get('area'), 120);
  const pincode = text(ctx.url.searchParams.get('pin'), 10);
  try {
    const payload = await ctx.deps.withTransaction({ role: ctx.auth ? 'authenticated' : 'anon', sub: ctx.auth?.id }, async (client: SqlClient) => {
      let admin = false;
      if (includeHidden && ctx.auth) {
        const profile = await loadProfile(client, ['admin']).catch(() => null);
        admin = Boolean(profile);
      }
      const clauses: string[] = [];
      const values: unknown[] = [];
      if (!(admin && includeHidden)) {
        clauses.push('is_visible is true');
        clauses.push("btrim(coalesce(movie_title, '')) <> ''");
        clauses.push("btrim(coalesce(cinema_title, '')) <> ''");
        clauses.push('show_date is not null');
        clauses.push('show_date >= current_date');
        clauses.push('jsonb_array_length(showtimes) > 0');
      }
      if (city && city.toLowerCase() !== 'all cities' && city.toLowerCase() !== 'all locations') {
        values.push(city);
        clauses.push(`lower(city) = lower($${values.length})`);
      }
      if (area) {
        values.push(`%${area}%`);
        clauses.push(`area ilike $${values.length}`);
      }
      if (pincode) {
        values.push(pincode);
        clauses.push(`pincode = $${values.length}`);
      }
      const { rows } = await client.query<any>(
        `select * from public.cinema_screens
          ${clauses.length ? `where ${clauses.join(' and ')}` : ''}
          order by movie_title nulls last, cinema_title asc, screen_name asc, id asc`,
        values,
      );
      return rows;
    });
    const screens = payload.map(mapScreen);
    const movies = Array.from(new Set(screens.map((screen: any) => screen.movieTitle).filter(Boolean)));
    return json(ctx, 200, { ok: true, screens, movies, count: screens.length, lastUpdated: null, checkedAt: new Date().toISOString() }, { 'cache-control': 'no-store' });
  } catch {
    return json(ctx, 503, { ok: false, error: 'MOVIES_SHOWTIMES_UNAVAILABLE' });
  }
}

async function moviesShowtimesPut(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const screenId = String(params.screenId || '').trim();
  if (!screenId) return json(ctx, 400, { ok: false, error: 'SCREEN_ID_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const nextShowtimes = showtimesOf(body.showtimes);
  if (!nextShowtimes) return json(ctx, 400, { ok: false, error: 'INVALID_SHOWTIMES' });
  const nextMovieTitle = text(body.movieTitle, 160);
  if (!nextMovieTitle) return json(ctx, 400, { ok: false, error: 'MOVIE_TITLE_REQUIRED' });
  const nextShowDate = text(body.showDate, 10);
  if (!nextShowDate || !DATE.test(nextShowDate)) return json(ctx, 400, { ok: false, error: 'SHOW_DATE_REQUIRED' });
  try {
    const screen = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await loadProfile(client, ['provider', 'admin']);
      if (profile.role === 'provider') {
        const owner = await client.query<any>(
          `select 1 from public.live_edit_cinema_screen_owners where screen_id = $1 and owner_user_id = auth.uid()
           union
           select 1 from public.listings l join public.cinema_screens s on s.cinema_listing_id = l.id
            where s.id = $1 and l.owner_id = auth.uid()
           limit 1`,
          [screenId],
        );
        if (!owner.rows[0]) throw new BulkHttpError(403, 'SCREEN_OWNER_REQUIRED');
      }
      const { rows } = await client.query<any>(
        `update public.cinema_screens set
           movie_title = $2, movie_id = coalesce($3, movie_id), city = coalesce($4, city),
           area = coalesce($5, area), pincode = coalesce($6, pincode), show_date = $7::date,
           showtimes = $8::jsonb, is_visible = coalesce($9, is_visible), showtime_source = 'manual', updated_at = now()
         where id = $1 returning *`,
        [screenId, nextMovieTitle, text(body.movieId, 160), text(body.city, 80), text(body.area, 120),
          text(body.pincode, 10), nextShowDate, JSON.stringify(nextShowtimes),
          typeof body.isVisible === 'boolean' ? body.isVisible : null],
      );
      if (!rows[0]) throw new BulkHttpError(404, 'SCREEN_NOT_FOUND');
      return mapScreen(rows[0]);
    });
    return json(ctx, 200, { ok: true, screen });
  } catch (error) {
    return mapError(ctx, error, 'SHOWTIME_UPDATE_FAILED');
  }
}

async function moviesShowtimesSync(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const expected = envStr(ctx.env, 'BOS_MOVIES_SYNC_TOKEN');
  if (expected.length < 16) return json(ctx, 503, { ok: false, error: 'MOVIES_SYNC_NOT_CONFIGURED' });
  const provided = String(ctx.req.headers.get('x-bos-sync-token') || '').trim();
  if (!timingSafeEqualText(provided, expected)) return json(ctx, 401, { ok: false, error: 'INVALID_SYNC_TOKEN' });
  try {
    await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
    });
  } catch (error) {
    return mapError(ctx, error, 'ADMIN_REQUIRED', 403);
  }
  const screens = Array.isArray(jsonBody<any>(ctx.raw?.text || '').screens) ? jsonBody<any>(ctx.raw?.text || '').screens : [];
  if (screens.length === 0 || screens.length > 500) return json(ctx, 400, { ok: false, error: 'INVALID_SYNC_PAYLOAD' });
  try {
    const applied = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      let count = 0;
      for (const raw of screens) {
        const id = text(raw?.screenId ?? raw?.id, 160);
        const cinemaListingId = text(raw?.cinemaListingId, 160);
        const cinemaTitle = text(raw?.cinemaTitle, 160);
        const screenName = text(raw?.screenName, 160);
        const times = showtimesOf(raw?.showtimes);
        const movieTitle = text(raw?.movieTitle, 160);
        const showDate = text(raw?.showDate, 10);
        if (!id || !cinemaListingId || !cinemaTitle || !screenName || !times || !movieTitle || !showDate || !DATE.test(showDate)) continue;
        await client.query(
          `insert into public.cinema_screens
             (id, cinema_listing_id, cinema_title, screen_name, movie_title, movie_id, city, area, pincode, show_date, showtimes, is_visible, showtime_source, showtimes_synced_at, updated_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::date,$11::jsonb,coalesce($12,true),'authorized_sync',now(),now())
           on conflict (id) do update set
             movie_title = excluded.movie_title, movie_id = excluded.movie_id, city = excluded.city,
             area = excluded.area, pincode = excluded.pincode, show_date = excluded.show_date,
             showtimes = excluded.showtimes, is_visible = excluded.is_visible, showtime_source = 'authorized_sync',
             showtimes_synced_at = now(), updated_at = now()`,
          [id, cinemaListingId, cinemaTitle, screenName, movieTitle, text(raw?.movieId, 160),
            text(raw?.city, 80), text(raw?.area, 120), text(raw?.pincode, 10), showDate, JSON.stringify(times),
            typeof raw?.isVisible === 'boolean' ? raw.isVisible : true],
        );
        count += 1;
      }
      return count;
    });
    return json(ctx, 200, { ok: true, applied, rejected: screens.length - applied });
  } catch (error) {
    return mapError(ctx, error, 'MOVIES_SYNC_FAILED');
  }
}

async function moviesScreensPut(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'AUTH_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const id = text(body.id || body.screenId, 160);
  if (!id) return json(ctx, 400, { ok: false, error: 'SCREEN_ID_REQUIRED' });
  try {
    const screen = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await loadProfile(client, ['provider', 'admin']);
      if (profile.role === 'provider') {
        const owner = await client.query<any>(
          `select 1 from public.live_edit_cinema_screen_owners where screen_id = $1 and owner_user_id = auth.uid()
           union
           select 1 from public.listings l join public.cinema_screens s on s.cinema_listing_id = l.id
            where s.id = $1 and l.owner_id = auth.uid()
           limit 1`,
          [id],
        );
        if (!owner.rows[0]) throw new BulkHttpError(403, 'SCREEN_OWNER_REQUIRED');
      }
      const { rows } = await client.query<any>(
        `update public.cinema_screens set
           screen_name = coalesce($2, screen_name), format = coalesce($3, format),
           sound_system = coalesce($4, sound_system), updated_at = now()
         where id = $1 returning *`,
        [id, text(body.screenName, 160), text(body.format, 80), text(body.soundSystem, 80)],
      );
      if (!rows[0]) throw new BulkHttpError(404, 'SCREEN_NOT_FOUND');
      return mapScreen(rows[0]);
    });
    return json(ctx, 200, { ok: true, screen });
  } catch (error) {
    return mapError(ctx, error, 'SCREEN_UPDATE_FAILED');
  }
}

async function moviesScreenOwner(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const screenId = String(params.screenId || '').trim();
  const ownerId = String(jsonBody<any>(ctx.raw?.text || '').ownerUserId || '').trim();
  if (!screenId || !UUID.test(ownerId)) return json(ctx, 400, { ok: false, error: 'INVALID_OWNER_ASSIGNMENT' });
  try {
    await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
      if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
      await client.query(
        `insert into public.live_edit_cinema_screen_owners (screen_id, owner_user_id, assigned_by)
         values ($1,$2,auth.uid())
         on conflict (screen_id) do update set owner_user_id = excluded.owner_user_id, assigned_by = auth.uid()`,
        [screenId, ownerId],
      );
    });
    return json(ctx, 200, { ok: true, screenId, ownerUserId: ownerId });
  } catch (error) {
    return mapError(ctx, error, 'SCREEN_OWNER_ASSIGN_FAILED');
  }
}

async function moviesAdminRecords(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const records = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const { rows } = await client.query<any>(
        `select id, cinema_listing_id, cinema_title, movie_title, show_date, is_visible, updated_at
           from public.cinema_screens order by updated_at desc limit 200`,
      );
      return rows.map(mapScreen);
    });
    return json(ctx, 200, { ok: true, records, count: records.length }, { 'cache-control': 'no-store' });
  } catch (error) {
    return mapError(ctx, error, 'MOVIES_RECORDS_UNAVAILABLE', 503);
  }
}

async function moviesSupportCreate(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const description = String(body.message || body.description || '').trim();
  if (!description) return json(ctx, 400, { ok: false, error: 'MESSAGE_REQUIRED' });
  const category = String(body.issueCategory || body.category || 'other').trim();
  const issueCategory = SUPPORT_CATEGORIES.includes(category) ? category : 'other';
  try {
    const ticket = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await loadProfile(client);
      const { rows } = await client.query<any>(
        `insert into public.movie_support_tickets
           (booking_id, pass_code, customer_user_id, customer_name, customer_phone, issue_category, description, status)
         values ($1,$2,auth.uid(),$3,$4,$5,$6,'open')
         returning *`,
        [String(body.bookingId || '').slice(0, 160) || 'none', text(body.passCode, 80),
          String(profile.full_name || 'Movie Customer').slice(0, 120),
          String(body.customerPhone || profile.phone || '').slice(0, 24) || 'unspecified',
          issueCategory, description.slice(0, 2000)],
      );
      return rows[0];
    });
    return json(ctx, 201, { ok: true, ticket, supportTicket: ticket });
  } catch (error) {
    return mapError(ctx, error, 'SUPPORT_TICKET_FAILED');
  }
}

async function moviesSupportPatch(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const ticketId = String(params.ticketId || '').trim();
  const body = jsonBody<any>(ctx.raw?.text || '');
  const status = String(body.status || 'resolved').trim();
  if (!['open', 'in_progress', 'resolved'].includes(status)) return json(ctx, 400, { ok: false, error: 'INVALID_TICKET_STATUS' });
  try {
    const ticket = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['provider', 'admin']);
      const { rows } = await client.query<any>(
        `update public.movie_support_tickets
            set status = $2, resolution_note = $3, updated_at = now()
          where id = $1 returning *`,
        [ticketId, status, String(body.resolutionNote || '').slice(0, 1000)],
      );
      if (!rows[0]) throw new BulkHttpError(404, 'TICKET_NOT_FOUND');
      return rows[0];
    });
    return json(ctx, 200, { ok: true, ticket });
  } catch (error) {
    return mapError(ctx, error, 'SUPPORT_TICKET_UPDATE_FAILED');
  }
}

async function googleAuthUrl(ctx: any): Promise<Response> {
  const supabaseUrl = envStr(ctx.env, 'SUPABASE_URL').replace(/\/+$/, '');
  const projectId = envStr(ctx.env, 'SUPABASE_PROJECT_ID');
  const appUrl = envStr(ctx.env, 'APP_URL', 'BOS_WEB_APP_ORIGINS').split(',')[0].replace(/\/+$/, '') || 'https://bookourspace.in';
  const configured = Boolean(supabaseUrl && projectId && envStr(ctx.env, 'SUPABASE_ANON_KEY'));
  const callbackUrl = `${appUrl}/auth/callback`;
  const supabaseAuthorizeUrl = configured
    ? `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(callbackUrl)}&access_type=offline&prompt=select_account`
    : '';
  return json(ctx, configured ? 200 : 503, {
    ok: configured, configured, googleCloudConfigured: false, supabaseConfigured: configured,
    supabaseProjectId: projectId || undefined, supabaseUrl: supabaseUrl || undefined,
    supabaseAuthorizeUrl: supabaseAuthorizeUrl || undefined, authProvider: 'google',
    url: supabaseAuthorizeUrl || undefined, callbackUrl,
    message: configured
      ? 'Google sign-in is delegated to Supabase Auth for the explicitly configured project.'
      : 'Google sign-in is unavailable until a valid Supabase Auth project is configured.',
  });
}

async function googleAuthenticate(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'VERIFIED_GOOGLE_SESSION_REQUIRED' });
  if (authProviderOf(ctx.auth) !== 'google') return json(ctx, 401, { ok: false, error: 'INVALID_GOOGLE_SESSION' });
  try {
    const profile = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => loadProfile(client));
    return json(ctx, 200, {
      ok: true, authenticated: true,
      user: { id: profile.id, email: profile.email, role: profile.role, fullName: profile.full_name },
      claims: { supabaseUserId: profile.id, role: profile.role },
      authProvider: 'google',
    });
  } catch (error) {
    return mapError(ctx, error, 'AUTH_PROFILE_UNAVAILABLE', 503);
  }
}

function disabledLocalAuth(ctx: any, code = 'NOT_FOUND'): Response {
  return json(ctx, isProduction(ctx.env) ? 404 : 403, { ok: false, error: code });
}

async function localDevSession(ctx: any): Promise<Response> {
  return disabledLocalAuth(ctx, 'LOCAL_DEV_AUTH_DISABLED');
}
async function demoSession(ctx: any): Promise<Response> {
  return json(ctx, 404, { ok: false, error: 'NOT_FOUND' });
}
async function phoneAuthDisabled(ctx: any): Promise<Response> {
  return json(ctx, 503, { ok: false, error: 'PHONE_AUTH_NOT_CONFIGURED' });
}
async function hmacSessionMintDisabled(ctx: any): Promise<Response> {
  return json(ctx, 410, { ok: false, error: 'SESSION_MINTING_DISABLED', message: 'Use a verified Supabase Auth access token. The Edge gateway does not mint HMAC sessions.' });
}
async function superAdminSessionMintDisabled(ctx: any): Promise<Response> {
  return json(ctx, 403, { ok: false, error: 'SUPER_ADMIN_SESSION_MINTING_DISABLED', message: 'Super Admin uses a verified Google identity plus is_super_admin. No separate session is minted.' });
}

async function pgBlockDelete(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' });
  const listingId = String(params.listingId || '').trim();
  const blockId = String(params.blockId || '').trim();
  if (!listingId || listingId.length > 160 || !UUID.test(blockId)) return json(ctx, 400, { ok: false, error: 'INVALID_BLOCK_ID' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['provider', 'admin']);
      const owned = await client.query<any>(
        `select b.id from public.stay_blocks b
           join public.stay_units u on u.id = b.unit_id
           join public.stay_room_types rt on rt.id = u.room_type_id
           join public.stay_properties p on p.id = rt.property_id
          where p.listing_id = $1 and b.id = $2
            and (p.owner_user_id = auth.uid() or public.is_admin())
          for update of u, b`,
        [listingId, blockId],
      );
      if (!owned.rows[0]) throw new BulkHttpError(403, 'OWNED_PG_BLOCK_REQUIRED');
      const deactivated = await client.query<any>(
        `update public.stay_blocks set is_active = false where id = $1 and is_active is true returning id`,
        [blockId],
      );
      if (!deactivated.rows[0]) {
        await client.query('reset role');
        const deleted = await client.query<any>('delete from public.stay_blocks where id = $1 returning id', [blockId]);
        if (!deleted.rows[0]) throw new BulkHttpError(403, 'OWNED_PG_BLOCK_REQUIRED');
      }
      return { id: blockId, removed: true };
    });
    return json(ctx, 200, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return mapError(ctx, error, 'PG_BLOCK_REMOVE_FAILED');
  }
}

async function servicesBookingCreate(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' });
  if (authProviderOf(ctx.auth) !== 'google') return json(ctx, 403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const idempotencyKey = String(body.idempotencyKey || '').trim();
  const listingId = String(body.listingId || '').trim();
  const scheduledDate = String(body.scheduledDate || '').trim();
  const timeSlot = String(body.timeSlot || '').trim();
  const serviceAddress = String(body.serviceAddress || '').trim();
  const customerPhone = String(body.customerPhone || '').trim();
  const notes = String(body.notes || '').trim().slice(0, 2000);
  const addressNotes = String(body.addressNotes || '').trim().slice(0, 500);
  if (!UUID.test(idempotencyKey)) return json(ctx, 400, { ok: false, error: 'INVALID_IDEMPOTENCY_KEY' });
  if (!listingId) return json(ctx, 400, { ok: false, error: 'LISTING_ID_REQUIRED' });
  if (!DATE.test(scheduledDate)) return json(ctx, 400, { ok: false, error: 'INVALID_SERVICE_DATE' });
  if (!timeSlot || timeSlot.length > 60) return json(ctx, 400, { ok: false, error: 'INVALID_TIME_SLOT' });
  if (serviceAddress.length < 5 || serviceAddress.length > 500) return json(ctx, 400, { ok: false, error: 'INVALID_SERVICE_ADDRESS' });
  if (!/^\+?[0-9][0-9\s().-]{5,22}$/.test(customerPhone)) return json(ctx, 400, { ok: false, error: 'INVALID_CUSTOMER_PHONE' });
  let paymentMode = String(body.paymentMode || 'pay_after_service').trim();
  if (!['pay_after_service', 'upi_qr', 'upi_intent', 'razorpay'].includes(paymentMode)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_PAYMENT_MODE' });
  }
  const slotKey = timeSlot.toLowerCase().replace(/\s+/g, ' ');
  try {
    const created = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await loadProfile(client, ['customer']);
      if (profile.role !== 'customer') throw new BulkHttpError(403, 'CUSTOMER_SESSION_REQUIRED');
      const existing = await client.query<any>(
        `select b.*, l.title as listing_title from public.service_bookings b
           join public.listings l on l.id = b.listing_id
          where b.customer_id = auth.uid() and b.idempotency_key = $1 limit 1`,
        [idempotencyKey],
      );
      if (existing.rows[0]) {
        const replay = existing.rows[0];
        if (replay.listing_id !== listingId || String(replay.scheduled_date).slice(0, 10) !== scheduledDate || replay.time_slot !== timeSlot) {
          throw new BulkHttpError(409, 'IDEMPOTENCY_KEY_CONFLICT');
        }
        return { booking: replay, idempotent: true };
      }
      const listing = await client.query<any>(
        `select l.id, l.title, l.owner_id, l.category_id, l.subcategory, l.price, l.price_unit, l.status, l.entity_type, l.business_id
           from public.listings l where l.id = $1 limit 1`,
        [listingId],
      );
      const row = listing.rows[0];
      if (!row || row.status !== 'active' || String(row.entity_type || '').toLowerCase() !== 'service') {
        throw new BulkHttpError(404, 'SERVICE_LISTING_NOT_AVAILABLE');
      }
      if (!row.owner_id) throw new BulkHttpError(409, 'SERVICE_PROVIDER_NOT_AVAILABLE');
      const amount = Number(row.price || 0);
      if (!Number.isFinite(amount) || amount < 0) throw new BulkHttpError(409, 'SERVICE_LISTING_NOT_AVAILABLE');
      const inserted = await client.query<any>(
        `insert into public.service_bookings
          (idempotency_key, listing_id, customer_id, provider_id, category_id, subcategory,
           scheduled_date, time_slot, slot_key, service_address, address_notes, customer_phone, notes,
           status, payment_mode, payment_status, amount, amount_basis)
         values ($1,$2,auth.uid(),$3,$4,$5,$6,$7,$8,$9,nullif($10,''),$11,nullif($12,''),
                 'requested',$13,'due',$14,$15)
         returning *`,
        [idempotencyKey, listingId, row.owner_id, String(row.category_id || ''), String(row.subcategory || ''),
          scheduledDate, timeSlot, slotKey, serviceAddress, addressNotes, customerPhone, notes,
          paymentMode, amount, String(row.price_unit || 'listed price')],
      );
      const booking = inserted.rows[0];
      if (row.business_id) {
        await client.query(
          `update public.service_bookings set business_id = $1 where id = $2 and customer_id = auth.uid() and business_id is null`,
          [row.business_id, booking.id],
        );
      }
      return { booking: { ...booking, listing_title: row.title }, idempotent: false };
    });
    return json(ctx, created.idempotent ? 200 : 201, { ok: true, booking: created.booking, idempotent: created.idempotent, source: 'postgres' });
  } catch (error) {
    const pgCode = String((error as any)?.code || '');
    if (pgCode === '23505') return json(ctx, 409, { ok: false, error: 'SERVICE_SLOT_ALREADY_BOOKED' });
    return mapError(ctx, error, 'SERVICE_BOOKING_CREATE_FAILED');
  }
}

async function cancellationQuote(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const bookingId = String(jsonBody<any>(ctx.raw?.text || '').bookingId || '').trim();
  if (!bookingId) return json(ctx, 400, { ok: false, error: 'BOOKING_ID_REQUIRED' });
  try {
    const quote = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const stay = await client.query<any>(
        `select b.id, b.status, b.payment_status, b.total_paise, b.check_in, b.user_id, p.owner_user_id
           from public.bookings b
           left join public.stay_properties p on p.listing_id = b.listing_id
          where b.id = $1 and (b.user_id = auth.uid() or p.owner_user_id = auth.uid() or public.is_admin())
          limit 1`,
        [bookingId],
      );
      const service = stay.rows[0] ? null : await client.query<any>(
        `select id, status, payment_status, amount, scheduled_date, customer_id, provider_id
           from public.service_bookings
          where id = $1 and (customer_id = auth.uid() or provider_id = auth.uid() or public.is_admin())
          limit 1`,
        [bookingId],
      );
      const row = stay.rows[0] || service?.rows?.[0];
      if (!row) throw new BulkHttpError(404, 'BOOKING_NOT_FOUND');
      if (!['confirmed', 'requested', 'accepted', 'in_progress'].includes(String(row.status))) {
        throw new BulkHttpError(409, 'BOOKING_NOT_CANCELLABLE');
      }
      const start = row.check_in || row.scheduled_date;
      const hours = start ? (new Date(start).getTime() - Date.now()) / 36e5 : null;
      let refundPercent = 50;
      let policy = 'LATE_CANCELLATION_50_PERCENT';
      if (hours != null) {
        if (hours >= 48) { refundPercent = 100; policy = 'FREE_CANCELLATION_48H'; }
        else if (hours >= 24) { refundPercent = 75; policy = 'STANDARD_CANCELLATION_24H'; }
        else if (hours <= 0) { refundPercent = 0; policy = 'CANCELLATION_WINDOW_CLOSED'; }
      }
      const paid = String(row.payment_status) === 'verified';
      const total = Number(row.total_paise != null ? row.total_paise / 100 : row.amount) || 0;
      const refundableBase = paid ? total : 0;
      const refundAmount = Math.round((refundableBase * refundPercent) / 100);
      return {
        bookingId: String(row.id), policy, hoursUntilStart: hours == null ? null : Math.round(hours * 100) / 100,
        paymentStatus: row.payment_status, totalAmount: total, refundPercent, refundAmount,
        cancellationFee: refundableBase - refundAmount, requiresManualReconciliation: paid && refundAmount > 0,
      };
    });
    return json(ctx, 200, { ok: true, quote });
  } catch (error) {
    return mapError(ctx, error, 'CANCELLATION_QUOTE_FAILED');
  }
}

async function isolationBookings(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const payload = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await loadProfile(client);
      const role = String(profile.role);
      const stay = await client.query<any>(
        `select id, listing_id, status, payment_status, created_at from public.bookings
          where user_id = auth.uid() or public.is_admin()
          order by created_at desc limit 100`,
      );
      const services = await client.query<any>(
        `select id, listing_id, status, payment_status, created_at from public.service_bookings
          where customer_id = auth.uid() or provider_id = auth.uid() or public.is_admin()
          order by created_at desc limit 100`,
      );
      return { role, bookings: [...stay.rows, ...services.rows] };
    });
    return json(ctx, 200, { ok: true, ...payload });
  } catch (error) {
    return mapError(ctx, error, 'ISOLATION_BOOKINGS_UNAVAILABLE', 503);
  }
}

async function isolationAdminSummary(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const summary = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const users = await client.query<any>(`select count(*)::int as n from public.profiles`);
      const blocked = await client.query<any>(`select count(*)::int as n from public.profiles where account_status in ('suspended','blocked')`);
      const bookings = await client.query<any>(`select count(*)::int as n from public.bookings`);
      return {
        role: 'admin',
        totalUsers: users.rows[0]?.n || 0,
        blockedUsersCount: blocked.rows[0]?.n || 0,
        totalBookings: bookings.rows[0]?.n || 0,
      };
    });
    return json(ctx, 200, { ok: true, ...summary });
  } catch (error) {
    return mapError(ctx, error, 'FORBIDDEN_ADMIN_ONLY', 403);
  }
}

async function notificationsSend(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const title = String(body.title || '').trim();
  const message = String(body.message || '').trim();
  if (!title || !message) return json(ctx, 400, { ok: false, error: 'TITLE_AND_MESSAGE_REQUIRED' });
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('idempotency-key') || '').trim();
  if (idempotencyKey && (idempotencyKey.length < 8 || idempotencyKey.length > 128)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_IDEMPOTENCY_KEY' });
  }
  const targetRole = ['all_users', 'customer', 'customers', 'provider', 'providers', 'admin', 'vip_subscribers'].includes(String(body.targetRole || ''))
    ? (String(body.targetRole) === 'all' ? 'all_users' : String(body.targetRole))
    : 'all_users';
  try {
    const notification = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      if (idempotencyKey) {
        const prior = await client.query<any>(
          `select * from public.notifications where link_id = $1 and created_by = auth.uid() limit 1`,
          [`idem:${idempotencyKey}`],
        );
        if (prior.rows[0]) return { row: prior.rows[0], replayed: true };
      }
      const inserted = await client.query<any>(
        `insert into public.notifications (recipient_user_id, target_role, title, message, notif_type, link_id, created_by)
         values ($1,$2,$3,$4,$5,$6,auth.uid()) returning *`,
        [body.recipientUserId && UUID.test(String(body.recipientUserId)) ? body.recipientUserId : null,
          targetRole, title.slice(0, 160), message.slice(0, 2000), String(body.type || 'admin').slice(0, 40),
          idempotencyKey ? `idem:${idempotencyKey}` : text(body.linkId, 160)],
      );
      return { row: inserted.rows[0], replayed: false };
    });
    return json(ctx, notification.replayed ? 200 : 201, {
      ok: true, idempotentReplay: notification.replayed, notification: notification.row,
    });
  } catch (error) {
    return mapError(ctx, error, 'NOTIFICATION_SEND_FAILED');
  }
}

async function mediaFinalize(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'VERIFIED_GOOGLE_SESSION_REQUIRED' });
  const id = String(jsonBody<any>(ctx.raw?.text || '').id || '').trim();
  if (!UUID.test(id)) return json(ctx, 400, { ok: false, error: 'MEDIA_ASSET_ID_INVALID' });
  try {
    const asset = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await loadProfile(client);
      const { rows } = await client.query<any>(
        `select id, owner_id, processing_status, bucket_id, media_kind, parent_type, parent_id
           from public.media_assets where id = $1 and owner_id = auth.uid() limit 1`,
        [id],
      );
      if (!rows[0]) throw new BulkHttpError(404, 'MEDIA_ASSET_NOT_FOUND');
      const profileMedia = rows[0].parent_type === 'profile_avatar' || rows[0].parent_type === 'profile_cover';
      if (!profileMedia && !['provider', 'admin'].includes(String(profile.role))) {
        throw new BulkHttpError(403, 'MEDIA_FINALIZATION_REQUIRES_ACTIVE_PROVIDER');
      }
      return rows[0];
    });
    if (asset.processing_status === 'ready') return json(ctx, 200, { ok: true, processingStatus: 'ready' });
    return json(ctx, 503, { ok: false, error: 'MEDIA_VALIDATION_SERVER_NOT_CONFIGURED' });
  } catch (error) {
    return mapError(ctx, error, 'MEDIA_VALIDATION_FAILED', 422);
  }
}

function mapsKey(env: any): string {
  return envStr(env, 'GOOGLE_MAPS_API_KEY', 'BOS_GOOGLE_MAPS_API_KEY', 'BOS_MAPS_API_KEY');
}

async function locationsAutocomplete(ctx: any): Promise<Response> {
  const body = jsonBody<any>(ctx.raw?.text || '');
  const input = String(body.input || '').trim();
  const sessionToken = String(body.sessionToken || '');
  if (input.length < 3 || input.length > 120 || !UUID.test(sessionToken)) {
    return json(ctx, 400, { ok: false, error: 'EXTERNAL_LOCATION_QUERY_INVALID' });
  }
  const key = mapsKey(ctx.env);
  if (!key) return json(ctx, 503, { ok: false, error: 'EXTERNAL_LOCATION_PROVIDER_NOT_CONFIGURED' });
  try {
    const response = await ctx.deps.fetch('https://places.googleapis.com/v1/places:autocomplete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'suggestions.placePrediction.placeId,suggestions.placePrediction.text,suggestions.placePrediction.structuredFormat',
      },
      body: JSON.stringify({ input, includedRegionCodes: ['in'], languageCode: 'en', sessionToken }),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return json(ctx, 502, { ok: false, error: 'EXTERNAL_LOCATION_LOOKUP_FAILED' });
    const payload = await response.json();
    const suggestions = Array.isArray(payload?.suggestions) ? payload.suggestions : [];
    const places = suggestions.flatMap((entry: any) => {
      const item = entry?.placePrediction;
      const placeId = typeof item?.placeId === 'string' ? item.placeId : '';
      const textValue = typeof item?.text?.text === 'string' ? item.text.text : '';
      return placeId && textValue ? [{ placeId, text: textValue }] : [];
    }).slice(0, 5);
    return json(ctx, 200, { ok: true, provider: 'google_maps', places });
  } catch {
    return json(ctx, 502, { ok: false, error: 'EXTERNAL_LOCATION_LOOKUP_FAILED' });
  }
}

async function locationsResolve(ctx: any): Promise<Response> {
  const body = jsonBody<any>(ctx.raw?.text || '');
  const placeId = String(body.placeId || '').trim();
  const sessionToken = String(body.sessionToken || '');
  if (!/^[A-Za-z0-9_-]{5,200}$/.test(placeId) || !UUID.test(sessionToken)) {
    return json(ctx, 400, { ok: false, error: 'EXTERNAL_LOCATION_PLACE_INVALID' });
  }
  const key = mapsKey(ctx.env);
  if (!key) return json(ctx, 503, { ok: false, error: 'EXTERNAL_LOCATION_PROVIDER_NOT_CONFIGURED' });
  try {
    const response = await ctx.deps.fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(sessionToken)}`, {
      headers: {
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,addressComponents',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return json(ctx, 502, { ok: false, error: 'EXTERNAL_LOCATION_LOOKUP_FAILED' });
    const place = await response.json();
    return json(ctx, 200, { ok: true, provider: 'google_maps', place });
  } catch {
    return json(ctx, 502, { ok: false, error: 'EXTERNAL_LOCATION_LOOKUP_FAILED' });
  }
}

async function genericRazorpayWebhook(ctx: any): Promise<Response> {
  const webhookSecret = envStr(ctx.env, 'RAZORPAY_WEBHOOK_SECRET');
  if (!webhookSecret) return json(ctx, 503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' });
  if (!ctx.raw || !ctx.raw.bytes?.length) return json(ctx, 400, { ok: false, error: 'RAW_WEBHOOK_BODY_REQUIRED' });
  const expected = await hmacHex(webhookSecret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-razorpay-signature') || ''), expected)) {
    return json(ctx, 401, { ok: false, error: 'INVALID_WEBHOOK_SIGNATURE' });
  }
  const body = jsonBody<any>(ctx.raw.text);
  const event = String(body.event || '').trim();
  const entity = body.payload?.payment?.entity || body.payload?.refund?.entity || {};
  const orderId = String(entity.order_id || '').trim();
  const providerReference = String(entity.id || '').trim();
  const lookupReference = event === 'refund.processed' ? String(entity.payment_id || '').trim() || providerReference : providerReference;
  const amountPaise = Number(entity.amount);
  if (!event || !providerReference || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return json(ctx, 400, { ok: false, error: 'INVALID_PROVIDER_EVENT' });
  }
  const eventType = event === 'payment.captured' ? 'payment.captured'
    : event === 'payment.failed' ? 'payment.failed'
      : event === 'refund.processed' ? 'refund.succeeded' : '';
  if (!eventType) return json(ctx, 202, { ok: true, ignored: true, event });
  const eventId = `razorpay:${event}:${providerReference}`;
  try {
    const settled = await ctx.deps.withTransaction({ role: 'service_role' }, async (client: SqlClient) => {
      const pg = await client.query<any>(
        `select public.pg_razorpay_settle_verified_payment($1,$2,$3,$4,$5,$6) as result`,
        [eventId, orderId, eventType, lookupReference, amountPaise, expected],
      );
      const pgResult = normalizeJson<any>(pg.rows[0]?.result);
      if (pgResult && pgResult.ok !== false && (pgResult.settled || pgResult.status || pgResult.replayed)) return { module: 'pg', ...pgResult };
      const stay = await client.query<any>(
        `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
        [eventId, eventType, 'razorpay', null, orderId || null, providerReference, amountPaise, expected],
      );
      return { module: 'stay', ...(normalizeJson<any>(stay.rows[0]?.payload) || {}) };
    });
    return json(ctx, 200, { ok: true, ...settled, verified: eventType === 'payment.captured' });
  } catch (error) {
    return mapError(ctx, error, 'PAYMENT_SETTLEMENT_FAILED');
  }
}

async function razorpayCreateOrder(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const keyId = envStr(ctx.env, 'RAZORPAY_KEY_ID');
  const keySecret = envStr(ctx.env, 'RAZORPAY_KEY_SECRET');
  const webhookSecret = envStr(ctx.env, 'RAZORPAY_WEBHOOK_SECRET');
  if (!keyId || !keySecret) return json(ctx, 503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' });
  if (!webhookSecret) return json(ctx, 503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const bookingId = String(body.bookingId || '').trim();
  if (!bookingId) return json(ctx, 400, { ok: false, error: 'BOOKING_ID_REQUIRED' });
  const clientAmount = Number(body.amountPaise);
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  try {
    const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer', 'admin']);
      const { rows } = await client.query<any>(
        `select id, user_id, total_paise, payment_status, payload->>'source' as source
           from public.bookings
          where id = $1 and (user_id = auth.uid() or public.is_admin()) limit 1`,
        [bookingId],
      );
      return rows[0] || null;
    });
    if (!booking) return json(ctx, 404, { ok: false, error: 'BOOKING_NOT_FOUND' });
    if (['verified', 'refunded'].includes(String(booking.payment_status))) {
      return json(ctx, 409, { ok: false, error: 'BOOKING_ALREADY_SETTLED' });
    }
    const amountPaise = Number(booking.total_paise);
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
      return json(ctx, 409, { ok: false, error: 'PG_AMOUNT_NOT_CONFIGURED' });
    }
    if (Number.isInteger(clientAmount) && clientAmount !== amountPaise) {
      return json(ctx, 400, { ok: false, error: 'PAYMENT_AMOUNT_MISMATCH' });
    }
    if (String(booking.source || '') !== 'pg_booking') {
      return json(ctx, 409, {
        ok: false,
        error: 'MODULE_PAYMENT_ROUTE_REQUIRED',
        message: 'Use the module payment-intent route bound to this booking. This order path persists only PG bookings through pg_create_payment_intent.',
      });
    }
    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
      return json(ctx, 400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' });
    }
    const auth = btoa(`${keyId}:${keySecret}`);
    const response = await ctx.deps.fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: `bos_${bookingId}`.slice(0, 40) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return json(ctx, 502, { ok: false, error: 'RAZORPAY_ORDER_FAILED' });
    const payload = await response.json();
    const razorpayOrderId = String(payload?.id || '').trim();
    if (!razorpayOrderId) return json(ctx, 502, { ok: false, error: 'RAZORPAY_ORDER_FAILED' });
    const persisted = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['customer']);
      await client.setRole('service_role', ctx.auth.id);
      const { rows } = await client.query<any>(
        `select public.pg_create_payment_intent($1,$2,$3,$4,$5,$6) as result`,
        [bookingId, 'razorpay', idempotencyKey, '', 'BookOurSpace', razorpayOrderId],
      );
      return normalizeJson<any>(rows[0]?.result) || {};
    });
    return json(ctx, persisted.replayed ? 200 : 201, {
      ok: true,
      intentId: persisted.intentId || null,
      razorpayOrderId,
      amountPaise,
      amountInPaise: amountPaise,
      amount: amountPaise / 100,
      currency: 'INR',
      keyId,
      bookingId,
      source: 'postgres',
      ...persisted,
    });
  } catch (error) {
    return mapError(ctx, error, 'RAZORPAY_ORDER_FAILED', 502);
  }
}

async function razorpayVerify(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const secret = envStr(ctx.env, 'RAZORPAY_KEY_SECRET');
  if (!secret) return json(ctx, 503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const orderId = String(body.razorpay_order_id || '').trim();
  const paymentId = String(body.razorpay_payment_id || '').trim();
  const signature = String(body.razorpay_signature || '').trim();
  if (!orderId || !paymentId || !signature) return json(ctx, 400, { ok: false, error: 'INVALID_PAYMENT_SIGNATURE' });
  const expected = await hmacHex(secret, `${orderId}|${paymentId}`);
  if (!timingSafeEqualHex(signature, expected)) return json(ctx, 401, { ok: false, error: 'INVALID_PAYMENT_SIGNATURE' });
  return json(ctx, 409, {
    ok: false, error: 'PROVIDER_SETTLEMENT_REQUIRED',
    message: 'Checkout HMAC is not settlement. Wait for the signed Razorpay webhook before treating the booking as paid.',
  });
}

async function razorpayHistory(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const rows = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const { rows } = await client.query<any>(
        `select id, booking_id, provider, status, amount_paise, created_at
           from public.payment_intents
          where created_by = auth.uid() or public.is_admin()
          order by created_at desc limit 50`,
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, intents: rows });
  } catch (error) {
    return mapError(ctx, error, 'PAYMENT_HISTORY_UNAVAILABLE', 503);
  }
}

async function razorpayOrderStatus(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const orderId = String(params.orderId || '').trim();
  if (!orderId) return json(ctx, 400, { ok: false, error: 'INVALID_ORDER_ID' });
  try {
    const row = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client);
      const { rows } = await client.query<any>(
        `select id, booking_id, provider, status, amount_paise, provider_order_id
           from public.payment_intents
          where provider_order_id = $1 and (created_by = auth.uid() or public.is_admin())
          limit 1`,
        [orderId],
      );
      return rows[0] || null;
    });
    if (!row) return json(ctx, 404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' });
    return json(ctx, 200, { ok: true, intent: row, verified: row.status === 'verified' });
  } catch (error) {
    return mapError(ctx, error, 'PAYMENT_STATUS_UNAVAILABLE', 503);
  }
}

async function paymentsCreateIntent(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  return json(ctx, 503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED', message: 'Use module payment-intent routes bound to a server-priced booking.' });
}

async function paymentsWebhookSettle(ctx: any): Promise<Response> {
  return json(ctx, 410, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED', message: 'Settlement must be confirmed by an independently verified payment provider webhook.' });
}

async function paymentsVerifyUpi(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const intentId = String(body.intentId || '').trim();
  const utr = String(body.utrNumber || '').trim().replace(/\s+/g, '');
  if (!intentId || !utr) return json(ctx, 400, { ok: false, error: 'PAYMENT_REFERENCE_REQUIRED' });
  return json(ctx, 200, { ok: true, verified: false, status: 'pending_provider_reconciliation', intentId });
}

async function paymentsWebhookAlias(ctx: any): Promise<Response> {
  return genericRazorpayWebhook(ctx);
}

async function smsSend(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
    });
  } catch (error) {
    return mapError(ctx, error, 'ADMIN_REQUIRED', 403);
  }
  return json(ctx, 503, { ok: false, error: 'SMS_PROVIDER_NOT_CONFIGURED' });
}

async function aiQuickBook(ctx: any): Promise<Response> {
  return json(ctx, 503, { ok: false, error: 'AI_PROVIDER_NOT_CONFIGURED' });
}

async function billingRecords(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const records = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const { rows } = await client.query<any>(
        `select id, booking_id, amount_paise, status, created_at from public.payment_intents
          where public.is_admin() order by created_at desc limit 100`,
      );
      return rows;
    });
    return json(ctx, 200, { ok: true, records });
  } catch (error) {
    return mapError(ctx, error, 'BILLING_UNAVAILABLE', 503);
  }
}

async function billingRunCycle(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
      if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
    });
  } catch (error) {
    return mapError(ctx, error, 'SUPER_ADMIN_REQUIRED', 403);
  }
  return json(ctx, 409, { ok: false, error: 'BILLING_CYCLE_REQUIRES_OWNER_APPROVAL' });
}

async function passesVerify(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const code = String(jsonBody<any>(ctx.raw?.text || '').passCode || jsonBody<any>(ctx.raw?.text || '').code || '').trim();
  if (!code) return json(ctx, 400, { ok: false, error: 'PASS_CODE_REQUIRED' });
  return json(ctx, 410, { ok: false, error: 'MOVIES_V1_DISPLAY_ONLY', message: 'Movie pass verification is disabled with Movies V1 booking.' });
}

async function superAdminAuditVerify(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await loadProfile(client, ['admin']);
      const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
      if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
      const events = await client.query<any>(`select count(*)::int as n from public.super_admin_audit_events`);
      const total = events.rows[0]?.n || 0;
      return {
        chainValid: false, valid: false, chainStatus: total === 0 ? 'empty' : 'unverified_local',
        total, genesisRootHash: 'GENESIS', latestChainHash: total === 0 ? 'NO_AUDIT_RECORDS' : 'UNVERIFIED',
        message: total === 0
          ? 'No cryptographic audit records are present; chain verification is unavailable.'
          : 'Local count only. Hosted chain verification is not claimed.',
      };
    });
    return json(ctx, 200, { ok: true, ...result });
  } catch (error) {
    return mapError(ctx, error, 'AUDIT_VERIFY_FAILED');
  }
}

async function superAdminBookingsAction(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim();
  if (reason.length < 5 || reason.length > 500) return json(ctx, 400, { ok: false, error: 'AUDIT_REASON_REQUIRED' });
  const bookingId = String(body.bookingId || '').trim();
  const action = String(body.action || '').trim();
  if (!bookingId || !['cancel', 'complete', 'note'].includes(action)) return json(ctx, 400, { ok: false, error: 'INVALID_BOOKING_ACTION' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
      if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
      await client.query(
        `insert into public.super_admin_audit_events (actor_user_id, action, outcome, target_id, reason, detail)
         select auth.uid(), $1, 'succeeded', $2, $3, $4::jsonb
          where public.is_current_user_super_admin()`,
        [`bookings.${action}`, bookingId, reason, JSON.stringify({ source: 'edge_gateway' })],
      );
      if (action === 'note') return { bookingId, action, noted: true };
      throw new BulkHttpError(409, 'SUPER_ADMIN_BOOKING_MUTATION_REQUIRES_MODULE_RPC');
    });
    return json(ctx, 200, { ok: true, ...result });
  } catch (error) {
    return mapError(ctx, error, 'PLATFORM_OPERATION_FAILED');
  }
}

function ownerGatedDatabaseOp(code: string) {
  return async (ctx: any): Promise<Response> => {
    if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
    try {
      await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
        const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
        if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
        await client.query(
          `insert into public.super_admin_audit_events (actor_user_id, action, outcome, target_id, reason, detail)
           select auth.uid(), $1, 'rejected', null, $2, $3::jsonb
            where public.is_current_user_super_admin()`,
          [code, 'Hosted database operations are owner-gated and are not executed from Edge.',
            JSON.stringify({ refused: true, source: 'edge_gateway' })],
        );
      });
    } catch (error) {
      return mapError(ctx, error, 'SUPER_ADMIN_REQUIRED', 403);
    }
    return json(ctx, 403, { ok: false, error: 'HOSTED_DATABASE_OPERATION_FORBIDDEN', operation: code });
  };
}

export const REMAINING_ROUTE_INVENTORY: ReadonlyArray<readonly [string, string]> = [
  ['POST', '/api/admin/ads/:id/archive'],
  ['GET', '/api/admin/ads/:id/audit'],
  ['POST', '/api/admin/ads/:id/pause'],
  ['POST', '/api/admin/ads/:id/publish'],
  ['POST', '/api/admin/ads/:id/restore'],
  ['PATCH', '/api/admin/ads/:id'],
  ['GET', '/api/admin/ads'],
  ['POST', '/api/admin/ads'],
  ['POST', '/api/admin/login-branding/publish'],
  ['POST', '/api/admin/login-branding/restore'],
  ['POST', '/api/admin/login-branding/upload'],
  ['GET', '/api/admin/login-branding'],
  ['PUT', '/api/admin/login-branding'],
  ['GET', '/api/admin/movies/records'],
  ['GET', '/api/ads'],
  ['POST', '/api/ai/quick-book'],
  ['POST', '/api/auth/google/authenticate'],
  ['GET', '/api/auth/google/url'],
  ['POST', '/api/auth/local-dev/session'],
  ['POST', '/api/auth/phone/authenticate'],
  ['POST', '/api/auth/phone/local/request'],
  ['POST', '/api/auth/phone/local/verify'],
  ['PATCH', '/api/auth/phone/profile'],
  ['POST', '/api/auth/session'],
  ['POST', '/api/auth/super-admin/session'],
  ['GET', '/api/billing/records'],
  ['POST', '/api/billing/run-cycle'],
  ['POST', '/api/bookings/cancellation-quote'],
  ['POST', '/api/dev/demo-session'],
  ['GET', '/api/isolation/admin-summary'],
  ['GET', '/api/isolation/bookings'],
  ['POST', '/api/locations/external/autocomplete'],
  ['POST', '/api/locations/external/resolve'],
  ['GET', '/api/login-branding'],
  ['POST', '/api/media/finalize'],
  ['POST', '/api/movies/screens/:screenId/owner'],
  ['PUT', '/api/movies/screens'],
  ['PUT', '/api/movies/showtimes/:screenId'],
  ['POST', '/api/movies/showtimes/sync'],
  ['GET', '/api/movies/showtimes'],
  ['PATCH', '/api/movies/support/:ticketId'],
  ['POST', '/api/movies/support'],
  ['POST', '/api/notifications/send'],
  ['POST', '/api/passes/verify'],
  ['POST', '/api/payments/create-intent'],
  ['POST', '/api/payments/razorpay/create-order'],
  ['GET', '/api/payments/razorpay/history'],
  ['GET', '/api/payments/razorpay/order-status/:orderId'],
  ['POST', '/api/payments/razorpay/verify'],
  ['POST', '/api/payments/razorpay/webhook'],
  ['POST', '/api/payments/verify-upi'],
  ['POST', '/api/payments/webhook-settle'],
  ['POST', '/api/payments/webhook'],
  ['DELETE', '/api/provider/pg/listings/:listingId/blocks/:blockId'],
  ['POST', '/api/services/bookings'],
  ['POST', '/api/sms/send'],
  ['GET', '/api/super-admin/audit-logs/verify'],
  ['POST', '/api/super-admin/bookings/action'],
  ['POST', '/api/super-admin/database/backup-snapshot'],
  ['POST', '/api/super-admin/database/dry-run-migration'],
  ['POST', '/api/super-admin/database/rollback-snapshot'],
  ['POST', '/api/super-admin/retention/execute'],
];

export const remainingRoutes: BulkRoute[] = [
  { method: 'GET', pattern: /^\/api\/ads\/?$/i, handler: adsPublic, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/ads\/?$/i, handler: adsAdminList, names: [] },
  { method: 'POST', pattern: /^\/api\/admin\/ads\/?$/i, handler: adsCreate, names: [] },
  { method: 'PATCH', pattern: /^\/api\/admin\/ads\/([^/]+)\/?$/i, handler: adsPatch, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/ads\/([^/]+)\/publish\/?$/i, handler: adsTransition('publish'), names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/ads\/([^/]+)\/pause\/?$/i, handler: adsTransition('pause'), names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/ads\/([^/]+)\/archive\/?$/i, handler: adsTransition('archive'), names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/ads\/([^/]+)\/restore\/?$/i, handler: adsTransition('restore'), names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/ads\/([^/]+)\/audit\/?$/i, handler: adsAudit, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/login-branding\/?$/i, handler: loginBrandingPublic, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/login-branding\/?$/i, handler: loginBrandingAdminGet, names: [] },
  { method: 'PUT', pattern: /^\/api\/admin\/login-branding\/?$/i, handler: loginBrandingPut, names: [] },
  { method: 'POST', pattern: /^\/api\/admin\/login-branding\/publish\/?$/i, handler: loginBrandingPublish, names: [] },
  { method: 'POST', pattern: /^\/api\/admin\/login-branding\/restore\/?$/i, handler: loginBrandingRestore, names: [] },
  { method: 'POST', pattern: /^\/api\/admin\/login-branding\/upload\/?$/i, handler: loginBrandingUpload, names: [] },
  { method: 'GET', pattern: /^\/api\/movies\/showtimes\/?$/i, handler: moviesShowtimesGet, names: [] },
  { method: 'PUT', pattern: /^\/api\/movies\/showtimes\/([^/]+)\/?$/i, handler: moviesShowtimesPut, names: ['screenId'] },
  { method: 'POST', pattern: /^\/api\/movies\/showtimes\/sync\/?$/i, handler: moviesShowtimesSync, names: [] },
  { method: 'PUT', pattern: /^\/api\/movies\/screens\/?$/i, handler: moviesScreensPut, names: [] },
  { method: 'POST', pattern: /^\/api\/movies\/screens\/([^/]+)\/owner\/?$/i, handler: moviesScreenOwner, names: ['screenId'] },
  { method: 'GET', pattern: /^\/api\/admin\/movies\/records\/?$/i, handler: moviesAdminRecords, names: [] },
  { method: 'POST', pattern: /^\/api\/movies\/support\/?$/i, handler: moviesSupportCreate, names: [] },
  { method: 'PATCH', pattern: /^\/api\/movies\/support\/([^/]+)\/?$/i, handler: moviesSupportPatch, names: ['ticketId'] },
  { method: 'GET', pattern: /^\/api\/auth\/google\/url\/?$/i, handler: googleAuthUrl, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/google\/authenticate\/?$/i, handler: googleAuthenticate, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/local-dev\/session\/?$/i, handler: localDevSession, names: [] },
  { method: 'POST', pattern: /^\/api\/dev\/demo-session\/?$/i, handler: demoSession, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/phone\/authenticate\/?$/i, handler: phoneAuthDisabled, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/phone\/local\/request\/?$/i, handler: phoneAuthDisabled, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/phone\/local\/verify\/?$/i, handler: phoneAuthDisabled, names: [] },
  { method: 'PATCH', pattern: /^\/api\/auth\/phone\/profile\/?$/i, handler: phoneAuthDisabled, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/session\/?$/i, handler: hmacSessionMintDisabled, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/super-admin\/session\/?$/i, handler: superAdminSessionMintDisabled, names: [] },
  { method: 'DELETE', pattern: /^\/api\/provider\/pg\/listings\/([^/]+)\/blocks\/([^/]+)\/?$/i, handler: pgBlockDelete, names: ['listingId', 'blockId'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/?$/i, handler: servicesBookingCreate, names: [] },
  { method: 'POST', pattern: /^\/api\/bookings\/cancellation-quote\/?$/i, handler: cancellationQuote, names: [] },
  { method: 'GET', pattern: /^\/api\/isolation\/bookings\/?$/i, handler: isolationBookings, names: [] },
  { method: 'GET', pattern: /^\/api\/isolation\/admin-summary\/?$/i, handler: isolationAdminSummary, names: [] },
  { method: 'POST', pattern: /^\/api\/notifications\/send\/?$/i, handler: notificationsSend, names: [] },
  { method: 'POST', pattern: /^\/api\/media\/finalize\/?$/i, handler: mediaFinalize, names: [] },
  { method: 'POST', pattern: /^\/api\/locations\/external\/autocomplete\/?$/i, handler: locationsAutocomplete, names: [] },
  { method: 'POST', pattern: /^\/api\/locations\/external\/resolve\/?$/i, handler: locationsResolve, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/razorpay\/webhook\/?$/i, handler: genericRazorpayWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/webhook\/?$/i, handler: paymentsWebhookAlias, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/razorpay\/create-order\/?$/i, handler: razorpayCreateOrder, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/razorpay\/verify\/?$/i, handler: razorpayVerify, names: [] },
  { method: 'GET', pattern: /^\/api\/payments\/razorpay\/history\/?$/i, handler: razorpayHistory, names: [] },
  { method: 'GET', pattern: /^\/api\/payments\/razorpay\/order-status\/([^/]+)\/?$/i, handler: razorpayOrderStatus, names: ['orderId'] },
  { method: 'POST', pattern: /^\/api\/payments\/create-intent\/?$/i, handler: paymentsCreateIntent, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/webhook-settle\/?$/i, handler: paymentsWebhookSettle, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/verify-upi\/?$/i, handler: paymentsVerifyUpi, names: [] },
  { method: 'POST', pattern: /^\/api\/sms\/send\/?$/i, handler: smsSend, names: [] },
  { method: 'POST', pattern: /^\/api\/ai\/quick-book\/?$/i, handler: aiQuickBook, names: [] },
  { method: 'GET', pattern: /^\/api\/billing\/records\/?$/i, handler: billingRecords, names: [] },
  { method: 'POST', pattern: /^\/api\/billing\/run-cycle\/?$/i, handler: billingRunCycle, names: [] },
  { method: 'POST', pattern: /^\/api\/passes\/verify\/?$/i, handler: passesVerify, names: [] },
  { method: 'GET', pattern: /^\/api\/super-admin\/audit-logs\/verify\/?$/i, handler: superAdminAuditVerify, names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/bookings\/action\/?$/i, handler: superAdminBookingsAction, names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/database\/backup-snapshot\/?$/i, handler: ownerGatedDatabaseOp('backup-snapshot'), names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/database\/dry-run-migration\/?$/i, handler: ownerGatedDatabaseOp('dry-run-migration'), names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/database\/rollback-snapshot\/?$/i, handler: ownerGatedDatabaseOp('rollback-snapshot'), names: [] },
  { method: 'POST', pattern: /^\/api\/super-admin\/retention\/execute\/?$/i, handler: ownerGatedDatabaseOp('retention-execute'), names: [] },
];
