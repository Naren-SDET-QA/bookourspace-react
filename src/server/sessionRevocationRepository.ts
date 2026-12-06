import crypto from 'node:crypto';
import type { Pool } from 'pg';

const HASH_DOMAIN = 'BOOKOURSPACE_SESSION_REVOCATION_V1';

export function hashSessionSignature(signature: string): Buffer {
  return crypto.createHash('sha256').update(`${HASH_DOMAIN}:${signature}`, 'utf8').digest();
}

export class SessionRevocationRepository {
  constructor(private readonly pool: Pool) {}

  async isRevoked(signature: string): Promise<boolean> {
    const client = await this.pool.connect();
    try {
      await client.query('begin read only');
      await client.query('set local role service_role');
      await client.query('set local search_path = private, public');
      const result = await client.query(
        `select 1
           from private.application_session_revocations
          where token_signature_hash = $1
            and expires_at > now()
          limit 1`,
        [hashSessionSignature(signature)],
      );
      await client.query('commit');
      return result.rowCount === 1;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async revoke(signature: string, revokedAt: Date, expiresAt: Date): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role service_role');
      await client.query('set local search_path = private, public');
      await client.query(
        `insert into private.application_session_revocations
          (token_signature_hash, revoked_at, expires_at)
         values ($1, $2, $3)
         on conflict (token_signature_hash) do nothing`,
        [hashSessionSignature(signature), revokedAt, expiresAt],
      );
      await client.query('commit');
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async cleanupExpired(limit = 100): Promise<number> {
    const boundedLimit = Math.max(1, Math.min(1000, Math.trunc(limit)));
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      await client.query('set local role service_role');
      await client.query('set local search_path = private, public');
      const result = await client.query(
        `delete from private.application_session_revocations
          where token_signature_hash in (
            select token_signature_hash
              from private.application_session_revocations
             where expires_at <= now()
             order by expires_at asc
             for update skip locked
             limit $1
          )`,
        [boundedLimit],
      );
      await client.query('commit');
      return result.rowCount || 0;
    } catch (error) {
      await client.query('rollback').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
