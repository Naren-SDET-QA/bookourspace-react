import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(
  path.join(ROOT, 'supabase/recovery/recovery_role_least_privilege_remediation.sql'),
  'utf8',
);

test('remediation is inert unless explicitly armed in the same session', () => {
  assert.match(SQL, /current_setting\('bos\.recovery_role_least_privilege_approved', true\)/);
  assert.match(SQL, /v_allow is distinct from 'yes'/);
  const armedAt = SQL.indexOf("v_allow is distinct from 'yes'");
  for (const revoke of [
    'revoke select on all tables in schema auth from bos_recovery_readonly',
    'alter default privileges in schema auth revoke select on tables from bos_recovery_readonly',
    'alter default privileges in schema storage revoke select on tables from bos_recovery_readonly',
    'revoke usage on schema extensions from bos_recovery_readonly',
  ]) {
    assert.ok(SQL.indexOf(revoke) > armedAt, `${revoke} must run only after the arming gate`);
  }
});

test('remediation removes only the documented drift and adds no privilege', () => {
  assert.match(SQL, /revoke select on all tables in schema auth from bos_recovery_readonly/);
  assert.match(SQL, /alter default privileges in schema auth revoke select on tables from bos_recovery_readonly/);
  assert.match(SQL, /alter default privileges in schema storage revoke select on tables from bos_recovery_readonly/);
  assert.match(SQL, /revoke usage on schema extensions from bos_recovery_readonly/);
  // No GRANT statement may appear anywhere: this file may only reduce privilege.
  assert.doesNotMatch(SQL, /^\s*grant\b/im);
  // Only the recovery role may be touched.
  const revokeLines = SQL.split('\n').filter((line) => /revoke/i.test(line));
  for (const line of revokeLines) {
    assert.match(line, /bos_recovery_readonly/);
    assert.doesNotMatch(line, /postgres\b|public\b|anon\b|authenticated\b|service_role\b/);
  }
});

test('remediation requires database-owner execution and never changes roles or data', () => {
  assert.match(SQL, /current_user <> 'postgres'/);
  assert.doesNotMatch(SQL, /drop role/i);
  assert.doesNotMatch(SQL, /alter role/i);
  assert.doesNotMatch(SQL, /create role/i);
  assert.doesNotMatch(SQL, /^\s*(insert|update|delete|truncate)\b/im);
});

test('remediation carries postchecks for every drift class and the intended scope', () => {
  assert.match(SQL, /POSTCHECK_FAILED: % auth relation grant\(s\) remain/);
  assert.match(SQL, /POSTCHECK_FAILED: % default privilege row\(s\) remain in auth\/storage/);
  assert.match(SQL, /POSTCHECK_FAILED: intended public default SELECT was lost/);
  assert.match(SQL, /POSTCHECK_FAILED: USAGE on schema extensions remains/);
  assert.match(SQL, /POSTCHECK_FAILED: % public table\(s\) lost SELECT/);
  assert.match(SQL, /POSTCHECK_FAILED: % public table\(s\) became writable/);
  assert.match(SQL, /POSTCHECK_FAILED: storage\.buckets\/storage\.objects SELECT was lost/);
  assert.match(SQL, /POSTCHECK_FAILED: role attributes are not the approved set/);
  assert.match(SQL, /POSTCHECK_FAILED: role is a member of % role\(s\)/);
});

test('remediation is atomic, read-only for Phase A, and secret-free', () => {
  assert.match(SQL, /begin read only;/);
  assert.match(SQL, /rollback;/);
  assert.match(SQL, /^\s*begin;/im);
  assert.match(SQL, /^\s*commit;/im);
  assert.ok(SQL.indexOf('begin;') < SQL.indexOf('commit;'));
  assert.doesNotMatch(SQL, /password\s+['"]/i);
  assert.doesNotMatch(SQL, /PGPASSWORD\s*=/i);
  assert.doesNotMatch(SQL, /secret|token|passfile/i);
  assert.doesNotMatch(SQL, /postgres(ql)?:\/\//i);
});
