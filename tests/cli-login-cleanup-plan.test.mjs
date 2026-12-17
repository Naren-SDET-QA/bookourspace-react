import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERIFY = readFileSync(
  path.join(ROOT, 'supabase/recovery/cli_login_postgres_independent_verification.sql'),
  'utf8',
);
const CLEANUP = readFileSync(
  path.join(ROOT, 'supabase/recovery/cli_login_postgres_cleanup_plan.sql'),
  'utf8',
);

test('independent verification is read-only and never prints a password hash', () => {
  assert.match(VERIFY, /begin read only;/);
  assert.match(VERIFY, /rollback;/);
  assert.match(VERIFY, /password_null/);
  assert.match(VERIFY, /password_present/);
  assert.doesNotMatch(VERIFY, /a\.rolpassword(?!\s+is)/);
  assert.doesNotMatch(VERIFY, /alter\s+role/i);
  assert.doesNotMatch(VERIFY, /drop\s+role/i);
  assert.doesNotMatch(VERIFY, /revoke\s+/i);
});

test('cleanup plan is inert unless armed and uses the correct revoke direction', () => {
  const executable = CLEANUP.split(/\r?\n/).filter((line) => !line.trim().startsWith('--')).join('\n');
  assert.match(CLEANUP, /current_setting\('bos\.cli_login_cleanup_approved', true\)/);
  assert.match(CLEANUP, /current_setting\('bos\.cli_login_drop_approved', true\)/);
  const cleanupGuard = executable.indexOf("v_allow is distinct from 'yes'");
  const revoke = executable.indexOf('revoke postgres from cli_login_postgres');
  const drop = executable.indexOf('drop role cli_login_postgres');
  assert.ok(cleanupGuard > 0);
  assert.ok(revoke > cleanupGuard, 'REVOKE must follow the cleanup arming guard');
  assert.ok(drop > revoke, 'DROP ROLE must follow the membership revoke');
  assert.doesNotMatch(executable, /revoke\s+cli_login_postgres\s+from\s+postgres/i);
  assert.match(executable, /alter role cli_login_postgres nologin/);
  assert.match(executable, /alter role cli_login_postgres connection limit 0/);
  assert.match(executable, /alter role cli_login_postgres password null/);
});

test('cleanup plan never embeds a password secret', () => {
  assert.doesNotMatch(CLEANUP, /password\s+'[^']+'/i);
  assert.doesNotMatch(CLEANUP, /PGPASSWORD/);
  assert.doesNotMatch(VERIFY, /PGPASSWORD/);
});

test('drop requires both arming flags and a missing membership', () => {
  assert.match(CLEANUP, /CLI_LOGIN_DROP_REQUIRES_CLEANUP_ARM/);
  assert.match(CLEANUP, /CLI_LOGIN_DROP_BLOCKED: postgres membership still present/);
  assert.match(CLEANUP, /CLI_LOGIN_CLEANUP_BLOCKED: % live session/);
});
