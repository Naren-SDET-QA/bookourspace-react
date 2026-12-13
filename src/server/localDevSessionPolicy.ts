import { timingSafeEqual } from 'node:crypto';

/**
 * Local development sign-in policy.
 *
 * The route exists only to exercise seeded local profiles. It is not an
 * authentication provider, so every allowance must be explicit:
 *
 *  - disabled unless NODE_ENV is exactly development or test AND the operator
 *    opted in;
 *  - loopback requests only, so enabling it on a laptop never exposes an
 *    unauthenticated role picker to the LAN;
 *  - when a password is configured it is required for every request;
 *  - a username-based login without a configured password is refused;
 *  - credential-free role selection requires a separate explicit opt-in.
 */
export interface LocalDevSessionPolicyInput {
  nodeEnv?: string | null;
  devAuthOptIn?: string | null;
  allowRoleLogin?: string | null;
  configuredPassword?: string | null;
  suppliedUsername?: string | null;
  suppliedPassword?: string | null;
  isLoopback: boolean;
  /**
   * A reverse proxy on the same host makes a remote request look loopback.
   * Forwarding headers therefore disqualify local sign-in even when the socket
   * address is 127.0.0.1.
   */
  hasForwardedHeaders?: boolean;
}

export type LocalDevSessionDecision =
  | { allowed: true }
  | { allowed: false; status: number; error: string };

function safeEqual(supplied: string, expected: string): boolean {
  if (!supplied || !expected || supplied.length !== expected.length) return false;
  try {
    return timingSafeEqual(Buffer.from(supplied, 'utf-8'), Buffer.from(expected, 'utf-8'));
  } catch {
    return false;
  }
}

export function decideLocalDevSession(input: LocalDevSessionPolicyInput): LocalDevSessionDecision {
  // Only the two local modes may expose this route. A staging host, a typo or
  // an unset NODE_ENV must fail closed even when the opt-in flag is present.
  const nodeEnv = String(input.nodeEnv || '').trim().toLowerCase();
  if ((nodeEnv !== 'development' && nodeEnv !== 'test') || String(input.devAuthOptIn || '') !== '1') {
    return { allowed: false, status: 404, error: 'NOT_FOUND' };
  }
  if (input.hasForwardedHeaders) {
    return { allowed: false, status: 403, error: 'LOCAL_DEV_PROXY_NOT_ALLOWED' };
  }
  if (!input.isLoopback) {
    return { allowed: false, status: 403, error: 'LOCAL_DEV_LOOPBACK_ONLY' };
  }

  const configuredPassword = String(input.configuredPassword || '');
  const username = String(input.suppliedUsername || '').trim();
  const passwordOk = Boolean(configuredPassword)
    && safeEqual(String(input.suppliedPassword || ''), configuredPassword);
  const roleLoginAllowed = String(input.allowRoleLogin || '') === '1';

  if (username) {
    // A username login is only meaningful when a password is configured.
    if (!configuredPassword) {
      return { allowed: false, status: 503, error: 'LOCAL_DEV_PASSWORD_NOT_CONFIGURED' };
    }
    return passwordOk
      ? { allowed: true }
      : { allowed: false, status: 401, error: 'INVALID_CREDENTIALS' };
  }

  // Selecting a seeded role is a separate, explicit local-harness opt-in. It is
  // never inferred from the absence of a configured password.
  if (roleLoginAllowed) return { allowed: true };
  if (configuredPassword) {
    return passwordOk
      ? { allowed: true }
      : { allowed: false, status: 401, error: 'INVALID_CREDENTIALS' };
  }
  return { allowed: false, status: 401, error: 'LOCAL_DEV_CREDENTIALS_REQUIRED' };
}

/** True only for a request that originated on the same machine. */
export function isLoopbackAddress(address: string | undefined | null): boolean {
  const value = String(address || '').toLowerCase();
  return value === '127.0.0.1'
    || value === '::1'
    || value === '::ffff:127.0.0.1'
    || value === '::ffff:0:127.0.0.1';
}

const PROXY_HEADERS = [
  'forwarded',
  'x-forwarded-for',
  'x-forwarded-proto',
  'x-forwarded-host',
  'x-real-ip',
  'cf-connecting-ip',
  'true-client-ip',
] as const;

/**
 * True when the request carries any proxy-forwarding header. Such a request may
 * have reached a same-host reverse proxy from the network, so it must never be
 * treated as a local developer request even though the socket is loopback.
 */
export function hasForwardedHeaders(headers: Record<string, unknown> | undefined | null): boolean {
  if (!headers) return false;
  return PROXY_HEADERS.some((name) => {
    const value = headers[name];
    if (Array.isArray(value)) return value.length > 0;
    return value !== undefined && value !== null && String(value).trim() !== '';
  });
}
