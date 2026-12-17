/**
 * Shared browser API helpers for Edge and Express gateways.
 *
 * Roles, prices, ownership and payment status always come from the server
 * response. This module only maps HTTP failures into UI copy and notifies the
 * session layer when a bearer token is rejected.
 */

export const SESSION_EXPIRED_EVENT = 'bos:session-expired';

export class EdgeApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly detail: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'EdgeApiError';
  }
}

const AUTH_CODES = new Set([
  'AUTH_REQUIRED',
  'AUTH_INVALID',
  'UNAUTHORIZED_SESSION',
  'VERIFIED_GOOGLE_IDENTITY_REQUIRED',
  'VERIFIED_GOOGLE_SESSION_REQUIRED',
]);

export function isUnauthorizedCode(code: string, status = 0): boolean {
  return status === 401 || AUTH_CODES.has(String(code || ''));
}

export function noteUnauthorizedResponse(status: number, code: string, hadToken: boolean): void {
  if (!hadToken || !isUnauthorizedCode(code, status)) return;
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: { code, status } }));
}

const FRIENDLY: Record<string, string> = {
  AUTH_REQUIRED: 'Sign in again to continue. Your session has expired.',
  AUTH_INVALID: 'Sign in again to continue. Your session is no longer valid.',
  UNAUTHORIZED_SESSION: 'Sign in with Google to continue.',
  VERIFIED_GOOGLE_IDENTITY_REQUIRED: 'Sign in with Google to continue.',
  VERIFIED_GOOGLE_SESSION_REQUIRED: 'Complete Google sign-in before continuing.',
  FORBIDDEN_ROLE: 'Your account is not allowed to do that.',
  ACTIVE_PROFILE_REQUIRED: 'Your account is not active.',
  ACTIVE_PROVIDER_REQUIRED: 'An approved provider account is required.',
  ACTIVE_CUSTOMER_REQUIRED: 'A customer account is required for this action.',
  CUSTOMER_ROLE_REQUIRED: 'Only a customer account can complete this booking.',
  ADMIN_REQUIRED: 'Only an administrator can do that.',
  SERVICE_CATALOG_AUTH_REQUIRED: 'Sign in as an administrator to manage services.',
  SERVICE_CATALOG_ADMIN_REQUIRED: 'Administrator access is required.',
  SERVICE_CATALOG_INVALID_CREDENTIAL_TYPE: 'Choose a supported licence type.',
  SERVICE_CATALOG_INVALID_LICENSE_NUMBER: 'Enter a licence number between 3 and 120 characters.',
  SERVICE_CATALOG_INVALID_EXPIRY: 'Enter the expiry as YYYY-MM-DD.',
  SERVICE_INVALID_DOCUMENT_REFERENCE: 'Use a durable storage:// or https:// document reference.',
  SERVICE_CATALOG_NOT_FOUND: 'That service category no longer exists.',
  ROUTE_NOT_FOUND: 'This action is not available on the current API yet.',
  NOT_FOUND: 'This action is not available on the current API yet.',
  HTTP_404: 'This action is not available on the current API yet.',
  HTTP_401: 'Sign in again to continue.',
  HTTP_403: 'You do not have permission to do that.',
  NETWORK_ERROR: 'The server could not be reached. Nothing was charged.',
};

export function edgeApiErrorMessage(cause: unknown, fallback = 'The request could not be completed. Try again.'): string {
  if (typeof cause === 'string' && FRIENDLY[cause]) return FRIENDLY[cause];
  const code = cause instanceof EdgeApiError
    ? cause.code
    : cause instanceof Error
      ? cause.message
      : (cause as { code?: string })?.code || '';
  const status = cause instanceof EdgeApiError
    ? cause.status
    : Number((cause as { status?: number })?.status || 0);
  const explicit = typeof (cause as { message?: string })?.message === 'string'
    && !/^[A-Z][A-Z0-9_]+$/.test(String((cause as { message?: string }).message))
    ? String((cause as { message?: string }).message)
    : '';
  if (code && FRIENDLY[code]) return FRIENDLY[code];
  if (status === 401) return FRIENDLY.AUTH_REQUIRED;
  if (status === 403) return FRIENDLY.FORBIDDEN_ROLE;
  if (status === 404 || status === 501) return FRIENDLY.ROUTE_NOT_FOUND;
  if (status === 409) return 'Another change was saved first. Refresh and try again.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status >= 500) return 'The service is temporarily unavailable. Try again shortly.';
  if (explicit) return explicit;
  if (code && /^[A-Z][A-Z0-9_]+$/.test(code)) return code.replaceAll('_', ' ').toLowerCase();
  return fallback;
}

export function readResponseError(body: Record<string, unknown> | null | undefined, status: number): { code: string; message: string } {
  const code = String(body?.error || body?.code || `HTTP_${status}`);
  const message = typeof body?.message === 'string' && body.message.trim()
    ? body.message
    : edgeApiErrorMessage({ code, status });
  return { code, message };
}

export type ApiFailure = {
  ok: false;
  error?: string;
  message?: string;
  status?: number;
};

export function toApiFailure(status: number, body: Record<string, unknown> | null | undefined, hadToken = false): ApiFailure {
  const { code, message } = readResponseError(body, status);
  noteUnauthorizedResponse(status, code, hadToken);
  return { ok: false, error: code, message, status };
}
