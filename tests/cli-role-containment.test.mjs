import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(path.join(ROOT, 'supabase', 'recovery', 'cli_login_role_containment.sql'), 'utf8');

test('containment SQL is inert unless explicitly armed', () => {
  assert.match(SQL, /current_setting\('bos\.containment_approved', true\)/);
  const guard = SQL.indexOf("v_allow is distinct from 'yes'");
  const alter = SQL.indexOf("alter role cli_login_postgres nologin");
  assert.ok(guard > 0, 'the arming guard must exist');
  assert.ok(alter > guard, 'ALTER ROLE must appear after the arming guard');
});

test('containment SQL never carries or sets a password', () => {
  assert.doesNotMatch(SQL, /alter\s+role\s+\S+\s+password/i);
  assert.doesNotMatch(SQL, /PGPASSWORD\s*=/);
  assert.doesNotMatch(SQL, /password\s+'[^']+'/i);
});

test('role evidence is collected in a read-only transaction', () => {
  assert.match(SQL, /begin read only;/);
  assert.match(SQL, /rollback;/);
  assert.match(SQL, /pg_auth_members/);
  assert.match(SQL, /pg_stat_activity/);
  assert.match(SQL, /pg_shdepend/);
  assert.match(SQL, /aclexplode/);
});

test('the containment script documents rotation as a separate owner step', () => {
  assert.match(SQL, /\\password cli_login_postgres/);
  assert.match(SQL, /rotate or drop the role/i);
});
