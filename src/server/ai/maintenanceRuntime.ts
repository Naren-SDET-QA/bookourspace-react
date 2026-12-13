/**
 * Operational primitives for the scheduled AI maintenance runner.
 *
 * The runner is a cron-style process: it must never overlap itself (two cron
 * firings or a slow previous run), must retry transient database failures a
 * bounded number of times, and must expose a machine-readable outcome for
 * monitoring. No external scheduler/lock service is introduced: PostgreSQL
 * session advisory locks provide mutual exclusion and are released automatically
 * when the connection closes (including a crashed process).
 */

export const MAINTENANCE_LOCK_KEY = 728_314_991;
export const MAINTENANCE_LOCK_NAME = 'bookourspace:ai:maintenance';

export interface AdvisoryLockClient {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

/** Try to take the session advisory lock. Returns false when another run holds it. */
export async function tryAcquireMaintenanceLock(client: AdvisoryLockClient): Promise<boolean> {
  const result = await client.query('select pg_try_advisory_lock($1) as locked', [MAINTENANCE_LOCK_KEY]);
  return result.rows[0]?.locked === true;
}

export async function releaseMaintenanceLock(client: AdvisoryLockClient): Promise<void> {
  await client.query('select pg_advisory_unlock($1)', [MAINTENANCE_LOCK_KEY]);
}

const TRANSIENT_DB_ERROR = /ECONNREFUSED|ECONNRESET|ETIMEDOUT|timeout|too many clients|deadlock|serialization failure|connection terminated|server closed the connection|could not connect|database system is starting up/i;

export function isTransientDbError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return TRANSIENT_DB_ERROR.test(message);
}

/**
 * Bounded retry with exponential backoff for transient failures. Permanent
 * failures are surfaced immediately so cron alerts are not delayed.
 */
export async function withRetries<T>(
  work: () => Promise<T>,
  options: {
    attempts?: number;
    baseDelayMs?: number;
    sleep?: (ms: number) => Promise<void>;
    onRetry?: (attempt: number, error: unknown) => void;
  } = {},
): Promise<{ result: T; attempts: number }> {
  const attempts = Math.max(1, Math.min(options.attempts ?? 3, 5));
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const result = await work();
      return { result, attempts: attempt };
    } catch (error) {
      lastError = error;
      const transient = isTransientDbError(error);
      if (!transient || attempt === attempts) throw error;
      options.onRetry?.(attempt, error);
      await sleep(Math.min(30_000, (options.baseDelayMs ?? 1500) * 2 ** (attempt - 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('MAINTENANCE_RETRY_EXHAUSTED');
}
