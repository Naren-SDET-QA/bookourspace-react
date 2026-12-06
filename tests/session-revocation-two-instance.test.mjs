import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import {
  SessionRevocationRepository,
  hashSessionSignature,
} from '../src/server/sessionRevocationRepository.ts';

const url = String(process.env.BOS_SESSION_REVOCATION_TEST_DATABASE_URL || '').trim();

test('two repositories share durable revocation without raw signatures', { skip: !url }, async () => {
  const poolA = new Pool({ connectionString: url, max: 2 });
  const poolB = new Pool({ connectionString: url, max: 2 });
  try {
    const repoA = new SessionRevocationRepository(poolA);
    const repoB = new SessionRevocationRepository(poolB);
    const signature = 'a'.repeat(64);
    assert.equal(await repoB.isRevoked(signature), false);
    await repoA.revoke(signature, new Date(), new Date(Date.now() + 60_000));
    assert.equal(await repoB.isRevoked(signature), true);
    await repoA.revoke(signature, new Date(), new Date(Date.now() + 60_000));
    const stored = await poolB.query(
      `select encode(token_signature_hash, 'hex') as hash, expires_at > now() as live
         from private.application_session_revocations
        where token_signature_hash = $1`,
      [hashSessionSignature(signature)],
    );
    assert.equal(stored.rowCount, 1);
    assert.equal(stored.rows[0].live, true);
    assert.notEqual(stored.rows[0].hash, signature);
  } finally {
    await poolA.end();
    await poolB.end();
  }
});
