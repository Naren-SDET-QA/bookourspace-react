import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DRAFT_SQL = path.join(ROOT, 'supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql');
const DRAFT_DOC = path.join(ROOT, 'docs/release/approvals/R-1-PUBLIC-USAGE-REVISION-DRAFT.md');
const MEMBERSHIP_EVIDENCE = path.join(ROOT, 'docs/release/evidence/hosted-readonly/20261205T183000Z/acl-inventory.txt');

test('R-1 PUBLIC usage revision is narrowly scoped and transactional', () => {
  const sql = readFileSync(DRAFT_SQL, 'utf8');
  assert.match(sql, /^begin;\s*$/m);
  assert.match(sql, /revoke usage on schema extensions from bos_recovery_readonly;/i);
  assert.match(sql, /revoke usage on schema extensions from public;/i);
  assert.match(sql, /raise exception 'POSTCHECK_FAILED: PUBLIC still has extensions USAGE'/i);
  assert.match(sql, /current_setting\('bos\.change_b_public_usage_revision_approved', true\)/i);
  assert.match(sql, /CHANGE_B_NOT_ARMED/);
  assert.ok(
    sql.indexOf("current_setting('bos.change_b_public_usage_revision_approved'") <
      sql.indexOf('revoke usage on schema extensions from public'),
    'the arming gate must precede the PUBLIC revoke',
  );
  assert.match(sql, /raise exception 'POSTCHECK_FAILED: bos_recovery_readonly still has effective extensions USAGE'/i);
  assert.match(sql, /commit;\s*$/m);
  const executable = sql.split(/\r?\n/).filter((line) => !line.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(executable, /^\s*grant\b/im);
  assert.doesNotMatch(executable, /alter\s+(role|default privileges)|drop\s+|create\s+|insert\s+|update\s+|delete\s+/i);
});

test('revision documents explicit role impact and separate rollback approval', () => {
  const doc = readFileSync(DRAFT_DOC, 'utf8');
  for (const role of ['postgres', 'anon', 'authenticated', 'service_role', 'dashboard_user', 'bos_recovery_readonly']) {
    assert.match(doc, new RegExp(`\\b${role}\\b`));
  }
  assert.match(doc, /verify_delivery_otp/);
  assert.match(doc, /create_delivery_otp/);
  assert.match(doc, /rollback.*separately approved|separately approved.*rollback/i);
  assert.match(doc, /provider-managed ACL|provider.*ACL/i);
});

test('all local functions that explicitly use extensions are represented', () => {
  const migrations = [
    'supabase/migrations/20261111190000_universal_delivery_tracking.sql',
    'supabase/migrations/20261111200000_dynamic_service_category_builder.sql',
    'supabase/migrations/20261205140000_authenticated_rpc_search_path_conformance.sql',
  ].map((file) => readFileSync(path.join(ROOT, file), 'utf8')).join('\n');
  for (const fn of ['create_delivery_otp', 'verify_delivery_otp']) assert.match(migrations, new RegExp(`\\b${fn}\\b`));
  assert.match(migrations, /search_path\s*=\s*(?:pg_catalog,\s*)?public,\s*extensions/);
});

test('membership evidence direction is fail-closed and not inverted', () => {
  const evidence = readFileSync(MEMBERSHIP_EVIDENCE, 'utf8');
  assert.match(evidence, /"granted_role": "bos_recovery_readonly"/);
  assert.match(evidence, /"member": "postgres"/);
  assert.match(evidence, /"inherit_option": false/);
  assert.match(evidence, /"set_option": false/);
  assert.match(evidence, /"admin_option": true/);
  assert.doesNotMatch(evidence, /"granted_role": "postgres"[^\n]*"member": "bos_recovery_readonly"/);
});
