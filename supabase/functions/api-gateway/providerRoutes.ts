import {
  type BulkRoute, type SqlClient, BulkHttpError, json, jsonBody, mapError,
  authProviderOf, findEmbeddedDataUrl, UUID,
} from './bulkShared.ts';

const PROVIDER_MODULES = new Set(['pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies']);
const LISTING_STATUS = new Set(['pending_approval', 'active', 'rejected', 'expired', 'archived']);
const PROVIDER_SETTABLE_STATUS = new Set(['pending_approval', 'archived']);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9][0-9\s().-]{5,22}$/;

const PROVIDER_ERROR_STATUS: Record<string, number> = {
  VERIFIED_GOOGLE_IDENTITY_REQUIRED: 403, VERIFIED_GOOGLE_EMAIL_REQUIRED: 401,
  PROFILE_IDENTITY_CONFLICT_OR_INACTIVE: 403, PROFILE_INACTIVE: 403,
  PROVIDER_REGISTRATION_CUSTOMER_REQUIRED: 409, PROVIDER_ALREADY_ACTIVE: 409,
  INVALID_REGISTRATION_REQUEST_ID: 400, INVALID_PROVIDER_KIND: 400,
  INVALID_SERVICE_CATEGORY_SELECTION: 400, INVALID_EXPERIENCE_YEARS: 400,
  INVALID_SERVICE_AREA: 400, INVALID_AVAILABILITY: 400, INVALID_PROVIDER_REGISTRATION: 400,
  PROVIDER_REGISTRATION_CONFLICT: 409, PROVIDER_REGISTRATION_REQUEST_ID_CONFLICT: 409,
  PROVIDER_REGISTRATION_NOT_FOUND: 404, INVALID_REVIEW_DECISION: 400,
  INVALID_REGISTRATION_ID: 400,
  PROVIDER_REGISTRATION_ALREADY_REVIEWED: 409,
  FORBIDDEN_ADMIN_REQUIRED: 403, FORBIDDEN_PROVIDER_ROLE_REQUIRED: 403,
  VERIFIED_AUTH_ID_REQUIRED: 401, ACTIVE_PROFILE_REQUIRED: 403, SESSION_ROLE_MISMATCH: 403,
  LISTING_NOT_FOUND: 404, LISTING_ID_CONFLICT: 409, INVALID_LISTING_FIELDS: 400,
  INVALID_LISTING_PRICE: 400, INVALID_LISTING_STATUS: 400, INVALID_PROVIDER_AVAILABILITY: 400,
  FORBIDDEN_NOT_LISTING_OWNER: 403, FORBIDDEN_OWNER_ASSIGNMENT: 403, INVALID_LISTING_OWNER: 400,
  FORBIDDEN_VERIFICATION_FIELD: 403, FORBIDDEN_BUSINESS_CONTEXT: 403,
  FORBIDDEN_ADMIN_APPROVAL_REQUIRED: 403, LISTING_REVIEW_STATE_CONFLICT: 409,
  LISTING_REVIEW_ENDPOINT_REQUIRED: 409, CONCURRENT_MODIFICATION: 409,
  MOVIES_MODULE_DISPLAY_ONLY: 409, ACTIVE_PROVIDER_REQUIRED: 400,
  SUPER_ADMIN_REQUIRED: 403, LISTING_ASSIGNMENT_REQUIRED: 403,
  MEDIA_OBJECT_REFERENCE_REQUIRED: 400, LISTING_REPOSITORY_ERROR: 500,
  SESSION_ROLE_MISMATCH_DB: 403, FORBIDDEN: 403,
};

function sendProviderError(ctx: any, error: unknown): Response {
  if (error instanceof BulkHttpError) return json(ctx, error.status, { ok: false, error: error.code });
  const code = String((error as any)?.code || '');
  const message = String((error as any)?.message || '');
  for (const [needle, status] of Object.entries(PROVIDER_ERROR_STATUS)) {
    if (message.includes(needle)) return json(ctx, status, { ok: false, error: needle });
  }
  for (const needle of Object.keys(PROVIDER_ERROR_STATUS)) {
    if (code === needle) return json(ctx, PROVIDER_ERROR_STATUS[needle], { ok: false, error: needle });
  }
  if (code === '23505') return json(ctx, 409, { ok: false, error: 'LISTING_ID_CONFLICT' });
  if (code === '42501' || /row-level security/.test(message)) return json(ctx, 403, { ok: false, error: 'FORBIDDEN' });
  if (code === '23514' && message.includes('listings_price_range_check')) {
    return json(ctx, 400, { ok: false, error: 'INVALID_LISTING_PRICE' });
  }
  return json(ctx, 500, { ok: false, error: 'LISTING_REPOSITORY_ERROR' });
}

function safeText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function asPayload(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function isMovieListing(categoryId: string, entityType: string): boolean {
  return entityType.toLowerCase() === 'movie' || /(^|[-_])(movie|movies|cinema|showtimes?)([-_]|$)/i.test(categoryId);
}

function defaultEntityType(categoryId: string): string {
  const id = categoryId.toLowerCase();
  if (/(pg|hostel|co-living|coliving|room|flat|hotel|stay|resort|villa)/.test(id)) return 'property';
  if (/(venue|banquet|hall|turf|ground|studio)/.test(id)) return 'venue';
  if (/(class|course|tuition|coaching|academy)/.test(id)) return 'course';
  if (/(movie|cinema|show)/.test(id)) return 'movie';
  if (/(service|salon|plumb|electric|clean|repair|carpent|paint|packer|pest)/.test(id)) return 'service';
  return 'listing';
}

function normalizeStringList(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value) {
    const text = safeText(entry);
    if (!text || text.length > maxLength) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
    if (result.length >= maxItems) break;
  }
  return result;
}

function rejectEmbeddedMedia(value: unknown): void {
  const path = findEmbeddedDataUrl(value);
  if (path) {
    throw new BulkHttpError(400, 'MEDIA_OBJECT_REFERENCE_REQUIRED', `Embedded media data is not stored in PostgreSQL (${path}).`);
  }
}

function cleanPayload(value: unknown): Record<string, unknown> {
  const reserved = /^(id|title|categoryId|category_id|subcategory|entityType|entity_type|price|priceUnit|price_unit|status|isFeatured|is_featured|isVerified|is_verified|verified|verifiedAt|verifiedBy|verified_by|providerAvailabilityStatus|provider_availability_status|provider|providerId|providerName|providerPhone|providerRating|rating|reviewCount|reviews|verifiedCustomer|ownerId|owner_id|ownerUserId|userId|requestId|moderation|reviewedBy|reviewedAt)$/i;
  const visit = (item: unknown, depth: number): unknown => {
    if (depth > 8 || item === null || typeof item !== 'object') return item;
    if (Array.isArray(item)) return item.map((entry) => visit(entry, depth + 1));
    return Object.fromEntries(
      Object.entries(item as Record<string, unknown>)
        .filter(([key]) => !reserved.test(key))
        .map(([key, entry]) => [key, visit(entry, depth + 1)]),
    );
  };
  return visit(value, 0) as Record<string, unknown>;
}

function mergeReadyPublicListingMedia(payload: unknown, references: unknown): Record<string, unknown> {
  const cleaned = cleanPayload(payload);
  const existing = Array.isArray(cleaned.images)
    ? cleaned.images.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    : [];
  const media = Array.isArray(references)
    ? references.filter((value): value is string => (
      typeof value === 'string'
      && /^storage:\/\/bos-public-media\/[^?#\\\u0000-\u001f\u007f]+$/.test(value)
      && !value.includes('..') && !value.slice('storage://'.length).includes('//')
    ))
    : [];
  if (!media.length) return cleaned;
  cleaned.images = [...new Set([...existing, ...media])].slice(0, 20);
  return cleaned;
}

function toRecord(row: any) {
  const payload = asPayload(row.payload);
  const provider = asPayload(payload.provider);
  const images = typeof row.public_media_images === 'string'
    ? (() => { try { return JSON.parse(row.public_media_images); } catch { return []; } })()
    : row.public_media_images;
  return {
    id: String(row.id),
    title: String(row.title || ''),
    categoryId: String(row.category_id || ''),
    subcategory: String(row.subcategory || ''),
    entityType: String(row.entity_type || 'listing'),
    price: Number(row.price || 0),
    priceUnit: String(row.price_unit || 'quote'),
    providerId: safeText(provider.id, `prov-${String(row.owner_id || '').slice(0, 8).toLowerCase()}`),
    ownerUserId: String(row.owner_id || ''),
    providerName: safeText(row.provider_name, safeText(provider.name)),
    providerPhone: String(row.provider_phone || ''),
    status: String(row.status || 'pending_approval'),
    isFeatured: payload.isFeatured === true,
    isVerified: row.is_verified === true,
    providerAvailabilityStatus: row.provider_availability_status === 'available' || row.provider_availability_status === 'unavailable'
      ? row.provider_availability_status : 'not_reported',
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at || ''),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at || ''),
    payload: mergeReadyPublicListingMedia(payload, images),
  };
}

function toRegistration(row: any) {
  return {
    id: String(row.id), requestId: String(row.request_id), userId: String(row.user_id),
    providerType: String(row.provider_type), businessName: String(row.business_name),
    contactPhone: String(row.contact_phone), city: String(row.city), area: String(row.area),
    providerKind: row.provider_kind === 'business' ? 'business' : 'individual',
    serviceCategories: Array.isArray(row.service_categories) ? row.service_categories.map(String) : [],
    skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
    experienceYears: row.experience_years == null ? null : Number(row.experience_years),
    serviceArea: row.service_area == null ? null : String(row.service_area),
    pricingNote: row.pricing_note == null ? null : String(row.pricing_note),
    availability: asPayload(row.availability),
    status: String(row.status),
    reviewNote: row.review_note == null ? null : String(row.review_note),
    reviewedBy: row.reviewed_by == null ? null : String(row.reviewed_by),
    reviewedAt: row.reviewed_at == null ? null : (row.reviewed_at instanceof Date ? row.reviewed_at.toISOString() : String(row.reviewed_at)),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

async function activeProfile(client: SqlClient, roles?: string[]) {
  const { rows } = await client.query<any>(
    `select id, email, full_name, phone, role, account_status
       from public.profiles where id = auth.uid() limit 1`,
  );
  const profile = rows[0];
  if (!profile || profile.account_status !== 'active') throw new BulkHttpError(403, 'ACTIVE_PROFILE_REQUIRED');
  if (roles && !roles.includes(String(profile.role))) throw new BulkHttpError(403, String(roles[0] === 'admin' ? 'FORBIDDEN_ADMIN_REQUIRED' : 'FORBIDDEN_PROVIDER_ROLE_REQUIRED'));
  return profile;
}

async function isSuperAdmin(client: SqlClient): Promise<boolean> {
  const { rows } = await client.query<any>('select public.is_current_user_super_admin() as is_super_admin');
  return rows[0]?.is_super_admin === true;
}

async function assertAdminAssignment(client: SqlClient, row: any, listingId: string): Promise<void> {
  const { rows } = await client.query<any>(
    `select public.live_edit_admin_can_edit(
       public.live_edit_listing_module($1, $2), $1, $3) as allowed`,
    [String(row.category_id || ''), String(row.entity_type || ''), listingId],
  );
  if (rows[0]?.allowed !== true) throw new BulkHttpError(403, 'LISTING_ASSIGNMENT_REQUIRED');
}

async function fetchRecordById(client: SqlClient, id: string) {
  const { rows } = await client.query<any>(
    `select l.*, p.full_name as provider_name, p.phone as provider_phone,
            coalesce(media.images, '[]'::jsonb) as public_media_images
       from public.listings l
       left join public.profiles p on p.id = l.owner_id
       left join lateral (
         select jsonb_agg(
                  'storage://' || asset.bucket_id || '/' || asset.object_path
                  order by asset.display_order, asset.created_at, asset.id
                ) as images
           from public.media_assets asset
          where asset.owner_id = l.owner_id
            and asset.parent_type = 'provider_listing'
            and asset.parent_id = l.id
            and asset.bucket_id = 'bos-public-media'
            and asset.privacy = 'public'
            and asset.processing_status = 'ready'
       ) media on true
      where l.id = $1
      limit 1`,
    [id],
  );
  return rows[0] || null;
}

const PROFILE_SELECT = `select id, email, full_name, role, account_status, avatar_url
   from private.provision_google_profile($1, $2, $3)`;

function googleActorOf(ctx: any): { ok: true; id: string; email: string; name: string; avatarUrl: string; googleSub: string } | { ok: false; response: Response } {
  if (!ctx.auth) return { ok: false, response: json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' }) };
  if (authProviderOf(ctx.auth) !== 'google' || !UUID.test(String(ctx.auth.id || ''))) {
    return { ok: false, response: json(ctx, 403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }) };
  }
  const email = String(ctx.auth.email || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, response: json(ctx, 401, { ok: false, error: 'VERIFIED_GOOGLE_EMAIL_REQUIRED' }) };
  const meta = ctx.auth.user_metadata || {};
  return {
    ok: true, id: String(ctx.auth.id), email,
    name: String(meta.full_name || meta.name || '').trim().slice(0, 160),
    avatarUrl: String(meta.avatar_url || meta.picture || '').trim().slice(0, 600),
    googleSub: String(meta.provider_id || meta.sub || ctx.auth.id).slice(0, 200),
  };
}

async function registrationSubmit(ctx: any): Promise<Response> {
  const guard = googleActorOf(ctx);
  if (!guard.ok) return guard.response;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const requestId = safeText(body.requestId ?? body.idempotencyKey);
  if (!UUID.test(requestId)) return json(ctx, 400, { ok: false, error: 'INVALID_REGISTRATION_REQUEST_ID' });
  const providerType = safeText(body.providerType);
  const businessName = safeText(body.businessName);
  const contactPhone = safeText(body.contactPhone);
  const city = safeText(body.city);
  const area = safeText(body.area);
  const providerKind = safeText(body.providerKind, 'individual');
  if (!['individual', 'business'].includes(providerKind)) return json(ctx, 400, { ok: false, error: 'INVALID_PROVIDER_KIND' });
  const serviceCategories = normalizeStringList(body.serviceCategories, 12, 60);
  if (serviceCategories.some((value) => !/^(cat|srv|rural)-[a-z0-9-]+$/i.test(value))) {
    return json(ctx, 400, { ok: false, error: 'INVALID_SERVICE_CATEGORY_SELECTION' });
  }
  const skills = normalizeStringList(body.skills, 20, 80);
  const experienceYears = body.experienceYears === undefined || body.experienceYears === null || body.experienceYears === ''
    ? null : Number(body.experienceYears);
  if (experienceYears !== null && (!Number.isInteger(experienceYears) || experienceYears < 0 || experienceYears > 70)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_EXPERIENCE_YEARS' });
  }
  const serviceArea = safeText(body.serviceArea);
  if (serviceArea && (serviceArea.length < 2 || serviceArea.length > 200)) {
    return json(ctx, 400, { ok: false, error: 'INVALID_SERVICE_AREA' });
  }
  const pricingNote = safeText(body.pricingNote).slice(0, 300);
  const availability = asPayload(body.availability);
  const availabilityDays = Array.isArray(availability.days) ? availability.days : [];
  const validDays = new Set(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  if (availabilityDays.length > 7 || availabilityDays.some((day) => !validDays.has(String(day)))) {
    return json(ctx, 400, { ok: false, error: 'INVALID_AVAILABILITY' });
  }
  if (!PROVIDER_MODULES.has(providerType) || businessName.length < 2 || businessName.length > 120 ||
      !PHONE.test(contactPhone) || city.length < 2 || city.length > 100 || area.length < 2 || area.length > 120) {
    return json(ctx, 400, { ok: false, error: 'INVALID_PROVIDER_REGISTRATION' });
  }
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: guard.id }, async (client: SqlClient) => {
      const profile = await client.query<any>(PROFILE_SELECT, [guard.name, guard.avatarUrl, guard.googleSub]);
      const row = profile.rows[0];
      if (!row) throw new BulkHttpError(403, 'PROFILE_IDENTITY_CONFLICT_OR_INACTIVE');
      if (row.account_status !== 'active') throw new BulkHttpError(403, 'PROFILE_INACTIVE');
      if (row.role !== 'customer') throw new BulkHttpError(409, 'PROVIDER_ALREADY_ACTIVE');
      const inserted = await client.query<any>(
        `insert into public.provider_registration_requests
          (user_id, request_id, provider_type, business_name, contact_phone, city, area,
           provider_kind, service_categories, skills, experience_years, service_area, pricing_note, availability, status)
         values (auth.uid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NULLIF($11, ''), NULLIF($12, ''), $13::jsonb, 'pending')
         on conflict do nothing
         returning *`,
        [requestId, providerType, businessName, contactPhone, city, area, providerKind, serviceCategories, skills,
          experienceYears, serviceArea, pricingNote, JSON.stringify(availability)],
      );
      if (inserted.rows[0]) return { registration: toRegistration(inserted.rows[0]), idempotent: false };
      const replay = await client.query<any>(
        `select * from public.provider_registration_requests
          where user_id = auth.uid() and (request_id = $1 or (provider_type = $2 and status = 'pending'))
          order by (request_id = $1) desc, created_at desc limit 1`,
        [requestId, providerType],
      );
      const existing = replay.rows[0];
      if (!existing) throw new BulkHttpError(409, 'PROVIDER_REGISTRATION_CONFLICT');
      if (existing.request_id === requestId &&
          (existing.provider_type !== providerType || existing.business_name !== businessName ||
           existing.contact_phone !== contactPhone || existing.city !== city || existing.area !== area)) {
        throw new BulkHttpError(409, 'PROVIDER_REGISTRATION_REQUEST_ID_CONFLICT');
      }
      return { registration: toRegistration(existing), idempotent: true };
    });
    return json(ctx, result.idempotent ? 200 : 201, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function adminRegistrationsList(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const registrations = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await activeProfile(client, ['admin']);
      const { rows } = await client.query<any>(
        `select * from public.provider_registration_requests order by
          case status when 'pending' then 0 else 1 end, created_at desc limit 500`,
      );
      return rows.map(toRegistration);
    });
    return json(ctx, 200, { ok: true, registrations, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function adminRegistrationReview(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const decision = String(body.decision || '');
  if (decision !== 'approved' && decision !== 'rejected') return json(ctx, 400, { ok: false, error: 'INVALID_REVIEW_DECISION' });
  const registrationId = String(params.id || '');
  if (!UUID.test(registrationId)) return json(ctx, 400, { ok: false, error: 'INVALID_REGISTRATION_ID' });
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await activeProfile(client, ['admin']);
      const current = await client.query<any>(
        `select * from public.provider_registration_requests where id = $1 for update`,
        [registrationId],
      );
      const row = current.rows[0];
      if (!row) return null;
      if (row.status !== 'pending') {
        if (row.status === decision) return { registration: toRegistration(row), idempotent: true };
        throw new BulkHttpError(409, 'PROVIDER_REGISTRATION_ALREADY_REVIEWED');
      }
      const { rows } = await client.query<any>(
        `select * from private.review_provider_registration($1::uuid, $2, $3)`,
        [registrationId, decision, safeText(body.reviewNote).slice(0, 1000)],
      );
      if (!rows[0]) return null;
      return { registration: toRegistration(rows[0]), idempotent: false };
    });
    if (!result) return json(ctx, 404, { ok: false, error: 'PROVIDER_REGISTRATION_NOT_FOUND' });
    return json(ctx, 200, { ok: true, ...result, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function listingsList(ctx: any, adminOnly: boolean): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const listings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await activeProfile(client, adminOnly ? ['admin'] : ['provider', 'admin']);
      const { rows } = await client.query<any>(
        `select l.*, p.full_name as provider_name, p.phone as provider_phone,
                coalesce(media.images, '[]'::jsonb) as public_media_images
           from public.listings l
           left join public.profiles p on p.id = l.owner_id
           left join lateral (
             select jsonb_agg(
                      'storage://' || asset.bucket_id || '/' || asset.object_path
                      order by asset.display_order, asset.created_at, asset.id
                    ) as images
               from public.media_assets asset
              where asset.owner_id = l.owner_id
                and asset.parent_type = 'provider_listing'
                and asset.parent_id = l.id
                and asset.bucket_id = 'bos-public-media'
                and asset.privacy = 'public'
                and asset.processing_status = 'ready'
           ) media on true
          where (
              l.owner_id = auth.uid()
              or (
                ${adminOnly ? 'true' : 'public.is_admin()'}
                and public.live_edit_admin_can_edit(
                  public.live_edit_listing_module(l.category_id, l.entity_type),
                  l.category_id,
                  l.id
                )
              )
            )
          order by l.updated_at desc, l.id`,
      );
      return rows.map(toRecord);
    });
    return json(ctx, 200, { ok: true, listings, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function adminListingOwners(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  try {
    const providers = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await activeProfile(client, ['admin']);
      const { rows } = await client.query<any>(
        `select id, full_name, email from public.profiles
          where role = 'provider' and account_status = 'active'
          order by full_name nulls last, id limit 500`,
      );
      return rows.map((row: any) => ({ id: String(row.id), fullName: String(row.full_name || ''), email: String(row.email || '') }));
    });
    return json(ctx, 200, { ok: true, providers, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

function normalizeListingBody(body: Record<string, any>): Record<string, any> {
  return {
    ...body,
    ownerId: body.ownerId ?? body.owner_id,
    categoryId: body.categoryId ?? body.category_id,
    entityType: body.entityType ?? body.entity_type,
    priceUnit: body.priceUnit ?? body.price_unit,
    requestId: body.requestId ?? body.idempotencyKey,
    providerAvailabilityStatus: body.providerAvailabilityStatus ?? body.provider_availability_status,
  };
}

function validateListingFields(input: Record<string, any>) {
  const title = safeText(input.title);
  const categoryId = safeText(input.categoryId);
  const subcategory = safeText(input.subcategory);
  const entityType = safeText(input.entityType, defaultEntityType(categoryId));
  const price = Number(input.price ?? 0);
  const priceUnit = safeText(input.priceUnit, 'quote');
  if (!title || title.length < 2 || title.length > 160 || !categoryId || categoryId.length > 80 ||
      !subcategory || subcategory.length > 80 || entityType.length > 40 || priceUnit.length > 40 ||
      !Number.isFinite(price) || price < 0 || price > 1_000_000_000) {
    throw new BulkHttpError(400, 'INVALID_LISTING_FIELDS');
  }
  if (isMovieListing(categoryId, entityType)) throw new BulkHttpError(409, 'MOVIES_MODULE_DISPLAY_ONLY');
  return { title, categoryId, subcategory, entityType, price, priceUnit };
}

async function listingCreate(ctx: any): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const input = normalizeListingBody(jsonBody<any>(ctx.raw?.text || ''));
  try {
    rejectEmbeddedMedia(input.payload);
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await activeProfile(client, ['provider', 'admin']);
      const actorRole = String(profile.role);
      const superAdmin = actorRole === 'admin' ? await isSuperAdmin(client) : false;
      const fields = validateListingFields(input);
      const id = safeText(input.id, `lst-${crypto.randomUUID()}`);
      if (id.length > 160) throw new BulkHttpError(400, 'INVALID_LISTING_FIELDS');
      const requestId = safeText(input.requestId);
      if (requestId.length > 100) throw new BulkHttpError(400, 'INVALID_LISTING_FIELDS');
      if (actorRole === 'admin' && !superAdmin) {
        const allowed = await client.query<any>(
          `select public.live_edit_admin_can_edit(public.live_edit_listing_module($1, $2), $1, $3) as allowed`,
          [fields.categoryId, fields.entityType, id],
        );
        if (allowed.rows[0]?.allowed !== true) throw new BulkHttpError(403, 'LISTING_ASSIGNMENT_REQUIRED');
        if (input.isVerified !== undefined || input.isFeatured !== undefined) {
          throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
        }
      }
      const ownerIdInput = safeText(input.ownerId);
      if (actorRole !== 'admin' && ownerIdInput && ownerIdInput !== String(ctx.auth.id)) {
        throw new BulkHttpError(403, 'FORBIDDEN_OWNER_ASSIGNMENT');
      }
      let ownerId = String(ctx.auth.id);
      if (actorRole === 'admin' && ownerIdInput) {
        if (!UUID.test(ownerIdInput)) throw new BulkHttpError(400, 'INVALID_LISTING_OWNER');
        const target = await client.query<any>(
          `select id from public.profiles where id = $1 and role = 'provider' and account_status = 'active' limit 1`,
          [ownerIdInput],
        );
        if (!target.rows[0]) throw new BulkHttpError(400, 'ACTIVE_PROVIDER_REQUIRED');
        ownerId = ownerIdInput;
      }
      if (input.isVerified !== undefined && actorRole !== 'admin') {
        throw new BulkHttpError(403, 'FORBIDDEN_VERIFICATION_FIELD');
      }
      const isVerified = actorRole === 'admin' && superAdmin && input.isVerified === true;
      const sourcePayload = input.payload === undefined ? asPayload(input) : asPayload(input.payload);
      const payload = {
        ...cleanPayload(sourcePayload),
        ...(requestId ? { requestId } : {}),
        provider: {
          id: ownerId === String(ctx.auth.id) ? `prov-${ownerId.slice(0, 8).toLowerCase()}` : `prov-${ownerId.slice(0, 8).toLowerCase()}`,
          name: ownerId === String(ctx.auth.id) ? safeText(profile.full_name) : '',
        },
        isFeatured: false,
      };
      const inserted = await client.query<any>(
        `insert into public.listings
           (id, owner_id, business_id, title, category_id, subcategory, entity_type, price, price_unit, status, payload, is_verified)
         values ($1, $2, $12, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11)
         on conflict do nothing
         returning *`,
        [id, ownerId, fields.title, fields.categoryId, fields.subcategory, fields.entityType, fields.price,
          fields.priceUnit, 'pending_approval', JSON.stringify(payload), isVerified, null],
      );
      if (inserted.rows.length === 1) {
        const row = await fetchRecordById(client, id);
        return { listing: toRecord(row), created: true };
      }
      if (requestId) {
        const replay = await client.query<any>(
          `select * from public.listings where owner_id = $1 and payload ->> 'requestId' = $2 limit 1`,
          [ownerId, requestId],
        );
        if (replay.rows[0]) {
          const row = await fetchRecordById(client, replay.rows[0].id);
          return { listing: toRecord(row), created: false, idempotent: true };
        }
      }
      const existing = await fetchRecordById(client, id);
      if (existing && existing.owner_id === String(ctx.auth.id) && existing.title === fields.title &&
          existing.category_id === fields.categoryId && existing.subcategory === fields.subcategory &&
          existing.entity_type === fields.entityType && existing.price_unit === fields.priceUnit &&
          Number(existing.price) === fields.price) {
        return { listing: toRecord(existing), created: false, idempotent: true };
      }
      throw new BulkHttpError(409, 'LISTING_ID_CONFLICT');
    });
    const body = { ok: true, listing: result.listing, idempotent: result.idempotent === true, source: 'postgres' };
    return result.created ? json(ctx, 201, body) : json(ctx, result.idempotent ? 200 : 201, body);
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function listingUpdate(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const listingId = String(params.id || '');
  const updates = normalizeListingBody(jsonBody<any>(ctx.raw?.text || ''));
  try {
    rejectEmbeddedMedia(updates);
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await activeProfile(client, ['provider', 'admin']);
      const actorRole = String(profile.role);
      const { rows } = await client.query<any>('select * from public.listings where id = $1 for update', [listingId]);
      const existing = rows[0];
      if (!existing) return null;
      if (actorRole !== 'admin' && String(existing.owner_id) !== String(ctx.auth.id)) {
        throw new BulkHttpError(403, 'FORBIDDEN_NOT_LISTING_OWNER');
      }
      const superAdmin = actorRole === 'admin' ? await isSuperAdmin(client) : false;
      const protectedRequested = updates.isVerified !== undefined || updates.providerAvailabilityStatus !== undefined ||
        updates.verifiedBy !== undefined || updates.verifiedAt !== undefined;
      const featuredRequested = updates.isFeatured !== undefined;
      if (actorRole === 'admin') {
        if (!superAdmin) {
          await assertAdminAssignment(client, existing, listingId);
          if (protectedRequested || featuredRequested) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
        }
      } else if (protectedRequested) {
        throw new BulkHttpError(403, 'FORBIDDEN_VERIFICATION_FIELD');
      }
      if (typeof updates.expectedUpdatedAt === 'string' && updates.expectedUpdatedAt) {
        const expected = new Date(updates.expectedUpdatedAt).getTime();
        const actual = new Date(existing.updated_at).getTime();
        if (!Number.isFinite(expected) || expected !== actual) throw new BulkHttpError(409, 'CONCURRENT_MODIFICATION');
      }
      const nextTitle = updates.title === undefined ? String(existing.title) : safeText(updates.title);
      const nextCategory = updates.categoryId === undefined ? String(existing.category_id) : safeText(updates.categoryId);
      const nextSubcategory = updates.subcategory === undefined ? String(existing.subcategory) : safeText(updates.subcategory);
      const nextEntityType = updates.entityType === undefined ? String(existing.entity_type) : safeText(updates.entityType);
      const nextPrice = updates.price === undefined ? Number(existing.price) : Number(updates.price);
      const nextPriceUnit = updates.priceUnit === undefined ? String(existing.price_unit) : safeText(updates.priceUnit);
      if (!nextTitle || nextTitle.length < 2 || nextTitle.length > 160 || !nextCategory || nextCategory.length > 80 ||
          !nextSubcategory || nextSubcategory.length > 80 || !nextEntityType || nextEntityType.length > 40 ||
          !nextPriceUnit || nextPriceUnit.length > 40 || !Number.isFinite(nextPrice) || nextPrice < 0 || nextPrice > 1_000_000_000) {
        throw new BulkHttpError(400, 'INVALID_LISTING_FIELDS');
      }
      if (isMovieListing(nextCategory, nextEntityType)) throw new BulkHttpError(409, 'MOVIES_MODULE_DISPLAY_ONLY');
      let nextStatus = String(existing.status);
      if (updates.status !== undefined) {
        const requested = safeText(updates.status);
        if (!LISTING_STATUS.has(requested)) throw new BulkHttpError(400, 'INVALID_LISTING_STATUS');
        if (actorRole === 'admin') {
          if (!superAdmin && requested !== existing.status && !['archived', 'expired'].includes(requested)) {
            throw new BulkHttpError(409, 'LISTING_REVIEW_ENDPOINT_REQUIRED');
          }
          nextStatus = requested;
        } else if (!PROVIDER_SETTABLE_STATUS.has(requested)) {
          throw new BulkHttpError(403, 'FORBIDDEN_ADMIN_APPROVAL_REQUIRED');
        } else {
          nextStatus = requested;
        }
      }
      const existingPayload = asPayload(existing.payload);
      const incomingPayload = cleanPayload(asPayload(updates.payload));
      const payload = { ...cleanPayload(existingPayload), ...incomingPayload };
      if (existingPayload.isFeatured === true) payload.isFeatured = true;
      if (actorRole === 'admin' && updates.isFeatured !== undefined) payload.isFeatured = updates.isFeatured === true;
      const nextVerified = actorRole === 'admin' && updates.isVerified !== undefined ? updates.isVerified === true : existing.is_verified;
      const availability = updates.providerAvailabilityStatus === undefined
        ? existing.provider_availability_status : safeText(updates.providerAvailabilityStatus);
      if (!['not_reported', 'available', 'unavailable'].includes(String(availability))) {
        throw new BulkHttpError(400, 'INVALID_PROVIDER_AVAILABILITY');
      }
      payload.provider = existingPayload.provider || {};
      if (existingPayload.requestId) payload.requestId = existingPayload.requestId;
      const updated = await client.query<any>(
        `update public.listings
            set title = $2, category_id = $3, subcategory = $4, entity_type = $5,
                price = $6, price_unit = $7, status = $8, payload = $9::jsonb,
                is_verified = $10, provider_availability_status = $11, updated_at = now()
          where id = $1
          returning *`,
        [listingId, nextTitle, nextCategory, nextSubcategory, nextEntityType, nextPrice, nextPriceUnit,
          nextStatus, JSON.stringify(payload), nextVerified, availability],
      );
      if (updated.rows.length !== 1) return null;
      const listing = toRecord(await fetchRecordById(client, listingId));
      const audit = await client.query<any>(
        `select id from public.live_edit_audit_events
          where listing_id = $1 and actor_user_id = auth.uid()
          order by occurred_at desc limit 1`,
        [listingId],
      );
      return { listing, auditEventId: audit.rows[0]?.id ? String(audit.rows[0].id) : null };
    });
    if (!result) return json(ctx, 404, { ok: false, error: 'LISTING_NOT_FOUND' });
    return json(ctx, 200, { ok: true, listing: result.listing, auditEventId: result.auditEventId, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function adminListingReview(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const body = jsonBody<any>(ctx.raw?.text || '');
  const decision = String(body.decision || '');
  if (decision !== 'active' && decision !== 'rejected') return json(ctx, 400, { ok: false, error: 'INVALID_REVIEW_DECISION' });
  const listingId = String(params.id || '');
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      await activeProfile(client, ['admin']);
      const superAdmin = await isSuperAdmin(client);
      const { rows } = await client.query<any>('select * from public.listings where id = $1 for update', [listingId]);
      const existing = rows[0];
      if (!existing) return null;
      if (!superAdmin) await assertAdminAssignment(client, existing, listingId);
      if (decision === 'active' && isMovieListing(String(existing.category_id || ''), String(existing.entity_type || ''))) {
        throw new BulkHttpError(409, 'MOVIES_MODULE_DISPLAY_ONLY');
      }
      if (existing.status === decision) return { listing: toRecord(await fetchRecordById(client, listingId)), idempotent: true };
      if (existing.status !== 'pending_approval') throw new BulkHttpError(409, 'LISTING_REVIEW_STATE_CONFLICT');
      await client.query("select set_config('bos.review_transition', 'on', true)");
      const updated = await client.query<any>(
        `update public.listings set status = $2, updated_at = now() where id = $1 returning id`,
        [listingId, decision],
      );
      if (updated.rows.length !== 1) return null;
      return { listing: toRecord(await fetchRecordById(client, listingId)), idempotent: false };
    });
    if (!result) return json(ctx, 404, { ok: false, error: 'LISTING_NOT_FOUND' });
    const { providerPhone: _providerPhone, ...reviewedListing } = result.listing;
    return json(ctx, 200, { ok: true, listing: reviewedListing, idempotent: result.idempotent, source: 'postgres' });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

async function listingDeactivate(ctx: any, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' });
  const listingId = String(params.id || '');
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client: SqlClient) => {
      const profile = await activeProfile(client, ['provider', 'admin']);
      const actorRole = String(profile.role);
      const existing = await client.query<any>('select * from public.listings where id = $1 for update', [listingId]);
      const row = existing.rows[0];
      if (!row) return null;
      if (actorRole === 'provider') {
        if (String(row.owner_id) !== String(ctx.auth.id)) throw new BulkHttpError(403, 'FORBIDDEN_NOT_LISTING_OWNER');
      } else {
        const superAdmin = await isSuperAdmin(client);
        if (!superAdmin) await assertAdminAssignment(client, row, listingId);
      }
      if (row.status === 'archived') return { listing: toRecord(await fetchRecordById(client, listingId)), alreadyArchived: true };
      const updated = await client.query<any>(
        `update public.listings set status = 'archived', updated_at = now() where id = $1 returning id`,
        [listingId],
      );
      if (updated.rows.length !== 1) return null;
      return { listing: toRecord(await fetchRecordById(client, listingId)), alreadyArchived: false };
    });
    if (!result) return json(ctx, 404, { ok: false, error: 'LISTING_NOT_FOUND' });
    return json(ctx, 200, {
      ok: true, deletedId: listingId, deactivatedId: listingId,
      alreadyArchived: result.alreadyArchived, listing: result.listing, source: 'postgres',
    });
  } catch (error) {
    return sendProviderError(ctx, error);
  }
}

export const providerRoutes: BulkRoute[] = [
  { method: 'POST', pattern: /^\/api\/provider\/registrations\/?$/i, handler: registrationSubmit, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/provider-registrations\/?$/i, handler: adminRegistrationsList, names: [] },
  { method: 'PATCH', pattern: /^\/api\/admin\/provider-registrations\/([^/]+)\/review\/?$/i, handler: adminRegistrationReview, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/provider\/listings\/?$/i, handler: (ctx) => listingsList(ctx, false), names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/provider\/listings\/?$/i, handler: (ctx) => listingsList(ctx, true), names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/provider-listing-owners\/?$/i, handler: adminListingOwners, names: [] },
  { method: 'POST', pattern: /^\/api\/provider\/listings\/?$/i, handler: listingCreate, names: [] },
  { method: 'PATCH', pattern: /^\/api\/provider\/listings\/([^/]+)\/?$/i, handler: listingUpdate, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/admin\/provider\/listings\/([^/]+)\/review\/?$/i, handler: adminListingReview, names: ['id'] },
  { method: 'DELETE', pattern: /^\/api\/provider\/listings\/([^/]+)\/?$/i, handler: listingDeactivate, names: ['id'] },
];
