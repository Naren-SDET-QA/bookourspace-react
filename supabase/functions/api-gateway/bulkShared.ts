/**
 * Shared helpers for the bulk no-GCP gateway route modules.
 * Kept dependency-free so each route group stays a small, focused file.
 */

export interface SqlClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  setRole(role: 'anon' | 'authenticated' | 'service_role', sub?: string): Promise<void>;
}

export interface BulkRoute {
  method: string;
  pattern: RegExp;
  handler: (ctx: any, params: Record<string, string>) => Promise<Response>;
  names: string[];
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const CODE_STATUS: Record<string, number> = {
  UNAUTHORIZED_SESSION: 401, AUTH_REQUIRED: 401, VERIFIED_GOOGLE_IDENTITY_REQUIRED: 403,
  ACTIVE_PROFILE_REQUIRED: 403, FORBIDDEN_ROLE: 403, ADMIN_REQUIRED: 403, SUPER_ADMIN_REQUIRED: 403,
  SUPER_ADMIN_SCOPE_REQUIRED: 403, ACTIVE_ADMIN_REQUIRED: 403,
  BUSINESS_NOT_FOUND: 404, INVALID_BUSINESS_NAME: 400, INVALID_BUSINESS_MODULE: 400,
  INVALID_APPROVAL_STATUS: 400, INVALID_INVITATION_ROLE: 400, INVALID_INVITATION_EMAIL: 400,
  INVITATION_FORBIDDEN: 403, ONLY_OWNER_CAN_INVITE_MANAGER: 403, INVALID_INVITATION_TOKEN: 400,
  INVITATION_NOT_FOUND_OR_EMAIL_MISMATCH: 404, MEMBERS_FORBIDDEN: 403, INVITATIONS_FORBIDDEN: 403,
  INVALID_TRANSFER_EMAIL: 400, OWNER_REQUIRED: 403, TRANSFER_TARGET_NOT_FOUND: 404,
  TRANSFER_TO_SELF: 400, INVALID_TRANSFER_TOKEN: 400, TRANSFER_NOT_FOUND_OR_EMAIL_MISMATCH: 404,
  OWNERSHIP_CHANGED: 409, BUSINESS_CREATE_FAILED: 500, BUSINESS_LIST_UNAVAILABLE: 500,
  BUSINESS_UNAVAILABLE: 500, BUSINESS_ACCESS_UPDATE_FAILED: 500, INVITATION_CREATE_FAILED: 500,
  INVITATION_ACCEPT_FAILED: 500, MEMBERS_UNAVAILABLE: 500, INVITATIONS_UNAVAILABLE: 500,
  ADMIN_BUSINESSES_UNAVAILABLE: 500, OWNERSHIP_TRANSFER_CREATE_FAILED: 500, OWNERSHIP_TRANSFER_ACCEPT_FAILED: 500,
  BUILDER_AUTH_REQUIRED: 401, BUILDER_ADMIN_REQUIRED: 403, BUILDER_SUPER_ADMIN_REQUIRED: 403,
  BUILDER_ACCOUNT_INACTIVE: 403, LIVE_PAGE_CONFIG_INVALID: 400, MEDIA_OBJECT_REFERENCE_REQUIRED: 400,
  BUILDER_INVALID_VERSION: 400, BUILDER_DRAFT_NOT_FOUND: 404, BUILDER_TARGET_VERSION_NOT_FOUND: 404,
  INVALID_MODULE_KEY: 400, ADMIN_MODULE_UNKNOWN: 404, ADMIN_MODULE_PAYLOAD_INVALID: 400,
  MODULE_FLAG_UNKNOWN: 404, MODULE_FLAG_PATCH_INVALID: 400, MARKETPLACE_VISIBILITY_INVALID: 400,
  SECTION_STYLES_INVALID: 400, POLICY_INVALID: 400, PLATFORM_SETTINGS_ERROR: 500,
  INVALID_CLAIM_REFERENCE: 400, INVALID_CLAIM_AMOUNT: 400, INVALID_CLAIM_ID: 400,
  INVALID_CLAIM_DECISION_NOTE: 400, PG_DISPUTE_NOT_FOUND: 404, PG_CLAIM_NOT_FOUND: 404,
  PG_DISPUTE_ALREADY_OPEN: 409, PG_DISPUTE_ALREADY_RESOLVED: 409, PG_DISPUTE_NOT_REVIEWABLE: 409,
  PG_CLAIM_NOT_ALLOWED: 409, PG_CLAIM_ALREADY_DECIDED: 409, PG_CLAIM_NOT_PERMITTED: 403,
  INVALID_CLAIM_METHOD: 400, INVALID_CLAIM_DECISION: 400, INVALID_DISPUTE_CATEGORY: 400,
  INVALID_DISPUTE_NOTE: 400, INVALID_DISPUTE_ID: 400, INVALID_INVOICE_KIND: 400,
  INVALID_DISPUTE_AMOUNT: 400, PG_ADMIN_OPERATION_FAILED: 500,
  STAY_SELF_APPROVAL_FORBIDDEN: 403, REVIEW_REASON_REQUIRED: 400, INVALID_REVIEW_ACTION: 400,
  STAY_NOT_SUBMITTABLE: 409, STAY_NOT_SUSPENDED: 409, STAY_LISTING_NOT_FOUND: 404,
  STAY_REVIEW_FORBIDDEN: 403, STAY_ADMIN_REQUEST_FAILED: 500,
  STAY_DEMO_NOT_BOOKABLE: 409, STAY_NOT_APPROVED: 409, STAY_OWNER_NOT_VERIFIED: 409,
  STAY_NOT_ACTIVE: 409, STAY_NOT_AVAILABLE: 409, INSTANT_BOOK_REQUIRED: 409,
  INSUFFICIENT_AVAILABILITY: 409, CHECK_IN_IN_PAST: 400, STAY_NOT_COMPLETED: 409,
  ALREADY_REVIEWED: 409, INVALID_GUEST_DETAILS: 400, GUEST_EMAIL_MISMATCH: 403,
  INVALID_GUEST_COUNT: 400, INVALID_GUEST_ADDRESS: 400, MISSING_LISTING: 400,
  INVALID_ROOM_TYPE: 400, STAY_REQUEST_FAILED: 500, STAY_REVIEW_FAILED: 500,
  BOOKING_QR_SECRET_NOT_CONFIGURED: 503, BOOKING_QR_FAILED: 500, RECEIPT_FAILED: 500,
  LOCATION_COORDINATES_INVALID: 400, LOCATION_CATALOG_EMPTY: 404, LOCATION_CATALOG_UNAVAILABLE: 503,
  PAYMENT_PROVIDER_NOT_CONFIGURED: 503, PROVIDER_SETTLEMENT_FAILED: 500,
  STAY_NOT_COMPLETED_AND_REVIEWED: 409,
  AD_STORE_UNAVAILABLE: 503, CAMPAIGN_NOT_FOUND: 404, REVISION_CONFLICT: 409,
  INVALID_LIFECYCLE_TRANSITION: 409, CAMPAIGN_VALIDATION_FAILED: 422, TARGETING_INVALID: 422,
  CREATIVE_REFERENCE_INVALID: 422, LOGIN_BRANDING_NOT_MIGRATED: 503, LOGIN_BRANDING_UNAVAILABLE: 503,
  LOGIN_BRANDING_INVALID: 400, LOGIN_BRANDING_FAILED: 500, ADMIN_AUTHORIZATION_REQUIRED: 403,
  SCREEN_OWNER_REQUIRED: 403, SCREEN_NOT_FOUND: 404, MOVIES_SHOWTIMES_UNAVAILABLE: 503,
  OWNED_PG_BLOCK_REQUIRED: 403, INVALID_BLOCK_ID: 400, IDEMPOTENCY_KEY_CONFLICT: 409,
  SERVICE_BOOKING_CREATE_FAILED: 500, BOOKING_NOT_CANCELLABLE: 409, BOOKING_ALREADY_SETTLED: 409,
  MEDIA_ASSET_NOT_FOUND: 404, MEDIA_ASSET_ID_INVALID: 400,
  MEDIA_FINALIZATION_REQUIRES_ACTIVE_PROVIDER: 403, HOSTED_DATABASE_OPERATION_FORBIDDEN: 403,
  SUPER_ADMIN_BOOKING_MUTATION_REQUIRES_MODULE_RPC: 409, TICKET_NOT_FOUND: 404,
  PAYMENT_AMOUNT_MISMATCH: 400, RAZORPAY_NOT_CONFIGURED: 503, RAZORPAY_WEBHOOK_NOT_CONFIGURED: 503,
  MODULE_PAYMENT_ROUTE_REQUIRED: 409, MISSING_IDEMPOTENCY_KEY: 400, BOOKING_ID_REQUIRED: 400,
  PG_AMOUNT_NOT_CONFIGURED: 409, INVALID_PAYMENT_SIGNATURE: 400, PAYMENT_INTENT_NOT_FOUND: 404,
  PROVIDER_SETTLEMENT_REQUIRED: 409, PG_BOOKING_NOT_FOUND: 404, PG_BOOKING_NOT_OWNED: 403,
};

export class BulkHttpError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message || code);
  }
}

export function json(ctx: any, status: number, body: Record<string, unknown>, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...(ctx?.rateHeaders || {}), ...extraHeaders },
  });
}

export function jsonBody<T = Record<string, unknown>>(text: string): T {
  if (!text) return {} as T;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

export function normalizeJson<T>(value: unknown): T | null {
  if (value == null) return null;
  if (typeof value === 'string') {
    try { return JSON.parse(value) as T; } catch { return null; }
  }
  return value as T;
}

export function record(value: unknown): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, any>) : {};
}

export function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function authProviderOf(auth: any): 'google' | 'phone' | null {
  const provider = String(auth?.app_metadata?.provider || auth?.user_metadata?.provider || '').toLowerCase();
  if (provider === 'google' || provider === 'phone') return provider;
  return null;
}

export function mapError(ctx: any, error: unknown, fallbackCode: string, fallbackStatus = 500): Response {
  if (error instanceof BulkHttpError) return json(ctx, error.status, { ok: false, error: error.code });
  const status = Number((error as any)?.status);
  const code = String((error as any)?.code || (error as any)?.message || '');
  if (status >= 400 && status < 500 && code && /^[A-Z_]+$/.test(code)) {
    return json(ctx, status, { ok: false, error: code });
  }
  const raw = String((error as any)?.message || '');
  const matched = Object.keys(CODE_STATUS).find((candidate) => raw.includes(candidate));
  if (matched) return json(ctx, CODE_STATUS[matched], { ok: false, error: matched });
  const pgCode = String((error as any)?.code || '');
  if (pgCode === '23505') return json(ctx, 409, { ok: false, error: 'IDEMPOTENCY_CONFLICT' });
  if (pgCode === 'P0002') return json(ctx, 404, { ok: false, error: 'NOT_FOUND' });
  if (pgCode === '42501') return json(ctx, 403, { ok: false, error: 'FORBIDDEN' });
  if (pgCode === '23P01' || pgCode === '40001' || pgCode === 'P0001') return json(ctx, 409, { ok: false, error: fallbackCode });
  return json(ctx, fallbackStatus, { ok: false, error: fallbackCode });
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hmacBase64Url(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
  return base64UrlFromBytes(sig);
}

export function base64UrlFromBytes(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlFromText(text: string): string {
  return base64UrlFromBytes(new TextEncoder().encode(text));
}

export function randomTokenBase64Url(bytes = 32): string {
  const data = new Uint8Array(bytes);
  crypto.getRandomValues(data);
  return base64UrlFromBytes(data);
}

export function timingSafeEqualText(provided: string, expected: string): boolean {
  if (!provided || !expected || provided.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < provided.length; i += 1) diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.toLowerCase().charCodeAt(i) ^ b.toLowerCase().charCodeAt(i);
  return diff === 0;
}

export function findEmbeddedDataUrl(value: unknown, path = 'payload', depth = 0): string | null {
  if (depth > 32 || value == null) return null;
  if (typeof value === 'string') return /^data:[^,]{1,200},/i.test(value.trim()) ? path : null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findEmbeddedDataUrl(value[i], `${path}[${i}]`, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      const found = findEmbeddedDataUrl(entry, `${path}.${key}`, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

export interface ProfileRow {
  id: string; email: string | null; full_name: string | null; phone: string | null;
  role: string; account_status: string; avatar_url?: string | null;
}

export async function loadProfile(client: SqlClient, roles?: string[]): Promise<ProfileRow> {
  const { rows } = await client.query<any>(
    `select id, email, full_name, phone, role, account_status, avatar_url
       from public.profiles where id = auth.uid() limit 1`,
  );
  const profile = rows[0];
  if (!profile || profile.account_status !== 'active') throw new BulkHttpError(403, 'ACTIVE_PROFILE_REQUIRED');
  if (roles && !roles.includes(String(profile.role))) throw new BulkHttpError(403, 'FORBIDDEN_ROLE');
  return profile as ProfileRow;
}

export async function requireAdminProfile(client: SqlClient, superRequired = false): Promise<ProfileRow> {
  const profile = await loadProfile(client, ['admin']);
  if (superRequired) {
    const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
    if (rows[0]?.ok !== true) throw new BulkHttpError(403, 'SUPER_ADMIN_REQUIRED');
  }
  return profile;
}

export function googleActor(ctx: any): { ok: true; id: string; email: string } | { ok: false; response: Response } {
  if (!ctx.auth) return { ok: false, response: json(ctx, 401, { ok: false, error: 'UNAUTHORIZED_SESSION' }) };
  const provider = authProviderOf(ctx.auth);
  if (provider !== 'google' || !UUID.test(ctx.auth.id)) {
    return { ok: false, response: json(ctx, 403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }) };
  }
  return { ok: true, id: String(ctx.auth.id), email: String(ctx.auth.email || '').trim().toLowerCase() };
}
