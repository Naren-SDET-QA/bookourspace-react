/**
 * BookOurSpace no-GCP API gateway (Supabase Edge Function, Deno).
 *
 * Server-authoritative routes only. Every user route runs inside a PostgreSQL
 * transaction with transaction-local JWT claims (auth.uid()), RLS role and the
 * same reviewed RPCs used by the existing Express API. Webhooks verify the
 * provider HMAC over the exact raw body before a service-role settlement RPC.
 *
 * No browser-side business logic, no service-role key in the browser/Pages
 * proxy, no new SQL migrations, and no GCP dependency.
 */

import { BULK_ROUTES } from './bulkRoutes.ts';
import { REMAINING_ROUTE_INVENTORY } from './remainingRoutes.ts';

export interface AuthUser {
  id: string;
  email?: string;
  phone?: string;
  app_metadata?: Record<string, unknown>;
  user_metadata?: Record<string, unknown>;
}

export interface SqlClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  setRole(role: 'anon' | 'authenticated' | 'service_role', sub?: string): Promise<void>;
}

export interface GatewayEnv {
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_PROJECT_ID?: string;
  BOS_EDGE_DATABASE_URL?: string;
  BOS_SERVER_HMAC_SECRET?: string;
  BOS_EDGE_PROXY_SECRET?: string;
  BOS_EDGE_ALLOWED_ORIGINS?: string;
  BOS_WEB_APP_ORIGINS?: string;
  BOS_NATIVE_APP_ORIGINS?: string;
  BOS_UPI_MERCHANT_VPA?: string;
  BOS_UPI_MERCHANT_NAME?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  BOS_PAYMENT_SANDBOX?: string;
  BOS_PAYMENT_SANDBOX_SECRET?: string;
  BOS_EDGE_RUNTIME_ENV?: string;
  BOS_STAY_ALLOW_DEMO_BOOKING?: string;
  BOS_SERVICES_UPI_VPA?: string;
  BOS_SERVICES_UPI_NAME?: string;
  BOS_SERVICE_TENANT_ID?: string;
  BOS_VENUE_PAYMENT_SANDBOX?: string;
  BOS_VENUE_PAYMENT_SANDBOX_SECRET?: string;
  BOS_UPI_SANDBOX?: string;
  BOS_UPI_QR_ENABLED?: string;
}

export interface GatewayDeps {
  env: GatewayEnv;
  verifyUser(token: string): Promise<AuthUser | null>;
  logout(token: string): Promise<'revoked' | 'invalid' | 'unavailable'>;
  consumeRateLimit(bucketHash: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; retryAfterSeconds: number; remaining: number }>;
  withTransaction<T>(ctx: { role: 'anon' | 'authenticated' | 'service_role'; sub?: string }, run: (client: SqlClient) => Promise<T>): Promise<T>;
  fetch: typeof fetch;
  now?: () => number;
}

export const IMPLEMENTED_ROUTES = [
  ['GET', '/api/auth/me'],
  ['POST', '/api/auth/logout'],
  ['GET', '/api/auth/protected/:routeTarget'],
  ['GET', '/api/health/live'],
  ['GET', '/api/live'],
  ['GET', '/api/health'],
  ['GET', '/api/ready'],
  ['GET', '/api/modules'],
  ['GET', '/api/live-page-config'],
  ['GET', '/api/marketplace/listings'],
  ['GET', '/api/marketplace/listings/:id'],
  ['GET', '/api/marketplace/categories'],
  ['GET', '/api/notifications'],
  ['POST', '/api/notifications/read'],
  ['POST', '/api/notifications/clear'],
  ['GET', '/api/services/payment-config'],
  ['GET', '/api/services/listings/:id/profile'],
  ['GET', '/api/services/listings/:id/availability'],
  ['GET', '/api/services/listings/:id/reviews'],
  ['POST', '/api/bookings/atomic'],
  ['POST', '/api/stays/checkout'],
  ['POST', '/api/stays/payments/razorpay/webhook'],
  ['POST', '/api/stays/bookings/:bookingId/cancel'],
  ['POST', '/api/stays/payments/razorpay/verify'],
  ['POST', '/api/payments/intents/:intentId/refund'],
  ['GET', '/api/payments/intents/:intentId'],
  ['POST', '/api/services/bookings/:id/refund'],
  ['POST', '/api/services/bookings/:id/actions'],
  ['POST', '/api/services/payments/sandbox/webhook'],
  ['POST', '/api/venue-payments/sandbox/webhook'],
  ['POST', '/api/venue-bookings/:id/payment-intent'],
  ['GET', '/api/admin/pg/bookings'],
  ['GET', '/api/admin/pg/audit'],
  ['GET', '/api/pg/bookings/:id/audit-trail'],
  ['POST', '/api/admin/pg/bookings/:id/adjust'],
  ['POST', '/api/admin/pg/bookings/:id/waive-fee'],
  ['POST', '/api/admin/pg/bookings/:id/approve-refund'],
  ['GET', '/api/admin/users'],
  ['PATCH', '/api/admin/users/:id/role'],
  ['PATCH', '/api/admin/users/:id/status'],
  ['PATCH', '/api/admin/users/:id/verify'],
  ['POST', '/api/venue-bookings/:id/actions'],
  ['PATCH', '/api/provider/venue-bookings/:id/reschedule'],
  ['POST', '/api/venue-bookings/:id/disputes'],
  ['POST', '/api/admin/venue-disputes/:id/resolve'],
  ['POST', '/api/classes/enrollments/:id/cancel'],
  ['POST', '/api/pg/bookings'],
  ['POST', '/api/venue-bookings'],
  ['PUT', '/api/provider/pg/listings/:listingId/inventory'],
  ['GET', '/api/stays/:listingId/availability'],
  ['GET', '/api/stays/:listingId/room-types'],
  ['GET', '/api/stays/search'],
  ['GET', '/api/stays/:listingId/calendar'],
  ['GET', '/api/stays/:listingId/reviews'],
  ['GET', '/api/pg/payment-capabilities'],
  ['POST', '/api/stays/:listingId/holds'],
  ['POST', '/api/stays/holds/:token/confirm'],
  ['POST', '/api/stays/holds/:token/release'],
  ['POST', '/api/pg/bookings/:id/payment-intent'],
  ['POST', '/api/services/bookings/:id/payment-intent'],
  ['POST', '/api/services/bookings/:id/confirm-delivery'],
  ['POST', '/api/services/bookings/:id/otp'],
  ['POST', '/api/services/bookings/:id/verify-otp'],
  ['POST', '/api/pg/payments/razorpay/webhook'],
  ['POST', '/api/pg/payments/provider-webhook'],
  ['GET', '/api/services/bookings'],
  ['GET', '/api/services/bookings/:id/tracking'],
  ['POST', '/api/services/bookings/:id/tracking/location'],
  ['GET', '/api/services/earnings'],
  ['POST', '/api/services/bookings/:id/payment-claim'],
  ['GET', '/api/services/payment-claims'],
  ['POST', '/api/admin/services/payment-claims/:id/decision'],
  ['POST', '/api/services/bookings/:id/review'],
  ['GET', '/api/services/payment-intents/:id'],
  ['PUT', '/api/services/provider/schedule'],
  ['POST', '/api/services/provider/blackouts'],
  ['GET', '/api/services/provider/credentials'],
  ['POST', '/api/services/provider/credentials'],
  ['GET', '/api/provider/registrations/me'],
  ['GET', '/api/platform-settings/access'],
  ['GET', '/api/service-catalog'],
  ['GET', '/api/service-catalog/:id'],
  ['GET', '/api/admin/service-catalog'],
  ['GET', '/api/admin/service-catalog/audit'],
  ['GET', '/api/admin/service-catalog/verifications'],
  ['GET', '/api/admin/service-catalog/credentials'],
  ['POST', '/api/admin/service-catalog/credentials/:id/decision'],
  ['POST', '/api/admin/service-catalog/documents/:id/decision'],
  ['GET', '/api/admin/service-catalog/:id'],
  ['POST', '/api/admin/service-catalog/:id/draft'],
  ['POST', '/api/admin/service-catalog/:id/publish'],
  ['POST', '/api/admin/service-catalog/:id/rollback'],
  ['POST', '/api/admin/service-catalog/:id/enabled'],
  ['GET', '/api/venues/categories'],
  ['GET', '/api/admin/venues/categories'],
  ['PUT', '/api/admin/venues/categories/:id'],
  ['GET', '/api/venues/:listingId/booking-settings'],
  ['GET', '/api/venues/:listingId/calendar'],
  ['POST', '/api/venues/:listingId/quote'],
  ['PUT', '/api/provider/venues/:listingId/booking-settings'],
  ['GET', '/api/provider/venues/:listingId/blocks'],
  ['POST', '/api/provider/venues/:listingId/blocks'],
  ['DELETE', '/api/provider/venues/:listingId/blocks/:blockId'],
  ['PUT', '/api/provider/venues/:listingId/seasonal-rate'],
  ['GET', '/api/venue-bookings'],
  ['GET', '/api/venues/payment-capabilities'],
  ['GET', '/api/classes/listings/:listingId/batches'],
  ['POST', '/api/classes/enrollments'],
  ['GET', '/api/classes/enrollments'],
  ['GET', '/api/provider/classes/enrollments'],
  ['GET', '/api/admin/classes/enrollments'],
  ['PATCH', '/api/admin/classes/batches/:id/review'],
  ['GET', '/api/provider/classes/batches'],
  ['GET', '/api/admin/classes/batches'],
  ['POST', '/api/provider/classes/listings/:listingId/batches'],
  ['PATCH', '/api/provider/classes/batches/:id'],
  ['GET', '/api/stays/:listingId/quote'],
  ['GET', '/api/stays/bookings'],
  ['GET', '/api/stays/wishlists'],
  ['PUT', '/api/stays/wishlists/:listingId'],
  ['DELETE', '/api/stays/wishlists/:listingId'],
  ['GET', '/api/pg/listings/:listingId/inventory'],
  ['GET', '/api/pg/bookings'],
  ['POST', '/api/pg/bookings/:id/cancel'],
  ['GET', '/api/pg/bookings/:id/payment'],
  ['GET', '/api/pg/bookings/:id/audit'],
  ['GET', '/api/payments/capabilities'],
  ['POST', '/api/provider/pg/bookings/:id/:action'],
  ['GET', '/api/provider/pg/listings/:listingId/blocks'],
  ['POST', '/api/provider/pg/listings/:listingId/blocks'],
  ['GET', '/api/stays/host/listings'],
  ['GET', '/api/stays/host/listings/:listingId'],
  ['POST', '/api/stays/host/listings/:listingId/submit'],
  ['GET', '/api/stays/host/bookings'],
  ['POST', '/api/stays/host/onboard'],
  ['GET', '/api/stays/hosts/:hostId'],
  ['PUT', '/api/stays/host/listings/:listingId/documents'],
  ['GET', '/api/businesses'],
  ['GET', '/api/businesses/:id'],
  ['POST', '/api/businesses'],
  ['PATCH', '/api/admin/businesses/:id/access'],
  ['POST', '/api/businesses/:id/invitations'],
  ['POST', '/api/business-invitations/accept'],
  ['GET', '/api/businesses/:id/members'],
  ['GET', '/api/businesses/:id/invitations'],
  ['GET', '/api/admin/businesses'],
  ['POST', '/api/businesses/:id/ownership-transfer'],
  ['POST', '/api/business-ownership-transfers/accept'],
  ['GET', '/api/admin/modules'],
  ['PUT', '/api/admin/modules/:moduleKey'],
  ['GET', '/api/admin/policies'],
  ['PUT', '/api/admin/policies'],
  ['POST', '/api/live-page-config/draft'],
  ['POST', '/api/live-page-config/publish'],
  ['POST', '/api/live-page-config/rollback'],
  ['POST', '/api/live-page-config/section-styles'],
  ['POST', '/api/live-page-config/visibility'],
  ['PATCH', '/api/platform-settings/module-flags/:moduleKey'],
  ['POST', '/api/pg/bookings/:id/disputes'],
  ['GET', '/api/pg/bookings/:id/disputes'],
  ['POST', '/api/admin/pg/disputes/:id/review'],
  ['POST', '/api/admin/pg/disputes/:id/resolve'],
  ['POST', '/api/provider/pg/bookings/:id/payment-claim'],
  ['GET', '/api/pg/bookings/:id/claims'],
  ['POST', '/api/admin/pg/claims/:id/decision'],
  ['GET', '/api/pg/bookings/:id/invoice'],
  ['GET', '/api/pg/bookings/:id/invoices'],
  ['GET', '/api/stays/admin/listings'],
  ['GET', '/api/stays/admin/listings/:listingId/audit'],
  ['POST', '/api/stays/admin/listings/:listingId/review'],
  ['POST', '/api/stays/holds'],
  ['POST', '/api/stays/requests'],
  ['GET', '/api/stays/bookings/:bookingId/qr'],
  ['GET', '/api/stays/bookings/:bookingId/receipt'],
  ['POST', '/api/stays/bookings/:bookingId/review'],
  ['POST', '/api/locations/nearest'],
  ['GET', '/api/mail/status'],
  ['POST', '/api/payments/sandbox/psp-webhook'],
  ['POST', '/api/account/close'],
  ['GET', '/api/builder/registry'],
  ['GET', '/api/builder/pages'],
  ['GET', '/api/builder/pages/:key'],
  ['GET', '/api/builder/pages/:key/versions'],
  ['POST', '/api/builder/pages/:key/draft'],
  ['POST', '/api/builder/pages/:key/publish'],
  ['POST', '/api/builder/pages/:key/rollback'],
  ['GET', '/api/builder/entities'],
  ['GET', '/api/builder/entities/:key'],
  ['POST', '/api/builder/entities/:key/draft'],
  ['POST', '/api/builder/entities/:key/publish'],
  ['POST', '/api/builder/entities/:key/rollback'],
  ['GET', '/api/builder/entities/:key/records'],
  ['POST', '/api/builder/entities/:key/records'],
  ['POST', '/api/builder/entities/:key/records/:id/archive'],
  ['GET', '/api/builder/reports/:metric'],
  ['GET', '/api/builder/audit'],
  ['POST', '/api/provider/registrations'],
  ['GET', '/api/admin/provider-registrations'],
  ['PATCH', '/api/admin/provider-registrations/:id/review'],
  ['GET', '/api/provider/listings'],
  ['GET', '/api/admin/provider/listings'],
  ['GET', '/api/admin/provider-listing-owners'],
  ['POST', '/api/provider/listings'],
  ['PATCH', '/api/provider/listings/:id'],
  ['PATCH', '/api/admin/provider/listings/:id/review'],
  ['DELETE', '/api/provider/listings/:id'],
  ['PUT', '/api/stays/host/properties'],
  ['POST', '/api/stays/host/room-types'],
  ['POST', '/api/stays/host/units'],
  ['POST', '/api/stays/host/blocks'],
  ['PUT', '/api/stays/host/media-order'],
  ['POST', '/api/stays/host/bookings/scan'],
  ['POST', '/api/stays/host/bookings/:bookingId/action'],
  ['GET', '/api/super-admin/overview'],
  ['POST', '/api/super-admin/users/action'],
  ['POST', '/api/super-admin/listings/action'],
  ['POST', '/api/super-admin/payments/action'],
  ['POST', '/api/refunds/:refundId/reconcile-manual'],
  ['POST', '/api/admin/users'],
  ...REMAINING_ROUTE_INVENTORY,
] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BODY_BYTES = 1024 * 1024;
const MAX_WEBHOOK_BYTES = 512 * 1024;

const SQL_ERRORS: Record<string, number> = {
  AUTH_REQUIRED: 401, AUTH_INVALID: 401, ACTIVE_PROFILE_REQUIRED: 403, ACTIVE_CUSTOMER_REQUIRED: 403,
  CUSTOMER_ROLE_REQUIRED: 403, CUSTOMER_GOOGLE_IDENTITY_REQUIRED: 403, VERIFIED_GOOGLE_IDENTITY_REQUIRED: 403,
  FORBIDDEN_ROLE: 403, PG_BOOKING_NOT_OWNED: 403, PG_BOOKING_NOT_FOUND: 404, PG_BOOKING_NOT_PAYABLE: 409,
  PG_BOOKING_ALREADY_PAID: 409, PG_AMOUNT_NOT_CONFIGURED: 409, PG_BOOKING_DISABLED: 409,
  INVALID_PG_BOOKING: 400, INVALID_PG_INVENTORY: 400, INVALID_ROOM_TYPE_ID: 400, INVALID_LISTING_ID: 400,
  INVALID_BOOKING_ID: 400, INVALID_PAYMENT_MODE: 400, MISSING_IDEMPOTENCY_KEY: 400,
  IDEMPOTENCY_CONFLICT: 409, MERCHANT_VPA_NOT_CONFIGURED: 503, RAZORPAY_NOT_CONFIGURED: 503,
  RAZORPAY_WEBHOOK_NOT_CONFIGURED: 503, RAZORPAY_UNREACHABLE: 502, RAZORPAY_ORDER_FAILED: 502,
  INVALID_PROVIDER_EVENT: 400, INVALID_PROVIDER_EVENT_TYPE: 400, PAYMENT_INTENT_NOT_FOUND: 404,
  PAYMENT_INTENT_NOT_SETTLEABLE: 409, PAYMENT_AMOUNT_MISMATCH: 400, PAYMENT_BINDING_MISMATCH: 409,
  PAYMENT_PROVIDER_MISMATCH: 409, PAYMENT_NOT_VERIFIED: 409, INVALID_WEBHOOK_SIGNATURE: 401,
  INVALID_PROVIDER_SIGNATURE: 401, INVALID_VENUE_BOOKING: 400, VENUE_BOOKING_NOT_FOUND: 404,
  VENUE_QUOTE_CURRENCY_INVALID: 400, HOLD_EXPIRED: 409, BOOKING_ID_REQUIRED: 400,
  SUPER_ADMIN_REQUIRED: 403, INVALID_PAYMENT_SIGNATURE: 401, REFUND_PROVIDER_NOT_CONFIGURED: 503,
  VENUE_BOOKING_HOLD_EXPIRED: 409, VENUE_PAYMENT_PROVIDER_MISMATCH: 409, PAYMENT_NOT_CAPTURED: 409,
  RAZORPAY_ORDER_MISMATCH: 409, INVALID_CHECKOUT_PAYLOAD: 400, INVALID_BOOKING_ACTION: 400,
  ADJUSTMENT_REASON_REQUIRED: 400, INVALID_WAIVER_AMOUNT: 400, INVALID_REFUND_AMOUNT: 400,
  INVALID_ACCOUNT_STATUS: 400, INVALID_ROLE: 400, AUDIT_REASON_REQUIRED: 400, ADMIN_REQUIRED: 403,
  INVALID_VENUE_BOOKING_ACTION: 400, INVALID_DISPUTE_REASON: 400, INVALID_DISPUTE_RESOLUTION: 400,
  INVALID_ENROLLMENT_ID: 400, CLASS_ENROLLMENT_NOT_FOUND: 404,
  NO_REFUND_DUE: 409, PAYMENT_REFERENCE_MISSING: 409, REFUND_ALREADY_PROCESSED: 409,
  INVALID_SERVICE_ACTION: 400, BOOKING_FORBIDDEN: 403, PROVIDER_ACTION_REQUIRED: 403, RESCHEDULE_PROVIDER_ONLY: 403,
  BOOKING_NOT_FOUND: 404, BOOKING_STATE_CONFLICT: 409, BOOKING_NOT_RESCHEDULABLE: 409,
  ADMIN_APPROVAL_REQUIRED: 409, LICENSED_PHARMACY_REQUIRED: 409, SERVICE_DOCUMENTS_NOT_VERIFIED: 409,
  DELIVERY_CONFIRMATION_REQUIRED: 409, OTP_REQUIRED_FOR_CONFIRMATION: 409, PRESCRIPTION_NOT_VERIFIED: 409,
  CANCELLATION_REASON_REQUIRED: 400, REASON_TOO_LONG: 400, COMPLETED_BOOKING_CANNOT_BE_CANCELLED: 409,
  CUSTOMER_CANCEL_WINDOW_CLOSED: 409, PROVIDER_CANCEL_WINDOW_CLOSED: 409, BOOKING_EXPIRED: 409,
  SERVICE_DATE_IN_PAST: 400, INVALID_SERVICE_DATE: 400, INVALID_TIME_SLOT: 400,
  SERVICE_DATE_UNAVAILABLE: 409, SERVICE_SLOT_UNAVAILABLE: 409, SERVICE_SLOT_ALREADY_BOOKED: 409, SERVICE_DATE_TOO_FAR: 400,
  OTP_EXPIRED: 409, OTP_NOT_FOUND: 409, OTP_ALREADY_USED: 409, OTP_ATTEMPTS_EXCEEDED: 409, OTP_INVALID: 400,
  OTP_DISABLED_FOR_SERVICE: 409, TRACKING_NOT_ACTIVE: 409, DELIVERY_PROFILE_NOT_FOUND: 404,
  DELIVERY_CONFIRMATION_NOT_REQUIRED: 409, FORBIDDEN: 403,
  RAZORPAY_REFUND_FAILED: 502, RAZORPAY_UPI_QR_FAILED: 502, REFUND_PAYMENT_MISMATCH: 409,
  REFUND_AMOUNT_MISMATCH: 409, REFUND_CURRENCY_MISMATCH: 409, REFUND_NOT_ACCEPTED: 502,
  REFUND_EXCEEDS_PAYMENT: 400, COMPLETED_JOB_REFUND_REQUIRES_PROVIDER: 409, SERVICE_REFUND_FAILED: 500,
  INVALID_IDEMPOTENCY_KEY: 400, LISTING_ID_REQUIRED: 400, INVALID_SERVICE_ADDRESS: 400,
  INVALID_CUSTOMER_PHONE: 400, SERVICE_LISTING_NOT_AVAILABLE: 404, SERVICE_CATEGORY_NOT_FOUND: 404,
  SERVICE_CATEGORY_DISABLED: 409, SERVICE_CATEGORY_LISTING_MISMATCH: 409,
  SERVICE_DELIVERY_MODE_NOT_ALLOWED: 400, SERVICE_PROVIDER_NOT_AVAILABLE: 409,
  SERVICE_INVALID_QUANTITY: 400, INVALID_PAYMENT_METHOD: 400, PAYMENT_EVIDENCE_REQUIRED: 400,
  PAYMENT_REFERENCE_REQUIRED: 400, BOOKING_NOT_COMPLETED: 409, PAYMENT_DISABLED_FOR_SERVICE: 409,
  PAYMENT_ALREADY_RECORDED: 409, PAYMENT_CLAIM_ALREADY_PENDING: 409, PAYMENT_CLAIM_NOT_FOUND: 404,
  PAYMENT_CLAIM_ALREADY_REVIEWED: 409, FORBIDDEN_ADMIN_REQUIRED: 403, INVALID_RATING: 400,
  REVIEW_REQUIRES_COMPLETED_BOOKING: 409, REVIEW_ALREADY_SUBMITTED: 409,
  PROVIDER_SESSION_REQUIRED: 403, CUSTOMER_SESSION_REQUIRED: 403, INVALID_WORKING_DAYS: 400,
  INVALID_OPENING_WINDOW: 400, INVALID_SLOT_DURATION: 400, INVALID_TRAVEL_RADIUS: 400,
  INVALID_DATES: 400, TRACKING_UPDATE_TOO_FREQUENT: 429,
  INVALID_BOOKING_SCOPE: 400, INVALID_VENUE_RESCHEDULE: 400, INVALID_VENUE_SETTINGS: 400,
  INVALID_VENUE_ADDON: 400, INVALID_VENUE_TIME_ZONE: 400, INVALID_SEASONAL_RATE: 400,
  INVALID_CALENDAR_RANGE: 400, INVALID_VENUE_QUOTE: 400, INVALID_VENUE_SLOT_DURATION: 400,
  VENUE_INVENTORY_NOT_CONFIGURED: 409, VENUE_SLOT_BLOCKED: 409, VENUE_BOOKING_FORBIDDEN: 403,
  PROVIDER_ROLE_REQUIRED: 403, VENUE_LISTING_NOT_OWNED: 403, LISTING_NOT_OWNED: 403,
  VENUE_BOOKING_DISABLED: 409, VENUE_OUTSIDE_BOOKING_WINDOW: 400, VENUE_CAPACITY_EXCEEDED: 400,
  VENUE_SLOT_NOT_OFFERED: 400, VENUE_NOT_AVAILABLE: 404, VENUE_BOOKING_NOT_DISPUTABLE: 409,
  VENUE_DISPUTE_ALREADY_OPEN: 409, VENUE_DISPUTE_NOT_FOUND: 404, VENUE_DISPUTE_ALREADY_RESOLVED: 409,
  VENUE_DISPUTE_FORBIDDEN: 403,
  INVALID_VENUE_CATEGORY: 400,
  INVALID_BATCH_TITLE: 400, INVALID_DELIVERY_MODE: 400, INVALID_FEE_UNIT: 400,
  INVALID_BATCH_TIMING: 400, INVALID_BATCH_CAPACITY: 400, INVALID_WAITLIST_CAPACITY: 400,
  INVALID_BATCH_FEE: 400, INVALID_START_DATE: 400, INVALID_END_DATE: 400, INVALID_DATE_RANGE: 400,
  LISTING_NOT_FOUND: 404, FORBIDDEN_NOT_COURSE_OWNER: 403, COURSE_LISTING_REQUIRED: 409,
  LISTING_NOT_OPEN_FOR_BATCHES: 409, INVALID_BATCH_STATUS: 400,
  BATCH_NOT_FOUND_OR_IMMUTABLE: 404, FORBIDDEN_PROVIDER_ROLE_REQUIRED: 403,
  INVALID_BATCH_STATUS_FILTER: 400, INVALID_BATCH_ID: 400, INVALID_REQUEST_ID: 400,
  INVALID_REVIEW_DECISION: 400, CLASS_ENROLLMENT_REJECTED: 409,
  PAYMENT_MODE_PRICE_MISMATCH: 400, FREE_BATCH_REQUIRES_FREE_PAYMENT_MODE: 400,
  ENROLLMENT_REQUEST_CONFLICT: 409, DUPLICATE_ENROLLMENT: 409, BATCH_FULL: 409,
  BATCH_NOT_AVAILABLE: 404, BATCH_NOT_FOUND: 404, BATCH_REVIEW_STATE_CONFLICT: 409,
  COURSE_NOT_APPROVED: 409, ENROLLMENT_NOT_FOUND: 404, ENROLLMENT_NOT_OWNED_BY_SESSION: 403,
  ONLINE_PAYMENT_PROVIDER_NOT_CONFIGURED: 503,
  SERVICE_CATALOG_SUPER_ADMIN_REQUIRED: 403, SERVICE_CATALOG_ADMIN_REQUIRED: 403,
  SERVICE_CATALOG_AUTH_REQUIRED: 401, SERVICE_CATALOG_NOT_FOUND: 404,
  SERVICE_CATALOG_VERSION_NOT_FOUND: 404, SERVICE_CATALOG_VERSION_NOT_DRAFT: 409,
  SERVICE_CATALOG_VERSION_CONFLICT: 409, SERVICE_CATALOG_VERSION_IMMUTABLE: 409,
  SERVICE_CATALOG_TENANT_MISMATCH: 409, SERVICE_CATALOG_REASON_REQUIRED: 400,
  SERVICE_CATALOG_REVIEW_NOTE_REQUIRED: 400, SERVICE_CATALOG_INVALID_REVIEW_STATUS: 400,
  SERVICE_CATALOG_INVALID_KEY: 400, SERVICE_CATALOG_INVALID_TENANT: 400,
  SERVICE_DOCUMENT_NOT_FOUND: 404, SERVICE_CREDENTIAL_NOT_FOUND: 404,
  SERVICE_CATALOG_PROVIDER_REQUIRED: 403, SERVICE_CATALOG_ACCOUNT_INACTIVE: 403,
  SERVICE_CATALOG_INVALID_CREDENTIAL_TYPE: 400, SERVICE_CATALOG_INVALID_LICENSE_NUMBER: 400,
  SERVICE_CATALOG_INVALID_PROVIDER: 400, SERVICE_CATALOG_INVALID_EXPIRY: 400,
  SERVICE_INVALID_DOCUMENT_REFERENCE: 400, SERVICE_CATALOG_CONFLICT: 409,
  SERVICE_CATALOG_FORBIDDEN: 403, SERVICE_CATALOG_UNAVAILABLE: 503,
  SERVICE_CATALOG_INVALID_VERSION: 400, SERVICE_CATALOG_INVALID_CONFIG: 400,
  PG_BOOKING_NOT_CANCELLABLE: 409, PG_CANCELLATION_CLOSED: 409, PG_PAYMENT_PENDING: 409,
  INVALID_LEASE_MONTHS: 400, INVALID_MOVE_IN_DATE: 400, INVALID_ROOM_TYPE: 400,
  ROOM_TYPE_NOT_FOUND: 404, INVALID_PG_BLOCK: 400, OWNED_PG_BED_REQUIRED: 403,
  PG_BED_ALREADY_RESERVED: 409, PG_BLOCK_OVERLAP: 409, INVALID_BLOCK_ID: 400,
  ACTIVE_PROVIDER_REQUIRED: 403, PROPERTY_NAME_AND_CITY_REQUIRED: 400, INVALID_PROPERTY_OPTIONS: 400,
  OWNED_STAY_LISTING_REQUIRED: 404, STAY_PROFILE_INCOMPLETE: 400, STAY_PHOTOS_REQUIRED: 400,
  STAY_VERIFICATION_DOCS_REQUIRED: 400, STAY_NOT_SUBMITTABLE: 400, HOST_NOT_FOUND: 404,
  INVALID_HOST_ID: 400,
};

export class HttpError extends Error {
  constructor(public status: number, public code: string, message = '') {
    super(message || code);
  }
}

function jsonResponse(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extra,
    },
  });
}

function errorStatus(error: unknown, fallback = 500): { status: number; code: string } {
  const raw = String((error as { message?: string })?.message || '');
  const match = Object.keys(SQL_ERRORS).find((candidate) => raw.includes(candidate));
  if (match) return { status: SQL_ERRORS[match], code: match };
  const code = String((error as { code?: string })?.code || '');
  if (code === '23505') return { status: 409, code: 'IDEMPOTENCY_CONFLICT' };
  if (code === '23503' || code === '23514' || code === '22P02' || code === '22023') return { status: 400, code: 'INVALID_INPUT' };
  if (code === '42501') return { status: 403, code: 'FORBIDDEN' };
  if (code === 'P0002') return { status: 404, code: 'NOT_FOUND' };
  if (code === 'P0001' || code === '23P01' || code === '40001') return { status: 409, code: 'CONFLICT' };
  return { status: fallback, code: 'API_OPERATION_FAILED' };
}

function normalizeJson<T>(value: unknown): T {
  if (typeof value === 'string') {
    try { return JSON.parse(value) as T; } catch { /* fall through */ }
  }
  return value as T;
}

function decodeTokenPayload(token: string): { iat?: number; exp?: number } {
  try {
    const part = token.split('.')[1];
    if (!part) return {};
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(atob(padded)) as { iat?: number; exp?: number };
    return { iat: payload.iat, exp: payload.exp };
  } catch {
    return {};
  }
}

function extractToken(req: Request): string {
  const raw = String(req.headers.get('x-bos-session-token') || req.headers.get('authorization') || '').trim();
  return raw.replace(/^Bearer\s+/i, '').trim();
}

function authProvider(user: AuthUser): 'google' | 'phone' | null {
  const provider = String(user.app_metadata?.provider || user.user_metadata?.provider || '').toLowerCase();
  if (provider === 'google' || provider === 'phone') return provider;
  return null;
}

function redirectTarget(role: string): 'marketplace' | 'provider_portal' | 'admin_console' {
  if (role === 'admin') return 'admin_console';
  if (role === 'provider') return 'provider_portal';
  return 'marketplace';
}

function clientIp(req: Request): string {
  // Only trust the header set by the owner-controlled Cloudflare Pages proxy
  // after the proxy-secret check in the gateway. Direct callers cannot choose
  // their rate-limit bucket by spoofing cf-connecting-ip or X-Forwarded-For.
  const proxied = String(req.headers.get('x-bos-client-ip') || '').trim();
  return (proxied || 'unknown').slice(0, 128);
}

function timingSafeEqualText(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

const LIVENESS_PATHS = new Set(['/api/health/live', '/api/live']);
const READINESS_PATHS = new Set(['/api/health', '/api/ready']);

async function healthResponse(
  method: string,
  pathname: string,
  headers: Record<string, string>,
  deps: GatewayDeps,
): Promise<Response | null> {
  if (method !== 'GET') return null;
  if (LIVENESS_PATHS.has(pathname)) {
    return jsonResponse(200, { ok: true, service: 'bookourspace-api', probe: 'liveness' }, headers);
  }
  if (READINESS_PATHS.has(pathname)) {
    try {
      await deps.withTransaction({ role: 'anon' }, async (client) => {
        await client.query('select 1 as healthy');
      });
      return jsonResponse(200, { ok: true, service: 'bookourspace-api' }, headers);
    } catch {
      return jsonResponse(503, { ok: false, error: 'DATABASE_UNAVAILABLE' }, headers);
    }
  }
  return null;
}

function routeBucket(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return `/${parts.slice(0, 2).join('/')}/`.slice(0, 128);
}

function policyFor(method: string, route: string): { limit: number; windowSeconds: number } {
  if (method === 'POST' && route === '/api/ai/') return { limit: 30, windowSeconds: 60 };
  if (/^\/api\/auth\//.test(route)) return { limit: 20, windowSeconds: 60 };
  if (/^\/api\/(?:payments|refunds|bookings|stays\/(?:holds|checkout)|seats\/hold)/.test(route)) return { limit: 120, windowSeconds: 60 };
  if (/^\/api\/(?:admin|super-admin)\//.test(route)) return { limit: 300, windowSeconds: 60 };
  if (/^\/api\/builder\//.test(route)) return { limit: 120, windowSeconds: 60 };
  return { limit: 300, windowSeconds: 60 };
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.toLowerCase().charCodeAt(i) ^ b.toLowerCase().charCodeAt(i);
  return diff === 0;
}

function allowedOrigins(env: GatewayEnv): Set<string> {
  const raw = [env.BOS_EDGE_ALLOWED_ORIGINS, env.BOS_WEB_APP_ORIGINS, env.BOS_NATIVE_APP_ORIGINS]
    .filter(Boolean).join(',');
  return new Set(raw.split(',').map((item) => item.trim()).filter((item) => item && item !== '*'));
}

function corsHeaders(req: Request, env: GatewayEnv): Record<string, string> {
  const origin = String(req.headers.get('origin') || '').trim();
  if (!origin || !allowedOrigins(env).has(origin)) return {};
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,idempotency-key,x-idempotency-key,x-bos-session-token,x-razorpay-signature,x-bos-signature,x-request-id',
    'access-control-max-age': '600',
    vary: 'Origin',
  };
}

async function readBody(req: Request, maxBytes: number): Promise<{ bytes: Uint8Array; text: string }> {
  const declared = Number(req.headers.get('content-length') || 0);
  if (Number.isFinite(declared) && declared > maxBytes) throw new HttpError(413, 'PAYLOAD_TOO_LARGE');
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new HttpError(413, 'PAYLOAD_TOO_LARGE');
  return { bytes, text: new TextDecoder().decode(bytes) };
}

function jsonBody<T = Record<string, unknown>>(text: string): T {
  if (!text.trim()) return {} as T;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not-object');
    return parsed as T;
  } catch {
    throw new HttpError(400, 'INVALID_JSON');
  }
}

function safeNumber(value: unknown): number {
  return Number(value);
}

function requireText(value: unknown, code: string, max = 160): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > max) throw new HttpError(400, code);
  return text;
}

async function requireStayHost(client: SqlClient): Promise<{ id: string; email: string | null; full_name: string | null; phone: string | null; role: string; account_status: string; avatar_url: string | null }> {
  const profile = await loadProfile(client);
  if (['provider', 'admin'].includes(String(profile.role))) return profile;
  if (profile.role === 'customer') {
    const owned = await client.query<any>(
      `select 1 from public.listings
        where owner_id = auth.uid()
          and public.live_edit_listing_module(category_id, entity_type) = 'hotel_stay'
        limit 1`,
    );
    if (owned.rows[0]) return profile;
  }
  throw new HttpError(403, 'ACTIVE_PROVIDER_REQUIRED');
}

async function loadProfile(client: SqlClient, roles?: string[]): Promise<{ id: string; email: string | null; full_name: string | null; phone: string | null; role: string; account_status: string; avatar_url: string | null }> {
  const { rows } = await client.query<any>(
    `select id, email, full_name, phone, role, account_status, avatar_url
       from public.profiles where id = auth.uid() limit 1`,
  );
  const profile = rows[0];
  if (!profile || profile.account_status !== 'active') throw new HttpError(403, 'ACTIVE_PROFILE_REQUIRED');
  if (roles && !roles.includes(String(profile.role))) throw new HttpError(403, roles[0] === 'customer' ? 'CUSTOMER_ROLE_REQUIRED' : 'FORBIDDEN_ROLE');
  return profile;
}

function baseHeaders(req: Request, env: GatewayEnv): Record<string, string> {
  return corsHeaders(req, env);
}

function nowMs(deps: GatewayDeps): number {
  return (deps.now || Date.now)();
}

export function createGateway(deps: GatewayDeps): (req: Request) => Promise<Response> {
  const env = deps.env;
  const gateway = async (req: Request): Promise<Response> => {
    const headers = baseHeaders(req, env);
    const url = new URL(req.url);
    let pathname = url.pathname;
    const mountPrefix = '/functions/v1/api-gateway';
    if (pathname === mountPrefix || pathname.startsWith(`${mountPrefix}/`)) {
      pathname = pathname.slice(mountPrefix.length) || '/';
    }
    if (req.method === 'OPTIONS') {
      if (!String(req.headers.get('origin') || '').trim() || !Object.keys(headers).length) {
        return jsonResponse(403, { ok: false, error: 'ORIGIN_NOT_ALLOWED' }, headers);
      }
      return new Response(null, { status: 204, headers });
    }
    if (!pathname.startsWith('/api/')) return jsonResponse(404, { ok: false, error: 'API_ROUTE_NOT_FOUND' }, headers);

    // 0) Public process/database health probes (never rate-limited, no DB for liveness).
    const health = await healthResponse(req.method.toUpperCase(), pathname, headers, deps);
    if (health) return health;

    // 0b) Direct Edge Function invocation is refused. Every non-health request
    // must arrive through the owner-controlled Cloudflare Pages proxy with the
    // shared proxy secret; rate-limit client IP is trusted only after this check.
    const proxySecret = String(env.BOS_EDGE_PROXY_SECRET || '');
    if (proxySecret.length < 16) {
      return jsonResponse(503, { ok: false, error: 'EDGE_PROXY_SECRET_NOT_CONFIGURED' }, headers);
    }
    const suppliedProxySecret = String(req.headers.get('x-bos-edge-proxy-secret') || '');
    if (!timingSafeEqualText(suppliedProxySecret, proxySecret)) {
      return jsonResponse(403, { ok: false, error: 'DIRECT_INVOCATION_FORBIDDEN' }, headers);
    }

    // 1) Resolve the Supabase Auth user once (never trust custom/Bearer tokens unverified).
    let auth: AuthUser | null = null;
    let token = '';
    try {
      token = extractToken(req);
      if (token) auth = await deps.verifyUser(token);
    } catch {
      return jsonResponse(503, { ok: false, error: 'AUTH_SERVICE_UNAVAILABLE' }, headers);
    }

    // 2) Distributed rate limit (mirrors src/server/distributedApiRateLimit.ts).
    const method = req.method.toUpperCase();
    const route = routeBucket(pathname);
    const policy = policyFor(method, route);
    const secret = String(env.BOS_SERVER_HMAC_SECRET || '');
    if (secret.length < 32) {
      return jsonResponse(503, { ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' }, headers);
    }
    let limitResult: { allowed: boolean; retryAfterSeconds: number; remaining: number };
    try {
      const subject = auth ? auth.id : `ip:${clientIp(req)}`;
      const bucketHash = await hmacHex(secret, `${subject}\0${method}\0${route}`);
      limitResult = await deps.consumeRateLimit(bucketHash, policy.limit, policy.windowSeconds);
    } catch {
      return jsonResponse(503, { ok: false, error: 'RATE_LIMIT_SERVICE_UNAVAILABLE' }, headers);
    }
    const rateHeaders = {
      ...headers,
      'ratelimit-limit': String(policy.limit),
      'ratelimit-remaining': String(Math.max(0, limitResult.remaining)),
    };
    if (!limitResult.allowed) {
      const retryAfter = Math.max(1, Math.min(86400, Number(limitResult.retryAfterSeconds) || 1));
      return jsonResponse(429, { ok: false, error: 'RATE_LIMITED', retryAfterSeconds: retryAfter }, { ...rateHeaders, 'retry-after': String(retryAfter) });
    }

    // 3) Read body once (raw bytes needed for webhook signatures).
    let raw: { bytes: Uint8Array; text: string } | null = null;
    if (!['GET', 'HEAD'].includes(method)) {
      try {
        raw = await readBody(req, pathname.endsWith('/webhook') || pathname.endsWith('/provider-webhook') ? MAX_WEBHOOK_BYTES : MAX_BODY_BYTES);
      } catch (error) {
        if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, rateHeaders);
        return jsonResponse(400, { ok: false, error: 'INVALID_REQUEST_BODY' }, rateHeaders);
      }
    }

    const ctx = { req, url, pathname, method, env, deps, auth, token, raw, rateHeaders, userId: auth?.id || '' };
    try {
      return await dispatch(ctx);
    } catch (error) {
      if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, rateHeaders);
      const mapped = errorStatus(error);
      return jsonResponse(mapped.status, { ok: false, error: mapped.code }, rateHeaders);
    }
  };
  return gateway;
}

interface RouteContext {
  req: Request;
  url: URL;
  pathname: string;
  method: string;
  env: GatewayEnv;
  deps: GatewayDeps;
  auth: AuthUser | null;
  token: string;
  raw: { bytes: Uint8Array; text: string } | null;
  rateHeaders: Record<string, string>;
  userId: string;
}

type Handler = (ctx: RouteContext, params: Record<string, string>) => Promise<Response>;

const ROUTES: Array<{ method: string; pattern: RegExp; handler: Handler; names: string[] }> = [
  { method: 'GET', pattern: /^\/api\/auth\/me\/?$/i, handler: authMe, names: [] },
  { method: 'POST', pattern: /^\/api\/auth\/logout\/?$/i, handler: authLogout, names: [] },
  { method: 'GET', pattern: /^\/api\/auth\/protected\/([^/]+)\/?$/i, handler: authProtected, names: ['routeTarget'] },
  { method: 'GET', pattern: /^\/api\/modules\/?$/i, handler: publicModules, names: [] },
  { method: 'GET', pattern: /^\/api\/live-page-config\/?$/i, handler: livePageConfig, names: [] },
  { method: 'GET', pattern: /^\/api\/marketplace\/listings\/?$/i, handler: marketplaceListings, names: [] },
  { method: 'GET', pattern: /^\/api\/marketplace\/listings\/([^/]+)\/?$/i, handler: marketplaceListingDetail, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/marketplace\/categories\/?$/i, handler: marketplaceCategories, names: [] },
  { method: 'GET', pattern: /^\/api\/notifications\/?$/i, handler: notificationsList, names: [] },
  { method: 'POST', pattern: /^\/api\/notifications\/read\/?$/i, handler: notificationsRead, names: [] },
  { method: 'POST', pattern: /^\/api\/notifications\/clear\/?$/i, handler: notificationsClear, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/payment-config\/?$/i, handler: servicePaymentConfig, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/listings\/([^/]+)\/profile\/?$/i, handler: serviceListingProfile, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/listings\/([^/]+)\/availability\/?$/i, handler: serviceListingAvailability, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/listings\/([^/]+)\/reviews\/?$/i, handler: serviceListingReviews, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/bookings\/atomic\/?$/i, handler: atomicBooking, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/checkout\/?$/i, handler: stayCheckout, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/payments\/razorpay\/webhook\/?$/i, handler: stayRazorpayWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/bookings\/([^/]+)\/cancel\/?$/i, handler: stayCancel, names: ['bookingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/payments\/razorpay\/verify\/?$/i, handler: stayRazorpayVerify, names: [] },
  { method: 'POST', pattern: /^\/api\/payments\/intents\/([^/]+)\/refund\/?$/i, handler: stayRefund, names: ['intentId'] },
  { method: 'GET', pattern: /^\/api\/payments\/intents\/([^/]+)\/?$/i, handler: paymentIntentGet, names: ['intentId'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/refund\/?$/i, handler: serviceRefund, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/actions\/?$/i, handler: serviceBookingActions, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/payments\/sandbox\/webhook\/?$/i, handler: serviceSandboxWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/venue-payments\/sandbox\/webhook\/?$/i, handler: venueSandboxWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/([^/]+)\/payment-intent\/?$/i, handler: venuePaymentIntent, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/pg\/bookings\/?$/i, handler: adminPgBookings, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/pg\/audit\/?$/i, handler: adminPgAudit, names: [] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/audit-trail\/?$/i, handler: pgAuditTrail, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/bookings\/([^/]+)\/adjust\/?$/i, handler: adminPgAdjust, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/bookings\/([^/]+)\/waive-fee\/?$/i, handler: adminPgWaiveFee, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/pg\/bookings\/([^/]+)\/approve-refund\/?$/i, handler: adminPgApproveRefund, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/users\/?$/i, handler: adminUsersList, names: [] },
  { method: 'PATCH', pattern: /^\/api\/admin\/users\/([^/]+)\/role\/?$/i, handler: adminUserRole, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/admin\/users\/([^/]+)\/status\/?$/i, handler: adminUserStatus, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/admin\/users\/([^/]+)\/verify\/?$/i, handler: adminUserVerify, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/([^/]+)\/actions\/?$/i, handler: venueAction, names: ['id'] },
  { method: 'PATCH', pattern: /^\/api\/provider\/venue-bookings\/([^/]+)\/reschedule\/?$/i, handler: venueReschedule, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/([^/]+)\/disputes\/?$/i, handler: venueDispute, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/venue-disputes\/([^/]+)\/resolve\/?$/i, handler: venueResolveDispute, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/classes\/enrollments\/([^/]+)\/cancel\/?$/i, handler: classEnrollmentCancel, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/pg\/bookings\/?$/i, handler: pgCreateBooking, names: [] },
  { method: 'POST', pattern: /^\/api\/venue-bookings\/?$/i, handler: venueCreateBooking, names: [] },
  { method: 'PUT', pattern: /^\/api\/provider\/pg\/listings\/([^/]+)\/inventory\/?$/i, handler: pgUpsertInventory, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/([^/]+)\/availability\/?$/i, handler: stayAvailability, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/([^/]+)\/room-types\/?$/i, handler: stayRoomTypes, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/host\/listings\/?$/i, handler: stayHostListings, names: [] },
  { method: 'GET', pattern: /^\/api\/stays\/host\/listings\/([^/]+)\/?$/i, handler: stayHostListingDetail, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/listings\/([^/]+)\/submit\/?$/i, handler: stayHostListingSubmit, names: ['listingId'] },
  { method: 'PUT', pattern: /^\/api\/stays\/host\/listings\/([^/]+)\/documents\/?$/i, handler: stayHostListingDocuments, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/host\/bookings\/?$/i, handler: stayHostBookings, names: [] },
  { method: 'POST', pattern: /^\/api\/stays\/host\/onboard\/?$/i, handler: stayHostOnboard, names: [] },
  { method: 'GET', pattern: /^\/api\/stays\/hosts\/([^/]+)\/?$/i, handler: stayPublicHost, names: ['hostId'] },
  { method: 'GET', pattern: /^\/api\/stays\/search\/?$/i, handler: staySearch, names: [] },
  { method: 'GET', pattern: /^\/api\/stays\/bookings\/?$/i, handler: stayBookingsList, names: [] },
  { method: 'GET', pattern: /^\/api\/stays\/wishlists\/?$/i, handler: stayWishlistsList, names: [] },
  { method: 'PUT', pattern: /^\/api\/stays\/wishlists\/([^/]+)\/?$/i, handler: stayWishlistSave, names: ['listingId'] },
  { method: 'DELETE', pattern: /^\/api\/stays\/wishlists\/([^/]+)\/?$/i, handler: stayWishlistDelete, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/([^/]+)\/quote\/?$/i, handler: stayQuote, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/([^/]+)\/calendar\/?$/i, handler: stayCalendar, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/stays\/([^/]+)\/reviews\/?$/i, handler: stayReviews, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/pg\/payment-capabilities\/?$/i, handler: pgPaymentCapabilities, names: [] },
  { method: 'GET', pattern: /^\/api\/payments\/capabilities\/?$/i, handler: paymentCapabilities, names: [] },
  { method: 'GET', pattern: /^\/api\/pg\/listings\/([^/]+)\/inventory\/?$/i, handler: pgListingInventory, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/?$/i, handler: pgBookingsList, names: [] },
  { method: 'POST', pattern: /^\/api\/pg\/bookings\/([^/]+)\/cancel\/?$/i, handler: pgCancelBooking, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/payment\/?$/i, handler: pgBookingPayment, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/pg\/bookings\/([^/]+)\/audit\/?$/i, handler: pgAuditTrail, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/provider\/pg\/bookings\/([^/]+)\/(check_in|check_out)\/?$/i, handler: pgOwnerBookingAction, names: ['id', 'action'] },
  { method: 'GET', pattern: /^\/api\/provider\/pg\/listings\/([^/]+)\/blocks\/?$/i, handler: pgProviderBlocksList, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/provider\/pg\/listings\/([^/]+)\/blocks\/?$/i, handler: pgProviderBlockAdd, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/([^/]+)\/holds\/?$/i, handler: stayHold, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/stays\/holds\/([^/]+)\/confirm\/?$/i, handler: stayConfirm, names: ['token'] },
  { method: 'POST', pattern: /^\/api\/stays\/holds\/([^/]+)\/release\/?$/i, handler: stayRelease, names: ['token'] },
  { method: 'POST', pattern: /^\/api\/pg\/bookings\/([^/]+)\/payment-intent\/?$/i, handler: pgPaymentIntent, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/payment-intent\/?$/i, handler: servicePaymentIntent, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/confirm-delivery\/?$/i, handler: serviceConfirmDelivery, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/otp\/?$/i, handler: serviceCreateOtp, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/verify-otp\/?$/i, handler: serviceVerifyOtp, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/pg\/payments\/razorpay\/webhook\/?$/i, handler: pgRazorpayWebhook, names: [] },
  { method: 'POST', pattern: /^\/api\/pg\/payments\/provider-webhook\/?$/i, handler: pgProviderWebhook, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/bookings\/?$/i, handler: serviceBookingsList, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/bookings\/([^/]+)\/tracking\/?$/i, handler: serviceBookingTracking, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/tracking\/location\/?$/i, handler: serviceTrackingLocation, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/earnings\/?$/i, handler: serviceEarnings, names: [] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/payment-claim\/?$/i, handler: servicePaymentClaimCreate, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/payment-claims\/?$/i, handler: servicePaymentClaimsList, names: [] },
  { method: 'POST', pattern: /^\/api\/admin\/services\/payment-claims\/([^/]+)\/decision\/?$/i, handler: servicePaymentClaimDecision, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/services\/bookings\/([^/]+)\/review\/?$/i, handler: serviceBookingReviewCreate, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/services\/payment-intents\/([^/]+)\/?$/i, handler: servicePaymentIntentGet, names: ['id'] },
  { method: 'PUT', pattern: /^\/api\/services\/provider\/schedule\/?$/i, handler: serviceProviderScheduleUpsert, names: [] },
  { method: 'POST', pattern: /^\/api\/services\/provider\/blackouts\/?$/i, handler: serviceProviderBlackoutCreate, names: [] },
  { method: 'GET', pattern: /^\/api\/services\/provider\/credentials\/?$/i, handler: serviceProviderCredentialsList, names: [] },
  { method: 'POST', pattern: /^\/api\/services\/provider\/credentials\/?$/i, handler: serviceProviderCredentialSubmit, names: [] },
  { method: 'GET', pattern: /^\/api\/provider\/registrations\/me\/?$/i, handler: providerRegistrationMe, names: [] },
  { method: 'GET', pattern: /^\/api\/platform-settings\/access\/?$/i, handler: platformSettingsAccess, names: [] },
  { method: 'GET', pattern: /^\/api\/service-catalog\/?$/i, handler: publicServiceCatalog, names: [] },
  { method: 'GET', pattern: /^\/api\/service-catalog\/([^/]+)\/?$/i, handler: publicServiceCatalogDetail, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/service-catalog\/?$/i, handler: adminServiceCatalogList, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/service-catalog\/audit\/?$/i, handler: adminServiceCatalogAudit, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/service-catalog\/verifications\/?$/i, handler: adminServiceCatalogVerifications, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/service-catalog\/credentials\/?$/i, handler: adminServiceCatalogCredentials, names: [] },
  { method: 'POST', pattern: /^\/api\/admin\/service-catalog\/credentials\/([^/]+)\/decision\/?$/i, handler: adminServiceCatalogCredentialDecision, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/service-catalog\/documents\/([^/]+)\/decision\/?$/i, handler: adminServiceCatalogDocumentDecision, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/admin\/service-catalog\/([^/]+)\/?$/i, handler: adminServiceCatalogDetail, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/service-catalog\/([^/]+)\/draft\/?$/i, handler: adminServiceCatalogDraft, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/service-catalog\/([^/]+)\/publish\/?$/i, handler: adminServiceCatalogPublish, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/service-catalog\/([^/]+)\/rollback\/?$/i, handler: adminServiceCatalogRollback, names: ['id'] },
  { method: 'POST', pattern: /^\/api\/admin\/service-catalog\/([^/]+)\/enabled\/?$/i, handler: adminServiceCatalogEnabled, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/venues\/categories\/?$/i, handler: venueCategoriesPublic, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/venues\/categories\/?$/i, handler: venueCategoriesAdmin, names: [] },
  { method: 'PUT', pattern: /^\/api\/admin\/venues\/categories\/([^/]+)\/?$/i, handler: venueCategorySave, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/venues\/([^/]+)\/booking-settings\/?$/i, handler: venueBookingSettingsGet, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/venues\/([^/]+)\/calendar\/?$/i, handler: venueCalendarPublic, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/venues\/([^/]+)\/quote\/?$/i, handler: venueQuote, names: ['listingId'] },
  { method: 'PUT', pattern: /^\/api\/provider\/venues\/([^/]+)\/booking-settings\/?$/i, handler: venueProviderSettingsSave, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/provider\/venues\/([^/]+)\/blocks\/?$/i, handler: venueProviderBlocksList, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/provider\/venues\/([^/]+)\/blocks\/?$/i, handler: venueProviderBlockAdd, names: ['listingId'] },
  { method: 'DELETE', pattern: /^\/api\/provider\/venues\/([^/]+)\/blocks\/([^/]+)\/?$/i, handler: venueProviderBlockDelete, names: ['listingId', 'blockId'] },
  { method: 'PUT', pattern: /^\/api\/provider\/venues\/([^/]+)\/seasonal-rate\/?$/i, handler: venueProviderSeasonalRate, names: ['listingId'] },
  { method: 'GET', pattern: /^\/api\/venue-bookings\/?$/i, handler: venueBookingsList, names: [] },
  { method: 'GET', pattern: /^\/api\/venues\/payment-capabilities\/?$/i, handler: venuePaymentCapabilities, names: [] },
  { method: 'GET', pattern: /^\/api\/classes\/listings\/([^/]+)\/batches\/?$/i, handler: classPublicBatches, names: ['listingId'] },
  { method: 'POST', pattern: /^\/api\/classes\/enrollments\/?$/i, handler: classEnrollmentCreate, names: [] },
  { method: 'GET', pattern: /^\/api\/classes\/enrollments\/?$/i, handler: classEnrollmentsList, names: [] },
  { method: 'GET', pattern: /^\/api\/provider\/classes\/enrollments\/?$/i, handler: providerClassEnrollmentsList, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/classes\/enrollments\/?$/i, handler: adminClassEnrollmentsList, names: [] },
  { method: 'PATCH', pattern: /^\/api\/admin\/classes\/batches\/([^/]+)\/review\/?$/i, handler: adminClassBatchReview, names: ['id'] },
  { method: 'GET', pattern: /^\/api\/provider\/classes\/batches\/?$/i, handler: classBatchesListProvider, names: [] },
  { method: 'GET', pattern: /^\/api\/admin\/classes\/batches\/?$/i, handler: classBatchesListAdmin, names: [] },
  { method: 'POST', pattern: /^\/api\/provider\/classes\/listings\/([^/]+)\/batches\/?$/i, handler: classBatchCreate, names: ['listingId'] },
  { method: 'PATCH', pattern: /^\/api\/provider\/classes\/batches\/([^/]+)\/?$/i, handler: classBatchUpdate, names: ['id'] },
  ...BULK_ROUTES,
];

async function dispatch(ctx: RouteContext): Promise<Response> {
  let pathMatched = false;
  for (const route of ROUTES) {
    const match = route.pattern.exec(ctx.pathname);
    if (!match) continue;
    pathMatched = true;
    if (route.method !== ctx.method) continue;
    const params: Record<string, string> = {};
    try {
      route.names.forEach((name, index) => {
        const value = decodeURIComponent(match[index + 1] || '');
        if (!value || value.includes('/') || value.length > 160) throw new Error('bad-param');
        params[name] = value;
      });
    } catch {
      throw new HttpError(400, 'INVALID_PATH_PARAMETER');
    }
    return route.handler(ctx, params);
  }
  if (pathMatched) return jsonResponse(405, { ok: false, error: 'METHOD_NOT_ALLOWED' }, ctx.rateHeaders);
  return jsonResponse(404, { ok: false, error: 'API_ROUTE_NOT_FOUND' }, ctx.rateHeaders);
}

async function authMe(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const provider = authProvider(ctx.auth);
  if (!provider) return jsonResponse(503, { ok: false, error: 'AUTH_PROFILE_UNAVAILABLE' }, ctx.rateHeaders);
  const profile = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, email, full_name, phone, role, account_status, avatar_url
         from public.profiles where id = auth.uid() limit 1`,
    );
    return rows[0] || null;
  });
  if (!profile) return jsonResponse(503, { ok: false, error: 'AUTH_PROFILE_NOT_PROVISIONED' }, ctx.rateHeaders);
  if (!['customer', 'provider', 'admin'].includes(String(profile.role)) || profile.account_status !== 'active') {
    return jsonResponse(403, { ok: false, error: 'AUTH_PROFILE_INACTIVE' }, ctx.rateHeaders);
  }
  const times = decodeTokenPayload(ctx.token);
  const providerId = profile.role === 'provider' ? `prov-${ctx.auth.id.slice(0, 8).toLowerCase()}` : undefined;
  const name = String(profile.full_name || ctx.auth.user_metadata?.full_name || ctx.auth.email || 'BookOurSpace User');
  const email = String(profile.email || ctx.auth.email || '');
  const phone = String(ctx.auth.phone || profile.phone || '');
  const claims = {
    userId: String(profile.id),
    supabaseUserId: ctx.auth.id,
    email,
    name,
    role: String(profile.role),
    ...(providerId ? { providerId } : {}),
    phone,
    authProvider: provider,
    issuedAt: times.iat ? times.iat * 1000 : nowMs(ctx.deps),
    ...(times.exp ? { expiresAt: times.exp * 1000 } : {}),
  };
  let projectId = String(ctx.env.SUPABASE_PROJECT_ID || '');
  if (!projectId && ctx.env.SUPABASE_URL) {
    try { projectId = new URL(ctx.env.SUPABASE_URL).hostname.split('.')[0]; } catch { /* ignore */ }
  }
  return jsonResponse(200, {
    ok: true,
    authenticated: true,
    authProvider: provider,
    supabaseProjectId: projectId,
    claims,
    user: {
      id: String(profile.id),
      supabaseUserId: ctx.auth.id,
      name,
      email,
      phone,
      role: String(profile.role),
      ...(providerId ? { providerId } : {}),
      authProvider: provider,
      verified: true,
      accountStatus: 'active',
      status: 'active',
      city: '',
      avatarUrl: profile.avatar_url || '',
      joinedAt: new Date(nowMs(ctx.deps)).toISOString().slice(0, 10),
      lastLoginAt: new Date(nowMs(ctx.deps)).toISOString(),
      listingsCount: 0,
      bookingsCount: 0,
      totalSpentOrEarned: 0,
    },
    redirectTarget: redirectTarget(String(profile.role)),
  }, ctx.rateHeaders);
}

async function authLogout(ctx: RouteContext): Promise<Response> {
  if (!ctx.token) return jsonResponse(200, { ok: true, loggedOut: true, revoked: false }, ctx.rateHeaders);
  const result = await ctx.deps.logout(ctx.token);
  if (result === 'unavailable') return jsonResponse(503, { ok: false, error: 'SESSION_REVOCATION_UNAVAILABLE' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, loggedOut: true, revoked: result === 'revoked' }, ctx.rateHeaders);
}

async function pgCreateBooking(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = typeof body.listingId === 'string' ? body.listingId.trim() : '';
  const roomTypeId = typeof body.roomTypeId === 'string' ? body.roomTypeId : '';
  const moveIn = typeof body.moveIn === 'string' ? body.moveIn.trim() : '';
  const months = Number(body.months); const beds = Number(body.beds); const occupants = Number(body.occupants);
  const key = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  if (!listingId || listingId.length > 160 || !UUID.test(roomTypeId) || !DATE.test(moveIn)
    || !Number.isInteger(months) || !Number.isInteger(beds) || !Number.isInteger(occupants)
    || key.length < 8 || key.length > 128) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PG_BOOKING' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      `select public.pg_create_booking($1,$2,$3::date,$4,$5,$6,$7) as result`,
      [listingId, roomTypeId, moveIn, months, beds, occupants, key],
    );
    const created = normalizeJson<any>(rows[0]?.result) || {};
    const bookingId = typeof created.bookingId === 'string' ? created.bookingId : '';
    if (bookingId && created.replayed !== true) {
      const listing = await client.query<any>(
        `select business_id from public.listings where id=$1 and business_id is not null limit 1`, [listingId],
      );
      const businessId = listing.rows[0]?.business_id;
      if (businessId) {
        await client.setRole('service_role', ctx.auth!.id);
        await client.query(
          `update public.bookings set business_id=$1, updated_at=now()
            where id=$2 and listing_id=$3 and user_id=$4 and business_id is null`,
          [businessId, bookingId, listingId, ctx.auth!.id],
        );
      }
    }
    return created;
  });
  return jsonResponse(booking.replayed ? 200 : 201, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function venueCreateBooking(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'CUSTOMER_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const paymentMode = String(body.paymentMode || 'pay_at_venue');
  const sandboxOnline = ctx.env.BOS_PAYMENT_SANDBOX === '1'
    && String(ctx.env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '').length >= 16;
  const onlineAllowed = ['razorpay', 'upi'].includes(paymentMode) && sandboxOnline;
  if (paymentMode !== 'pay_at_venue' && !onlineAllowed) {
    return jsonResponse(503, { ok: false, error: 'VERIFIED_ONLINE_PAYMENT_UNAVAILABLE' }, ctx.rateHeaders);
  }
  const listingId = String(body.listingId || '').trim();
  const startsAt = String(body.startsAt || ''); const endsAt = String(body.endsAt || '');
  const slotType = String(body.slotType || ''); const guests = Number(body.guests);
  const addons = Array.isArray(body.addons) ? [...new Set(body.addons.map(String))].slice(0, 20) : [];
  const idempotencyKey = String(body.idempotencyKey || '');
  if (!listingId || listingId.length > 160 || !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt))
    || !Number.isInteger(guests) || !UUID.test(idempotencyKey)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_BOOKING' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      `select public.venue_create_booking($1,$2::timestamptz,$3::timestamptz,$4,$5,$6::text[],$7,$8::uuid) as booking`,
      [listingId, startsAt, endsAt, slotType, guests, addons, paymentMode, idempotencyKey],
    );
    return normalizeJson<any>(rows[0]?.booking) || {};
  });
  return jsonResponse(booking.idempotent ? 200 : 201, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function pgUpsertInventory(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const listingId = params.listingId;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const name = typeof body.roomName === 'string' ? body.roomName.trim() : '';
  const rent = Number(body.monthlyRentRupees);
  const deposit = Number(body.securityDepositRupees ?? 0);
  const occupancy = Number(body.occupancyPerBed ?? 1);
  const labels = Array.isArray(body.bedLabels) ? body.bedLabels.map((x: unknown) => String(x).trim()) : [];
  const amenities = Array.isArray(body.amenities) ? body.amenities.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 30) : [];
  if (!name || name.length > 100 || !Number.isFinite(rent) || rent <= 0 || rent > 1000000
    || !Number.isFinite(deposit) || deposit < 0 || deposit > 5000000 || !Number.isInteger(occupancy)
    || labels.length < 1 || labels.length > 100 || labels.some((label: string) => !label || label.length > 40)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PG_INVENTORY' }, ctx.rateHeaders);
  }
  const roomTypeId = body.roomTypeId == null || body.roomTypeId === '' ? null : String(body.roomTypeId);
  if (roomTypeId && !UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE_ID' }, ctx.rateHeaders);
  const inventory = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      `select public.pg_owner_upsert_inventory($1,$2,$3,$4,$5,$6,$7::text[],$8::text[]) as result`,
      [listingId, roomTypeId, name, Math.round(rent * 100), Math.round(deposit * 100), occupancy, labels, amenities],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, inventory, source: 'postgres' }, ctx.rateHeaders);
}

async function stayAvailability(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const listingId = params.listingId;
  const checkIn = String(ctx.url.searchParams.get('checkIn') || '');
  const checkOut = String(ctx.url.searchParams.get('checkOut') || '');
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) {
    return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  }
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  const role = ctx.auth ? 'authenticated' : 'anon';
  const roomTypes = await ctx.deps.withTransaction({ role, ...(ctx.auth ? { sub: ctx.auth.id } : {}) }, async (client) => {
    const { rows } = await client.query<any>(
      `select rt.id, rt.name, rt.base_price_paise, rt.max_adults, rt.amenities,
              (select count(*)::int from public.stay_units u where u.room_type_id = rt.id and u.is_active) as total_units,
              (select count(*)::int from public.stay_availability(rt.id, $2::date, $3::date)) as available_units
         from public.stay_room_types rt
         join public.stay_properties p on p.id = rt.property_id
         join public.listings l on l.id = p.listing_id and p.owner_user_id = l.owner_id
         join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where p.listing_id = $1 and rt.is_active and p.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null
          and (coalesce(l.payload->>'demo','false') <> 'true' or $4::boolean)
          and l.payload->>'stayLifecycle' = 'approved'
        order by rt.name`,
      [listingId, checkIn, checkOut, allowDemo],
    );
    return rows.map((row: any) => ({
      roomTypeId: row.id, name: row.name, basePricePaise: Number(row.base_price_paise),
      maxAdults: Number(row.max_adults), totalUnits: Number(row.total_units || 0),
      availableUnits: Number(row.available_units || 0),
    }));
  });
  return jsonResponse(200, { ok: true, listingId, checkIn, checkOut, roomTypes }, ctx.rateHeaders);
}

async function stayRoomTypes(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const listingId = String(params.listingId || '').trim();
  if (!listingId) return jsonResponse(400, { ok: false, error: 'LISTING_ID_REQUIRED' }, ctx.rateHeaders);
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  const role = ctx.auth ? 'authenticated' : 'anon';
  const roomTypes = await ctx.deps.withTransaction({ role, ...(ctx.auth ? { sub: ctx.auth.id } : {}) }, async (client) => {
    const { rows } = await client.query<any>(
      `select rt.id, rt.name, rt.base_price_paise, rt.max_adults, rt.max_children, rt.amenities
         from public.stay_room_types rt
         join public.stay_properties p on p.id = rt.property_id
         join public.listings l on l.id = p.listing_id and p.owner_user_id = l.owner_id
         join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where p.listing_id = $1 and rt.is_active and p.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null
          and (coalesce(l.payload->>'demo','false') <> 'true' or $2::boolean)
          and l.payload->>'stayLifecycle' = 'approved'
        order by rt.name`, [listingId, allowDemo]);
    return rows;
  });
  return jsonResponse(200, { ok: true, listingId, roomTypes }, ctx.rateHeaders);
}

async function staySearch(ctx: RouteContext): Promise<Response> {
  const p = ctx.url.searchParams;
  const destination = String(p.get('destination') || '').trim().slice(0, 120);
  const checkIn = String(p.get('checkIn') || '').trim();
  const checkOut = String(p.get('checkOut') || '').trim();
  const guestsRaw = String(p.get('guests') || '').trim();
  const guests = guestsRaw ? Number(guestsRaw) : null;
  const page = Number(p.get('page') || '0');
  const pageSize = Number(p.get('pageSize') || '24');
  const sort = String(p.get('sort') || 'recommended');
  if ((checkIn || checkOut) && (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn)) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  if (guests !== null && (!Number.isInteger(guests) || guests < 1 || guests > 16)) return jsonResponse(400, { ok: false, error: 'INVALID_GUESTS' }, ctx.rateHeaders);
  if (!Number.isInteger(page) || page < 0 || page > 10000 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 48) return jsonResponse(400, { ok: false, error: 'INVALID_PAGINATION' }, ctx.rateHeaders);
  if (!['recommended', 'price_asc', 'price_desc'].includes(sort)) return jsonResponse(400, { ok: false, error: 'INVALID_SORT' }, ctx.rateHeaders);
  const nights = checkIn && checkOut ? Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000) : null;
  if (nights !== null && (nights < 1 || nights > 120)) return jsonResponse(400, { ok: false, error: 'INVALID_DATE_RANGE' }, ctx.rateHeaders);
  const role = ctx.auth ? 'authenticated' : 'anon';
  const result = await ctx.deps.withTransaction({ role, ...(ctx.auth ? { sub: ctx.auth.id } : {}) }, async (client) => {
    const args: unknown[] = [destination ? `%${destination.toLowerCase()}%` : null, guests, checkIn || null, checkOut || null, pageSize, page * pageSize];
    const order = sort === 'price_asc' ? 'nightly_price asc' : sort === 'price_desc' ? 'nightly_price desc' : 'name asc';
    const { rows } = await client.query<any>(
      `with eligible as (
         select p.id, p.listing_id, p.name, p.property_type, p.city, p.area, p.description,
                p.amenities, p.max_guests, p.base_price_paise, min(rt.base_price_paise) as nightly_price,
                coalesce(sum(case when $3::date is not null then (select count(*) from public.stay_availability(rt.id,$3::date,$4::date)) else 0 end),0)::int as available_units
           from public.stay_properties p
           join public.listings l on l.id=p.listing_id and l.owner_id=p.owner_user_id
           join public.public_provider_profile_projection host on host.id=p.owner_user_id and host.verified is true
           join public.stay_room_types rt on rt.property_id=p.id and rt.is_active
          where p.is_active and l.status='active' and l.is_verified is true and l.verified_by is not null
            and l.payload->>'stayLifecycle'='approved' and coalesce(l.payload->>'demo','false') <> 'true'
            and ($1::text is null or lower(p.city) like $1 or lower(coalesce(p.area,'')) like $1 or lower(p.name) like $1)
            and ($2::int is null or greatest(p.max_guests, rt.max_adults + rt.max_children) >= $2)
          group by p.id
       ) select *, count(*) over()::int as total from eligible
          where ($3::date is null or available_units > 0)
          order by ${order} limit $5 offset $6`, args);
    return rows;
  });
  const total = Number(result[0]?.total || 0);
  return jsonResponse(200, { ok: true, source: 'postgresql', page, pageSize, total, hasMore: (page + 1) * pageSize < total, nights, destination, items: result.map((row: any) => ({ listingId: String(row.listing_id), name: String(row.name), propertyType: String(row.property_type), city: String(row.city), area: String(row.area || ''), description: String(row.description || ''), amenities: Array.isArray(row.amenities) ? row.amenities : [], maxGuests: Number(row.max_guests || 0), priceFromPaise: Number(row.nightly_price || 0), availableUnits: Number(row.available_units || 0) })) }, ctx.rateHeaders);
}


async function stayHold(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = params.listingId;
  const checkIn = String(body.checkIn || ''); const checkOut = String(body.checkOut || '');
  const roomTypeId = String(body.roomTypeId || '');
  const units = Math.min(5, Math.max(1, Number(body.units) || 1));
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  if (!UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE' }, ctx.rateHeaders);
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      await loadProfile(client, ['customer', 'provider', 'admin']);
      const owned = await client.query<any>(
        `select 1 from public.stay_room_types rt
           join public.stay_properties p on p.id = rt.property_id
           join public.listings l on l.id = p.listing_id and p.owner_user_id = l.owner_id
           join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
          where rt.id = $1 and p.listing_id = $2 and rt.is_active and p.is_active
            and l.status = 'active' and l.is_verified is true and l.verified_by is not null
            and l.payload->>'stayLifecycle' = 'approved'
            and (coalesce(l.payload->>'demo','false') <> 'true' or $3::boolean)`,
        [roomTypeId, listingId, allowDemo],
      );
      if (!owned.rows.length) return { error: 'ROOM_TYPE_NOT_FOUND' as const };
      await client.setRole('service_role', ctx.auth!.id);
      const { rows } = await client.query<any>(
        `select allocation_id, unit_id, hold_token, expires_at
           from public.stay_hold_units($1, $2, $3, $4, 15)`,
        [roomTypeId, checkIn, checkOut, units],
      );
      if (!rows.length) return { error: 'NO_UNITS_AVAILABLE' as const };
      return { held: rows };
    });
    if ('error' in result) {
      if (result.error === 'ROOM_TYPE_NOT_FOUND') return jsonResponse(404, { ok: false, error: 'ROOM_TYPE_NOT_FOUND' }, ctx.rateHeaders);
      return jsonResponse(409, { ok: false, error: 'NO_UNITS_AVAILABLE' }, ctx.rateHeaders);
    }
    return jsonResponse(201, {
      ok: true,
      holds: result.held.map((row: any) => ({ allocationId: row.allocation_id, unitId: row.unit_id, holdToken: row.hold_token, expiresAt: row.expires_at })),
    }, ctx.rateHeaders);
  } catch (error) {
    const mapped = errorStatus(error, 500);
    if (mapped.code === 'ACTIVE_PROFILE_REQUIRED') return jsonResponse(403, { ok: false, error: 'ACTIVE_ACCOUNT_REQUIRED' }, ctx.rateHeaders);
    if (['P0001', '23P01', '40001', 'CONFLICT'].includes(mapped.code) || mapped.status === 409) {
      return jsonResponse(409, { ok: false, error: 'NO_UNITS_AVAILABLE' }, ctx.rateHeaders);
    }
    throw error;
  }
}

async function stayConfirm(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const token = params.token;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const bookingId = String(body.bookingId || '');
  if (!UUID.test(token)) return jsonResponse(400, { ok: false, error: 'INVALID_HOLD_TOKEN' }, ctx.rateHeaders);
  if (!bookingId) return jsonResponse(400, { ok: false, error: 'BOOKING_ID_REQUIRED' }, ctx.rateHeaders);
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      const confirmed = await client.query<any>(`select public.stay_confirm_booking_for_actor($1, $2, $3) as result`, [token, bookingId, ctx.auth!.id]);
      if (Number(confirmed.rows[0]?.result) !== 1) return { error: 'HOLD_EXPIRED' as const };
      const after = await client.query<any>(`select booking_id, total_paise from public.stay_allocations where hold_token = $1`, [token]);
      return { bookingId: after.rows[0]?.booking_id || bookingId, totalPaise: Number(after.rows[0]?.total_paise || 0), replayed: false };
    });
    if ('error' in result) return jsonResponse(409, { ok: false, error: result.error }, ctx.rateHeaders);
    return jsonResponse(201, { ok: true, ...result }, ctx.rateHeaders);
  } catch (error) {
    const raw = String((error as { message?: string })?.message || '');
    if (raw.includes('NOT_OWNED_BY_ACTOR')) return jsonResponse(403, { ok: false, error: 'FORBIDDEN' }, ctx.rateHeaders);
    if ((error as { code?: string })?.code === '42501') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_VERIFIED' }, ctx.rateHeaders);
    if ((error as { code?: string })?.code === '22023') return jsonResponse(409, { ok: false, error: 'BOOKING_LISTING_MISMATCH' }, ctx.rateHeaders);
    if (['P0002', 'P0001'].includes(String((error as { code?: string })?.code || ''))) return jsonResponse(409, { ok: false, error: 'HOLD_EXPIRED' }, ctx.rateHeaders);
    throw error;
  }
}

async function stayRelease(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const token = params.token;
  if (!UUID.test(token)) return jsonResponse(400, { ok: false, error: 'INVALID_HOLD_TOKEN' }, ctx.rateHeaders);
  const released = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(`select public.stay_release_hold($1) as result`, [token]);
    return Number(rows[0]?.result || 0);
  });
  if (released !== 1) return jsonResponse(404, { ok: false, error: 'HOLD_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true }, ctx.rateHeaders);
}

function merchantVpa(env: GatewayEnv): string {
  return String(env.BOS_UPI_MERCHANT_VPA || '').trim();
}
function razorpayConfigured(env: GatewayEnv): boolean {
  return Boolean(String(env.RAZORPAY_KEY_ID || '').trim() && String(env.RAZORPAY_KEY_SECRET || '').trim());
}
function razorpayWebhookConfigured(env: GatewayEnv): boolean {
  return String(env.RAZORPAY_WEBHOOK_SECRET || '').trim().length >= 16;
}
function sandboxEnabled(env: GatewayEnv): boolean {
  return env.BOS_PAYMENT_SANDBOX === '1'
    && String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && String(env.BOS_PAYMENT_SANDBOX_SECRET || '').length >= 16;
}
function pgRazorpayReady(env: GatewayEnv): boolean {
  if (!razorpayConfigured(env)) return false;
  if (String(env.RAZORPAY_KEY_ID || '').trim().startsWith('rzp_test_')) {
    return String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production';
  }
  return sandboxEnabled(env) || razorpayWebhookConfigured(env);
}

async function createRazorpayOrder(ctx: RouteContext, amountPaise: number, receipt: string): Promise<string> {
  if (!razorpayConfigured(ctx.env)) throw new HttpError(503, 'RAZORPAY_NOT_CONFIGURED');
  if (sandboxEnabled(ctx.env)) return `order_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const keyId = String(ctx.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(ctx.env.RAZORPAY_KEY_SECRET || '').trim();
  const authorization = btoa(`${keyId}:${keySecret}`);
  let response: Response;
  try {
    response = await ctx.deps.fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt, payment_capture: 1 }),
    });
  } catch {
    throw new HttpError(502, 'RAZORPAY_UNREACHABLE');
  }
  if (!response.ok) throw new HttpError(502, 'RAZORPAY_ORDER_FAILED');
  const payload = await response.json().catch(() => ({})) as { id?: string };
  const orderId = String(payload?.id || '').trim();
  if (!orderId) throw new HttpError(502, 'RAZORPAY_ORDER_FAILED');
  return orderId;
}

async function serviceConfirmDelivery(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>('select public.confirm_service_delivery($1::uuid) as confirmed', [params.id]);
    return { confirmed: rows[0]?.confirmed === true };
  });
  return jsonResponse(200, { ok: true, ...booking, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceCreateOtp(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const code = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>('select public.create_delivery_otp($1::uuid) as code', [params.id]);
    return String(rows[0]?.code || '');
  });
  if (!/^\d{6}$/.test(code)) throw new HttpError(502, 'DELIVERY_OTP_UNAVAILABLE');
  return jsonResponse(201, { ok: true, code, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceVerifyOtp(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const code = String(body.code || '').trim();
  if (!/^\d{6}$/.test(code)) return jsonResponse(400, { ok: false, error: 'OTP_INVALID' }, ctx.rateHeaders);
  const verified = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>('select public.verify_delivery_otp($1::uuid,$2) as verified', [params.id, code]);
    return rows[0]?.verified === true;
  });
  return jsonResponse(200, { ok: true, verified, source: 'postgres' }, ctx.rateHeaders);
}

async function servicePaymentIntent(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const bookingId = params.id;
  if (!UUID.test(bookingId)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const merchantVpa = typeof body.merchantVpa === 'string' ? body.merchantVpa.trim() : '';
  const merchantName = typeof body.merchantName === 'string' ? body.merchantName.trim() : '';
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('idempotency-key') || '').trim();
  if (!merchantVpa || merchantVpa.length > 128 || !merchantVpa.includes('@') || !merchantName || merchantName.length > 160
    || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return jsonResponse(400, { ok: false, error: 'INVALID_SERVICE_PAYMENT_INTENT' }, ctx.rateHeaders);
  }
  const intent = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      `select public.create_service_payment_intent($1::uuid,$2,$3,$4) as result`,
      [bookingId, merchantVpa, merchantName, idempotencyKey],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(intent.replayed === true || intent.idempotent === true ? 200 : 201, { ok: true, intent, source: 'postgres' }, ctx.rateHeaders);
}

async function pgPaymentIntent(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) === null) return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookingId = params.id;
  if (!bookingId || bookingId.length > 160) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  const paymentMode = String(body.paymentMode || 'upi').trim();
  if (!['upi', 'pay_after_service', 'razorpay'].includes(paymentMode)) return jsonResponse(400, { ok: false, error: 'INVALID_PAYMENT_MODE' }, ctx.rateHeaders);
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) return jsonResponse(400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' }, ctx.rateHeaders);
  if (paymentMode === 'upi' && !merchantVpa(ctx.env)) return jsonResponse(503, { ok: false, error: 'MERCHANT_VPA_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (paymentMode === 'razorpay') {
    if (!razorpayConfigured(ctx.env)) return jsonResponse(503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' }, ctx.rateHeaders);
    if (!pgRazorpayReady(ctx.env)) return jsonResponse(503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    await client.setRole('service_role', ctx.auth!.id);
    let providerReference = '';
    if (paymentMode === 'razorpay') {
      const { rows } = await client.query<any>(
        `select b.total_paise, b.user_id from public.bookings b where b.id = $1 and b.payload->>'source' = 'pg_booking'`, [bookingId],
      );
      const row = rows[0];
      if (!row) throw new HttpError(404, 'PG_BOOKING_NOT_FOUND');
      if (row.user_id !== ctx.auth!.id) throw new HttpError(403, 'PG_BOOKING_NOT_OWNED');
      const total = Number(row.total_paise || 0);
      if (total <= 0) throw new HttpError(409, 'PG_AMOUNT_NOT_CONFIGURED');
      providerReference = await createRazorpayOrder(ctx, total, `pg_${Date.now()}`);
    }
    const { rows } = await client.query<any>(
      `select public.pg_create_payment_intent($1,$2,$3,$4,$5,$6) as result`,
      [bookingId, paymentMode, idempotencyKey, merchantVpa(ctx.env), String(ctx.env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim(), providerReference],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(result.replayed ? 200 : 201, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

function mapRazorpayEvent(event: string): string {
  if (event === 'payment.captured') return 'payment.captured';
  if (event === 'payment.failed') return 'payment.failed';
  if (event === 'refund.processed') return 'refund.succeeded';
  return '';
}

async function pgRazorpayWebhook(ctx: RouteContext): Promise<Response> {
  const webhookSecret = String(ctx.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) return jsonResponse(503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (!ctx.raw || ctx.raw.bytes.length === 0) return jsonResponse(400, { ok: false, error: 'RAW_WEBHOOK_BODY_REQUIRED' }, ctx.rateHeaders);
  const expected = await hmacHex(webhookSecret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-razorpay-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_WEBHOOK_SIGNATURE' }, ctx.rateHeaders);
  }
  const body = jsonBody<any>(ctx.raw.text);
  const event = String(body.event || '').trim();
  const payload = body.payload || {};
  const entity = payload.payment?.entity || payload.refund?.entity || {};
  const orderId = String(entity.order_id || '').trim();
  const providerReference = String(entity.id || '').trim();
  const lookupReference = event === 'refund.processed' ? String(entity.payment_id || '').trim() : providerReference;
  const amountPaise = Number(entity.amount);
  if (!event || !providerReference || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  const eventType = mapRazorpayEvent(event);
  if (!eventType) return jsonResponse(202, { ok: true, ignored: true, event }, ctx.rateHeaders);
  const eventId = `razorpay:${event}:${providerReference}`;
  const settled = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.pg_razorpay_settle_verified_payment($1,$2,$3,$4,$5,$6) as result`,
      [eventId, orderId, eventType, lookupReference, amountPaise, expected],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...settled, verified: eventType === 'payment.captured' }, ctx.rateHeaders);
}

async function pgProviderWebhook(ctx: RouteContext): Promise<Response> {
  const sandboxSecret = String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '');
  if (!sandboxEnabled(ctx.env) || sandboxSecret.length < 16) {
    return jsonResponse(503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  }
  if (!ctx.raw || !ctx.raw.text.trim()) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw.text);
  const eventId = String(body.eventId || '').trim();
  const intentId = String(body.intentId || '').trim();
  const bookingId = String(body.bookingId || '').trim();
  const eventType = String(body.eventType || '').trim();
  const provider = String(body.provider || '').trim();
  const providerReference = String(body.providerPaymentId || '').trim();
  const amountPaise = Number(body.amountPaise);
  if (!eventId || !intentId || !bookingId || !provider || !providerReference) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  if (!['payment.captured', 'payment.failed', 'refund.succeeded'].includes(eventType)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT_TYPE' }, ctx.rateHeaders);
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const expected = await hmacHex(sandboxSecret, `${eventId}|${intentId}|${bookingId}|${eventType}|${provider}|${amountPaise}|${providerReference}`);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-bos-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_PROVIDER_SIGNATURE' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.pg_settle_verified_payment($1,$2,$3,$4,$5,$6,$7,$8) as result`,
      [eventId, intentId, bookingId, eventType, provider, providerReference, amountPaise, expected],
    );
    const payload = normalizeJson<any>(rows[0]?.result) || {};
    const intent = await client.query<any>(
      `select status from public.payment_intents where id = $1 and booking_id = $2`, [intentId, bookingId],
    );
    if (!intent.rows[0]) throw new HttpError(404, 'PAYMENT_INTENT_NOT_FOUND');
    return { ...payload, intentStatus: String(intent.rows[0].status) };
  });
  return jsonResponse(200, { ok: true, ...result, verified: eventType === 'payment.captured' }, ctx.rateHeaders);
}


// ---------------------------------------------------------------------------
// P0 batch: auth guard, public config, marketplace, notifications, services,
// atomic booking and stay checkout/webhook.
// ---------------------------------------------------------------------------

function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'string' ? value : '';
}

function base64UrlEncode(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(value: string): unknown {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return JSON.parse(new TextDecoder().decode(bytes));
}

const PUBLIC_SENSITIVE_KEY = /(phone|whatsapp|email|contact|address|gstin|owneruserid|token|secret|verificationdocuments|verification_documents|documentreference|document_reference)/i;
const PUBLIC_PRIVATE_STORAGE = /(?:^storage:\/\/bos-private[^/]*\/|\/storage\/v1\/object\/(?:public\/|sign\/|authenticated\/)?bos-private[^/]*\/)/i;
const PUBLIC_IMAGE_KEY = /^(images?|photos?|photo|imageurl|coverimage|cover)$/i;

function containsPrivateStorage(value: unknown): boolean {
  if (typeof value === 'string') return PUBLIC_PRIVATE_STORAGE.test(value);
  if (Array.isArray(value)) return value.some(containsPrivateStorage);
  if (value && typeof value === 'object') return Object.values(value as Record<string, unknown>).some(containsPrivateStorage);
  return false;
}

function sanitizePublic(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return PUBLIC_PRIVATE_STORAGE.test(value) ? undefined : value;
  if (value === null || typeof value !== 'object') return value;
  if (depth > 4) return containsPrivateStorage(value) ? undefined : value;
  if (Array.isArray(value)) return value.map((entry) => sanitizePublic(entry, depth + 1)).filter((entry) => entry !== undefined);
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (PUBLIC_SENSITIVE_KEY.test(key)) continue;
    if (PUBLIC_IMAGE_KEY.test(key) && containsPrivateStorage(entry)) {
      if (Array.isArray(entry)) out[key] = entry.filter((candidate) => !containsPrivateStorage(candidate)).map((candidate) => sanitizePublic(candidate, depth + 1));
      continue;
    }
    const sanitized = sanitizePublic(entry, depth + 1);
    if (sanitized !== undefined) out[key] = sanitized;
  }
  return out;
}

function mergePublicMedia(payload: unknown, references: unknown): Record<string, unknown> {
  const cleaned = sanitizePublic(payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {}) as Record<string, unknown>;
  const existing = Array.isArray(cleaned.images) ? cleaned.images.filter((v): v is string => typeof v === 'string' && v.trim().length > 0) : [];
  const media = Array.isArray(references)
    ? references.filter((v): v is string => typeof v === 'string' && /^storage:\/\/bos-public-media\/[^?#\\\u0000-\u001f\u007f]+$/.test(v) && !v.includes('..') && !v.slice('storage://'.length).includes('//'))
    : [];
  if (media.length) cleaned.images = [...new Set([...existing, ...media])].slice(0, 20);
  return cleaned;
}

const PUBLIC_CACHE = { 'cache-control': 'public, max-age=30, s-maxage=30, stale-while-revalidate=60', vary: 'Accept-Encoding' };

function publicListingRow(row: any, media: string[] = []) {
  return {
    id: String(row.id), title: String(row.title || ''), categoryId: String(row.category_id || ''),
    subcategory: String(row.subcategory || ''), entityType: String(row.entity_type || 'listing'),
    price: Number(row.price || 0), priceUnit: String(row.price_unit || 'quote'),
    providerName: String(row.provider_name || row.payload?.provider?.name || ''),
    status: String(row.status || ''), isFeatured: row.payload?.isFeatured === true, isVerified: row.is_verified === true,
    createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
    attributes: mergePublicMedia(row.payload, media),
  };
}

async function attachPublicMedia(client: SqlClient, rows: any[]): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  if (!rows.length) return map;
  await client.setRole('service_role');
  const ids = rows.map((row) => String(row.id));
  const { rows: mediaRows } = await client.query<any>(
    `select asset.parent_id as listing_id,
            jsonb_agg('storage://' || asset.bucket_id || '/' || asset.object_path order by asset.display_order, asset.created_at, asset.id) as images
       from public.media_assets asset
       join public.listings l on l.id = asset.parent_id and l.owner_id = asset.owner_id
      where l.id = any($1::text[]) and l.status = 'active'
        and asset.parent_type = 'provider_listing' and asset.bucket_id = 'bos-public-media'
        and asset.privacy = 'public' and asset.processing_status = 'ready'
      group by asset.parent_id`,
    [ids],
  );
  for (const row of mediaRows) if (row?.listing_id && Array.isArray(row.images)) map.set(String(row.listing_id), row.images.filter((x: unknown): x is string => typeof x === 'string'));
  return map;
}

async function authProtected(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const routeTarget = params.routeTarget.toLowerCase();
  if (routeTarget === 'marketplace') return jsonResponse(200, { ok: true, allowed: true, routeTarget, publicRoute: true }, ctx.rateHeaders);
  if (!ctx.auth) return jsonResponse(401, { ok: false, allowed: false, routeTarget, error: 'UNAUTHORIZED_SESSION', redirectTarget: 'marketplace' }, ctx.rateHeaders);
  const provider = authProvider(ctx.auth);
  if (!provider) return jsonResponse(503, { ok: false, allowed: false, routeTarget, error: 'AUTH_PROFILE_UNAVAILABLE' }, ctx.rateHeaders);
  const profile = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(`select id, full_name, email, role, account_status from public.profiles where id = auth.uid() limit 1`);
    return rows[0] || null;
  });
  if (!profile) return jsonResponse(403, { ok: false, allowed: false, routeTarget, error: 'AUTH_PROFILE_NOT_PROVISIONED', redirectTarget: 'marketplace' }, ctx.rateHeaders);
  const role = String(profile.role);
  if (!['customer', 'provider', 'admin'].includes(role) || profile.account_status !== 'active') {
    return jsonResponse(403, { ok: false, allowed: false, routeTarget, error: 'AUTH_PROFILE_INACTIVE', redirectTarget: 'marketplace' }, ctx.rateHeaders);
  }
  const roleRedirect = redirectTarget(role);
  if (routeTarget === 'admin_console' && role !== 'admin') return jsonResponse(403, { ok: false, allowed: false, routeTarget, role, redirectTarget: roleRedirect, error: 'FORBIDDEN_ADMIN_ONLY' }, ctx.rateHeaders);
  if (routeTarget === 'provider_portal' && role !== 'provider' && role !== 'admin') return jsonResponse(403, { ok: false, allowed: false, routeTarget, role, redirectTarget: roleRedirect, error: 'FORBIDDEN_PROVIDER_OR_ADMIN_ONLY' }, ctx.rateHeaders);
  return jsonResponse(200, {
    ok: true, allowed: true, routeTarget, role, redirectTarget: roleRedirect,
    user: { id: String(profile.id), supabaseUserId: ctx.auth.id, name: profile.full_name || ctx.auth.user_metadata?.full_name || profile.email || 'BookOurSpace User', email: profile.email || ctx.auth.email || '', role, accountStatus: 'active', authProvider: provider },
  }, ctx.rateHeaders);
}

async function publicModules(ctx: RouteContext): Promise<Response> {
  const modules = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select module_key, is_enabled, allow_contact_owner, allow_online_booking, requires_owner_approval, booking_approved_at
         from public.platform_module_flags order by module_key`,
    );
    return rows;
  });
  return jsonResponse(200, { ok: true, modules }, ctx.rateHeaders);
}

async function livePageConfig(ctx: RouteContext): Promise<Response> {
  const row = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, config, published_at, published_by from public.platform_live_page_config where state = 'published' order by version_number desc limit 1`,
    );
    return rows[0] || null;
  });
  const published = row ? {
    ...(row.config && typeof row.config === 'object' ? row.config : {}),
    versionId: String(row.id), lastPublishedAt: iso(row.published_at), publishedBy: row.published_by ?? null,
  } : null;
  const otaSync = {
    web: 'synced', android: 'synced', ios: 'synced',
    activeVersion: published ? String(published.versionId) : 'v1.0.0',
    lastPublishedAt: published ? String(published.lastPublishedAt || '') : 'Default Baseline',
  };
  return jsonResponse(200, { ok: true, published, otaSync }, ctx.rateHeaders);
}

async function marketplaceListings(ctx: RouteContext): Promise<Response> {
  const q = ctx.url.searchParams;
  const text = (name: string) => { const v = q.get(name); return v && v.trim() ? v.trim() : undefined; };
  const amount = (name: string) => { const raw = q.get(name); const n = Number(raw); return raw && raw.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined; };
  const categoryId = text('categoryId'); const subcategory = text('subcategory'); const search = text('q') ?? text('query');
  const minPrice = amount('minPrice'); const maxPrice = amount('maxPrice');
  const requestedLimit = Number(q.get('limit'));
  const limit = Number.isInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 500 ? requestedLimit : 500;
  const rawCursor = text('cursor');
  let cursor: { updatedAt: string; id: string } | null = null;
  if (rawCursor) {
    try {
      const parsed = base64UrlDecode(rawCursor) as { u?: unknown; i?: unknown };
      if (typeof parsed?.u !== 'string' || Number.isNaN(Date.parse(parsed.u)) || typeof parsed?.i !== 'string' || !parsed.i || parsed.i.length > 180) throw new Error('bad');
      cursor = { updatedAt: parsed.u, id: parsed.i };
    } catch {
      return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_CURSOR' }, ctx.rateHeaders);
    }
  }
  const clauses = [`l.status = 'active'`]; const values: unknown[] = [];
  if (categoryId) { values.push(categoryId); clauses.push(`l.category_id = $${values.length}`); }
  if (subcategory) { values.push(subcategory); clauses.push(`l.subcategory = $${values.length}`); }
  if (search) { values.push(`%${search}%`); clauses.push(`(l.title ilike $${values.length} or l.subcategory ilike $${values.length})`); }
  if (minPrice !== undefined) { values.push(minPrice); clauses.push(`l.price >= $${values.length}`); }
  if (maxPrice !== undefined) { values.push(maxPrice); clauses.push(`l.price <= $${values.length}`); }
  if (cursor) {
    values.push(cursor.updatedAt); clauses.push(`l.updated_at <= $${values.length}::timestamptz`);
    values.push(cursor.id); clauses.push(`(l.updated_at < $${values.length - 1}::timestamptz or (l.updated_at = $${values.length - 1}::timestamptz and l.id > $${values.length}))`);
  }
  values.push(limit); const limitParam = values.length;
  const rows = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select l.*, l.payload #>> '{provider,name}' as provider_name from public.listings l where ${clauses.join(' and ')} order by l.updated_at desc, l.id asc limit $${limitParam}`,
      values,
    );
    const media = await attachPublicMedia(client, rows);
    return rows.map((row) => publicListingRow(row, media.get(String(row.id)) || []));
  });
  const last = rows[rows.length - 1];
  const nextCursor = rows.length === limit && last ? base64UrlEncode({ u: last.updatedAt, i: last.id }) : null;
  return jsonResponse(200, { ok: true, listings: rows, count: rows.length, nextCursor, source: 'postgresql', generatedAt: new Date(nowMs(ctx.deps)).toISOString() }, { ...ctx.rateHeaders, ...PUBLIC_CACHE });
}

async function marketplaceListingDetail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const id = params.id;
  const listing = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select l.*, l.payload #>> '{provider,name}' as provider_name from public.listings l where l.id = $1 and l.status = 'active' limit 1`, [id],
    );
    if (!rows[0]) return null;
    const media = await attachPublicMedia(client, rows);
    return publicListingRow(rows[0], media.get(String(rows[0].id)) || []);
  });
  if (!listing) return jsonResponse(404, { ok: false, error: 'LISTING_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, listing, source: 'postgresql' }, { ...ctx.rateHeaders, ...PUBLIC_CACHE });
}

async function marketplaceCategories(ctx: RouteContext): Promise<Response> {
  const categories = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select category_id as id, count(*)::integer as count, coalesce(array_agg(distinct subcategory order by subcategory), '{}') as subcategories
         from public.listings where status = 'active' group by category_id order by category_id`,
    );
    return rows.map((row) => ({ id: row.id, label: row.id, count: Number(row.count), subcategories: row.subcategories || [] }));
  });
  return jsonResponse(200, { ok: true, categories, count: categories.length, source: 'postgresql' }, { ...ctx.rateHeaders, ...PUBLIC_CACHE });
}

async function notificationsList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    const role = String(profile.role);
    const { rows } = await client.query<any>(
      `select id, recipient_user_id, target_role, title, message, notif_type, read_by, is_read, link_id, created_at
         from public.notifications
        where (recipient_user_id = auth.uid() or public.is_admin() or $1::boolean
               or target_role = 'all_users' or target_role = $2 or target_role = $3)
        order by created_at desc limit 100`,
      [role === 'admin', role, `${role}s`],
    );
    return rows.map((row) => ({
      id: String(row.id), title: String(row.title || ''), message: String(row.message || ''),
      type: String(row.notif_type || 'booking'), createdAt: iso(row.created_at),
      read: row.is_read === true || (Array.isArray(row.read_by) && row.read_by.includes(ctx.auth!.id)),
      readBy: Array.isArray(row.read_by) ? row.read_by : [], linkId: row.link_id ?? null,
      targetRole: row.target_role, recipientUserId: row.recipient_user_id ?? null,
    }));
  });
  return jsonResponse(200, { ok: true, notifications: result, campaigns: [] }, ctx.rateHeaders);
}

async function notificationsRead(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const id = String(body.notificationId || body.id || '').trim();
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    if (!id || id.length > 160) return;
    await client.query(
      `update public.notifications
          set is_read = true,
              read_by = case when read_by ? $2 then read_by else read_by || to_jsonb($2::text) end
        where id = $1 and (recipient_user_id = auth.uid() or recipient_user_id is null or public.is_admin())`,
      [id, ctx.auth!.id],
    );
  });
  return jsonResponse(200, { ok: true, id }, ctx.rateHeaders);
}

async function notificationsClear(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    if (profile.role === 'admin') {
      await client.query(`delete from public.notifications where recipient_user_id = auth.uid() or public.is_admin()`);
    } else {
      await client.query(`delete from public.notifications where recipient_user_id = auth.uid()`);
    }
  });
  return jsonResponse(200, { ok: true, notifications: [] }, ctx.rateHeaders);
}

async function servicePaymentConfig(ctx: RouteContext): Promise<Response> {
  return servicePaymentConfigResponse(ctx);
}

function servicePaymentConfigResponse(ctx: RouteContext): Response {
  const vpa = String(ctx.env.BOS_SERVICES_UPI_VPA || '').trim();
  const payeeName = String(ctx.env.BOS_SERVICES_UPI_NAME || 'BookOurSpace Services').trim();
  const valid = /^[a-z0-9._-]{2,64}@[a-z]{2,32}$/i.test(vpa);
  return jsonResponse(200, { ok: true, payAfterService: true, upi: { enabled: valid, vpa: valid ? vpa : null, payeeName }, razorpay: { configured: false } }, ctx.rateHeaders);
}

async function serviceListingProfile(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const profile = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(`select public.service_listing_profile($1) as payload`, [params.id]);
    return normalizeJson<any>(rows[0]?.payload) || null;
  });
  if (!profile) return jsonResponse(404, { ok: false, error: 'SERVICE_LISTING_NOT_AVAILABLE' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, profile }, ctx.rateHeaders);
}

async function serviceListingAvailability(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const from = String(ctx.url.searchParams.get('from') || '');
  const to = String(ctx.url.searchParams.get('to') || from);
  if (!DATE.test(from) || !DATE.test(to) || to < from) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  const slots = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select slot_date, to_char(slot_start, 'HH24:MI') as slot_start, to_char(slot_end, 'HH24:MI') as slot_end,
              slot_label, slot_key, is_booked
         from public.service_listing_slots($1, $2::date, $3::date)`, [params.id, from, to],
    );
    return rows.map((row) => ({ date: String(row.slot_date).slice(0, 10), start: row.slot_start, end: row.slot_end, label: row.slot_label, slotKey: row.slot_key, isBooked: Boolean(row.is_booked) }));
  });
  return jsonResponse(200, { ok: true, listingId: params.id, from, to, slots, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceListingReviews(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const reviews = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, booking_id, listing_id, rating, comment, created_at
         from public.service_reviews where listing_id = $1 and is_published = true order by created_at desc limit 100`, [params.id],
    );
    return rows.map((row) => ({ id: String(row.id), bookingId: String(row.booking_id), listingId: String(row.listing_id), rating: Number(row.rating), comment: row.comment ?? null, createdAt: iso(row.created_at) }));
  });
  return jsonResponse(200, { ok: true, reviews }, ctx.rateHeaders);
}

async function stayCalendar(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const from = String(ctx.url.searchParams.get('from') || '');
  const to = String(ctx.url.searchParams.get('to') || '');
  if (!DATE.test(from) || !DATE.test(to) || to <= from) {
    return jsonResponse(400, { ok: false, error: 'INVALID_CALENDAR_RANGE' }, ctx.rateHeaders);
  }
  const calendar = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select night, free_units, total_units, min_price_paise
         from public.stay_night_calendar($1,$2::date,$3::date)`, [params.listingId, from, to],
    );
    return rows.map((row) => ({
      night: String(row.night).slice(0, 10), freeUnits: Number(row.free_units || 0),
      totalUnits: Number(row.total_units || 0), minPricePaise: row.min_price_paise == null ? null : Number(row.min_price_paise),
    }));
  });
  return jsonResponse(200, { ok: true, listingId: params.listingId, from, to, calendar, source: 'postgres' }, ctx.rateHeaders);
}

async function stayReviews(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const reviews = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select id, user_id, rating, comment, created_at
         from public.reviews
        where listing_id = $1
        order by created_at desc limit 100`, [params.listingId],
    );
    return rows.map((row) => ({ id: String(row.id), userId: String(row.user_id), rating: Number(row.rating), comment: row.comment ?? null, createdAt: iso(row.created_at) }));
  });
  return jsonResponse(200, { ok: true, listingId: params.listingId, reviews, source: 'postgres' }, ctx.rateHeaders);
}

async function pgPaymentCapabilities(ctx: RouteContext): Promise<Response> {
  const vpa = String(ctx.env.BOS_UPI_MERCHANT_VPA || '').trim();
  const sandbox = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_PAYMENT_SANDBOX === '1';
  const razorpayConfigured = Boolean(String(ctx.env.RAZORPAY_KEY_ID || '').trim() && String(ctx.env.RAZORPAY_KEY_SECRET || '').trim());
  const razorpayWebhook = String(ctx.env.RAZORPAY_WEBHOOK_SECRET || '').trim().length >= 16;
  return jsonResponse(200, {
    ok: true, database: true, upi: Boolean(vpa), payAfterService: true, sandbox,
    settlementVerification: sandbox ? 'signed_provider_event' : 'unavailable',
    razorpay: razorpayConfigured && (sandbox || razorpayWebhook), razorpayConfigured,
  }, ctx.rateHeaders);
}

function stayFavoriteKey(listingId: string): string {
  const id = String(listingId || '').trim();
  if (!id || id.length > 120) return '';
  return id.startsWith('stay:') ? id : `stay:${id}`;
}

function paymentCapabilitySnapshot(env: GatewayEnv): Record<string, unknown> {
  const vpa = String(env.BOS_UPI_MERCHANT_VPA || '').trim();
  const sandbox = env.BOS_EDGE_RUNTIME_ENV !== 'production' && env.BOS_PAYMENT_SANDBOX === '1';
  const razorpayKeyId = String(env.RAZORPAY_KEY_ID || '').trim();
  const razorpayConfigured = Boolean(razorpayKeyId && String(env.RAZORPAY_KEY_SECRET || '').trim());
  const razorpayWebhook = String(env.RAZORPAY_WEBHOOK_SECRET || '').trim().length >= 16;
  const razorpayReady = razorpayConfigured && (sandbox || razorpayWebhook);
  const upiQrEnabled = sandbox ? vpa.includes('@') : (razorpayReady && env.BOS_UPI_QR_ENABLED === '1');
  return {
    ok: true,
    database: true,
    upi: upiQrEnabled,
    upiQr: upiQrEnabled,
    upiSandbox: sandbox,
    upiViaCheckout: razorpayReady,
    razorpay: razorpayReady,
    razorpayConfigured,
    razorpayKeyId: razorpayReady ? razorpayKeyId : null,
    razorpayTestMode: razorpayReady && razorpayKeyId.startsWith('rzp_test_'),
    payAfterService: true,
    sandbox,
    merchantVpa: sandbox ? (vpa || null) : null,
    settlementVerification: razorpayReady
      ? (sandbox ? 'signed_sandbox_or_razorpay' : razorpayWebhook ? 'razorpay_webhook' : 'razorpay_checkout_fetch')
      : sandbox ? 'signed_sandbox_psp' : 'unavailable',
  };
}

async function paymentCapabilities(ctx: RouteContext): Promise<Response> {
  return jsonResponse(200, paymentCapabilitySnapshot(ctx.env), ctx.rateHeaders);
}

async function stayQuote(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const listingId = String(params.listingId || '').trim();
  const roomTypeId = String(ctx.url.searchParams.get('roomTypeId') || '');
  const checkIn = String(ctx.url.searchParams.get('checkIn') || '');
  const checkOut = String(ctx.url.searchParams.get('checkOut') || '');
  const units = Math.min(5, Math.max(1, Number(ctx.url.searchParams.get('units')) || 1));
  if (!listingId) return jsonResponse(400, { ok: false, error: 'LISTING_ID_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE' }, ctx.rateHeaders);
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) {
    return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  }
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  const role = ctx.auth ? 'authenticated' : 'anon';
  const quote = await ctx.deps.withTransaction({ role, ...(ctx.auth ? { sub: ctx.auth.id } : {}) }, async (client) => {
    const { rows } = await client.query<any>(
      `select rt.id as room_type_id, rt.name, rt.base_price_paise,
              q.nights, q.units, q.subtotal_paise, q.cleaning_fee_paise,
              q.service_fee_paise, q.tax_percent, q.taxes_paise, q.total_paise,
              (select count(*)::int from public.stay_availability(rt.id, $2::date, $3::date)) as available_units
         from public.stay_room_types rt
         join public.stay_properties p on p.id = rt.property_id
         cross join lateral public.stay_price_quote(rt.id, $2::date, $3::date, $4::int) q
         join public.listings l on l.id = p.listing_id
         join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where rt.id = $1 and p.listing_id = $5 and rt.is_active and p.is_active
          and l.status = 'active' and l.is_verified is true and l.verified_by is not null
          and (coalesce(l.payload->>'demo','false') <> 'true' or $6::boolean)
          and l.payload->>'stayLifecycle' = 'approved'`,
      [roomTypeId, checkIn, checkOut, units, listingId, allowDemo],
    );
    return rows[0] || null;
  });
  if (!quote) return jsonResponse(404, { ok: false, error: 'ROOM_TYPE_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, {
    ok: true, listingId, roomTypeId: quote.room_type_id, roomType: quote.name,
    nights: Number(quote.nights), units, basePricePaise: Number(quote.base_price_paise),
    subtotalPaise: Number(quote.subtotal_paise), cleaningFeePaise: Number(quote.cleaning_fee_paise || 0),
    serviceFeePaise: Number(quote.service_fee_paise || 0), taxPercent: Number(quote.tax_percent || 0),
    taxesPaise: Number(quote.taxes_paise || 0), totalPaise: Number(quote.total_paise),
    totalWithTaxesPaise: Number(quote.total_paise), taxesSettledAtProperty: false,
    availableUnits: Number(quote.available_units), checkIn, checkOut, serverComputed: true,
  }, ctx.rateHeaders);
}

async function stayBookingsList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const razorpayKeyId = razorpayConfigured(ctx.env) ? String(ctx.env.RAZORPAY_KEY_ID || '').trim() : '';
  const bookings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>(
      `select a.booking_id, coalesce(b.status, a.status) as status, a.total_paise,
              coalesce(b.check_in::text, lower(a.stay_dates)::text) as check_in,
              coalesce(b.check_out::text, upper(a.stay_dates)::text) as check_out,
              p.name as property_name, rt.name as room_type, p.listing_id, p.address,
              p.check_in_time, p.check_out_time, p.cancellation_policy, p.cancellation_free_hours,
              b.payment_status, b.payment_mode, b.created_at, b.request_expires_at, b.responded_at,
              pi.id as payment_intent_id, pi.status as intent_status, pi.upi_uri,
              pi.expires_at as intent_expires_at, pi.provider_order_id, pi.qr_image_url,
              exists (
                select 1 from public.reviews r
                 where r.listing_id = p.listing_id and r.payload ->> 'bookingId' = a.booking_id
              ) as reviewed
         from public.stay_allocations a
         join public.stay_units u on u.id = a.unit_id
         join public.stay_room_types rt on rt.id = u.room_type_id
         join public.stay_properties p on p.id = rt.property_id
         left join public.bookings b on b.id = a.booking_id
         left join lateral (
           select id, status, upi_uri, expires_at, provider_order_id, qr_image_url
             from public.payment_intents
            where booking_id = a.booking_id
            order by created_at desc limit 1
         ) pi on true
        where a.guest_user_id = auth.uid() and a.booking_id is not null
        order by lower(a.stay_dates) desc
        limit 100`,
    );
    return rows.map((row: any) => ({
      bookingId: row.booking_id, status: row.status, totalPaise: Number(row.total_paise),
      checkIn: String(row.check_in || '').slice(0, 10), checkOut: String(row.check_out || '').slice(0, 10),
      propertyName: row.property_name, roomType: row.room_type, listingId: row.listing_id,
      propertyAddress: row.address || '',
      checkInTime: row.check_in_time ? String(row.check_in_time).slice(0, 5) : '',
      checkOutTime: row.check_out_time ? String(row.check_out_time).slice(0, 5) : '',
      cancellationPolicy: row.cancellation_policy || 'moderate',
      cancellationFreeHours: Number(row.cancellation_free_hours || 0),
      paymentStatus: row.payment_status || 'unknown', paymentMode: row.payment_mode || '',
      createdAt: iso(row.created_at), reviewed: row.reviewed === true,
      canReview: String(row.status) === 'completed' && row.reviewed !== true,
      requestExpiresAt: iso(row.request_expires_at), respondedAt: iso(row.responded_at),
      paymentIntentId: row.payment_intent_id || null, intentStatus: row.intent_status || null,
      upiUri: row.upi_uri || null, qrImageUrl: row.qr_image_url || null,
      razorpayOrderId: row.payment_mode === 'razorpay' ? (row.provider_order_id || null) : null,
      razorpayKeyId: row.payment_mode === 'razorpay' && razorpayKeyId ? razorpayKeyId : null,
      intentExpiresAt: iso(row.intent_expires_at),
      canCancelRequest: ['pending_approval', 'approved'].includes(String(row.status)),
      canSelfCheckIn: String(row.status) === 'confirmed',
      canSelfCheckOut: String(row.status) === 'checked_in',
      paymentDue: String(row.status) === 'approved' && ['created', 'pending'].includes(String(row.intent_status || '')),
    }));
  });
  return jsonResponse(200, { ok: true, bookings }, ctx.rateHeaders);
}

async function stayWishlistsList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const listingIds = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select listing_id from public.user_favorites
        where user_id = auth.uid() and listing_id like 'stay:%'
        order by created_at desc limit 80`,
    );
    return rows.map((row: any) => String(row.listing_id).slice('stay:'.length));
  });
  return jsonResponse(200, { ok: true, listingIds, source: 'user_favorites' }, ctx.rateHeaders);
}

async function stayWishlistSave(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const key = stayFavoriteKey(params.listingId);
  if (!key) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING' }, ctx.rateHeaders);
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    await client.query(
      `insert into public.user_favorites (user_id, listing_id) values (auth.uid(), $1)
       on conflict (user_id, listing_id) do nothing`,
      [key],
    );
  });
  return jsonResponse(200, { ok: true, listingId: key.slice('stay:'.length), saved: true }, ctx.rateHeaders);
}

async function stayWishlistDelete(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const key = stayFavoriteKey(params.listingId);
  if (!key) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING' }, ctx.rateHeaders);
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    await client.query(`delete from public.user_favorites where user_id = auth.uid() and listing_id = $1`, [key]);
  });
  return jsonResponse(200, { ok: true, listingId: String(params.listingId || ''), saved: false }, ctx.rateHeaders);
}

async function pgListingInventory(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const listingId = String(params.listingId || '').trim();
  const moveIn = String(ctx.url.searchParams.get('moveIn') || '');
  const months = Number(ctx.url.searchParams.get('months'));
  if (!listingId) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_ID' }, ctx.rateHeaders);
  if (!DATE.test(moveIn) || !Number.isInteger(months) || months < 1 || months > 12) {
    return jsonResponse(400, { ok: false, error: 'INVALID_LEASE_MONTHS' }, ctx.rateHeaders);
  }
  const role = ctx.auth ? 'authenticated' : 'anon';
  const inventory = await ctx.deps.withTransaction({ role, ...(ctx.auth ? { sub: ctx.auth.id } : {}) }, async (client) => {
    if (ctx.auth) await loadProfile(client, ['customer', 'provider', 'admin']);
    const flag = await client.query<any>(
      `select exists(select 1 from public.platform_module_flags where module_key='pg' and is_enabled and allow_online_booking) as enabled,
              current_date::text as today, ($1::date + make_interval(months => $2))::date::text as move_out`,
      [moveIn, months],
    );
    if (!flag.rows[0]?.enabled) throw new HttpError(409, 'PG_BOOKING_DISABLED');
    if (moveIn < String(flag.rows[0]?.today).slice(0, 10)) throw new HttpError(400, 'INVALID_MOVE_IN_DATE');
    const moveOut = String(flag.rows[0]?.move_out || '').slice(0, 10);
    const types = await client.query<any>(
      `select rt.id, rt.name, rt.max_adults, rt.monthly_rent_paise, rt.security_deposit_paise, rt.amenities,
              (select count(*)::int from public.stay_availability(rt.id, $2::date, $3::date)) as available_beds
         from public.stay_room_types rt
         join public.stay_properties p on p.id = rt.property_id
         join public.listings l on l.id = p.listing_id and p.owner_user_id = l.owner_id
         join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where p.listing_id = $1 and p.property_type = 'pg_hostel' and p.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null
          and (l.category_id like 'pg-%' or l.category_id = 'cat-26') and rt.is_active
        order by rt.name`,
      [listingId, moveIn, moveOut],
    );
    return {
      listingId, moveIn, moveOut,
      roomTypes: types.rows.map((row: any) => ({
        roomTypeId: row.id, name: row.name, occupancyPerBed: Number(row.max_adults),
        monthlyRentPaise: Number(row.monthly_rent_paise || 0), securityDepositPaise: Number(row.security_deposit_paise || 0),
        availableBeds: Number(row.available_beds || 0), amenities: row.amenities || [], beds: [],
      })),
    };
  });
  return jsonResponse(200, { ok: true, ...inventory, source: 'postgres' }, ctx.rateHeaders);
}

async function pgBookingsList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>(
      `select b.id, b.listing_id, b.listing_title, b.user_id, b.status, b.payment_status, b.payment_mode,
              b.amount, b.total_paise, b.check_in, b.check_out, b.units, b.cancelled_at, b.created_at, b.payload
         from public.bookings b
         left join public.listings l on l.id = b.listing_id
        where b.payload->>'source' = 'pg_booking'
          and (b.user_id = auth.uid() or l.owner_id = auth.uid() or public.is_admin())
        order by b.created_at desc limit 100`,
    );
    return rows.map((row: any) => ({
      bookingId: row.id, listingId: row.listing_id, listingTitle: row.listing_title, status: row.status,
      paymentStatus: row.payment_status, paymentMode: row.payment_mode, moveIn: row.check_in,
      moveOut: row.check_out, beds: Number(row.units), amount: Number(row.amount),
      totalDuePaise: Number(row.total_paise), rentPaise: Number(row.payload?.rentPaise || 0),
      depositPaise: Number(row.payload?.depositPaise || 0), cancelledAt: row.cancelled_at,
      createdAt: row.created_at, party: row.user_id === profile.id ? 'customer' : 'owner',
    }));
  });
  return jsonResponse(200, { ok: true, bookings, source: 'postgres' }, ctx.rateHeaders);
}

async function pgCancelBooking(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookingId = String(params.id || '').trim();
  if (!bookingId) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>('select public.pg_cancel_booking($1) as result', [bookingId]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  if (result && result.ok === false) return jsonResponse(409, { ok: false, ...result, source: 'postgres' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, booking: result, source: 'postgres' }, ctx.rateHeaders);
}

async function pgBookingPayment(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookingId = String(params.id || '').trim();
  if (!bookingId) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const payment = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>('select public.pg_booking_payment_state($1) as result', [bookingId]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...payment, source: 'postgres' }, ctx.rateHeaders);
}

async function pgOwnerBookingAction(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const action = String(params.action || '').trim().toLowerCase();
  if (action !== 'check_in' && action !== 'check_out') {
    return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ACTION' }, ctx.rateHeaders);
  }
  const bookingId = String(params.id || '').trim();
  if (!bookingId) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>('select public.pg_owner_update_booking($1,$2) as result', [bookingId, action]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking: result, source: 'postgres' }, ctx.rateHeaders);
}

async function pgProviderBlocksList(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const listingId = String(params.listingId || '').trim();
  if (!listingId) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_ID' }, ctx.rateHeaders);
  const blocks = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      `select b.id, b.unit_id, u.label as unit_label, rt.name as room_name,
              lower(b.stay_dates)::text as starts_on, upper(b.stay_dates)::text as ends_on,
              b.reason, b.created_at
         from public.stay_blocks b
         join public.stay_units u on u.id = b.unit_id
         join public.stay_room_types rt on rt.id = u.room_type_id
         join public.stay_properties p on p.id = rt.property_id
        where p.listing_id = $1 and (p.owner_user_id = auth.uid() or public.is_admin()) and b.is_active
        order by lower(b.stay_dates), u.label`,
      [listingId],
    );
    return rows;
  });
  return jsonResponse(200, { ok: true, blocks, source: 'postgres' }, ctx.rateHeaders);
}

async function pgProviderBlockAdd(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const listingId = String(params.listingId || '').trim();
  const body = jsonBody<any>(ctx.raw?.text || '');
  const unitId = String(body.unitId || '');
  const startsOn = String(body.startsOn || '').trim();
  const endsOn = String(body.endsOn || '').trim();
  const reason = String(body.reason || '').trim();
  if (!listingId || !UUID.test(unitId) || !DATE.test(startsOn) || !DATE.test(endsOn) || endsOn <= startsOn || reason.length > 500) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PG_BLOCK' }, ctx.rateHeaders);
  }
  try {
    const block = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      await loadProfile(client, ['provider', 'admin']);
      const owned = await client.query<any>(
        `select u.id from public.stay_units u
           join public.stay_room_types rt on rt.id = u.room_type_id
           join public.stay_properties p on p.id = rt.property_id
          where p.listing_id = $1 and u.id = $2 and u.is_active
            and (p.owner_user_id = auth.uid() or public.is_admin())
          for update of u`,
        [listingId, unitId],
      );
      if (!owned.rows[0]) throw new HttpError(403, 'OWNED_PG_BED_REQUIRED');
      const occupied = await client.query<any>(
        `select 1 from public.stay_allocations a
          where a.unit_id = $1 and a.status in ('held','confirmed')
            and a.stay_dates && daterange($2::date,$3::date,'[)') limit 1`,
        [unitId, startsOn, endsOn],
      );
      if (occupied.rows[0]) throw new HttpError(409, 'PG_BED_ALREADY_RESERVED');
      const created = await client.query<any>(
        `insert into public.stay_blocks(unit_id, stay_dates, reason, created_by)
         values ($1, daterange($2::date,$3::date,'[)'), nullif($4,''), auth.uid())
         returning id, unit_id, lower(stay_dates)::text as starts_on, upper(stay_dates)::text as ends_on, reason, created_at`,
        [unitId, startsOn, endsOn, reason],
      );
      return created.rows[0];
    });
    return jsonResponse(201, { ok: true, block, source: 'postgres' }, ctx.rateHeaders);
  } catch (error) {
    if (String((error as { code?: string }).code) === '23P01') {
      return jsonResponse(409, { ok: false, error: 'PG_BLOCK_OVERLAP' }, ctx.rateHeaders);
    }
    if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, ctx.rateHeaders);
    throw error;
  }
}

function stayListingPayload(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
    } catch { /* fall through */ }
    return {};
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  return {};
}

function jsonSafe(value: unknown): unknown {
  if (value == null) return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      const out: Record<string, unknown> = {};
      for (const [key, entry] of Object.entries(value as Record<string, unknown>)) out[key] = jsonSafe(entry);
      return out;
    }
    if (typeof (value as { toJSON?: () => unknown }).toJSON === 'function') {
      return jsonSafe((value as { toJSON: () => unknown }).toJSON());
    }
    return String(value);
  }
  return value;
}

async function stayHostListings(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const listings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireStayHost(client);
    const { rows } = await client.query<any>(
      `select l.id as listing_id, l.title, l.status, l.payload,
              p.id as property_id, p.name, p.city, p.area, p.property_type, p.is_active
         from public.listings l
         left join public.stay_properties p on p.listing_id = l.id and p.owner_user_id = l.owner_id
        where l.owner_id = auth.uid()
          and public.live_edit_listing_module(l.category_id, l.entity_type) = 'hotel_stay'
          and l.status in ('active', 'pending_approval', 'rejected', 'expired')
        order by l.updated_at desc, l.id`,
    );
    return rows.map((row: any) => jsonSafe({
      listing_id: row.listing_id,
      title: row.title,
      status: row.status,
      payload: stayListingPayload(row.payload),
      property_id: row.property_id,
      name: row.name,
      city: row.city,
      area: row.area,
      property_type: row.property_type,
      is_active: row.is_active === true,
    }));
  });
  return jsonResponse(200, { ok: true, listings }, ctx.rateHeaders);
}

async function stayHostListingDetail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const listingId = String(params.listingId || '').trim();
  if (!listingId || listingId.length > 128) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_ID' }, ctx.rateHeaders);
  const detail = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireStayHost(client);
    const listingResult = await client.query<any>(
      `select id, title, status, payload from public.listings
        where id = $1 and owner_id = auth.uid()
          and public.live_edit_listing_module(category_id, entity_type) = 'hotel_stay'
          and status in ('active', 'pending_approval', 'rejected', 'expired')
        limit 1`,
      [listingId],
    );
    const listing = listingResult.rows[0];
    if (!listing) throw new HttpError(404, 'OWNED_STAY_LISTING_REQUIRED');
    const property = await client.query<any>(
      'select * from public.stay_properties where listing_id = $1 and owner_user_id = auth.uid() limit 1',
      [listingId],
    );
    const rooms = property.rows[0] ? await client.query<any>(
      `select rt.*, coalesce(json_agg(json_build_object('id', u.id, 'label', u.label, 'floor', u.floor, 'isActive', u.is_active)
          order by u.label) filter (where u.id is not null), '[]'::json) as units
         from public.stay_room_types rt left join public.stay_units u on u.room_type_id = rt.id
        where rt.property_id = $1 group by rt.id order by rt.created_at, rt.name`,
      [property.rows[0].id],
    ) : { rows: [] };
    const blocks = property.rows[0] ? await client.query<any>(
      `select b.id, b.unit_id, lower(b.stay_dates)::text as starts_on,
              upper(b.stay_dates)::text as ends_on, b.reason
         from public.stay_blocks b join public.stay_units u on u.id = b.unit_id
         join public.stay_room_types rt on rt.id = u.room_type_id
        where rt.property_id = $1 order by lower(b.stay_dates)`,
      [property.rows[0].id],
    ) : { rows: [] };
    const media = await client.query<any>(
      `select id, 'storage://' || bucket_id || '/' || object_path as reference, display_order, alt_text, caption
         from public.media_assets where owner_id = auth.uid() and parent_type = 'provider_listing' and parent_id = $1
          and module_key = 'stays' and bucket_id = 'bos-public-media' and privacy = 'public' and processing_status = 'ready'
        order by display_order, created_at, id limit 20`,
      [listingId],
    );
    const payload = stayListingPayload(listing.payload);
    return jsonSafe({
      listing: {
        id: listing.id,
        title: listing.title,
        status: listing.status,
        payload,
        stayLifecycle: typeof payload.stayLifecycle === 'string' ? payload.stayLifecycle : 'draft',
        demo: payload.demo === true,
        review: payload.review || null,
        verificationDocuments: Array.isArray(payload.verificationDocuments) ? payload.verificationDocuments : [],
        gstin: typeof payload.gstin === 'string' ? payload.gstin : '',
        legalName: typeof payload.legalName === 'string' ? payload.legalName : '',
      },
      property: property.rows[0] || null,
      roomTypes: rooms.rows,
      blocks: blocks.rows,
      media: media.rows,
    }) as Record<string, unknown>;
  });
  return jsonResponse(200, { ok: true, ...detail }, ctx.rateHeaders);
}

function persistableStayImage(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 600) return null;
  if (text.startsWith('https://') || text.startsWith('/assets/') || text.startsWith('storage://bos-public-media/')) return text;
  return null;
}

function persistableStayDocumentReference(value: unknown): string | null {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 600) return null;
  if (text.startsWith('storage://bos-public-media/') || text.startsWith('/assets/')) return text;
  return null;
}

async function stayHostListingDocuments(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const listingId = String(params.listingId || '').trim();
  if (!listingId || listingId.length > 128) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const documents = Array.isArray(body.documents) ? body.documents.slice(0, 12).map((doc: any) => ({
    kind: String(doc?.kind || '').trim().slice(0, 40),
    reference: persistableStayDocumentReference(doc?.reference),
    fileName: String(doc?.fileName || '').trim().slice(0, 160),
  })).filter((doc: { kind: string; reference: string | null }) => doc.kind && doc.reference) : [];
  const images = Array.isArray(body.images)
    ? body.images.map(persistableStayImage).filter((item: string | null): item is string => Boolean(item)).slice(0, 16)
    : [];
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireStayHost(client);
    const { rows } = await client.query<any>(
      'select public.save_stay_listing_documents($1, $2::jsonb) as payload',
      [listingId, JSON.stringify({
        verificationDocuments: documents,
        images,
        gstin: String(body.gstin || '').trim().slice(0, 15),
        legalName: String(body.legalName || '').trim().slice(0, 160),
        policies: String(body.policies || '').trim().slice(0, 4000),
      })],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ok: true, listing: { id: listingId, payload: jsonSafe(result) } }, ctx.rateHeaders);
}

async function stayHostListingSubmit(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const listingId = String(params.listingId || '').trim();
  if (!listingId || listingId.length > 128) return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_ID' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireStayHost(client);
    const { rows } = await client.query<any>('select public.submit_stay_listing_for_review($1) as payload', [listingId]);
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function stayHostBookings(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const bookings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireStayHost(client);
    const { rows } = await client.query<any>(
      `select b.id as booking_id, b.status, b.payment_status, b.payment_mode, b.total_paise,
              b.check_in, b.check_out, b.created_at, b.customer_name, b.customer_phone,
              p.listing_id, p.name as property_name, rt.name as room_type, u.label as unit_label
         from public.bookings b
         join public.stay_properties p on p.listing_id = b.listing_id
         left join public.stay_allocations a on a.booking_id = b.id
         left join public.stay_units u on u.id = a.unit_id
         left join public.stay_room_types rt on rt.id = u.room_type_id
        where p.owner_user_id = auth.uid()
          and b.provider_id = auth.uid()::text
        order by b.created_at desc
        limit 250`,
    );
    return rows.map((row: any) => jsonSafe(row));
  });
  return jsonResponse(200, { ok: true, bookings }, ctx.rateHeaders);
}

async function stayHostOnboard(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const title = String(body.title || body.name || '').trim().slice(0, 160);
  const name = String(body.name || body.title || '').trim().slice(0, 160);
  const city = String(body.city || '').trim().slice(0, 120);
  const propertyType = String(body.propertyType || 'hotel').trim().slice(0, 40) || 'hotel';
  const area = String(body.area || '').trim().slice(0, 120) || null;
  const address = String(body.address || '').trim().slice(0, 400) || null;
  if (!title || !name || !city) {
    return jsonResponse(400, { ok: false, error: 'PROPERTY_NAME_AND_CITY_REQUIRED' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>(
      'select public.create_stay_owner_draft($1,$2,$3,$4,$5,$6) as payload',
      [title, name, city, propertyType, area, address],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(201, { ok: true, ...result }, ctx.rateHeaders);
}

async function stayPublicHost(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const hostId = String(params.hostId || '').trim().toLowerCase();
  if (!UUID.test(hostId)) return jsonResponse(400, { ok: false, error: 'INVALID_HOST_ID' }, ctx.rateHeaders);
  const payload = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const host = await client.query<any>(
      `select pp.id, pp.full_name, pp.avatar_url, pp.city, pp.verified,
              coalesce((
                select array_agg(distinct lang)
                  from public.stay_properties sp, unnest(sp.host_languages) lang
                 where sp.owner_user_id = pp.id and sp.is_active
              ), '{}'::text[]) as host_languages,
              (select count(*)::int from public.stay_properties sp
                where sp.owner_user_id = pp.id and sp.is_active) as active_stays,
              (select round(avg(r.rating)::numeric, 2)::float
                 from public.reviews r
                 join public.stay_properties sp on sp.listing_id = r.listing_id
                where sp.owner_user_id = pp.id) as rating,
              (select count(*)::int
                 from public.reviews r
                 join public.stay_properties sp on sp.listing_id = r.listing_id
                where sp.owner_user_id = pp.id) as review_count
         from public.public_provider_profile_projection pp
        where pp.id = $1 and pp.verified is true
        limit 1`,
      [hostId],
    );
    if (!host.rows[0]) return { missing: true as const };
    const listings = await client.query<any>(
      `select l.id as listing_id, sp.name, sp.property_type, sp.place_type, sp.city, sp.area,
              sp.base_price_paise, sp.guest_favourite
         from public.stay_properties sp
         join public.listings l on l.id = sp.listing_id
        where sp.owner_user_id = $1 and sp.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null
          and l.payload->>'stayLifecycle' = 'approved'
          and coalesce(l.payload->>'demo','false') <> 'true'
          and exists (
            select 1 from public.public_provider_profile_projection owner
             where owner.id = sp.owner_user_id and owner.verified is true
          )
        order by sp.guest_favourite desc, sp.created_at desc
        limit 12`,
      [hostId],
    );
    return { missing: false as const, host: host.rows[0], listings: listings.rows };
  });
  if (payload.missing) return jsonResponse(404, { ok: false, error: 'HOST_NOT_FOUND' }, ctx.rateHeaders);
  const row = payload.host;
  return jsonResponse(200, {
    ok: true,
    host: {
      id: String(row.id),
      name: String(row.full_name || 'BookOurSpace host'),
      avatarUrl: String(row.avatar_url || ''),
      city: String(row.city || ''),
      verified: row.verified === true,
      languages: Array.isArray(row.host_languages) ? row.host_languages : [],
      activeStays: Number(row.active_stays || 0),
      rating: Number(row.rating || 0),
      reviewCount: Number(row.review_count || 0),
    },
    listings: payload.listings.map((listing: any) => ({
      listingId: String(listing.listing_id),
      name: String(listing.name || 'Stay'),
      propertyType: String(listing.property_type || 'hotel'),
      placeType: String(listing.place_type || 'entire_home'),
      city: String(listing.city || ''),
      area: String(listing.area || ''),
      basePricePaise: Number(listing.base_price_paise || 0),
      guestFavourite: listing.guest_favourite === true,
    })),
  }, ctx.rateHeaders);
}

async function atomicBooking(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'CUSTOMER_SESSION_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  const listingId = String(body.listingId || '').trim();
  const scheduledDate = String(body.scheduledDate || '').trim();
  const timeSlot = String(body.timeSlot || '').trim();
  if (!idempotencyKey || idempotencyKey.length > 128) return jsonResponse(400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' }, ctx.rateHeaders);
  if (!listingId || listingId.length > 160 || !DATE.test(scheduledDate) || !timeSlot || timeSlot.length > 80) {
    return jsonResponse(400, { ok: false, error: 'MISSING_REQUIRED_FIELDS' }, ctx.rateHeaders);
  }
  const seats = Array.isArray(body.seats) ? body.seats.map(String) : [];
  if (seats.length > 0 || /movie|cinema/i.test(String(body.module || body.moduleKey || body.entityType || body.categoryId || ''))) {
    return jsonResponse(410, { ok: false, error: 'MOVIES_V1_DISPLAY_ONLY' }, ctx.rateHeaders);
  }
  if (body.paymentMode !== undefined && String(body.paymentMode) !== 'pay_later') {
    return jsonResponse(402, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED', message: 'Trusted online payment verification is not implemented for this route; choose pay_later where offered.' }, ctx.rateHeaders);
  }
  const notes = String(body.notes || '').slice(0, 1000);
  const address = String(body.customerAddress || '').trim();
  if (address.length > 250) return jsonResponse(400, { ok: false, error: 'INVALID_ADDRESS' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, ['customer']);
    const listingResult = await client.query<any>(
      `select id, title, price, owner_id, payload, category_id, entity_type from public.listings where id = $1 and status = 'active' limit 1`, [listingId],
    );
    const listing = listingResult.rows[0];
    if (!listing) throw new HttpError(404, 'LISTING_NOT_FOUND');
    if (/movie|cinema/i.test(`${listing.category_id || ''} ${listing.entity_type || ''}`)) throw new HttpError(410, 'MOVIES_V1_DISPLAY_ONLY');
    const customerName = String(body.customerName || profile.full_name || profile.email || 'Guest Customer').trim().slice(0, 120);
    const customerPhone = String(body.customerPhone || profile.phone || '').trim().slice(0, 20);
    const listingTitle = String(listing.title || 'BookOurSpace Listing');
    const providerId = String(listing.payload?.provider?.id || listing.owner_id || 'prov-1');
    const totalAmount = Number(listing.price ?? 0);
    await client.setRole('service_role', ctx.auth!.id);
    await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`${listingId}::${scheduledDate}::${timeSlot}`]);
    const duplicate = await client.query<any>(
      `select id from public.bookings where status = 'confirmed' and listing_id = $1 and scheduled_date = $2 and scheduled_time = $3 limit 1`,
      [listingId, scheduledDate, timeSlot],
    );
    if (duplicate.rows[0]) return { conflict: String(duplicate.rows[0].id) };
    const bookingId = `bk-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const rpc = await client.query<any>(
      `select public.create_booking_atomic($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::numeric,$12,$13,$14,$15,$16::text[],$17,$18,$19) as result`,
      [bookingId, idempotencyKey, listingId, listingTitle, providerId, customerName, customerPhone, address, scheduledDate, timeSlot, totalAmount, 'pay_later', null, null, null, null, null, null, notes],
    );
    return normalizeJson<any>(rpc.rows[0]?.result) || { ok: false };
  });
  if ('conflict' in result) return jsonResponse(409, { ok: false, error: 'SLOT_ALREADY_BOOKED', conflictingBookingId: result.conflict }, ctx.rateHeaders);
  if (result?.ok === false) return jsonResponse(409, { ok: false, error: String(result.error || 'BOOKING_CONFLICT'), conflictingSeats: result.conflictingSeats || [] }, ctx.rateHeaders);
  return jsonResponse(result.idempotentReplay ? 200 : 201, {
    ok: true, bookingId: String(result.bookingId || ''), replayed: Boolean(result.idempotentReplay),
    status: String(result.status || 'confirmed'), paymentStatus: String(result.paymentStatus || 'pay_later'),
    booking: { id: String(result.bookingId || ''), listingId, scheduledDate, timeSlot, status: 'confirmed', paymentStatus: 'pay_later' },
  }, ctx.rateHeaders);
}

function validateStayGuestPayload(nameInput: unknown, emailInput: unknown, phoneInput: unknown): { ok: true; name: string; email: string; phone: string } | { ok: false } {
  const name = String(nameInput ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const email = String(emailInput ?? '').trim().toLowerCase();
  const digits = String(phoneInput ?? '').replace(/\D/g, '');
  const national = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits.length === 11 && digits.startsWith('0') ? digits.slice(1) : digits;
  const phone = national.length === 10 ? `+91${national}` : '';
  const nameOk = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]{1,59}$/u.test(name);
  const emailOk = email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const phoneOk = phone !== '' && /^[6-9]\d{9}$/.test(phone.slice(3));
  return nameOk && emailOk && phoneOk ? { ok: true, name, email, phone } : { ok: false };
}

async function stayCheckout(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const listingId = String(body.listingId || '').trim();
  const roomTypeId = String(body.roomTypeId || '');
  const checkIn = String(body.checkIn || '');
  const checkOut = String(body.checkOut || '');
  const units = Math.min(5, Math.max(1, Number(body.units) || 1));
  const requestedMode = String(body.paymentMode || 'upi');
  const mode = requestedMode === 'pay_after_service' ? 'pay_after_service' : requestedMode === 'razorpay' ? 'razorpay' : 'upi';
  const idempotencyKey = String(body.idempotencyKey || ctx.req.headers.get('x-idempotency-key') || '').trim();
  if (!listingId) return jsonResponse(400, { ok: false, error: 'MISSING_LISTING' }, ctx.rateHeaders);
  if (!UUID.test(roomTypeId)) return jsonResponse(400, { ok: false, error: 'INVALID_ROOM_TYPE' }, ctx.rateHeaders);
  if (!DATE.test(checkIn) || !DATE.test(checkOut) || checkOut <= checkIn) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) return jsonResponse(400, { ok: false, error: 'MISSING_IDEMPOTENCY_KEY' }, ctx.rateHeaders);
  const guest = validateStayGuestPayload(body.guestName, body.guestEmail, body.guestPhone);
  if (!guest.ok) return jsonResponse(400, { ok: false, error: 'INVALID_GUEST_DETAILS' }, ctx.rateHeaders);
  const requestedGuests = Number(body.guests ?? 1);
  if (!Number.isInteger(requestedGuests) || requestedGuests < 1 || requestedGuests > 20) return jsonResponse(400, { ok: false, error: 'INVALID_GUEST_COUNT' }, ctx.rateHeaders);
  const guestAddress = String(body.guestAddress || '').trim();
  if (guestAddress.length > 250) return jsonResponse(400, { ok: false, error: 'INVALID_GUEST_ADDRESS' }, ctx.rateHeaders);
  const rzpReady = pgRazorpayReady(ctx.env);
  const upiQrEnabled = stayUpiQrEnabled(ctx.env);
  if (mode === 'razorpay' && !rzpReady) return jsonResponse(503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (mode === 'upi' && !upiQrEnabled && !rzpReady) return jsonResponse(503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  const allowDemo = ctx.env.BOS_EDGE_RUNTIME_ENV !== 'production' && ctx.env.BOS_STAY_ALLOW_DEMO_BOOKING === '1';
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, ['customer', 'provider', 'admin']);
    const accountEmail = String(profile.email || ctx.auth!.email || '').trim().toLowerCase();
    if (!accountEmail || guest.email !== accountEmail) throw new HttpError(403, 'GUEST_EMAIL_MISMATCH');
    const gateRes = await client.query<any>(
      `select l.status, l.payload, p.is_active, l.is_verified, l.verified_by, coalesce(owner.verified, false) as owner_verified
         from public.listings l join public.stay_properties p on p.listing_id = l.id
         left join public.public_provider_profile_projection owner on owner.id = p.owner_user_id
        where l.id = $1 limit 1`, [listingId],
    );
    const gate = gateRes.rows[0];
    if (!gate) throw new HttpError(404, 'LISTING_NOT_FOUND');
    const payload = gate.payload && typeof gate.payload === 'object' ? gate.payload : {};
    const isDemo = payload.demo === true || payload.demo === 'true';
    if (isDemo && !allowDemo) throw new HttpError(409, 'STAY_DEMO_NOT_BOOKABLE');
    if (String(gate.status || '') !== 'active' || gate.is_verified !== true || !gate.verified_by || gate.is_active !== true || gate.owner_verified !== true || String(payload.stayLifecycle || '') !== 'approved') {
      throw new HttpError(409, 'STAY_NOT_APPROVED');
    }
    const quoteRes = await client.query<any>(
      `select q.total_paise from public.stay_room_types rt join public.stay_properties p on p.id = rt.property_id
        cross join lateral public.stay_price_quote(rt.id, $2::date, $3::date, $4::int) q
        join public.listings l on l.id = p.listing_id
        join public.public_provider_profile_projection host on host.id = p.owner_user_id and host.verified is true
        where rt.id = $1 and p.listing_id = $5 and rt.is_active and p.is_active and l.status = 'active'
          and l.is_verified is true and l.verified_by is not null and l.payload->>'stayLifecycle' = 'approved'
          and (coalesce(l.payload->>'demo','false') <> 'true' or $6::boolean)`,
      [roomTypeId, checkIn, checkOut, units, listingId, allowDemo],
    );
    const amountPaise = Number(quoteRes.rows[0]?.total_paise);
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new HttpError(404, 'ROOM_TYPE_NOT_FOUND');
    let providerOrderId: string | null = null;
    let upiUriOverride: string | null = null;
    let qrImageUrl: string | null = null;
    let effectiveMode: 'pay_after_service' | 'upi' | 'razorpay' = mode;
    await client.setRole('service_role', ctx.auth!.id);
    if (mode !== 'pay_after_service') {
      if (mode === 'upi' && upiQrEnabled) {
        try {
          const qr = await createStayUpiQr(
            ctx, amountPaise, `BookOurSpace stay ${listingId.slice(0, 18)}`,
            merchantVpa(ctx.env), String(ctx.env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim(), idempotencyKey,
          );
          providerOrderId = qr.qrId; upiUriOverride = qr.upiUri; qrImageUrl = qr.imageUrl; effectiveMode = 'upi';
        } catch (error) {
          if (!rzpReady) throw error;
          providerOrderId = await createRazorpayOrder(ctx, amountPaise, `stay_${idempotencyKey}`.slice(0, 40));
          effectiveMode = 'razorpay';
        }
      } else {
        providerOrderId = await createRazorpayOrder(ctx, amountPaise, `stay_${idempotencyKey}`.slice(0, 40));
        effectiveMode = 'razorpay';
      }
    }
    const rpc = await client.query<any>(
      `select public.create_stay_checkout($1,$2,$3::date,$4::date,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13) as payload`,
      [listingId, roomTypeId, checkIn, checkOut, units, effectiveMode, idempotencyKey, merchantVpa(ctx.env), String(ctx.env.BOS_UPI_MERCHANT_NAME || 'BookOurSpace').trim(), JSON.stringify({ name: guest.name, phone: guest.phone }), providerOrderId, upiUriOverride, qrImageUrl],
    );
    const payloadOut = normalizeJson<any>(rpc.rows[0]?.payload) || {};
    if (payloadOut.ok !== false && payloadOut.bookingId) {
      await client.setRole('authenticated', ctx.auth!.id);
      await client.query(`select public.attach_stay_booking_guest_details($1,$2,$3,$4)`, [String(payloadOut.bookingId), guest.email, requestedGuests, guestAddress || null]);
    }
    return payloadOut;
  });
  return jsonResponse(result.replayed ? 200 : 201, { ...result, source: 'postgres' }, ctx.rateHeaders);
}

async function stayRazorpayWebhook(ctx: RouteContext): Promise<Response> {
  const configuredSecret = String(ctx.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const sandboxSecret = String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '').trim();
  const webhookSigningSecret = configuredSecret.length >= 16 ? configuredSecret : sandboxEnabled(ctx.env) ? sandboxSecret : '';
  if (!webhookSigningSecret) return jsonResponse(503, { ok: false, error: 'RAZORPAY_WEBHOOK_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (!ctx.raw || !ctx.raw.bytes.length) return jsonResponse(400, { ok: false, error: 'RAW_WEBHOOK_BODY_REQUIRED' }, ctx.rateHeaders);
  const expected = await hmacHex(webhookSigningSecret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-razorpay-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_WEBHOOK_SIGNATURE' }, ctx.rateHeaders);
  }
  const body = jsonBody<any>(ctx.raw.text);
  const event = String(body.event || '').trim();
  const payment = body.payload?.payment?.entity || {};
  const refund = body.payload?.refund?.entity || {};
  const qr = body.payload?.qr_code?.entity || {};
  let eventType = ''; let paymentId = ''; let orderId = ''; let amountPaise = 0; let eventReference = '';
  if (event === 'payment.captured' || event === 'qr_code.credited') {
    eventType = 'payment.captured'; paymentId = String(payment.id || '').trim(); orderId = String(payment.order_id || qr.id || '').trim();
    amountPaise = Number(payment.amount); eventReference = paymentId || String(qr.id || '').trim();
  } else if (event === 'payment.failed') {
    eventType = 'payment.failed'; paymentId = String(payment.id || '').trim(); orderId = String(payment.order_id || qr.id || '').trim();
    amountPaise = Number(payment.amount); eventReference = paymentId;
  } else if (event === 'refund.processed') {
    eventType = 'refund.succeeded'; paymentId = String(refund.payment_id || payment.id || '').trim(); orderId = String(payment.order_id || '').trim();
    amountPaise = Number(refund.amount || payment.amount); eventReference = String(refund.id || '').trim() || `${paymentId}:${String(refund.amount ?? '')}`;
  } else {
    return jsonResponse(202, { ok: true, ignored: true, event }, ctx.rateHeaders);
  }
  if (!eventType || !paymentId || !Number.isInteger(amountPaise) || amountPaise <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const eventId = `razorpay:stay:${event}:${eventReference || paymentId}`;
  const settled = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
      [eventId, eventType, 'razorpay', null, orderId || null, paymentId, amountPaise, expected],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ok: true, ...settled, verified: eventType === 'payment.captured' && settled?.status === 'verified' }, ctx.rateHeaders);
}


async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function requireAdminProfile(client: SqlClient, superRequired = false): Promise<any> {
  const profile = await loadProfile(client, ['admin']);
  if (superRequired) {
    const { rows } = await client.query<any>('select public.is_current_user_super_admin() as ok');
    if (rows[0]?.ok !== true) throw new HttpError(403, 'SUPER_ADMIN_REQUIRED');
  }
  return profile;
}

async function stayCancel(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const bookingId = params.bookingId;
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>('select public.stay_cancel_booking($1, $2) as result', [bookingId, ctx.auth!.id]);
    return normalizeJson<any>(rows[0]?.result) || { ok: false, error: 'BOOKING_NOT_FOUND' };
  });
  if (result.ok !== true) {
    if (result.error === 'BOOKING_NOT_FOUND') return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
    return jsonResponse(403, { ok: false, error: 'FORBIDDEN' }, ctx.rateHeaders);
  }
  return jsonResponse(200, {
    ok: true, released: result.released === true, refundPaise: Number(result.refundPaise || 0),
    refundPolicy: String(result.refundPolicy || ''), note: 'Refund quote only. Settlement must be confirmed by the payment provider.',
  }, ctx.rateHeaders);
}

async function stayRazorpayVerify(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!razorpayConfigured(ctx.env) || !pgRazorpayReady(ctx.env)) return jsonResponse(503, { ok: false, error: 'RAZORPAY_NOT_CONFIGURED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const intentId = String(body.intentId || '').trim();
  const orderId = String(body.razorpayOrderId || '').trim();
  const paymentId = String(body.razorpayPaymentId || '').trim();
  const signature = String(body.razorpaySignature || '').trim();
  if (!intentId || !orderId || !paymentId || !signature) return jsonResponse(400, { ok: false, error: 'INVALID_CHECKOUT_PAYLOAD' }, ctx.rateHeaders);
  const keySecret = String(ctx.env.RAZORPAY_KEY_SECRET || '').trim();
  const expected = await hmacHex(keySecret, `${orderId}|${paymentId}`);
  if (!timingSafeEqualHex(signature, expected)) return jsonResponse(401, { ok: false, error: 'INVALID_CHECKOUT_SIGNATURE' }, ctx.rateHeaders);
  const owned = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const { rows } = await client.query<any>(
      `select pi.id, pi.amount_paise, pi.provider_order_id, pi.status from public.payment_intents pi where pi.id = $1 and pi.user_id = auth.uid()`, [intentId],
    );
    return rows[0] || null;
  });
  if (!owned) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  if (String(owned.provider_order_id || '') !== orderId) return jsonResponse(409, { ok: false, error: 'RAZORPAY_ORDER_MISMATCH' }, ctx.rateHeaders);
  let capturedAmount = Number(owned.amount_paise);
  if (sandboxEnabled(ctx.env) && (orderId.startsWith('order_sandbox_') || paymentId.startsWith('pay_sandbox_'))) {
    if (!(capturedAmount > 0)) return jsonResponse(409, { ok: false, error: 'PAYMENT_AMOUNT_MISMATCH' }, ctx.rateHeaders);
  } else {
    const authorization = btoa(`${String(ctx.env.RAZORPAY_KEY_ID || '').trim()}:${keySecret}`);
    let payment: { status?: string; amount?: number; order_id?: string };
    try {
      const response = await ctx.deps.fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: `Basic ${authorization}` },
      });
      if (!response.ok) return jsonResponse(502, { ok: false, error: 'RAZORPAY_PAYMENT_LOOKUP_FAILED' }, ctx.rateHeaders);
      payment = await response.json().catch(() => ({}));
    } catch {
      return jsonResponse(502, { ok: false, error: 'RAZORPAY_UNREACHABLE' }, ctx.rateHeaders);
    }
    if (String(payment.status || '') !== 'captured') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_CAPTURED' }, ctx.rateHeaders);
    if (payment.order_id && String(payment.order_id) !== orderId) return jsonResponse(409, { ok: false, error: 'RAZORPAY_ORDER_MISMATCH' }, ctx.rateHeaders);
    if (Number(payment.amount) !== Number(owned.amount_paise)) return jsonResponse(400, { ok: false, error: 'PAYMENT_AMOUNT_MISMATCH' }, ctx.rateHeaders);
    capturedAmount = Number(payment.amount);
  }
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
      [`razorpay:stay:checkout:${paymentId}`, 'payment.captured', 'razorpay', intentId, orderId, paymentId, capturedAmount, signature],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ok: true, verified: result.status === 'verified', ...result }, ctx.rateHeaders);
}

async function serviceSandboxWebhook(ctx: RouteContext): Promise<Response> {
  const sandboxSecret = String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || '');
  if (!sandboxEnabled(ctx.env) || sandboxSecret.length < 16) return jsonResponse(503, { ok: false, error: 'PAYMENT_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (!ctx.raw || !ctx.raw.text.trim()) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw.text);
  const eventId = String(body.eventId || '').trim();
  const intentId = String(body.intentId || '').trim();
  const eventType = String(body.eventType || '').trim();
  const providerPaymentId = String(body.providerPaymentId || '').trim();
  const amountPaise = Number(body.amountPaise);
  if (!eventId || !intentId || !providerPaymentId || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  if (!['payment.captured', 'payment.failed', 'refund.succeeded'].includes(eventType)) return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT_TYPE' }, ctx.rateHeaders);
  const expected = await hmacHex(sandboxSecret, `${eventId}|${intentId}|${eventType}|${amountPaise}|${providerPaymentId}`);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-bos-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_PROVIDER_SIGNATURE' }, ctx.rateHeaders);
  }
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    if (eventType === 'payment.failed') {
      await client.query(`update public.service_payment_intents set status = 'failed', updated_at = now() where id = $1 and status in ('created','pending')`, [intentId]);
      return { status: 'failed', settled: false };
    }
    if (eventType === 'refund.succeeded') {
      const { rows } = await client.query<any>('select public.refund_service_payment($1, $2, $3, $4, $5) as payload', [eventId, intentId, amountPaise, providerPaymentId, expected]);
      return { ...(normalizeJson<any>(rows[0]?.payload) || {}), refunded: true };
    }
    const { rows } = await client.query<any>('select public.settle_service_payment($1, $2, $3, $4, $5) as payload', [eventId, intentId, providerPaymentId, amountPaise, expected]);
    return { ...(normalizeJson<any>(rows[0]?.payload) || {}), verified: true };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function venueSandboxWebhook(ctx: RouteContext): Promise<Response> {
  const secret = String(ctx.env.BOS_VENUE_PAYMENT_SANDBOX_SECRET || '');
  const enabled = ctx.env.BOS_EDGE_RUNTIME_ENV === 'test' && ctx.env.BOS_VENUE_PAYMENT_SANDBOX === '1' && secret.length >= 16;
  if (!enabled || !ctx.raw) return jsonResponse(404, { ok: false, error: 'NOT_FOUND' }, ctx.rateHeaders);
  const expected = await hmacHex(secret, ctx.raw.text);
  if (!timingSafeEqualHex(String(ctx.req.headers.get('x-bos-sandbox-signature') || ''), expected)) {
    return jsonResponse(401, { ok: false, error: 'INVALID_PAYMENT_SIGNATURE' }, ctx.rateHeaders);
  }
  const e = jsonBody<any>(ctx.raw.text);
  const eventId = String(e.eventId || '').trim();
  const intentId = String(e.intentId || '').trim();
  const bookingId = String(e.bookingId || '').trim();
  const eventType = String(e.eventType || '').trim();
  const providerReference = String(e.providerReference || '').trim();
  const amountPaise = Number(e.amountPaise);
  if (!eventId || !UUID.test(intentId) || !UUID.test(bookingId) || !eventType || !providerReference || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PROVIDER_EVENT' }, ctx.rateHeaders);
  }
  const payloadHash = await sha256Hex(ctx.raw.text);
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.venue_settle_verified_payment($1,$2::uuid,$3::uuid,$4,$5,$6,$7) as result`,
      [eventId, intentId, bookingId, eventType, providerReference, amountPaise, payloadHash],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'verified_sandbox_webhook' }, ctx.rateHeaders);
}

async function venuePaymentIntent(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'CUSTOMER_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const sandboxOnline = ctx.env.BOS_EDGE_RUNTIME_ENV === 'test' && ctx.env.BOS_VENUE_PAYMENT_SANDBOX === '1' && String(ctx.env.BOS_VENUE_PAYMENT_SANDBOX_SECRET || '').length >= 16;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const provider = String(body.provider || '');
  if (!sandboxOnline || !['sandbox', 'razorpay', 'upi_webhook'].includes(provider)) {
    return jsonResponse(503, { ok: false, error: 'VERIFIED_ONLINE_PAYMENT_UNAVAILABLE' }, ctx.rateHeaders);
  }
  const bookingId = params.id;
  if (!UUID.test(bookingId)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const intent = await ctx.deps.withTransaction({ role: 'service_role', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const bookingRes = await client.query<any>(
      `select * from public.venue_bookings where id = $1 and customer_user_id = auth.uid() for update`, [bookingId],
    );
    const booking = bookingRes.rows[0];
    if (!booking || booking.status !== 'pending_payment' || new Date(booking.hold_expires_at).getTime() <= nowMs(ctx.deps)) throw new HttpError(409, 'VENUE_BOOKING_HOLD_EXPIRED');
    const paymentMode = String(booking.payment_mode || '');
    const expectedProvider = paymentMode === 'razorpay' ? 'razorpay' : paymentMode === 'upi' ? 'upi_webhook' : null;
    if (!expectedProvider || !['sandbox', expectedProvider].includes(provider)) throw new HttpError(409, 'VENUE_PAYMENT_PROVIDER_MISMATCH');
    const existing = await client.query<any>('select * from public.venue_payment_intents where booking_id = $1 and provider = $2', [bookingId, provider]);
    if (existing.rows[0]) return existing.rows[0];
    const inserted = await client.query<any>(
      `insert into public.venue_payment_intents(booking_id,customer_user_id,provider,provider_order_id,amount_paise,status,expires_at)
       values($1,$2,$3,$4,$5,'created',$6) returning *`,
      [bookingId, ctx.auth!.id, provider, null, booking.total_paise, booking.hold_expires_at],
    );
    return inserted.rows[0];
  });
  return jsonResponse(201, { ok: true, intent: { id: intent.id, amountPaise: Number(intent.amount_paise), provider, expiresAt: intent.expires_at }, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgBookings(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const limit = Math.min(Math.max(Number(ctx.url.searchParams.get('limit')) || 100, 1), 500);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>('select public.pg_admin_booking_overview($1) as result', [limit]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgAudit(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const bookingId = ctx.url.searchParams.get('bookingId') || undefined;
  const limit = Math.min(Math.max(Number(ctx.url.searchParams.get('limit')) || 100, 1), 200);
  const rows = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const result = bookingId
      ? await client.query<any>(
        `select a.id, a."booking_id" as "bookingId", a.action, a.reason, a.detail, a."actor_role" as "actorRole", a."created_at" as "createdAt"
           from public.pg_admin_audit a where a."booking_id" = $1 order by a.id desc limit $2`, [bookingId, limit])
      : await client.query<any>(
        `select a.id, a."booking_id" as "bookingId", a.action, a.reason, a.detail, a."actor_role" as "actorRole", a."created_at" as "createdAt"
           from public.pg_admin_audit a order by a.id desc limit $1`, [limit]);
    return result.rows;
  });
  return jsonResponse(200, { ok: true, events: rows, source: 'postgres' }, ctx.rateHeaders);
}

async function pgAuditTrail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const events = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select e.event, e.detail, e.created_at from public.stay_audit_events e where e.detail->>'bookingId' = $1 order by e.created_at desc limit 100`,
      [params.id],
    );
    return rows.map((row) => ({ event: row.event, detail: row.detail || {}, createdAt: iso(row.created_at) }));
  });
  return jsonResponse(200, { ok: true, events, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgAdjust(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '').trim().toLowerCase();
  const reason = String(body.reason || '').trim();
  if (!['cancel', 'check_in', 'check_out'].includes(action)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ACTION' }, ctx.rateHeaders);
  if (!reason || reason.length > 500) return jsonResponse(400, { ok: false, error: 'ADJUSTMENT_REASON_REQUIRED' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>('select public.pg_admin_adjust_booking($1,$2,$3) as result', [params.id, action, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgWaiveFee(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim(); const amount = Number(body.amountPaise);
  if (reason.length < 10 || reason.length > 500) return jsonResponse(400, { ok: false, error: 'ADJUSTMENT_REASON_REQUIRED' }, ctx.rateHeaders);
  if (!Number.isInteger(amount) || amount <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_WAIVER_AMOUNT' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client, true);
    const { rows } = await client.query<any>('select public.pg_admin_waive_fee($1,$2,$3) as result', [params.id, amount, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function adminPgApproveRefund(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim(); const amount = Number(body.amountPaise);
  if (reason.length < 10 || reason.length > 500) return jsonResponse(400, { ok: false, error: 'ADJUSTMENT_REASON_REQUIRED' }, ctx.rateHeaders);
  if (!Number.isInteger(amount) || amount <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_REFUND_AMOUNT' }, ctx.rateHeaders);
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client, true);
    const { rows } = await client.query<any>('select public.pg_admin_approve_refund($1,$2,$3) as result', [params.id, amount, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}


async function adminUsersList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const users = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      `select id, email, full_name, phone, role, account_status, verified, city
         from public.profiles order by created_at desc nulls last limit 500`,
    );
    return rows.map((row) => ({
      id: String(row.id), supabaseUserId: String(row.id), name: row.full_name || row.email || 'Google user',
      email: row.email || '', phone: row.phone || '', role: row.role,
      status: row.account_status || 'active', accountStatus: row.account_status || 'active',
      verified: row.verified === true, city: row.city || '', authProvider: 'google',
    }));
  });
  return jsonResponse(200, { ok: true, users, source: 'supabase' }, ctx.rateHeaders);
}

async function applyUserAccess(ctx: RouteContext, userId: string, action: string, reason: string): Promise<Response> {
  if (!UUID.test(userId)) return jsonResponse(400, { ok: false, error: 'INVALID_USER_ID' }, ctx.rateHeaders);
  if (reason.length < 5 || reason.length > 500) return jsonResponse(400, { ok: false, error: 'AUDIT_REASON_REQUIRED' }, ctx.rateHeaders);
  const row = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      'select * from public.manage_user_access($1::uuid, $2, $3) limit 1', [userId, action, reason],
    );
    return rows[0] || null;
  });
  if (!row) throw new HttpError(404, 'USER_NOT_FOUND');
  return jsonResponse(200, {
    ok: true,
    user: { id: row.id, email: row.email, role: row.role, accountStatus: row.account_status, verified: row.verified },
    source: 'supabase',
  }, ctx.rateHeaders);
}

async function adminUserRole(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const nextRole = String(body.role || '').trim().toLowerCase();
  const action = ({ customer: 'demote', provider: 'set_provider', admin: 'promote' } as Record<string, string>)[nextRole];
  if (!action) return jsonResponse(400, { ok: false, error: 'INVALID_ROLE' }, ctx.rateHeaders);
  return applyUserAccess(ctx, params.id, action, String(body.reason || '').trim());
}

async function adminUserStatus(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const nextStatus = String(body.status || body.accountStatus || '').trim();
  const action = ({ active: 'activate', suspended: 'suspend', blocked: 'block', pending_verification: 'require_verification' } as Record<string, string>)[nextStatus];
  if (!action) return jsonResponse(400, { ok: false, error: 'INVALID_ACCOUNT_STATUS' }, ctx.rateHeaders);
  return applyUserAccess(ctx, params.id, action, String(body.reason || '').trim());
}

async function adminUserVerify(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  return applyUserAccess(ctx, params.id, body.verified === true ? 'verify' : 'unverify', String(body.reason || '').trim());
}

async function venueAction(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '');
  const reason = String(body.reason || '');
  if (!['accept', 'reject', 'cancel', 'complete', 'admin_override'].includes(action)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_BOOKING_ACTION' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    if (action === 'admin_override' && (profile.role !== 'admin' || reason.trim().length < 5)) throw new HttpError(403, 'AUDITED_ADMIN_REASON_REQUIRED');
    const { rows } = await client.query<any>('select public.venue_booking_action($1::uuid,$2,$3) as booking', [params.id, action, reason]);
    return normalizeJson<any>(rows[0]?.booking) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function venueReschedule(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const startsAt = String(body.startsAt || ''); const endsAt = String(body.endsAt || ''); const slotType = String(body.slotType || '');
  if (!UUID.test(params.id) || !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt)) || Date.parse(endsAt) <= Date.parse(startsAt)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_RESCHEDULE' }, ctx.rateHeaders);
  }
  const booking = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      'select public.venue_owner_reschedule_booking($1::uuid,$2::timestamptz,$3::timestamptz,$4) as booking', [params.id, startsAt, endsAt, slotType],
    );
    return normalizeJson<any>(rows[0]?.booking) || {};
  });
  return jsonResponse(200, { ok: true, booking, source: 'postgres' }, ctx.rateHeaders);
}

async function venueDispute(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim();
  if (!UUID.test(params.id) || reason.length < 10 || reason.length > 2000) return jsonResponse(400, { ok: false, error: 'INVALID_DISPUTE_REASON' }, ctx.rateHeaders);
  const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>('select public.venue_open_dispute($1::uuid,$2) as dispute', [params.id, reason]);
    return normalizeJson<any>(rows[0]?.dispute) || {};
  });
  return jsonResponse(201, { ok: true, dispute, source: 'postgres' }, ctx.rateHeaders);
}

async function venueResolveDispute(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const resolution = String(body.resolution || '').trim();
  if (!UUID.test(params.id) || resolution.length < 10 || resolution.length > 2000) return jsonResponse(400, { ok: false, error: 'INVALID_DISPUTE_RESOLUTION' }, ctx.rateHeaders);
  const dispute = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>('select public.venue_resolve_dispute($1::uuid,$2) as dispute', [params.id, resolution]);
    return normalizeJson<any>(rows[0]?.dispute) || {};
  });
  return jsonResponse(200, { ok: true, dispute, source: 'postgres' }, ctx.rateHeaders);
}

async function classEnrollmentCancel(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_ENROLLMENT_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const reason = String(body.reason || '').trim().slice(0, 500);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer', 'provider', 'admin']);
    const { rows } = await client.query<any>('select public.class_cancel_enrollment($1, $2) as result', [params.id, reason]);
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}


function stayUpiSandboxEnabled(env: GatewayEnv): boolean {
  return sandboxEnabled(env) || (
    env.BOS_UPI_SANDBOX === '1'
    && String(env.BOS_EDGE_RUNTIME_ENV || 'production') !== 'production'
    && String(env.BOS_PAYMENT_SANDBOX_SECRET || '').length >= 16
  );
}

function stayUpiQrEnabled(env: GatewayEnv): boolean {
  const merchantVpaValue = merchantVpa(env);
  if (stayUpiSandboxEnabled(env)) return merchantVpaValue.includes('@');
  return pgRazorpayReady(env) && env.BOS_UPI_QR_ENABLED === '1';
}

async function createStayUpiQr(
  ctx: RouteContext,
  amountPaise: number,
  description: string,
  merchantVpaValue: string,
  merchantName: string,
  intentHint: string,
): Promise<{ qrId: string; upiUri: string | null; imageUrl: string | null; sandbox: boolean }> {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) throw new HttpError(400, 'INVALID_ORDER_AMOUNT');
  if (stayUpiSandboxEnabled(ctx.env)) {
    const qrId = `qr_sandbox_${crypto.randomUUID().replace(/-/g, '').slice(0, 18)}`;
    const upiUri = merchantVpaValue.includes('@')
      ? `upi://pay?pa=${encodeURIComponent(merchantVpaValue)}&pn=${encodeURIComponent(merchantName || 'BookOurSpace')}&am=${(amountPaise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(description.slice(0, 50))}&tr=${encodeURIComponent(intentHint)}`
      : null;
    return { qrId, upiUri, imageUrl: null, sandbox: true };
  }
  if (!razorpayConfigured(ctx.env)) throw new HttpError(503, 'RAZORPAY_NOT_CONFIGURED');
  const authorization = btoa(`${String(ctx.env.RAZORPAY_KEY_ID || '').trim()}:${String(ctx.env.RAZORPAY_KEY_SECRET || '').trim()}`);
  const closeBy = Math.floor(nowMs(ctx.deps) / 1000) + 30 * 60;
  let response: Response;
  try {
    response = await ctx.deps.fetch('https://api.razorpay.com/v1/payments/qr_codes', {
      method: 'POST',
      headers: { Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'upi_qr', name: (merchantName || 'BookOurSpace').slice(0, 40), usage: 'single_use',
        fixed_amount: true, payment_amount: amountPaise, description: description.slice(0, 80), close_by: closeBy,
        notes: { module: 'stays', hint: intentHint.slice(0, 40) },
      }),
    });
  } catch {
    throw new HttpError(502, 'RAZORPAY_UNREACHABLE');
  }
  if (!response.ok) throw new HttpError(502, 'RAZORPAY_UPI_QR_FAILED');
  const payload = await response.json().catch(() => ({})) as { id?: string; image_url?: string };
  const qrId = String(payload?.id || '').trim();
  if (!qrId) throw new HttpError(502, 'RAZORPAY_UPI_QR_FAILED');
  const imageUrl = String(payload?.image_url || '').trim() || null;
  return { qrId, upiUri: null, imageUrl, sandbox: false };
}

async function stayRefund(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const intentId = params.intentId;
  if (!intentId || intentId.length > 160) return jsonResponse(400, { ok: false, error: 'INVALID_INTENT_ID' }, ctx.rateHeaders);
  // Authority is re-derived from the current profile row before any provider
  // readiness/infrastructure detail is disclosed.
  const prepared = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      `select pi.id, pi.amount_paise, pi.status, pi.provider, pi.provider_payment_id,
              pi.provider_order_id, pi.refund_paise, b.check_in
         from public.payment_intents pi left join public.bookings b on b.id = pi.booking_id
        where pi.id = $1 for update of pi`, [intentId],
    );
    return rows[0] || null;
  });
  if (!prepared) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  const sandbox = sandboxEnabled(ctx.env);
  if (!sandbox && !pgRazorpayReady(ctx.env)) return jsonResponse(503, { ok: false, error: 'REFUND_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  if (prepared.status === 'refunded' || Number(prepared.refund_paise || 0) > 0) {
    return jsonResponse(409, { ok: false, error: 'REFUND_ALREADY_PROCESSED' }, ctx.rateHeaders);
  }
  if (prepared.status !== 'verified') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_VERIFIED' }, ctx.rateHeaders);
  const checkInIso = String(prepared.check_in || '').slice(0, 10);
  const checkInMs = /^\d{4}-\d{2}-\d{2}$/.test(checkInIso) ? Date.parse(`${checkInIso}T12:00:00+05:30`) : NaN;
  const hours = Number.isFinite(checkInMs) ? (checkInMs - nowMs(ctx.deps)) / 3_600_000 : 0;
  const amount = Number(prepared.amount_paise);
  const refundPaise = hours >= 48 ? amount : hours >= 24 ? Math.round(amount / 2) : 0;
  if (refundPaise <= 0) return jsonResponse(409, { ok: false, error: 'NO_REFUND_DUE' }, ctx.rateHeaders);
  const razorpayIntent = String(prepared.provider || '') === 'razorpay';
  if (razorpayIntent && !sandbox && !prepared.provider_payment_id) return jsonResponse(409, { ok: false, error: 'PAYMENT_REFERENCE_MISSING' }, ctx.rateHeaders);
  if (razorpayIntent && !sandbox) {
    const authorization = btoa(`${String(ctx.env.RAZORPAY_KEY_ID || '').trim()}:${String(ctx.env.RAZORPAY_KEY_SECRET || '').trim()}`);
    let response: Response;
    try {
      response = await ctx.deps.fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(String(prepared.provider_payment_id))}/refund`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json',
          'X-Razorpay-Idempotency-Key': `stay-refund:${intentId}`,
        },
        body: JSON.stringify({ amount: refundPaise }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      return jsonResponse(502, { ok: false, error: 'RAZORPAY_UNREACHABLE' }, ctx.rateHeaders);
    }
    if (!response.ok) return jsonResponse(502, { ok: false, error: 'RAZORPAY_REFUND_FAILED' }, ctx.rateHeaders);
    const payload = await response.json().catch(() => ({})) as any;
    const refundId = String(payload?.id || '').trim();
    if (!refundId) return jsonResponse(502, { ok: false, error: 'RAZORPAY_REFUND_FAILED' }, ctx.rateHeaders);
    if (String(payload?.payment_id || '') !== String(prepared.provider_payment_id)) return jsonResponse(409, { ok: false, error: 'REFUND_PAYMENT_MISMATCH' }, ctx.rateHeaders);
    if (Number(payload?.amount) !== refundPaise) return jsonResponse(409, { ok: false, error: 'REFUND_AMOUNT_MISMATCH' }, ctx.rateHeaders);
    if (String(payload?.currency || '').toUpperCase() !== 'INR') return jsonResponse(409, { ok: false, error: 'REFUND_CURRENCY_MISMATCH' }, ctx.rateHeaders);
    const status = String(payload?.status || '').toLowerCase();
    if (status !== 'processed' && status !== 'pending') return jsonResponse(502, { ok: false, error: 'REFUND_NOT_ACCEPTED' }, ctx.rateHeaders);
    if (status === 'pending') {
      return jsonResponse(202, {
        ok: true, status: 'pending_provider_refund', provider: 'razorpay', providerRefundId: refundId,
        amountPaise: refundPaise, currency: 'INR',
        message: 'Refund accepted by the provider and pending. Nothing was marked refunded; the signed webhook will settle it.',
      }, ctx.rateHeaders);
    }
    const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
      const { rows } = await client.query<any>(
        `select public.settle_stay_provider_event($1,$2,$3,$4,$5,$6,$7,$8) as payload`,
        [`razorpay:stay:refund.processed:${refundId}`, 'refund.succeeded', 'razorpay', intentId, null, String(prepared.provider_payment_id), refundPaise, refundId],
      );
      return normalizeJson<any>(rows[0]?.payload) || {};
    });
    return jsonResponse(200, { ok: true, ...result, provider: 'razorpay', providerRefundId: refundId }, ctx.rateHeaders);
  }
  const eventId = `sandbox-refund-${crypto.randomUUID()}`;
  const providerRefundId = `rfnd_${crypto.randomUUID().replace(/-/g, '')}`;
  const signature = await hmacHex(String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || ''), `${eventId}|${intentId}|refund.succeeded|${refundPaise}|${providerRefundId}`);
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.refund_stay_payment($1,$2,$3,$4,$5) as payload`, [eventId, intentId, refundPaise, providerRefundId, signature],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ...result, provider: razorpayIntent ? 'razorpay_sandbox' : 'upi_sandbox', note: 'Sandbox refund recorded with a signed provider event. No live money moved.' }, ctx.rateHeaders);
}

async function serviceRefund(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
  if (!sandboxEnabled(ctx.env)) return jsonResponse(503, { ok: false, error: 'REFUND_PROVIDER_NOT_CONFIGURED' }, ctx.rateHeaders);
  const prepared = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await requireAdminProfile(client);
    const { rows } = await client.query<any>(
      `select i.id, i.amount, i.status, b.status as booking_status
         from public.service_payment_intents i join public.service_bookings b on b.id = i.booking_id
        where i.booking_id = $1 order by i.created_at desc limit 1`, [params.id],
    );
    return rows[0] || null;
  });
  if (!prepared) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  if (prepared.status !== 'verified') return jsonResponse(409, { ok: false, error: 'PAYMENT_NOT_VERIFIED' }, ctx.rateHeaders);
  if (prepared.booking_status === 'completed') return jsonResponse(409, { ok: false, error: 'COMPLETED_JOB_REFUND_REQUIRES_PROVIDER' }, ctx.rateHeaders);
  const refundPaise = Math.round(Number(prepared.amount) * 100);
  if (!Number.isInteger(refundPaise) || refundPaise <= 0) return jsonResponse(400, { ok: false, error: 'INVALID_REFUND_AMOUNT' }, ctx.rateHeaders);
  const eventId = `sandbox-svc-refund-${crypto.randomUUID()}`;
  const providerRefundId = `rfnd_${crypto.randomUUID().replace(/-/g, '')}`;
  const signature = await hmacHex(String(ctx.env.BOS_PAYMENT_SANDBOX_SECRET || ''), `${eventId}|${prepared.id}|refund.succeeded|${refundPaise}|${providerRefundId}`);
  const result = await ctx.deps.withTransaction({ role: 'service_role' }, async (client) => {
    const { rows } = await client.query<any>(
      `select public.refund_service_payment($1,$2,$3,$4,$5) as payload`, [eventId, prepared.id, refundPaise, providerRefundId, signature],
    );
    return normalizeJson<any>(rows[0]?.payload) || {};
  });
  return jsonResponse(200, { ...result, provider: 'upi_sandbox', note: 'Sandbox refund recorded with a signed provider event. No live money moved.' }, ctx.rateHeaders);
}


async function serviceBookingActions(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const action = String(body.action || '').trim().toLowerCase();
  if (!['accept', 'reject', 'start', 'complete', 'reschedule', 'cancel'].includes(action)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_SERVICE_ACTION' }, ctx.rateHeaders);
  }
  const reason = String(body.reason || '').trim();
  if (reason.length > 500) return jsonResponse(400, { ok: false, error: 'REASON_TOO_LONG' }, ctx.rateHeaders);
  let scheduledDate: string | null = null; let timeSlot: string | null = null;
  if (action === 'reschedule') {
    scheduledDate = String(body.scheduledDate || '').trim();
    timeSlot = String(body.timeSlot || '').trim();
    if (!DATE.test(scheduledDate)) return jsonResponse(400, { ok: false, error: 'INVALID_SERVICE_DATE' }, ctx.rateHeaders);
    if (!timeSlot || timeSlot.length > 60) return jsonResponse(400, { ok: false, error: 'INVALID_TIME_SLOT' }, ctx.rateHeaders);
  } else if (['reject', 'cancel'].includes(action) && reason.length < 3) {
    return jsonResponse(400, { ok: false, error: 'CANCELLATION_REASON_REQUIRED' }, ctx.rateHeaders);
  }
  // Only action/reason/reschedule fields cross the boundary. Actor identity,
  // role, current status, payment state and amounts are derived inside the RPC.
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select public.service_booking_transition_for_actor($1::uuid,$2,$3,$4::date,$5) as result`,
      [params.id, action, reason || null, scheduledDate, timeSlot],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

function isoOrNull(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  return typeof value === 'string' && value ? value : null;
}

function serviceTenant(ctx: RouteContext): string {
  return String(ctx.env.BOS_SERVICE_TENANT_ID || 'default').trim() || 'default';
}

function mapServiceBooking(
  row: any,
  fieldValues: Record<string, unknown> = {},
  documents: any[] = [],
  delivery: any = null,
): Record<string, unknown> {
  return {
    id: String(row.id),
    bookingRef: String(row.booking_ref),
    listingId: String(row.listing_id),
    listingTitle: String(row.listing_title || ''),
    customerId: String(row.customer_id),
    providerId: String(row.provider_id),
    categoryId: String(row.category_id || ''),
    subcategory: String(row.subcategory || ''),
    scheduledDate: row.scheduled_date instanceof Date
      ? row.scheduled_date.toISOString().slice(0, 10)
      : String(row.scheduled_date || '').slice(0, 10),
    timeSlot: String(row.time_slot || ''),
    serviceAddress: String(row.service_address || ''),
    addressNotes: row.address_notes ?? null,
    customerPhone: String(row.customer_phone || ''),
    notes: row.notes ?? null,
    status: row.status,
    paymentMode: String(row.payment_mode),
    paymentStatus: row.payment_status,
    amount: Number(row.amount || 0),
    currency: String(row.currency || 'INR'),
    amountBasis: String(row.amount_basis || 'listing_price'),
    categoryConfigId: row.category_config_id ? String(row.category_config_id) : null,
    categoryConfigVersion: row.category_config_version === null || row.category_config_version === undefined
      ? null : Number(row.category_config_version),
    quantity: Number(row.quantity || 1),
    recurrenceFrequency: row.recurrence_frequency || 'none',
    recurrenceOccurrences: row.recurrence_occurrences === null || row.recurrence_occurrences === undefined
      ? null : Number(row.recurrence_occurrences),
    paymentEnabled: row.payment_enabled !== false,
    assignmentMode: row.assignment_mode || 'customer_selects',
    deliveryMode: row.delivery_mode || 'on_site',
    fieldValues,
    documents,
    trackingEnabled: delivery ? delivery.tracking_enabled !== false : true,
    liveMapEnabled: delivery ? delivery.live_map_enabled !== false : true,
    otpEnabled: delivery ? delivery.otp_enabled !== false : true,
    deliveryConfirmationEnabled: delivery ? delivery.delivery_confirmation_enabled === true : false,
    deliveryConfirmedAt: delivery ? isoOrNull(delivery.delivery_confirmed_at) : null,
    prescriptionStatus: delivery?.prescription_status || 'not_required',
    cancellationReason: row.cancellation_reason ?? null,
    acceptedAt: isoOrNull(row.accepted_at),
    startedAt: isoOrNull(row.started_at),
    completedAt: isoOrNull(row.completed_at),
    cancelledAt: isoOrNull(row.cancelled_at),
    createdAt: isoOrNull(row.created_at) || '',
    updatedAt: isoOrNull(row.updated_at) || '',
  };
}

async function hydrateServiceBookings(client: SqlClient, rows: any[]): Promise<Record<string, unknown>[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => String(row.id));
  const [fieldResult, documentResult, deliveryResult] = await Promise.all([
    client.query<any>('select booking_id, data from public.service_booking_field_values where booking_id = any($1::uuid[])', [ids]),
    client.query<any>(
      `select id, booking_id, document_key, document_reference, file_name, mime_type,
              status, review_note, reviewed_at, created_at
         from public.service_booking_documents where booking_id = any($1::uuid[])
        order by created_at, id`, [ids],
    ),
    client.query<any>(
      `select booking_id, tracking_enabled, live_map_enabled, otp_enabled,
              delivery_confirmation_enabled, delivery_confirmed_at, prescription_status
         from public.service_delivery_profiles where booking_id = any($1::uuid[])`, [ids],
    ),
  ]);
  const fieldMap = new Map<string, Record<string, unknown>>();
  for (const row of fieldResult.rows) fieldMap.set(String(row.booking_id), row.data || {});
  const documentMap = new Map<string, any[]>();
  for (const row of documentResult.rows) {
    const list = documentMap.get(String(row.booking_id)) || [];
    list.push({
      id: String(row.id), documentKey: String(row.document_key),
      reference: String(row.document_reference), fileName: row.file_name ?? null,
      mimeType: row.mime_type ?? null, status: row.status, reviewNote: row.review_note ?? null,
      reviewedAt: isoOrNull(row.reviewed_at), createdAt: isoOrNull(row.created_at) || '',
    });
    documentMap.set(String(row.booking_id), list);
  }
  const deliveryMap = new Map<string, any>();
  for (const row of deliveryResult.rows) deliveryMap.set(String(row.booking_id), row);
  return rows.map((row) => mapServiceBooking(
    row,
    fieldMap.get(String(row.id)) || {},
    documentMap.get(String(row.id)) || [],
    deliveryMap.get(String(row.id)) || null,
  ));
}

async function hydrateServiceBookingById(client: SqlClient, bookingId: string): Promise<Record<string, unknown> | null> {
  const { rows } = await client.query<any>(
    `select b.*, l.title as listing_title
       from public.service_bookings b join public.listings l on l.id = b.listing_id
      where b.id = $1 limit 1`, [bookingId],
  );
  if (!rows[0]) return null;
  const [booking] = await hydrateServiceBookings(client, rows);
  return booking || null;
}

function mapServiceClaim(row: any): Record<string, unknown> {
  return {
    id: String(row.id), bookingId: String(row.booking_id), bookingRef: String(row.booking_ref || ''),
    claimedBy: String(row.claimed_by), method: row.method, reference: row.reference ?? null,
    evidenceNote: String(row.evidence_note || ''), amount: Number(row.amount || 0), status: row.status,
    reviewedBy: row.reviewed_by ?? null, reviewedAt: isoOrNull(row.reviewed_at),
    reviewNote: row.review_note ?? null, createdAt: isoOrNull(row.created_at) || '',
  };
}

function mapServiceCredential(row: any): Record<string, unknown> {
  return {
    id: String(row.id), providerId: String(row.provider_id),
    providerName: row.provider_name ? String(row.provider_name) : null,
    categoryId: row.category_id ? String(row.category_id) : null,
    credentialType: row.credential_type, licenseNumber: String(row.license_number || ''),
    issuingAuthority: row.issuing_authority ?? null,
    expiresOn: row.expires_on ? (row.expires_on instanceof Date ? row.expires_on.toISOString().slice(0, 10) : String(row.expires_on).slice(0, 10)) : null,
    documentReference: row.document_reference ?? null, status: row.status,
    reviewNote: row.review_note ?? null, reviewedAt: isoOrNull(row.reviewed_at),
    createdAt: isoOrNull(row.created_at) || '',
  };
}

function serviceGoogleDenied(ctx: RouteContext): Response | null {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') {
    return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  }
  return null;
}

async function serviceBookingsList(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const bookings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    const profile = await loadProfile(client);
    const role = String(profile.role);
    const scope = role === 'admin' ? 'true' : role === 'provider' ? 'b.provider_id = auth.uid()' : 'b.customer_id = auth.uid()';
    const { rows } = await client.query<any>(
      `select b.*, l.title as listing_title
         from public.service_bookings b join public.listings l on l.id = b.listing_id
        where ${scope}
        order by case b.status when 'requested' then 0 when 'accepted' then 1 when 'in_progress' then 2 else 3 end,
                 b.scheduled_date desc, b.created_at desc limit 500`,
    );
    return hydrateServiceBookings(client, rows);
  });
  return jsonResponse(200, { ok: true, bookings, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceBookingTracking(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
  const snapshot = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await loadProfile(client);
    const bookingResult = await client.query<any>(
      `select b.id, b.booking_ref, b.status, b.customer_id, b.provider_id,
              b.helper_assigned_at, b.tracking_started_at, b.tracking_stopped_at,
              l.title as listing_title, category_version.config->>'name' as category_name
         from public.service_bookings b
         join public.listings l on l.id = b.listing_id
         left join public.service_category_configs category on category.id = b.category_config_id
         left join public.service_category_config_versions category_version on category_version.id = category.current_version_id
        where b.id = $1 limit 1`, [params.id],
    );
    const booking = bookingResult.rows[0];
    if (!booking) throw new HttpError(404, 'BOOKING_NOT_FOUND');
    const profileResult = await client.query<any>(
      `select service_kind, category_id, tracking_enabled, live_map_enabled, otp_enabled,
              delivery_confirmation_enabled, delivery_confirmed_at, prescription_status, recurrence_rule
         from public.service_delivery_profiles where booking_id = $1 limit 1`, [params.id],
    );
    const locationResult = await client.query<any>(
      `select latitude, longitude, accuracy_meters, captured_at
         from public.service_tracking_locations where booking_id = $1
        order by captured_at desc limit 1`, [params.id],
    );
    const eventResult = await client.query<any>(
      `select id, event_type, note, created_at from public.service_tracking_events
        where booking_id = $1 order by created_at desc limit 20`, [params.id],
    );
    const profile = profileResult.rows[0] || {};
    const location = locationResult.rows[0] || null;
    return {
      bookingId: String(booking.id), bookingRef: String(booking.booking_ref || ''),
      title: String(booking.listing_title || 'Delivery booking'), status: String(booking.status),
      customerId: String(booking.customer_id), providerId: String(booking.provider_id),
      helperAssignedAt: isoOrNull(booking.helper_assigned_at),
      trackingStartedAt: isoOrNull(booking.tracking_started_at),
      trackingStoppedAt: isoOrNull(booking.tracking_stopped_at),
      serviceKind: String(profile.service_kind || 'human_help'),
      categoryId: profile.category_id ? String(profile.category_id) : null,
      categoryName: booking.category_name ? String(booking.category_name) : null,
      trackingEnabled: profile.tracking_enabled !== false,
      liveMapEnabled: profile.live_map_enabled !== false,
      otpEnabled: profile.otp_enabled !== false,
      deliveryConfirmationEnabled: profile.delivery_confirmation_enabled === true,
      deliveryConfirmedAt: isoOrNull(profile.delivery_confirmed_at),
      prescriptionStatus: String(profile.prescription_status || 'not_required'),
      recurrenceRule: String(profile.recurrence_rule || 'none'),
      latestLocation: location ? {
        latitude: Number(location.latitude), longitude: Number(location.longitude),
        accuracyMeters: location.accuracy_meters === null ? null : Number(location.accuracy_meters),
        capturedAt: isoOrNull(location.captured_at),
      } : null,
      events: eventResult.rows.map((row) => ({
        id: Number(row.id), eventType: String(row.event_type || ''),
        note: row.note ?? null, createdAt: isoOrNull(row.created_at),
      })),
    };
  });
  return jsonResponse(200, { ok: true, snapshot, source: 'postgres' }, ctx.rateHeaders);
}

async function serviceTrackingLocation(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const latitude = Number(body.latitude); const longitude = Number(body.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
      || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return jsonResponse(400, { ok: false, error: 'INVALID_LOCATION_COORDINATES' }, ctx.rateHeaders);
  }
  const accuracy = body.accuracyMeters === null || body.accuracyMeters === undefined ? null : Number(body.accuracyMeters);
  if (accuracy !== null && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 5000)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_LOCATION_ACCURACY' }, ctx.rateHeaders);
  }
  const capturedAt = new Date(String(body.capturedAt || ''));
  if (Number.isNaN(capturedAt.getTime())) return jsonResponse(400, { ok: false, error: 'INVALID_LOCATION_TIME' }, ctx.rateHeaders);
  try {
    const point = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
      await loadProfile(client, ['provider']);
      const result = await client.query<any>(
        `insert into public.service_tracking_locations
           (booking_id, actor_id, actor_role, latitude, longitude, accuracy_meters, captured_at, source)
         values ($1, auth.uid(), 'helper', $2, $3, $4, $5, 'device_gps')
         returning id, latitude, longitude, accuracy_meters, captured_at`,
        [params.id, latitude, longitude, accuracy, capturedAt.toISOString()],
      );
      const row = result.rows[0];
      return {
        id: Number(row.id), latitude: Number(row.latitude), longitude: Number(row.longitude),
        accuracyMeters: row.accuracy_meters === null ? null : Number(row.accuracy_meters),
        capturedAt: isoOrNull(row.captured_at),
      };
    });
    return jsonResponse(201, { ok: true, point, source: 'postgres' }, ctx.rateHeaders);
  } catch (error) {
    const raw = String((error as { message?: string })?.message || '');
    if (raw.includes('TRACKING_UPDATE_TOO_FREQUENT')) return jsonResponse(429, { ok: false, error: 'TRACKING_UPDATE_TOO_FREQUENT' }, ctx.rateHeaders);
    if (raw.includes('row-level security') || raw.includes('42501')) return jsonResponse(409, { ok: false, error: 'TRACKING_NOT_ACTIVE' }, ctx.rateHeaders);
    throw error;
  }
}

async function serviceEarnings(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const earnings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await loadProfile(client, ['provider']);
    const { rows } = await client.query<any>(
      `select count(*)::int as completed_jobs,
              coalesce(sum(amount), 0) as gross_amount,
              coalesce(sum(amount) filter (where payment_status = 'settled'), 0) as settled_amount,
              coalesce(sum(amount) filter (where payment_status in ('due', 'declared')), 0) as outstanding_amount
         from public.service_bookings where provider_id = auth.uid() and status = 'completed'`,
    );
    const row = rows[0] || {};
    return {
      completedJobs: Number(row.completed_jobs || 0), grossAmount: Number(row.gross_amount || 0),
      settledAmount: Number(row.settled_amount || 0), outstandingAmount: Number(row.outstanding_amount || 0),
    };
  });
  return jsonResponse(200, { ok: true, earnings, source: 'postgres' }, ctx.rateHeaders);
}

async function servicePaymentClaimCreate(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const method = String(body.method || '').trim();
  if (!['cash', 'upi', 'razorpay'].includes(method)) return jsonResponse(400, { ok: false, error: 'INVALID_PAYMENT_METHOD' }, ctx.rateHeaders);
  const evidenceNote = String(body.evidenceNote || '').trim();
  if (evidenceNote.length < 5 || evidenceNote.length > 1000) return jsonResponse(400, { ok: false, error: 'PAYMENT_EVIDENCE_REQUIRED' }, ctx.rateHeaders);
  const reference = String(body.reference || '').trim();
  if (method !== 'cash' && reference.length < 3) return jsonResponse(400, { ok: false, error: 'PAYMENT_REFERENCE_REQUIRED' }, ctx.rateHeaders);
  try {
    const claim = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
      const profile = await loadProfile(client, ['provider']);
      const { rows } = await client.query<any>('select * from public.service_bookings where id = $1 for update', [params.id]);
      const booking = rows[0];
      if (!booking) throw new HttpError(404, 'BOOKING_NOT_FOUND');
      if (booking.provider_id !== ctx.auth!.id) throw new HttpError(403, 'BOOKING_FORBIDDEN');
      if (booking.status !== 'completed') throw new HttpError(409, 'BOOKING_NOT_COMPLETED');
      if (booking.payment_enabled === false) throw new HttpError(409, 'PAYMENT_DISABLED_FOR_SERVICE');
      if (!['due', 'failed'].includes(String(booking.payment_status))) throw new HttpError(409, 'PAYMENT_ALREADY_RECORDED');
      try {
        const inserted = await client.query<any>(
          `insert into public.service_payment_claims
             (booking_id, claimed_by, method, reference, evidence_note, amount, status)
           values ($1, auth.uid(), $2, NULLIF($3, ''), $4, $5, 'pending') returning *`,
          [params.id, method, reference, evidenceNote, Number(booking.amount || 0)],
        );
        await client.query(`update public.service_bookings set payment_status = 'declared' where id = $1`, [params.id]);
        await client.query(
          `insert into public.service_booking_events
             (booking_id, actor_id, actor_role, from_status, to_status, note)
           values ($1, auth.uid(), $2, $3, $4, $5)`,
          [params.id, String(profile.role), String(booking.status), String(booking.status), `Payment claim recorded (${method})`],
        );
        return mapServiceClaim({ ...inserted.rows[0], booking_ref: booking.booking_ref });
      } catch (error) {
        if ((error as { code?: string }).code === '23505') throw new HttpError(409, 'PAYMENT_CLAIM_ALREADY_PENDING');
        throw error;
      }
    });
    return jsonResponse(201, { ok: true, claim, source: 'postgres' }, ctx.rateHeaders);
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, ctx.rateHeaders);
    throw error;
  }
}

async function servicePaymentClaimsList(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const claims = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    const profile = await loadProfile(client);
    if (!['provider', 'admin'].includes(String(profile.role))) throw new HttpError(403, 'FORBIDDEN_ROLE');
    const scope = String(profile.role) === 'admin' ? 'true' : 'c.claimed_by = auth.uid()';
    const { rows } = await client.query<any>(
      `select c.*, b.booking_ref from public.service_payment_claims c
         join public.service_bookings b on b.id = c.booking_id
        where ${scope}
        order by case c.status when 'pending' then 0 else 1 end, c.created_at desc limit 500`,
    );
    return rows.map(mapServiceClaim);
  });
  return jsonResponse(200, { ok: true, claims, source: 'postgres' }, ctx.rateHeaders);
}

async function servicePaymentClaimDecision(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'PAYMENT_CLAIM_NOT_FOUND' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const decision = String(body.decision || '');
  if (!['approved', 'rejected'].includes(decision)) return jsonResponse(400, { ok: false, error: 'INVALID_CLAIM_DECISION' }, ctx.rateHeaders);
  const note = String(body.reviewNote || '').trim();
  if (note.length < 5) return jsonResponse(400, { ok: false, error: 'AUDIT_REASON_REQUIRED' }, ctx.rateHeaders);
  try {
    const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
      const profile = await loadProfile(client, ['admin']);
      const claimResult = await client.query<any>('select * from public.service_payment_claims where id = $1 for update', [params.id]);
      const claim = claimResult.rows[0];
      if (!claim) throw new HttpError(404, 'PAYMENT_CLAIM_NOT_FOUND');
      if (claim.status !== 'pending') throw new HttpError(409, 'PAYMENT_CLAIM_ALREADY_REVIEWED');
      const bookingResult = await client.query<any>('select * from public.service_bookings where id = $1 for update', [claim.booking_id]);
      const booking = bookingResult.rows[0];
      if (!booking) throw new HttpError(404, 'BOOKING_NOT_FOUND');
      await client.query(
        `update public.service_payment_claims
            set status = $2, reviewed_by = auth.uid(), reviewed_at = now(), review_note = $3
          where id = $1`, [params.id, decision, note.slice(0, 1000)],
      );
      await client.query(
        `update public.service_bookings set payment_status = $2 where id = $1`,
        [claim.booking_id, decision === 'approved' ? 'settled' : 'due'],
      );
      await client.query(
        `insert into public.service_booking_events
           (booking_id, actor_id, actor_role, from_status, to_status, note)
         values ($1, auth.uid(), $2, $3, $4, $5)`,
        [claim.booking_id, String(profile.role), String(booking.status), String(booking.status),
          decision === 'approved' ? `Payment settlement approved: ${note}` : `Payment claim rejected: ${note}`],
      );
      const rowResult = await client.query<any>(
        `select c.*, b.booking_ref from public.service_payment_claims c
           join public.service_bookings b on b.id = c.booking_id where c.id = $1`, [params.id],
      );
      const hydratedBooking = await hydrateServiceBookingById(client, String(claim.booking_id));
      return { claim: mapServiceClaim(rowResult.rows[0]), booking: hydratedBooking };
    });
    return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, ctx.rateHeaders);
    throw error;
  }
}

async function serviceBookingReviewCreate(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BOOKING_NOT_FOUND' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return jsonResponse(400, { ok: false, error: 'INVALID_RATING' }, ctx.rateHeaders);
  const comment = String(body.comment || '').trim().slice(0, 2000);
  try {
    const review = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
      await loadProfile(client, ['customer']);
      const { rows } = await client.query<any>('select * from public.service_bookings where id = $1 for update', [params.id]);
      const booking = rows[0];
      if (!booking) throw new HttpError(404, 'BOOKING_NOT_FOUND');
      if (booking.customer_id !== ctx.auth!.id) throw new HttpError(403, 'BOOKING_FORBIDDEN');
      if (booking.status !== 'completed') throw new HttpError(409, 'REVIEW_REQUIRES_COMPLETED_BOOKING');
      try {
        const inserted = await client.query<any>(
          `insert into public.service_reviews
             (booking_id, listing_id, customer_id, provider_id, rating, comment)
           values ($1, $2, auth.uid(), $3, $4, NULLIF($5, '')) returning *`,
          [params.id, booking.listing_id, booking.provider_id, rating, comment],
        );
        const row = inserted.rows[0];
        return {
          id: String(row.id), bookingId: String(row.booking_id), listingId: String(row.listing_id),
          rating: Number(row.rating), comment: row.comment ?? null, createdAt: isoOrNull(row.created_at) || '',
        };
      } catch (error) {
        if ((error as { code?: string }).code === '23505') throw new HttpError(409, 'REVIEW_ALREADY_SUBMITTED');
        throw error;
      }
    });
    return jsonResponse(201, { ok: true, review, source: 'postgres' }, ctx.rateHeaders);
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, ctx.rateHeaders);
    throw error;
  }
}

async function servicePaymentIntentGet(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const intent = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select id, booking_id, amount, status, provider_payment_id, verified_at,
              refund_amount, expires_at
         from public.service_payment_intents where id = $1`, [params.id],
    );
    return rows[0] || null;
  });
  if (!intent) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, {
    ok: true, intentId: intent.id, bookingId: intent.booking_id, amount: Number(intent.amount),
    status: intent.status, providerPaymentId: intent.provider_payment_id,
    verifiedAt: intent.verified_at, refundAmount: intent.refund_amount === null ? null : Number(intent.refund_amount),
    expiresAt: intent.expires_at, paid: intent.status === 'verified' || intent.status === 'refunded',
  }, ctx.rateHeaders);
}

async function paymentIntentGet(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'AUTH_REQUIRED' }, ctx.rateHeaders);
  const intentId = String(params.intentId || '').trim();
  if (!intentId || intentId.length > 200) {
    return jsonResponse(400, { ok: false, error: 'INVALID_PAYMENT_INTENT_ID' }, ctx.rateHeaders);
  }
  const intent = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client);
    const { rows } = await client.query<any>(
      `select id, booking_id, status, payment_mode, amount_paise, currency,
              provider, provider_payment_id, verified_at, refund_paise, expires_at
         from public.payment_intents
        where id = $1 and (user_id = auth.uid() or public.is_admin())`,
      [intentId],
    );
    return rows[0] || null;
  });
  if (!intent) return jsonResponse(404, { ok: false, error: 'PAYMENT_INTENT_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, {
    ok: true,
    intentId: String(intent.id),
    bookingId: String(intent.booking_id),
    status: String(intent.status),
    paymentMode: String(intent.payment_mode),
    amountPaise: Number(intent.amount_paise),
    currency: String(intent.currency),
    provider: String(intent.provider),
    providerPaymentId: intent.provider_payment_id ?? null,
    verifiedAt: intent.verified_at ?? null,
    refundPaise: intent.refund_paise === null ? null : Number(intent.refund_paise),
    expiresAt: intent.expires_at ?? null,
    paid: ['verified', 'refunded'].includes(String(intent.status)),
  }, ctx.rateHeaders);
}

async function serviceProviderScheduleUpsert(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const days = Array.isArray(body.workingDays) ? body.workingDays.map((value: unknown) => Number(value)) : [1, 2, 3, 4, 5, 6];
  if (!days.length || days.some((day: number) => !Number.isInteger(day) || day < 0 || day > 6)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_WORKING_DAYS' }, ctx.rateHeaders);
  }
  const dayStart = String(body.dayStart || '09:00'); const dayEnd = String(body.dayEnd || '19:00');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(dayStart) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(dayEnd) || dayEnd <= dayStart) {
    return jsonResponse(400, { ok: false, error: 'INVALID_OPENING_WINDOW' }, ctx.rateHeaders);
  }
  const slotMinutes = Number(body.slotMinutes || 60);
  if (!Number.isInteger(slotMinutes) || slotMinutes < 30 || slotMinutes > 480) {
    return jsonResponse(400, { ok: false, error: 'INVALID_SLOT_DURATION' }, ctx.rateHeaders);
  }
  const areas = Array.isArray(body.serviceAreas)
    ? body.serviceAreas.map((area: unknown) => String(area).trim()).filter(Boolean).slice(0, 20) : [];
  const radius = body.travelRadiusKm === null || body.travelRadiusKm === undefined ? null : Number(body.travelRadiusKm);
  if (radius !== null && (!Number.isInteger(radius) || radius < 0 || radius > 100)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_TRAVEL_RADIUS' }, ctx.rateHeaders);
  }
  const schedule = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await loadProfile(client, ['provider']);
    const { rows } = await client.query<any>(
      `insert into public.service_provider_schedules
         (provider_id, working_days, day_start, day_end, slot_minutes, service_areas, travel_radius_km, updated_at)
       values (auth.uid(), $1::smallint[], $2::time, $3::time, $4, $5::text[], $6, now())
       on conflict (provider_id) do update
         set working_days = excluded.working_days, day_start = excluded.day_start,
             day_end = excluded.day_end, slot_minutes = excluded.slot_minutes,
             service_areas = excluded.service_areas, travel_radius_km = excluded.travel_radius_km,
             updated_at = now()
       returning provider_id, working_days, to_char(day_start,'HH24:MI') as day_start,
                 to_char(day_end,'HH24:MI') as day_end, slot_minutes, service_areas, travel_radius_km`,
      [days, dayStart, dayEnd, slotMinutes, areas, radius],
    );
    return rows[0];
  });
  return jsonResponse(200, { ok: true, schedule }, ctx.rateHeaders);
}

async function serviceProviderBlackoutCreate(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const date = String(body.date || '');
  if (!DATE.test(date)) return jsonResponse(400, { ok: false, error: 'INVALID_DATES' }, ctx.rateHeaders);
  await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    await loadProfile(client, ['provider']);
    await client.query(
      `insert into public.service_provider_blackouts (provider_id, blackout_date, reason)
       values (auth.uid(), $1::date, NULLIF($2, ''))
       on conflict (provider_id, blackout_date) do nothing`,
      [date, String(body.reason || '').slice(0, 200)],
    );
  });
  return jsonResponse(201, { ok: true, date }, ctx.rateHeaders);
}

async function serviceProviderCredentialsList(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const credentials = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    const profile = await loadProfile(client, ['provider']);
    const { rows } = await client.query<any>(
      `select credential.*, profile.full_name as provider_name
         from public.service_provider_credentials credential
         left join public.profiles profile on profile.id = credential.provider_id
        where credential.tenant_id = $1 and credential.provider_id = $2
        order by credential.created_at desc`, [serviceTenant(ctx), profile.id],
    );
    return rows.map(mapServiceCredential);
  });
  return jsonResponse(200, { ok: true, credentials }, ctx.rateHeaders);
}

async function serviceProviderCredentialSubmit(ctx: RouteContext): Promise<Response> {
  const denied = serviceGoogleDenied(ctx);
  if (denied) return denied;
  const body = jsonBody<any>(ctx.raw?.text || '');
  const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
  const credentialType = text(body.credentialType);
  if (!['pharmacy_license', 'professional_license', 'other'].includes(credentialType)) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_CREDENTIAL_TYPE' }, ctx.rateHeaders);
  }
  const licenseNumber = text(body.licenseNumber);
  if (licenseNumber.length < 3 || licenseNumber.length > 120) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_LICENSE_NUMBER' }, ctx.rateHeaders);
  }
  const categoryId = text(body.categoryId) || null;
  if (categoryId && !/^[a-z][a-z0-9_]{1,40}$/.test(categoryId)) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_KEY' }, ctx.rateHeaders);
  }
  const documentReference = text(body.documentReference) || null;
  if (documentReference && !/^(storage:\/\/|https:\/\/)[^\s]+$/i.test(documentReference)) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_INVALID_DOCUMENT_REFERENCE' }, ctx.rateHeaders);
  }
  const expiresOn = text(body.expiresOn) || null;
  if (expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(expiresOn)) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_EXPIRY' }, ctx.rateHeaders);
  }
  const credential = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth!.id }, async (client) => {
    const profile = await loadProfile(client, ['provider']);
    if (categoryId) {
      const category = await client.query<any>(
        'select 1 from public.service_category_configs where tenant_id = $1 and id = $2 limit 1',
        [serviceTenant(ctx), categoryId],
      );
      if (!category.rows[0]) throw new HttpError(404, 'SERVICE_CATALOG_NOT_FOUND');
    }
    const { rows } = await client.query<any>(
      `insert into public.service_provider_credentials
         (tenant_id, provider_id, category_id, credential_type, license_number,
          issuing_authority, expires_on, document_reference, status)
       values ($1,$2,$3,$4,$5,NULLIF($6,''),$7::date,$8,'pending')
       on conflict (provider_id, credential_type, coalesce(category_id, '')) do update
         set license_number = excluded.license_number,
             issuing_authority = excluded.issuing_authority,
             expires_on = excluded.expires_on,
             document_reference = excluded.document_reference,
             status = 'pending', reviewed_by = null, reviewed_at = null,
             review_note = null, updated_at = now()
       returning *`,
      [serviceTenant(ctx), profile.id, categoryId, credentialType, licenseNumber,
        text(body.issuingAuthority).slice(0, 160), expiresOn, documentReference],
    );
    return mapServiceCredential({ ...rows[0], provider_name: profile.full_name || null });
  });
  return jsonResponse(201, { ok: true, credential }, ctx.rateHeaders);
}

function mapProviderRegistration(row: any): Record<string, unknown> {
  return {
    id: String(row.id), requestId: String(row.request_id), userId: String(row.user_id),
    providerType: String(row.provider_type), businessName: String(row.business_name || ''),
    contactPhone: String(row.contact_phone || ''), city: String(row.city || ''), area: String(row.area || ''),
    providerKind: row.provider_kind === 'business' ? 'business' : 'individual',
    serviceCategories: Array.isArray(row.service_categories) ? row.service_categories.map(String) : [],
    skills: Array.isArray(row.skills) ? row.skills.map(String) : [],
    experienceYears: row.experience_years == null ? null : Number(row.experience_years),
    serviceArea: row.service_area == null ? null : String(row.service_area),
    pricingNote: row.pricing_note == null ? null : String(row.pricing_note),
    availability: normalizeJson<any>(row.availability) || {}, status: String(row.status),
    reviewNote: row.review_note == null ? null : String(row.review_note),
    reviewedBy: row.reviewed_by == null ? null : String(row.reviewed_by),
    reviewedAt: isoOrNull(row.reviewed_at), createdAt: isoOrNull(row.created_at) || '',
    updatedAt: isoOrNull(row.updated_at) || '',
  };
}

async function providerRegistrationMe(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  if (authProvider(ctx.auth) !== 'google') return jsonResponse(403, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const userMetadata = ctx.auth!.user_metadata || {};
    const provisioned = await client.query<any>(
      `select profile_id as id, email, full_name, role, account_status, avatar_url
         from private.provision_google_profile($1,$2,$3)`,
      [String(userMetadata.full_name || '').trim().slice(0, 120), String(userMetadata.avatar_url || '').trim().slice(0, 2048), String(ctx.auth!.app_metadata?.provider_id || '').trim().slice(0, 255) || null],
    );
    const profile = provisioned.rows[0];
    if (!profile || profile.account_status !== 'active') throw new HttpError(403, 'PROFILE_IDENTITY_CONFLICT_OR_INACTIVE');
    const { rows } = await client.query<any>(
      `select id, request_id, user_id, provider_type, business_name, contact_phone, city, area,
              provider_kind, service_categories, skills, experience_years, service_area,
              pricing_note, availability, status, review_note, reviewed_by, reviewed_at,
              created_at, updated_at
         from public.provider_registration_requests
        where user_id = auth.uid() order by created_at desc limit 1`,
    );
    return { profile: { role: String(profile.role), accountStatus: String(profile.account_status) }, registration: rows[0] ? mapProviderRegistration(rows[0]) : null };
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

async function platformSettingsAccess(ctx: RouteContext): Promise<Response> {
  let canManage = false;
  if (ctx.auth) {
    canManage = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      const { rows } = await client.query<any>(
        `select 1 from public.profiles
          where id = auth.uid() and role = 'admin' and is_super_admin is true and account_status = 'active'
          limit 1`,
      );
      return Boolean(rows[0]);
    });
  }
  return jsonResponse(200, { ok: true, canManage }, { ...ctx.rateHeaders, 'cache-control': 'no-store' });
}

function mapCatalogVersion(row: any): Record<string, unknown> {
  return {
    versionId: String(row.id), versionNumber: Number(row.version_number), status: row.status,
    config: normalizeJson<any>(row.config) || {}, summary: String(row.summary || ''),
    createdAt: isoOrNull(row.created_at) || '', publishedAt: isoOrNull(row.published_at),
    publishedBy: row.published_by ? String(row.published_by) : null,
    sourceVersionId: row.source_version_id ? String(row.source_version_id) : null,
  };
}

function mapCatalogVersionResult(result: any): Record<string, unknown> {
  return {
    versionId: String(result.versionId), versionNumber: Number(result.versionNumber),
    status: result.status, config: normalizeJson<any>(result.config) || {},
    summary: String(result.summary || ''), createdAt: isoOrNull(result.createdAt) || '',
    publishedAt: isoOrNull(result.publishedAt),
    publishedBy: result.publishedBy ? String(result.publishedBy) : null,
    sourceVersionId: result.sourceVersionId ? String(result.sourceVersionId) : null,
  };
}

async function catalogActor(ctx: RouteContext, client: SqlClient): Promise<{ id: string; role: string; displayName: string }> {
  const { rows } = await client.query<any>(
    `select id, role, account_status, full_name, email
       from public.profiles where id = auth.uid() limit 1`,
  );
  const profile = rows[0];
  if (!profile) throw new HttpError(403, 'SERVICE_CATALOG_ADMIN_REQUIRED');
  if (profile.account_status !== 'active') throw new HttpError(403, 'SERVICE_CATALOG_ACCOUNT_INACTIVE');
  await client.setRole('service_role', ctx.auth!.id);
  const { rows: roleRows } = await client.query<any>(
    'select public.service_catalog_actor_role(auth.uid()) as role',
  );
  await client.setRole('authenticated', ctx.auth!.id);
  const role = roleRows[0]?.role ? String(roleRows[0].role) : null;
  if (!role || !['admin', 'super_admin'].includes(role)) throw new HttpError(403, 'SERVICE_CATALOG_ADMIN_REQUIRED');
  return {
    id: String(profile.id), role,
    displayName: String(profile.full_name || profile.email || 'Administrator'),
  };
}

async function catalogAdminDetailForRow(client: SqlClient, row: any): Promise<Record<string, unknown>> {
  const { rows: versions } = await client.query<any>(
    `select * from public.service_category_config_versions
      where category_id = $1 and tenant_id = $2 order by version_number desc limit 50`,
    [String(row.id), String(row.tenant_id)],
  );
  const mapped = versions.map(mapCatalogVersion);
  const published = mapped.find((version: any) => version.status === 'published') || null;
  const draft = mapped.find((version: any) => version.status === 'draft') || null;
  return {
    id: String(row.id), tenantId: String(row.tenant_id), enabled: Boolean(row.enabled),
    currentVersionNumber: published ? Number((published as any).versionNumber) : null,
    published, draft, versions: mapped, updatedAt: isoOrNull(row.updated_at) || '',
  };
}

async function publicServiceCatalog(ctx: RouteContext): Promise<Response> {
  const tenant = serviceTenant(ctx);
  const categories = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select category.id, category.tenant_id, category.enabled, version.version_number, version.config
         from public.service_category_configs category
         join public.service_category_config_versions version on version.id = category.current_version_id
        where category.tenant_id = $1 and category.enabled = true and version.status = 'published'
        order by category.id`, [tenant],
    );
    return rows.map((row) => ({
      id: String(row.id), tenantId: String(row.tenant_id), enabled: Boolean(row.enabled),
      versionNumber: Number(row.version_number), config: normalizeJson<any>(row.config) || {},
    }));
  });
  return jsonResponse(200, { ok: true, categories }, ctx.rateHeaders);
}

async function publicServiceCatalogDetail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(params.id)) {
    return jsonResponse(404, { ok: false, error: 'SERVICE_CATALOG_NOT_FOUND' }, ctx.rateHeaders);
  }
  const tenant = serviceTenant(ctx);
  const category = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select category.id, category.tenant_id, category.enabled, version.version_number, version.config
         from public.service_category_configs category
         join public.service_category_config_versions version on version.id = category.current_version_id
        where category.tenant_id = $1 and category.id = $2
          and category.enabled = true and version.status = 'published' limit 1`,
      [tenant, params.id],
    );
    const row = rows[0];
    return row ? {
      id: String(row.id), tenantId: String(row.tenant_id), enabled: Boolean(row.enabled),
      versionNumber: Number(row.version_number), config: normalizeJson<any>(row.config) || {},
    } : null;
  });
  if (!category) return jsonResponse(404, { ok: false, error: 'SERVICE_CATALOG_NOT_FOUND' }, ctx.rateHeaders);
  return jsonResponse(200, { ok: true, category }, ctx.rateHeaders);
}

async function adminServiceCatalogList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    const { rows } = await client.query<any>(
      'select id, tenant_id, enabled, current_version_id, updated_at from public.service_category_configs where tenant_id = $1 order by id',
      [tenant],
    );
    const categories = [];
    for (const row of rows) categories.push(await catalogAdminDetailForRow(client, row));
    return { actor, categories };
  });
  return jsonResponse(200, { ok: true, actor: result.actor, tenantId: tenant, categories: result.categories }, ctx.rateHeaders);
}

async function adminServiceCatalogDetail(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(params.id)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_KEY' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    const { rows } = await client.query<any>(
      'select id, tenant_id, enabled, current_version_id, updated_at from public.service_category_configs where tenant_id = $1 and id = $2 limit 1',
      [tenant, params.id],
    );
    if (!rows[0]) throw new HttpError(404, 'SERVICE_CATALOG_NOT_FOUND');
    return { actor, category: await catalogAdminDetailForRow(client, rows[0]) };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogAudit(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const limit = Math.min(Math.max(Number(ctx.url.searchParams.get('limit')) || 100, 1), 500);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    const { rows } = await client.query<any>(
      `select * from public.service_category_config_audit
        where tenant_id = $1 order by created_at desc, id desc limit $2`, [tenant, limit],
    );
    const audit = rows.map((row) => ({
      id: Number(row.id), tenantId: String(row.tenant_id), categoryId: String(row.category_id),
      versionNumber: row.version_number === null ? null : Number(row.version_number),
      actorId: row.actor_id ? String(row.actor_id) : null, actorRole: String(row.actor_role),
      action: String(row.action), summary: String(row.summary),
      detail: normalizeJson<any>(row.detail) || {}, createdAt: isoOrNull(row.created_at) || '',
    }));
    return { actor, audit };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogVerifications(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    const { rows: documents } = await client.query<any>(
      `select document.id, document.booking_id, document.document_key, document.document_reference,
              document.file_name, document.mime_type, document.status, document.created_at,
              booking.booking_ref, booking.customer_id, booking.provider_id, booking.category_config_id,
              listing.title as listing_title
         from public.service_booking_documents document
         join public.service_bookings booking on booking.id = document.booking_id
         join public.listings listing on listing.id = booking.listing_id
         left join public.service_category_configs category on category.id = booking.category_config_id
        where document.status = 'pending'
          and (booking.category_config_id is null or category.tenant_id = $1)
        order by document.created_at, document.id limit 200`, [tenant],
    );
    const { rows: credentials } = await client.query<any>(
      `select credential.*, profile.full_name as provider_name
         from public.service_provider_credentials credential
         left join public.profiles profile on profile.id = credential.provider_id
        where credential.tenant_id = $1 and credential.status = 'pending'
        order by credential.created_at, credential.id limit 200`, [tenant],
    );
    return {
      actor,
      documents: documents.map((row) => ({
        id: String(row.id), bookingId: String(row.booking_id), bookingRef: String(row.booking_ref || ''),
        listingTitle: String(row.listing_title || ''),
        categoryConfigId: row.category_config_id ? String(row.category_config_id) : null,
        documentKey: String(row.document_key), reference: String(row.document_reference),
        fileName: row.file_name ?? null, mimeType: row.mime_type ?? null, status: row.status,
        createdAt: isoOrNull(row.created_at) || '', customerId: String(row.customer_id),
        providerId: String(row.provider_id),
      })),
      credentials: credentials.map(mapServiceCredential),
    };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogCredentials(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  const providerId = String(ctx.url.searchParams.get('providerId') || '').trim();
  if (!UUID.test(providerId)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_PROVIDER' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    const { rows } = await client.query<any>(
      `select credential.*, profile.full_name as provider_name
         from public.service_provider_credentials credential
         left join public.profiles profile on profile.id = credential.provider_id
        where credential.tenant_id = $1 and credential.provider_id = $2
        order by credential.created_at desc`, [tenant, providerId],
    );
    return { actor, credentials: rows.map(mapServiceCredential) };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogCredentialDecision(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'SERVICE_CREDENTIAL_NOT_FOUND' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const status = String(body.status || '');
  if (!['verified', 'rejected'].includes(status)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_REVIEW_STATUS' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const credential = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>(
      'select public.service_catalog_review_credential($1,$2,$3,$4,$5) as result',
      [actor.id, tenant, params.id, status, String(body.note || '')],
    );
    const result = normalizeJson<any>(rows[0]?.result) || {};
    await client.setRole('authenticated', ctx.auth!.id);
    const detail = await client.query<any>(
      `select credential.*, profile.full_name as provider_name
         from public.service_provider_credentials credential
         left join public.profiles profile on profile.id = credential.provider_id
        where credential.id = $1`, [result.credentialId],
    );
    return mapServiceCredential(detail.rows[0]);
  });
  return jsonResponse(200, { ok: true, credential }, ctx.rateHeaders);
}

async function adminServiceCatalogDocumentDecision(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'SERVICE_DOCUMENT_NOT_FOUND' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const status = String(body.status || '');
  if (!['verified', 'rejected'].includes(status)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_REVIEW_STATUS' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const document = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>(
      'select public.service_catalog_review_document($1,$2,$3,$4,$5) as result',
      [actor.id, tenant, params.id, status, String(body.note || '')],
    );
    const result = normalizeJson<any>(rows[0]?.result) || {};
    return {
      documentId: String(result.documentId), bookingId: String(result.bookingId),
      documentKey: String(result.documentKey), status: String(result.status),
      reviewNote: result.reviewNote ?? null, reviewedAt: isoOrNull(result.reviewedAt),
    };
  });
  return jsonResponse(200, { ok: true, document }, ctx.rateHeaders);
}

async function adminServiceCatalogDraft(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(params.id)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_KEY' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  if (!body.config || typeof body.config !== 'object' || Array.isArray(body.config)) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_CONFIG' }, ctx.rateHeaders);
  }
  const expected = body.expectedVersion === null || body.expectedVersion === undefined ? null : Number(body.expectedVersion);
  if (expected !== null && (!Number.isSafeInteger(expected) || expected < 0)) {
    return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_VERSION' }, ctx.rateHeaders);
  }
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>(
      'select public.service_catalog_save_draft($1,$2,$3,$4::jsonb,$5,$6) as result',
      [actor.id, tenant, params.id, JSON.stringify(body.config), String(body.summary || 'Saved service category draft'), expected],
    );
    return { actor, version: mapCatalogVersionResult(normalizeJson<any>(rows[0]?.result) || {}) };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogPublish(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(params.id)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_KEY' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const versionId = String(body.versionId || '');
  if (!UUID.test(versionId)) return jsonResponse(404, { ok: false, error: 'SERVICE_CATALOG_VERSION_NOT_FOUND' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>(
      'select public.service_catalog_publish($1,$2,$3,$4) as result',
      [actor.id, tenant, params.id, versionId],
    );
    return { actor, version: mapCatalogVersionResult(normalizeJson<any>(rows[0]?.result) || {}) };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogRollback(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(params.id)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_KEY' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const targetVersionId = String(body.targetVersionId || '');
  if (!UUID.test(targetVersionId)) return jsonResponse(404, { ok: false, error: 'SERVICE_CATALOG_VERSION_NOT_FOUND' }, ctx.rateHeaders);
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>(
      'select public.service_catalog_rollback($1,$2,$3,$4) as result',
      [actor.id, tenant, params.id, targetVersionId],
    );
    return { actor, version: mapCatalogVersionResult(normalizeJson<any>(rows[0]?.result) || {}) };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

async function adminServiceCatalogEnabled(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'SERVICE_CATALOG_AUTH_REQUIRED' }, ctx.rateHeaders);
  if (!/^[a-z][a-z0-9_]{1,40}$/.test(params.id)) return jsonResponse(400, { ok: false, error: 'SERVICE_CATALOG_INVALID_KEY' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const tenant = serviceTenant(ctx);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const actor = await catalogActor(ctx, client);
    await client.setRole('service_role', ctx.auth!.id);
    const { rows } = await client.query<any>(
      'select public.service_catalog_set_enabled($1,$2,$3,$4,$5) as result',
      [actor.id, tenant, params.id, Boolean(body.enabled), String(body.reason || '')],
    );
    const payload = normalizeJson<any>(rows[0]?.result) || {};
    return {
      actor, categoryId: String(payload.categoryId), enabled: Boolean(payload.enabled),
    };
  });
  return jsonResponse(200, { ok: true, ...result }, ctx.rateHeaders);
}

function mapVenueCategory(row: any): Record<string, unknown> {
  return {
    id: row.category_id, label: row.label, emoji: row.emoji,
    subcategories: row.subcategories || [], active: row.active,
    sortOrder: row.sort_order, updatedAt: isoOrNull(row.updated_at),
  };
}

function mapVenueSettings(row: any): Record<string, unknown> {
  return {
    listingId: row.listing_id, timeZone: row.time_zone, bookingEnabled: row.booking_enabled,
    requiresOwnerApproval: row.requires_owner_approval, capacity: row.capacity,
    hourlyRatePaise: Number(row.hourly_rate_paise), halfDayRatePaise: Number(row.half_day_rate_paise),
    fullDayRatePaise: Number(row.full_day_rate_paise), perGuestRatePaise: Number(row.per_guest_rate_paise),
    includedGuests: row.included_guests, depositPaise: Number(row.deposit_paise),
    taxPercent: Number(row.tax_percent), setupBufferMinutes: row.setup_buffer_minutes,
    cleanupBufferMinutes: row.cleanup_buffer_minutes, advanceBookingDays: row.advance_booking_days,
    minimumAdvanceMinutes: row.minimum_advance_minutes, addonRates: row.addon_rates,
    cancellationPolicy: row.cancellation_policy,
  };
}

function venuePublicTransactionRole(ctx: RouteContext): { role: 'authenticated'; sub?: string } {
  // Venue public policies call venue_is_active_admin(), whose EXECUTE grant is
  // authenticated/service_role only. An authenticated role with no auth.uid()
  // still gets RLS-scoped public rows (no identity, no admin match).
  return ctx.auth ? { role: 'authenticated', sub: ctx.auth.id } : { role: 'authenticated' };
}

async function venueCategoryList(ctx: RouteContext, includeInactive: boolean): Promise<Response> {
  if (includeInactive) {
    if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
    const categories = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      await loadProfile(client, ['admin']);
      const { rows } = await client.query<any>(
        `select category_id,label,emoji,subcategories,active,sort_order,updated_at
           from public.venue_categories order by sort_order,label`,
      );
      return rows.map(mapVenueCategory);
    });
    return jsonResponse(200, { ok: true, categories, source: 'postgres' }, ctx.rateHeaders);
  }
  const categories = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select category_id,label,emoji,subcategories,active,sort_order,updated_at
         from public.venue_categories where active is true order by sort_order,label`,
    );
    return rows.map(mapVenueCategory);
  });
  return jsonResponse(200, { ok: true, categories, source: 'postgres' }, ctx.rateHeaders);
}

async function venueCategoriesPublic(ctx: RouteContext): Promise<Response> {
  return venueCategoryList(ctx, false);
}

async function venueCategoriesAdmin(ctx: RouteContext): Promise<Response> {
  return venueCategoryList(ctx, true);
}

async function venueCategorySave(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const label = String(body.label || '').trim();
  const emoji = String(body.emoji || '🏛️').trim();
  const subcategories = Array.isArray(body.subcategories) ? body.subcategories.map((value: unknown) => String(value).trim()) : [];
  const sortOrder = Number(body.sortOrder ?? 100);
  const active = body.active !== false;
  if (!/^venue-[a-z0-9-]{2,60}$/.test(params.id) || label.length < 2 || label.length > 100
      || emoji.length > 16 || subcategories.length > 100
      || !Number.isInteger(sortOrder) || sortOrder < 0
      || subcategories.some((value: string) => value.length < 2 || value.length > 100)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_CATEGORY' }, ctx.rateHeaders);
  }
  const category = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['admin']);
    const { rows } = await client.query<any>(
      'select public.venue_admin_save_category($1,$2,$3,$4::text[],$5,$6) as category',
      [params.id, label, emoji, subcategories, active, sortOrder],
    );
    return mapVenueCategory(normalizeJson<any>(rows[0]?.category) || {});
  });
  return jsonResponse(200, { ok: true, category, source: 'postgres' }, ctx.rateHeaders);
}

async function venueBookingSettingsGet(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const settings = await ctx.deps.withTransaction(venuePublicTransactionRole(ctx), async (client) => {
    if (ctx.auth) await loadProfile(client);
    const { rows } = await client.query<any>(
      'select * from public.venue_booking_settings where listing_id = $1 limit 1', [params.listingId],
    );
    if (!rows[0]) throw new HttpError(404, 'VENUE_INVENTORY_NOT_CONFIGURED');
    return mapVenueSettings(rows[0]);
  });
  return jsonResponse(200, { ok: true, settings, source: 'postgres' }, ctx.rateHeaders);
}

async function venueCalendarPublic(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const from = String(ctx.url.searchParams.get('from') || '');
  const to = String(ctx.url.searchParams.get('to') || '');
  if (!Number.isFinite(Date.parse(from)) || !Number.isFinite(Date.parse(to))
      || Date.parse(to) <= Date.parse(from)
      || Date.parse(to) - Date.parse(from) > 120 * 24 * 60 * 60 * 1000) {
    return jsonResponse(400, { ok: false, error: 'INVALID_CALENDAR_RANGE' }, ctx.rateHeaders);
  }
  const busy = await ctx.deps.withTransaction(venuePublicTransactionRole(ctx), async (client) => {
    if (ctx.auth) await loadProfile(client);
    const { rows } = await client.query<any>(
      `select lower(busy_period) as starts_at, upper(busy_period) as ends_at, busy_type
         from public.venue_public_calendar($1,$2::timestamptz,$3::timestamptz)`,
      [params.listingId, from, to],
    );
    return rows.map((row) => ({ startsAt: row.starts_at, endsAt: row.ends_at, kind: row.busy_type }));
  });
  return jsonResponse(200, { ok: true, busy, source: 'postgres' }, ctx.rateHeaders);
}

async function venueQuote(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  const body = jsonBody<any>(ctx.raw?.text || '');
  const startsAt = String(body.startsAt || '');
  const endsAt = String(body.endsAt || '');
  const guests = Number(body.guests);
  const slotType = String(body.slotType || '');
  if (!Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt))
      || Date.parse(endsAt) <= Date.parse(startsAt)
      || !['hourly', 'half_day', 'full_day', 'multi_day'].includes(slotType)
      || !Number.isInteger(guests) || guests < 1 || guests > 100000) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_QUOTE' }, ctx.rateHeaders);
  }
  const quote = await ctx.deps.withTransaction(venuePublicTransactionRole(ctx), async (client) => {
    if (ctx.auth) await loadProfile(client);
    const { rows } = await client.query<any>(
      'select public.venue_quote($1,$2::timestamptz,$3::timestamptz,$4,$5,$6::text[]) as quote',
      [params.listingId, startsAt, endsAt, slotType, guests, Array.isArray(body.addons) ? body.addons.map(String) : []],
    );
    return normalizeJson<any>(rows[0]?.quote) || {};
  });
  return jsonResponse(200, { ok: true, quote, source: 'postgres' }, ctx.rateHeaders);
}

async function venueProviderSettingsSave(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const n = (key: string, fallback = 0) => Number(body[key] ?? fallback);
  const paise = (key: string) => Math.round(n(key) * 100);
  const addons = body.addons && typeof body.addons === 'object' && !Array.isArray(body.addons) ? body.addons : {};
  if (!Number.isInteger(n('capacity')) || n('capacity') < 1 || n('capacity') > 100000
      || ![n('hourlyRate'), n('halfDayRate'), n('fullDayRate'), n('perGuestRate'), n('deposit')]
        .every((value) => Number.isFinite(value) && value >= 0)
      || n('taxPercent') < 0 || n('taxPercent') > 100) {
    return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_SETTINGS' }, ctx.rateHeaders);
  }
  const cleanAddons: Record<string, { label: string; pricePaise: number }> = {};
  for (const [key, value] of Object.entries(addons as Record<string, unknown>)) {
    const item = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    const label = String(item.label || '').trim();
    const amount = Number(item.priceRupees);
    if (!/^[a-z0-9_-]{1,40}$/i.test(key) || !label || label.length > 80
        || !Number.isFinite(amount) || amount < 0 || amount > 10000000) {
      return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_ADDON' }, ctx.rateHeaders);
    }
    cleanAddons[key] = { label, pricePaise: Math.round(amount * 100) };
  }
  const timeZone = String(body.timeZone || 'Asia/Kolkata');
  const settings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const zone = await client.query<any>('select 1 from pg_timezone_names where name = $1', [timeZone]);
    if (!zone.rows[0]) throw new HttpError(400, 'INVALID_VENUE_TIME_ZONE');
    const { rows } = await client.query<any>(
      'select public.venue_owner_save_settings($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16::jsonb,$17) as settings',
      [params.listingId, n('capacity'), paise('hourlyRate'), paise('halfDayRate'), paise('fullDayRate'),
        paise('perGuestRate'), n('includedGuests'), paise('deposit'), n('taxPercent'),
        n('setupBufferMinutes'), n('cleanupBufferMinutes'), n('advanceBookingDays', 365),
        n('minimumAdvanceMinutes', 120), body.requiresOwnerApproval !== false,
        JSON.stringify(cleanAddons),
        JSON.stringify(body.cancellationPolicy && typeof body.cancellationPolicy === 'object' ? body.cancellationPolicy : {}),
        body.bookingEnabled === true],
    );
    const timezoneUpdate = await client.query<any>(
      'update public.venue_booking_settings set time_zone = $2, updated_at = now() where listing_id = $1 returning listing_id',
      [params.listingId, timeZone],
    );
    if (!timezoneUpdate.rows[0]) throw new HttpError(409, 'VENUE_INVENTORY_NOT_CONFIGURED');
    return normalizeJson<any>(rows[0]?.settings) || {};
  });
  return jsonResponse(200, { ok: true, settings, source: 'postgres' }, ctx.rateHeaders);
}

async function venueProviderBlocksList(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const blocks = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      `select id, lower(blocked_period) as starts_at, upper(blocked_period) as ends_at, reason, created_at
         from public.venue_blocks where listing_id = $1
        order by lower(blocked_period) limit 500`, [params.listingId],
    );
    return rows.map((row) => ({
      id: row.id, startsAt: row.starts_at, endsAt: row.ends_at,
      reason: row.reason, createdAt: row.created_at,
    }));
  });
  return jsonResponse(200, { ok: true, blocks, source: 'postgres' }, ctx.rateHeaders);
}

async function venueProviderBlockAdd(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const block = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      'select public.venue_owner_add_block($1,$2::timestamptz,$3::timestamptz,$4) as block',
      [params.listingId, String(body.startsAt || ''), String(body.endsAt || ''), String(body.reason || '')],
    );
    return normalizeJson<any>(rows[0]?.block) || {};
  });
  return jsonResponse(201, { ok: true, block, source: 'postgres' }, ctx.rateHeaders);
}

async function venueProviderBlockDelete(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  if (!UUID.test(params.blockId)) return jsonResponse(400, { ok: false, error: 'INVALID_VENUE_BOOKING' }, ctx.rateHeaders);
  const deleted = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const result = await client.query<any>(
      'delete from public.venue_blocks where listing_id = $1 and id = $2 returning id',
      [params.listingId, params.blockId],
    );
    return result.rows.length === 1;
  });
  return deleted
    ? jsonResponse(200, { ok: true, source: 'postgres' }, ctx.rateHeaders)
    : jsonResponse(404, { ok: false, source: 'postgres' }, ctx.rateHeaders);
}

async function venueProviderSeasonalRate(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const id = body.id ? String(body.id) : null;
  const deleting = body.delete === true;
  const start = String(body.startDate || ''); const end = String(body.endDate || '');
  const rate = Number(body.rateRupees);
  if (!deleting && (!DATE.test(start) || !DATE.test(end) || end <= start || !Number.isFinite(rate) || rate < 0)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_SEASONAL_RATE' }, ctx.rateHeaders);
  }
  const seasonal = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['provider', 'admin']);
    const { rows } = await client.query<any>(
      'select public.venue_owner_manage_seasonal_rate($1,$2,$3::daterange,$4,$5,$6) as result',
      [params.listingId, id, deleting ? null : `[${start},${end})`, String(body.slotType || ''),
        Math.round(rate * 100), deleting],
    );
    return normalizeJson<any>(rows[0]?.result) || {};
  });
  return jsonResponse(200, { ok: true, rate: seasonal, source: 'postgres' }, ctx.rateHeaders);
}

async function venueBookingsList(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'VERIFIED_GOOGLE_IDENTITY_REQUIRED' }, ctx.rateHeaders);
  const scope = String(ctx.url.searchParams.get('scope') || 'mine');
  if (!['mine', 'owner', 'admin'].includes(scope)) return jsonResponse(400, { ok: false, error: 'INVALID_BOOKING_SCOPE' }, ctx.rateHeaders);
  const bookings = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client);
    if (scope === 'owner' && !['provider', 'admin'].includes(String(profile.role))) throw new HttpError(403, 'PROVIDER_ROLE_REQUIRED');
    if (scope === 'admin' && String(profile.role) !== 'admin') throw new HttpError(403, 'ADMIN_REQUIRED');
    const { rows } = await client.query<any>(
      `select b.*, l.title as listing_title, s.time_zone as venue_time_zone,
              (select coalesce(jsonb_agg(jsonb_build_object('actorRole',e.actor_role,'action',e.action,'reason',e.reason,'details',e.details,'createdAt',e.created_at) order by e.created_at desc),'[]'::jsonb)
                 from public.venue_booking_events e where e.booking_id = b.id) as audit_events,
              (select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'reason',d.reason,'status',d.status,'openedByRole',d.opener_role,'resolution',d.resolution,'resolvedAt',d.resolved_at,'createdAt',d.created_at) order by d.created_at desc),'[]'::jsonb)
                 from public.venue_booking_disputes d where d.booking_id = b.id) as disputes
         from public.venue_bookings b
         join public.listings l on l.id = b.listing_id
         join public.venue_booking_settings s on s.listing_id = b.listing_id
        where ($1='mine' and b.customer_user_id = auth.uid())
           or ($1='owner' and b.owner_user_id = auth.uid())
           or ($1='admin' and public.is_admin())
        order by b.starts_at desc limit 200`, [scope],
    );
    return rows.map((row) => ({
      id: row.id, bookingRef: row.booking_ref, listingId: row.listing_id, listingTitle: row.listing_title,
      startsAt: row.starts_at, endsAt: row.ends_at, slotType: row.slot_type, guests: row.guest_count,
      status: row.status, paymentMode: row.payment_mode, paymentStatus: row.payment_status,
      totalPaise: Number(row.total_paise), depositPaise: Number(row.deposit_paise),
      refundPaise: Number(row.refund_paise), priceBreakdown: row.price_breakdown,
      reason: row.cancellation_reason, customerUserId: row.customer_user_id,
      ownerUserId: row.owner_user_id, createdAt: row.created_at, timeZone: row.venue_time_zone,
      auditEvents: row.audit_events, disputes: row.disputes,
    }));
  });
  return jsonResponse(200, { ok: true, bookings, source: 'postgres' }, ctx.rateHeaders);
}

async function venuePaymentCapabilities(ctx: RouteContext): Promise<Response> {
  const sandboxOnline = ctx.env.BOS_EDGE_RUNTIME_ENV === 'test'
    && ctx.env.BOS_VENUE_PAYMENT_SANDBOX === '1'
    && String(ctx.env.BOS_VENUE_PAYMENT_SANDBOX_SECRET || '').length >= 16;
  return jsonResponse(200, {
    ok: true, payAtVenue: true, sandboxOnline, razorpaySandbox: sandboxOnline,
    upiSandbox: sandboxOnline, razorpayConfigured: false, upiConfigured: false,
    verifiedProviders: [], source: 'server_configuration',
  }, ctx.rateHeaders);
}

function mapClassBatch(row: any): Record<string, unknown> {
  return {
    id: String(row.id), listingId: String(row.listing_id), title: String(row.title || ''),
    deliveryMode: String(row.delivery_mode), feeUnit: String(row.fee_unit),
    onlineFee: Number(row.online_fee ?? 0), offlineFee: Number(row.offline_fee ?? 0),
    capacity: Number(row.capacity ?? 0), waitlistCapacity: Number(row.waitlist_capacity ?? 0),
    confirmedCount: Number(row.confirmed_count ?? 0), waitlistCount: Number(row.waitlist_count ?? 0),
    seatsLeft: Number(row.seats_left ?? 0), waitlistLeft: Number(row.waitlist_left ?? 0),
    startDate: row.start_date ? (row.start_date instanceof Date ? row.start_date.toISOString().slice(0, 10) : String(row.start_date).slice(0, 10)) : null,
    endDate: row.end_date ? (row.end_date instanceof Date ? row.end_date.toISOString().slice(0, 10) : String(row.end_date).slice(0, 10)) : null,
    daysOfWeek: String(row.days_of_week || ''), startTime: String(row.start_time || '').slice(0, 5),
    endTime: String(row.end_time || '').slice(0, 5), timezone: String(row.timezone || 'Asia/Kolkata'),
    durationLabel: String(row.duration_label || ''), area: String(row.area || ''),
    facultyName: String(row.faculty_name || ''), facultyExperience: String(row.faculty_experience || ''),
    holidays: Array.isArray(row.holidays) ? row.holidays : [],
    exams: Array.isArray(row.exams) ? row.exams : [],
    status: String(row.status), reviewNote: row.review_note == null ? null : String(row.review_note),
    createdAt: isoOrNull(row.created_at) || '', updatedAt: isoOrNull(row.updated_at) || '',
  };
}

function mapClassEnrollment(row: any): Record<string, unknown> {
  return {
    id: String(row.id), batchId: String(row.batch_id), listingId: String(row.listing_id),
    studentId: String(row.student_id), deliveryMode: String(row.delivery_mode),
    feeUnit: String(row.fee_unit), feeAmount: Number(row.fee_amount ?? 0),
    paymentMode: String(row.payment_mode), paymentStatus: String(row.payment_status),
    paymentReference: row.payment_reference == null ? null : String(row.payment_reference),
    status: String(row.status), seatSequence: row.seat_sequence == null ? null : Number(row.seat_sequence),
    waitlistPosition: row.waitlist_position == null ? null : Number(row.waitlist_position),
    cancelledAt: isoOrNull(row.cancelled_at), cancelReason: row.cancel_reason == null ? null : String(row.cancel_reason),
    refundPercent: Number(row.refund_percent ?? 0), refundAmount: Number(row.refund_amount ?? 0),
    refundPolicy: row.refund_policy == null ? null : String(row.refund_policy),
    createdAt: isoOrNull(row.created_at) || '',
    ...(row.course_title == null ? {} : { courseTitle: String(row.course_title) }),
    ...(row.batch_title == null ? {} : { batchTitle: String(row.batch_title) }),
    startDate: row.start_date ? String(row.start_date).slice(0, 10) : null,
    startTime: row.start_time ? String(row.start_time).slice(0, 5) : null,
    endTime: row.end_time ? String(row.end_time).slice(0, 5) : null,
    ...(row.student_name == null ? {} : { studentName: String(row.student_name) }),
    ...(row.student_phone == null ? {} : { studentPhone: String(row.student_phone) }),
  };
}

async function classPublicBatches(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!params.listingId || params.listingId.length > 160) {
    return jsonResponse(400, { ok: false, error: 'INVALID_LISTING_ID' }, ctx.rateHeaders);
  }
  const batches = await ctx.deps.withTransaction({ role: 'anon' }, async (client) => {
    const { rows } = await client.query<any>(
      `select b.*, a.confirmed_count, a.waitlist_count, a.seats_left, a.waitlist_left
         from public.class_batches b
         cross join lateral public.class_batch_availability(b.id) a
        where b.listing_id = $1 and b.status = 'active'
        order by b.start_date nulls last, b.start_time, b.id`, [params.listingId],
    );
    return rows.map(mapClassBatch);
  });
  return jsonResponse(200, { ok: true, batches, count: batches.length, source: 'postgres' }, ctx.rateHeaders);
}

async function classEnrollmentCreate(ctx: RouteContext): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const batchId = String(body.batchId || '').trim();
  const deliveryMode = String(body.deliveryMode || '').trim().toLowerCase();
  const paymentMode = String(body.paymentMode || '').trim().toLowerCase();
  const requestId = String(body.requestId || '').trim();
  if (!UUID.test(batchId)) return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_ID' }, ctx.rateHeaders);
  if (!UUID.test(requestId)) return jsonResponse(400, { ok: false, error: 'INVALID_REQUEST_ID' }, ctx.rateHeaders);
  if (!['online', 'offline'].includes(deliveryMode)) return jsonResponse(400, { ok: false, error: 'INVALID_DELIVERY_MODE' }, ctx.rateHeaders);
  if (!['online', 'pay_at_institute', 'free'].includes(paymentMode)) return jsonResponse(400, { ok: false, error: 'INVALID_PAYMENT_MODE' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['customer']);
    const { rows } = await client.query<any>(
      'select public.class_enroll($1,$2,$3,$4) as result', [batchId, deliveryMode, paymentMode, requestId],
    );
    const payload = normalizeJson<any>(rows[0]?.result) || {};
    return {
      enrollment: mapClassEnrollment(payload.enrollment || {}),
      availability: payload.availability || null,
      idempotent: payload.idempotent === true,
    };
  });
  const paymentStatus = String((result.enrollment as any).paymentStatus || '');
  return jsonResponse(result.idempotent ? 200 : 201, {
    ok: true, ...result, source: 'postgres',
    paymentNotice: paymentStatus === 'obligation_recorded'
      ? 'Pay at the institute. This confirms a seat and records an obligation; no money was captured online.'
      : paymentStatus === 'not_required'
        ? 'This batch is free. No payment is due.'
        : null,
  }, ctx.rateHeaders);
}

async function classEnrollmentsListFor(ctx: RouteContext, roles: string[], unauthorizedCode: string): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: unauthorizedCode }, ctx.rateHeaders);
  const enrollments = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, roles);
    const scoped = String(profile.role) === 'admin'
      ? 'true'
      : `(e.student_id = auth.uid() or exists (
           select 1 from public.listings l where l.id = e.listing_id and l.owner_id = auth.uid()
         ))`;
    const { rows } = await client.query<any>(
      `select e.*, b.title as batch_title, b.start_date, b.start_time, b.end_time,
              l.title as course_title,
              case when e.student_id <> auth.uid() then p.full_name end as student_name,
              case when e.student_id <> auth.uid() then p.phone end as student_phone
         from public.class_enrollments e
         join public.class_batches b on b.id = e.batch_id
         join public.listings l on l.id = e.listing_id
         left join public.profiles p on p.id = e.student_id
        where ${scoped}
        order by e.created_at desc limit 300`,
    );
    return rows.map(mapClassEnrollment);
  });
  return jsonResponse(200, { ok: true, enrollments, count: enrollments.length, source: 'postgres' }, ctx.rateHeaders);
}

async function classEnrollmentsList(ctx: RouteContext): Promise<Response> {
  return classEnrollmentsListFor(ctx, ['customer', 'provider', 'admin'], 'UNAUTHORIZED_SESSION');
}

async function providerClassEnrollmentsList(ctx: RouteContext): Promise<Response> {
  return classEnrollmentsListFor(ctx, ['provider', 'admin'], 'UNAUTHORIZED_SESSION');
}

async function adminClassEnrollmentsList(ctx: RouteContext): Promise<Response> {
  return classEnrollmentsListFor(ctx, ['admin'], 'UNAUTHORIZED_SESSION');
}

async function classBatchesListFor(ctx: RouteContext, roles: string[]): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const status = String(ctx.url.searchParams.get('status') || '');
  if (status && !['pending_approval', 'active', 'paused', 'rejected', 'archived'].includes(status)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_STATUS_FILTER' }, ctx.rateHeaders);
  }
  const batches = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    const profile = await loadProfile(client, roles);
    const clauses: string[] = [];
    const values: unknown[] = [];
    if (String(profile.role) !== 'admin') {
      clauses.push(`exists (select 1 from public.listings l where l.id = b.listing_id and l.owner_id = auth.uid())`);
    }
    if (status) {
      values.push(status);
      clauses.push(`b.status = $${values.length}`);
    }
    const { rows } = await client.query<any>(
      `select b.*, a.confirmed_count, a.waitlist_count, a.seats_left, a.waitlist_left,
              l.title as course_title
         from public.class_batches b
         join public.listings l on l.id = b.listing_id
         cross join lateral public.class_batch_availability(b.id) a
        where ${clauses.length ? clauses.join(' and ') : 'true'}
        order by case b.status when 'pending_approval' then 0 else 1 end,
                 b.created_at desc, b.id limit 300`, values,
    );
    return rows.map((row) => ({ ...mapClassBatch(row), courseTitle: String(row.course_title || '') }));
  });
  return jsonResponse(200, { ok: true, batches, source: 'postgres' }, ctx.rateHeaders);
}

async function classBatchesListProvider(ctx: RouteContext): Promise<Response> {
  return classBatchesListFor(ctx, ['provider', 'admin']);
}

async function classBatchesListAdmin(ctx: RouteContext): Promise<Response> {
  return classBatchesListFor(ctx, ['admin']);
}

async function classBatchCreate(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const text = (value: unknown, fallback = '') => typeof value === 'string' ? value.trim() : fallback;
  const title = text(body.title);
  const deliveryMode = text(body.deliveryMode).toLowerCase();
  const feeUnit = text(body.feeUnit, 'course').toLowerCase();
  const startTime = text(body.startTime); const endTime = text(body.endTime);
  const startDate = text(body.startDate) || null; const endDate = text(body.endDate) || null;
  const capacity = Number(body.capacity);
  const waitlistCapacity = Number(body.waitlistCapacity);
  const onlineFee = Number(body.onlineFee ?? 0); const offlineFee = Number(body.offlineFee ?? 0);
  if (title.length < 2 || title.length > 120) return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_TITLE' }, ctx.rateHeaders);
  if (!['online', 'offline', 'hybrid', 'recorded'].includes(deliveryMode)) return jsonResponse(400, { ok: false, error: 'INVALID_DELIVERY_MODE' }, ctx.rateHeaders);
  if (!['hour', 'session', 'month', 'subject', 'batch', 'course', 'installment'].includes(feeUnit)) return jsonResponse(400, { ok: false, error: 'INVALID_FEE_UNIT' }, ctx.rateHeaders);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || endTime <= startTime) {
    return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_TIMING' }, ctx.rateHeaders);
  }
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > 100000) return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_CAPACITY' }, ctx.rateHeaders);
  if (!Number.isInteger(waitlistCapacity) || waitlistCapacity < 0 || waitlistCapacity > 100000) {
    return jsonResponse(400, { ok: false, error: 'INVALID_WAITLIST_CAPACITY' }, ctx.rateHeaders);
  }
  for (const fee of [onlineFee, offlineFee]) {
    if (!Number.isFinite(fee) || fee < 0 || fee > 1_000_000_000) return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_FEE' }, ctx.rateHeaders);
  }
  if (startDate && !DATE.test(startDate)) return jsonResponse(400, { ok: false, error: 'INVALID_START_DATE' }, ctx.rateHeaders);
  if (endDate && !DATE.test(endDate)) return jsonResponse(400, { ok: false, error: 'INVALID_END_DATE' }, ctx.rateHeaders);
  if (startDate && endDate && endDate < startDate) return jsonResponse(400, { ok: false, error: 'INVALID_DATE_RANGE' }, ctx.rateHeaders);
  const holidays = Array.isArray(body.holidays) ? body.holidays.slice(0, 60) : [];
  const exams = Array.isArray(body.exams) ? body.exams.slice(0, 60) : [];
  try {
    const batch = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      const profile = await loadProfile(client, ['provider', 'admin']);
      const listing = await client.query<any>('select id, owner_id, entity_type, status from public.listings where id = $1 limit 1', [params.listingId]);
      const row = listing.rows[0];
      if (!row) throw new HttpError(404, 'LISTING_NOT_FOUND');
      if (String(profile.role) !== 'admin' && String(row.owner_id) !== ctx.auth!.id) {
        throw new HttpError(403, 'FORBIDDEN_NOT_COURSE_OWNER');
      }
      if (String(profile.role) !== 'admin' && row.entity_type !== 'course') throw new HttpError(409, 'COURSE_LISTING_REQUIRED');
      if (!['active', 'pending_approval'].includes(String(row.status))) throw new HttpError(409, 'LISTING_NOT_OPEN_FOR_BATCHES');
      const inserted = await client.query<any>(
        `insert into public.class_batches (
           listing_id, title, delivery_mode, fee_unit, online_fee, offline_fee,
           capacity, waitlist_capacity, start_date, end_date, days_of_week,
           start_time, end_time, timezone, duration_label, area,
           faculty_name, faculty_experience, holidays, exams, status
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb,$20::jsonb,'pending_approval')
         returning id`,
        [params.listingId, title, deliveryMode, feeUnit, onlineFee, offlineFee, capacity, waitlistCapacity,
          startDate, endDate, text(body.daysOfWeek).slice(0, 120), startTime, endTime,
          /^[A-Za-z_/+-]{3,64}$/.test(text(body.timezone)) ? text(body.timezone) : 'Asia/Kolkata',
          text(body.durationLabel).slice(0, 120), text(body.area).slice(0, 120),
          text(body.facultyName).slice(0, 120), text(body.facultyExperience).slice(0, 160),
          JSON.stringify(holidays), JSON.stringify(exams)],
      );
      const availability = await client.query<any>(
        `select b.*, a.confirmed_count, a.waitlist_count, a.seats_left, a.waitlist_left
           from public.class_batches b cross join lateral public.class_batch_availability(b.id) a
          where b.id = $1`, [inserted.rows[0].id],
      );
      return mapClassBatch(availability.rows[0]);
    });
    return jsonResponse(201, {
      ok: true, batch, source: 'postgres', reviewState: 'pending_approval',
      message: 'Batch submitted. It becomes publicly bookable only after an admin approves it.',
    }, ctx.rateHeaders);
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, ctx.rateHeaders);
    throw error;
  }
}

async function classBatchUpdate(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(404, { ok: false, error: 'BATCH_NOT_FOUND_OR_IMMUTABLE' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const status = String(body.status || '');
  if (!['paused', 'archived', 'pending_approval'].includes(status)) {
    return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_STATUS' }, ctx.rateHeaders);
  }
  try {
    const batch = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
      await loadProfile(client, ['provider', 'admin']);
      const updated = await client.query<any>(
        `update public.class_batches set status = $2, updated_at = now()
          where id = $1 and status in ('pending_approval', 'active', 'paused') returning id`,
        [params.id, status],
      );
      if (updated.rows.length !== 1) throw new HttpError(404, 'BATCH_NOT_FOUND_OR_IMMUTABLE');
      const { rows } = await client.query<any>(
        `select b.*, a.confirmed_count, a.waitlist_count, a.seats_left, a.waitlist_left
           from public.class_batches b cross join lateral public.class_batch_availability(b.id) a
          where b.id = $1`, [params.id],
      );
      return mapClassBatch(rows[0]);
    });
    return jsonResponse(200, { ok: true, batch, source: 'postgres' }, ctx.rateHeaders);
  } catch (error) {
    if (error instanceof HttpError) return jsonResponse(error.status, { ok: false, error: error.code }, ctx.rateHeaders);
    throw error;
  }
}

async function adminClassBatchReview(ctx: RouteContext, params: Record<string, string>): Promise<Response> {
  if (!ctx.auth) return jsonResponse(401, { ok: false, error: 'UNAUTHORIZED_SESSION' }, ctx.rateHeaders);
  if (!UUID.test(params.id)) return jsonResponse(400, { ok: false, error: 'INVALID_BATCH_ID' }, ctx.rateHeaders);
  const body = jsonBody<any>(ctx.raw?.text || '');
  const decision = String(body.decision || '');
  if (!['active', 'rejected'].includes(decision)) return jsonResponse(400, { ok: false, error: 'INVALID_REVIEW_DECISION' }, ctx.rateHeaders);
  const reason = String(body.reason || '').trim();
  if (reason.length < 5) return jsonResponse(400, { ok: false, error: 'AUDIT_REASON_REQUIRED' }, ctx.rateHeaders);
  const result = await ctx.deps.withTransaction({ role: 'authenticated', sub: ctx.auth.id }, async (client) => {
    await loadProfile(client, ['admin']);
    const { rows } = await client.query<any>(
      'select public.class_review_batch($1,$2,$3) as result', [params.id, decision, reason.slice(0, 1000)],
    );
    const payload = normalizeJson<any>(rows[0]?.result) || {};
    return { batch: mapClassBatch(payload.batch || {}), idempotent: payload.idempotent === true };
  });
  return jsonResponse(200, { ok: true, ...result, source: 'postgres' }, ctx.rateHeaders);
}

/** Exposed for tests. */
export const __test = { routeBucket, policyFor, hmacHex, timingSafeEqualHex, timingSafeEqualText, allowedOrigins, errorStatus };
