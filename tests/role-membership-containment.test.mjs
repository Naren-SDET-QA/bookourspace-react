import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(path.join(ROOT, 'supabase/recovery/role_membership_containment.sql'), 'utf8');

test('membership containment is inert unless explicitly armed', () => {
  assert.match(SQL, /current_setting\('bos\.role_membership_containment_approved', true\)/);
  assert.match(SQL, /v_allow is distinct from 'yes'/);
  assert.ok(SQL.indexOf('revoke bos_recovery_readonly from postgres') > SQL.indexOf("v_allow is distinct from 'yes'"));
  assert.ok(SQL.indexOf('revoke cli_login_postgres from postgres') > SQL.indexOf("v_allow is distinct from 'yes'"));
});

test('containment does not handle passwords or secrets', () => {
  assert.doesNotMatch(SQL, /password\s+['"]/i);
  assert.doesNotMatch(SQL, /PGPASSWORD\s*=/i);
  assert.doesNotMatch(SQL, /secret|token|passfile/i);
});

test('containment requires database-owner execution and verifies both memberships', () => {
  assert.match(SQL, /current_user <> 'postgres'/);
  assert.match(SQL, /unsafe membership\(s\) remain/);
  assert.match(SQL, /cli_login_postgres still has LOGIN/);
  assert.match(SQL, /begin read only;/);
  assert.match(SQL, /rollback;/);
});
