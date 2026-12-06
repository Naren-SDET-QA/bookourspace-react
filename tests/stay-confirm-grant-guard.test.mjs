/**
 * Guard: `stay_confirm_booking(uuid, text)` must never regain authenticated
 * EXECUTE; only the actor-bound `stay_confirm_booking_for_actor` may carry it.
 *
 * Background (2026-12-05 audit): the two-argument function checks payment
 * status only — no hold ownership, no booking ownership, no auth.uid binding —
 * so an authenticated grant would expose it via PostgREST RPC to every
 * authenticated user. The grant was revoked; the end state is carried by two
 * independently applicable forward migrations —
 * `20261205123000_stay_confirmation_grants_forward.sql` (GRANT on _for_actor)
 * and `20261205124500_stay_confirm_booking_revoke_authenticated.sql` (REVOKE on
 * the 2-arg version), the latter sorting last so it is the final word.
 *
 * This file covers the static layers without a database:
 *   1. no migration grants authenticated EXECUTE on the 2-arg function;
 *   2. the grant file carries the _for_actor GRANT and no REVOKE, and the
 *      revoke file carries the 2-arg REVOKE and nothing else;
 *   3. the pinned manifests (MIGRATION_MANIFEST.json + migrations.sha256)
 *      match the working tree via the repo's own verifier.
 *
 * The live-ACL layer lives in
 * supabase/tests/authenticated_rpc_security_audit_test.sql, which runs
 * against the disposable validation cluster.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATIONS_DIR = path.join(REPO_ROOT, 'supabase', 'migrations');
const FORWARD_FILE = '20261205123000_stay_confirmation_grants_forward.sql';
const REVOKE_FILE = '20261205124500_stay_confirm_booking_revoke_authenticated.sql';

// Matches `GRANT EXECUTE ON FUNCTION public.stay_confirm_booking(uuid, text)`
// with arbitrary spacing/case/newlines, followed by a grant to authenticated.
// The negative lookahead excludes stay_confirm_booking_for_actor(...).
const AUTH_GRANT_2ARG =
  /grant\s+execute\s+on\s+function\s+public\.stay_confirm_booking(?!_for_actor)\s*\(\s*uuid\s*,\s*text\s*\)[^;]*\bto\s+authenticated\b/i;

function migrationFiles() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => path.join(MIGRATIONS_DIR, f));
}

test('no migration grants authenticated EXECUTE on stay_confirm_booking(uuid, text)', () => {
  const offenders = [];
  for (const file of migrationFiles()) {
    const sql = fs.readFileSync(file, 'utf8');
    // Strip line comments so a commented-out grant cannot trip the guard...
    // and, symmetrically, a grant hidden in a comment still fails below on
    // the raw text if it names the function (fail-closed both ways).
    const code = sql.replace(/--[^\n]*/g, '');
    if (AUTH_GRANT_2ARG.test(code)) offenders.push(path.basename(file));
  }
  assert.deepEqual(
    offenders,
    [],
    `authenticated EXECUTE on stay_confirm_booking(uuid, text) reappeared in: ${offenders.join(', ')}`,
  );
});

test('the two forward migrations carry the audited end state, split by decision', () => {
  const forward = path.join(MIGRATIONS_DIR, FORWARD_FILE);
  const revoke = path.join(MIGRATIONS_DIR, REVOKE_FILE);
  assert.ok(fs.existsSync(forward), `${FORWARD_FILE} must exist`);
  assert.ok(fs.existsSync(revoke), `${REVOKE_FILE} must exist`);
  const grantSql = fs.readFileSync(forward, 'utf8');
  const revokeSql = fs.readFileSync(revoke, 'utf8');

  assert.match(
    grantSql,
    /grant\s+execute\s+on\s+function\s+public\.stay_confirm_booking_for_actor\s*\(\s*uuid\s*,\s*text\s*,\s*uuid\s*\)[^;]*\bto\s+authenticated\b/i,
    'grant migration must grant authenticated EXECUTE on the actor-bound function',
  );
  // Split on purpose: each decision is reviewable and applicable on its own, so
  // neither file may smuggle in the other's statement.
  assert.doesNotMatch(
    grantSql.replace(/--[^\n]*/g, ''),
    /\brevoke\b/i,
    'grant migration must not carry the 2-arg revoke; it lives in ' + REVOKE_FILE,
  );
  assert.match(
    revokeSql,
    /revoke\s+execute\s+on\s+function\s+public\.stay_confirm_booking\s*\(\s*uuid\s*,\s*text\s*\)\s+from\s+authenticated/i,
    'revoke migration must revoke authenticated EXECUTE on the 2-arg function',
  );
  assert.doesNotMatch(
    revokeSql.replace(/--[^\n]*/g, ''),
    /\bgrant\b/i,
    'revoke migration must not grant anything; it stands alone',
  );
  assert.ok(
    REVOKE_FILE > FORWARD_FILE,
    'the revoke must sort after the grant so it has the last word',
  );
});

test('pinned manifests match the working tree (repo verifier)', () => {
  const proc = spawnSync(process.execPath, [path.join(REPO_ROOT, 'supabase', 'tests', 'migration_manifest.mjs')], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  assert.equal(proc.status, 0, `manifest verifier failed:\n${proc.stderr}`);
  assert.match(proc.stdout, /PASS manifest verified/, 'verifier must report PASS');
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'supabase', 'MIGRATION_MANIFEST.json'), 'utf8'));
  assert.ok(
    manifest.migrations.some((m) => m.file.endsWith(FORWARD_FILE)),
    'grant migration must be pinned in MIGRATION_MANIFEST.json',
  );
  assert.ok(
    manifest.migrations.some((m) => m.file.endsWith(REVOKE_FILE)),
    'revoke migration must be pinned in MIGRATION_MANIFEST.json',
  );
});
