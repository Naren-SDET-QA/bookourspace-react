import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RECORD = readFileSync(
  path.join(ROOT, 'docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md'),
  'utf8',
);
const CHANGE_A_SQL = path.join(
  ROOT,
  'supabase/recovery/recovery_role_membership_containment_change_a.sql',
);
const CHANGE_B_SQL = path.join(
  ROOT,
  'supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql',
);

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

test('the fresh Change A/B approvals pin the current artifacts', () => {
  const fresh = RECORD.slice(RECORD.indexOf('## 10.'));
  const pinned = [...fresh.matchAll(/\|\s*SQL SHA-256\s*\|\s*`([a-f0-9]{64})`\s*\|/g)]
    .map((match) => match[1]);
  assert.equal(pinned.length, 2, 'the fresh sections must pin exactly two amended artifacts');
  assert.equal(pinned[0], sha256(CHANGE_A_SQL), 'Change A artifact drifted from its approval');
  assert.equal(pinned[1], sha256(CHANGE_B_SQL), 'Change B artifact drifted from its approval');
});

test('the fresh approvals name their references, window and target', () => {
  assert.match(RECORD, /CHG-R1-20261208-04/);
  assert.match(RECORD, /CHG-R1-20261208-05/);
  assert.match(RECORD, /2026-12-08T09:00:00\+05:30/);
  assert.match(RECORD, /2026-12-08T13:00:00\+05:30/);
  assert.match(RECORD, /`obkfgxjzlscungkhbyvq` only/);
});

test('amendment scopes stay separate and self-guarded', () => {
  const executable = (text) => text.split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('--')).join('\n');
  const changeA = executable(readFileSync(CHANGE_A_SQL, 'utf8'));
  const changeB = executable(readFileSync(CHANGE_B_SQL, 'utf8'));
  assert.doesNotMatch(changeA, /\bcli_login_postgres\b/i);
  assert.match(changeA, /bos\.change_a_membership_containment_approved/);
  assert.match(changeB, /bos\.change_b_public_usage_revision_approved/);
  assert.doesNotMatch(changeB, /\bcli_login_postgres\b/i);
});
