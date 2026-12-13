import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

/**
 * Phone-login policy shared by the local development OTP flow and the tests.
 *
 * Production phone login is handled by Supabase Auth (SMS OTP) and verified by
 * the server against the Supabase user endpoint; these helpers only normalise
 * and validate input. The local challenge store is a development/test tool and
 * is never reachable in production (see `decideLocalPhoneOtp`).
 */

export const PHONE_OTP_TTL_MS = 5 * 60_000;
export const PHONE_OTP_MAX_ATTEMPTS = 5;
export const PHONE_OTP_RESEND_COOLDOWN_MS = 30_000;
export const PHONE_OTP_MAX_PER_HOUR = 5;

/** Accepts +91XXXXXXXXXX, 91XXXXXXXXXX, 0XXXXXXXXXX or XXXXXXXXXX (Indian mobile). */
export function normalizeIndianMobile(input: unknown): string | null {
  const raw = String(input ?? '').trim().replace(/[\s()-]/g, '');
  if (!raw) return null;
  let digits = raw.replace(/^\+/, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('91') && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `+91${digits}`;
}

export function maskPhone(phone: string): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 4 ? `+91 ******${digits.slice(-4)}` : 'the registered number';
}

export function isSixDigitOtp(input: unknown): boolean {
  return /^\d{6}$/.test(String(input ?? '').trim());
}

export function generateOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashOtp(phone: string, code: string, secret: string): string {
  return createHash('sha256').update(`${phone}:${code}:${secret}`).digest('hex');
}

export function safeEqualHex(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

export interface LocalPhoneOtpDecisionInput {
  nodeEnv?: string;
  devAuthOptIn?: string;
  isLoopback: boolean;
  hasForwardedHeaders: boolean;
}

/**
 * The local OTP flow exists only to exercise the real login UI on a developer
 * machine. It mirrors the local sign-in policy: exact dev/test NODE_ENV, an
 * explicit opt-in, loopback sockets only, and no proxy-forwarded requests.
 */
export function decideLocalPhoneOtp(
  input: LocalPhoneOtpDecisionInput,
): { allowed: true } | { allowed: false; status: number; error: string } {
  const nodeEnv = String(input.nodeEnv || '').trim();
  if (nodeEnv !== 'development' && nodeEnv !== 'test') {
    return { allowed: false, status: 404, error: 'NOT_FOUND' };
  }
  if (String(input.devAuthOptIn || '') !== '1') {
    return { allowed: false, status: 404, error: 'NOT_FOUND' };
  }
  if (input.hasForwardedHeaders) {
    return { allowed: false, status: 404, error: 'NOT_FOUND' };
  }
  if (!input.isLoopback) {
    return { allowed: false, status: 403, error: 'LOCAL_ONLY' };
  }
  return { allowed: true };
}
