import {
  PHONE_OTP_MAX_ATTEMPTS,
  PHONE_OTP_MAX_PER_HOUR,
  PHONE_OTP_RESEND_COOLDOWN_MS,
  PHONE_OTP_TTL_MS,
  generateOtp,
  hashOtp,
  safeEqualHex,
} from './phoneAuthPolicy.ts';

/**
 * In-memory OTP challenges for the development/test login UI.
 *
 * Production never uses this store: Supabase Auth sends and verifies the SMS
 * OTP and the server only verifies the resulting Supabase session. Keeping the
 * local store in memory means challenges disappear on restart and never touch
 * a database or a hosted service.
 */

interface Challenge {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  requestedAt: number;
}

export type RequestOtpResult =
  | { ok: true; code: string; expiresInSeconds: number; retryAfterSeconds: number }
  | { ok: false; error: 'PHONE_OTP_COOLDOWN' | 'PHONE_OTP_RATE_LIMITED'; retryAfterSeconds: number };

export type VerifyOtpResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | 'PHONE_OTP_NOT_REQUESTED'
        | 'PHONE_OTP_EXPIRED'
        | 'PHONE_OTP_INVALID'
        | 'PHONE_OTP_TOO_MANY_ATTEMPTS';
      attemptsRemaining?: number;
    };

export class LocalPhoneOtpStore {
  private readonly challenges = new Map<string, Challenge>();

  private readonly requestLog = new Map<string, number[]>();

  /** Generate and store a challenge, enforcing a resend cooldown and hourly cap. */
  request(phone: string, secret: string, now = Date.now()): RequestOtpResult {
    const existing = this.challenges.get(phone);
    if (existing && now - existing.requestedAt < PHONE_OTP_RESEND_COOLDOWN_MS) {
      return {
        ok: false,
        error: 'PHONE_OTP_COOLDOWN',
        retryAfterSeconds: Math.ceil((PHONE_OTP_RESEND_COOLDOWN_MS - (now - existing.requestedAt)) / 1000),
      };
    }

    const recent = (this.requestLog.get(phone) || []).filter((at) => now - at < 60 * 60_000);
    if (recent.length >= PHONE_OTP_MAX_PER_HOUR) {
      const oldest = recent[0] ?? now;
      return {
        ok: false,
        error: 'PHONE_OTP_RATE_LIMITED',
        retryAfterSeconds: Math.max(1, Math.ceil((60 * 60_000 - (now - oldest)) / 1000)),
      };
    }

    const code = generateOtp();
    this.challenges.set(phone, {
      codeHash: hashOtp(phone, code, secret),
      expiresAt: now + PHONE_OTP_TTL_MS,
      attempts: 0,
      requestedAt: now,
    });
    this.requestLog.set(phone, [...recent, now]);
    this.prune(now);
    return {
      ok: true,
      code,
      expiresInSeconds: Math.floor(PHONE_OTP_TTL_MS / 1000),
      retryAfterSeconds: Math.ceil(PHONE_OTP_RESEND_COOLDOWN_MS / 1000),
    };
  }

  /** Verify a code once; a success consumes the challenge. */
  verify(phone: string, code: string, secret: string, now = Date.now()): VerifyOtpResult {
    const challenge = this.challenges.get(phone);
    if (!challenge) return { ok: false, error: 'PHONE_OTP_NOT_REQUESTED' };
    if (challenge.expiresAt <= now) {
      this.challenges.delete(phone);
      return { ok: false, error: 'PHONE_OTP_EXPIRED' };
    }
    if (challenge.attempts >= PHONE_OTP_MAX_ATTEMPTS) {
      this.challenges.delete(phone);
      return { ok: false, error: 'PHONE_OTP_TOO_MANY_ATTEMPTS' };
    }
    if (!safeEqualHex(challenge.codeHash, hashOtp(phone, String(code), secret))) {
      challenge.attempts += 1;
      const attemptsRemaining = Math.max(0, PHONE_OTP_MAX_ATTEMPTS - challenge.attempts);
      if (attemptsRemaining === 0) this.challenges.delete(phone);
      return { ok: false, error: 'PHONE_OTP_INVALID', attemptsRemaining };
    }
    this.challenges.delete(phone);
    return { ok: true };
  }

  /** Test/diagnostic helper: pending challenge count. */
  size(): number {
    return this.challenges.size;
  }

  private prune(now: number): void {
    for (const [phone, challenge] of this.challenges) {
      if (challenge.expiresAt <= now) this.challenges.delete(phone);
    }
    for (const [phone, requests] of this.requestLog) {
      const recent = requests.filter((at) => now - at < 60 * 60_000);
      if (recent.length === 0) this.requestLog.delete(phone);
      else this.requestLog.set(phone, recent);
    }
  }
}
