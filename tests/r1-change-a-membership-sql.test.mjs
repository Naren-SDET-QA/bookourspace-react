import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(
  path.join(ROOT, 'supabase/recovery/recovery_role_membership_containment_change_a.sql'),
  'utf8',
);
const executable = SQL.split(/\r?\n/).filter((line) => !line.trim().startsWith('--')).join('\n');

test('Change A revokes exactly the recovery membership, never the R-4 incident role', () => {
  assert.equal((executable.match(/revoke\s+bos_recovery_readonly\s+from\s+postgres/gi) ?? []).length, 1);
  assert.doesNotMatch(executable, /\bcli_login_postgres\b/i);
  assert.doesNotMatch(executable, /^\s*grant\b/im);
});

test('Change A is inert unless armed and requires the database owner', () => {
  assert.match(SQL, /current_setting\('bos\.change_a_membership_containment_approved', true\)/);
  assert.match(SQL, /CHANGE_A_NOT_ARMED/);
  assert.match(SQL, /current_user <> 'postgres'/);
  assert.ok(
    SQL.indexOf('revoke bos_recovery_readonly from postgres') > SQL.indexOf('CHANGE_A_NOT_ARMED'),
    'the revoke must come after the arming gate',
  );
});

test('Change A is transactional and verifies the post-state', () => {
  assert.match(executable, /^begin;$/m);
  assert.match(executable, /^commit;$/m);
  assert.match(SQL, /CHANGE_A_NO_MEMBERSHIP/);
  assert.match(SQL, /POSTCHECK_FAILED: postgres still holds bos_recovery_readonly/);
});

test('Change A handles no passwords or secrets', () => {
  assert.doesNotMatch(SQL, /password\s+['"]/i);
  assert.doesNotMatch(SQL, /PGPASSWORD\s*=/i);
  assert.doesNotMatch(SQL, /secret|token|passfile/i);
});
