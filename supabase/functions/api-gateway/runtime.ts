/**
 * Supabase Edge Function runtime adapter for the no-GCP API gateway.
 *
 * - Uses Supabase Auth REST for access-token verification and logout.
 * - Connects to PostgreSQL with the transaction-pooler DSN supplied by the
 *   owner (BOS_EDGE_DATABASE_URL or SUPABASE_DB_URL); never embedded here.
 * - Mirrors the Express transaction-local claim/role model so RLS and RPC
 *   authorization stay authoritative.
 */
import { Pool } from 'jsr:@db/postgres@0.19.5';
import { createGateway, type AuthUser, type GatewayDeps, type GatewayEnv, type SqlClient } from './handler.ts';

export interface RuntimeOptions {
  fetch?: typeof fetch;
  now?: () => number;
  pool?: Pool;
}

function httpsUrl(value: string | undefined, allowLocal = false): string | null {
  try {
    const url = new URL(String(value || '').trim());
    if (url.username || url.password) return null;
    if (url.protocol === 'https:') return url.origin;
    if (allowLocal && url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)) return url.origin;
    return null;
  } catch {
    return null;
  }
}

export function parseDbUrl(raw: string): { hostname: string; port: number; user: string; password: string; database: string; tls?: { enabled: boolean } } {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('EDGE_DATABASE_URL_INVALID'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('EDGE_DATABASE_URL_INVALID');
  const hostname = url.hostname.toLowerCase();
  const allowed = hostname.endsWith('.supabase.co') || hostname.endsWith('.pooler.supabase.com') || ['127.0.0.1', 'localhost'].includes(hostname);
  if (!allowed) throw new Error('EDGE_DATABASE_TARGET_UNAPPROVED');
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database) throw new Error('EDGE_DATABASE_URL_INVALID');
  const sslmode = String(url.searchParams.get('sslmode') || '').toLowerCase();
  const dbPassword = decodeURIComponent(url.password || '');
  const config: { hostname: string; port: number; user: string; password: string; database: string; tls?: { enabled: boolean } } = {
    hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username || ''),
    password: dbPassword,
    database,
  };
  if (sslmode !== 'disable') config.tls = { enabled: true };
  return config;
}

function roleClaims(ctx: { role: 'anon' | 'authenticated' | 'service_role'; sub?: string }): Record<string, unknown> {
  if (ctx.role === 'service_role') {
    return ctx.sub ? { sub: ctx.sub, role: 'service_role', aal: 'aal1' } : { role: 'service_role' };
  }
  if (ctx.role === 'authenticated') return { sub: ctx.sub, role: 'authenticated', aal: 'aal1' };
  return { role: 'anon' };
}

export function createRuntimeDeps(env: GatewayEnv, options: RuntimeOptions = {}): GatewayDeps {
  const fetcher = options.fetch || fetch;
  const supabaseUrl = httpsUrl(env.SUPABASE_URL, true);
  const anonKey = String(env.SUPABASE_ANON_KEY || '').trim();
  let pool: Pool | null = options.pool || null;
  const getPool = (): Pool => {
    if (pool) return pool;
    const raw = String(env.BOS_EDGE_DATABASE_URL || (env as GatewayEnv & { SUPABASE_DB_URL?: string }).SUPABASE_DB_URL || '').trim();
    if (!raw) throw new Error('EDGE_DATABASE_NOT_CONFIGURED');
    pool = new Pool(parseDbUrl(raw), 6);
    return pool;
  };

  async function applyRole(client: any, ctx: { role: 'anon' | 'authenticated' | 'service_role'; sub?: string }): Promise<void> {
    await client.queryArray(`set local role ${ctx.role}`);
    await client.queryArray(
      "select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claim.role',$2,true), set_config('request.jwt.claims',$3,true)",
      [ctx.sub || '', ctx.role, JSON.stringify(roleClaims(ctx))],
    );
  }

  async function withTransaction<T>(ctx: { role: 'anon' | 'authenticated' | 'service_role'; sub?: string }, run: (client: SqlClient) => Promise<T>): Promise<T> {
    const client = await getPool().connect();
    try {
      await client.queryArray('begin');
      await applyRole(client, ctx);
      const sqlClient: SqlClient = {
        async query<R = Record<string, unknown>>(sql: string, params: unknown[] = []) {
          const result = await client.queryObject(sql, params);
          return { rows: result.rows as R[] };
        },
        async setRole(role, sub) {
          await applyRole(client, { role, sub });
        },
      };
      const result = await run(sqlClient);
      await client.queryArray('commit');
      return result;
    } catch (error) {
      try { await client.queryArray('rollback'); } catch { /* preserve the original failure */ }
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    env,
    fetch: fetcher,
    now: options.now,
    async verifyUser(token: string): Promise<AuthUser | null> {
      if (!supabaseUrl || !anonKey || !token || token.length > 8192) return null;
      let response: Response;
      try {
        response = await fetcher(`${supabaseUrl}/auth/v1/user`, {
          method: 'GET',
          headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        });
      } catch {
        throw new Error('AUTH_SERVICE_UNAVAILABLE');
      }
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error('AUTH_SERVICE_UNAVAILABLE');
      const payload = await response.json().catch(() => null) as AuthUser | null;
      if (!payload || typeof payload.id !== 'string' || !payload.id) return null;
      return payload;
    },
    async logout(token: string): Promise<'revoked' | 'invalid' | 'unavailable'> {
      if (!supabaseUrl || !anonKey || !token) return 'invalid';
      try {
        const response = await fetcher(`${supabaseUrl}/auth/v1/logout`, {
          method: 'POST',
          headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        });
        if (response.status === 204 || response.status === 200) return 'revoked';
        if (response.status === 401 || response.status === 403) return 'invalid';
        return 'unavailable';
      } catch {
        return 'unavailable';
      }
    },
    async consumeRateLimit(bucketHash, limit, windowSeconds) {
      return withTransaction({ role: 'service_role' }, async (client) => {
        const { rows } = await client.query<any>(
          'select allowed, retry_after_seconds, remaining from private.consume_api_rate_limit($1, $2, $3)',
          [bucketHash, limit, windowSeconds],
        );
        const row = rows[0];
        if (!row || typeof row.allowed !== 'boolean') throw new Error('RATE_LIMIT_RESULT_INVALID');
        return {
          allowed: row.allowed,
          retryAfterSeconds: Number(row.retry_after_seconds) || 1,
          remaining: Number(row.remaining) || 0,
        };
      });
    },
    withTransaction,
  };
}

export function createGatewayRuntime(env: GatewayEnv, options: RuntimeOptions = {}) {
  return createGateway(createRuntimeDeps(env, options));
}
