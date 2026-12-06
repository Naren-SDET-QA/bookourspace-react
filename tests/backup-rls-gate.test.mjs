import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = readFileSync(path.join(ROOT, 'supabase', 'tests', 'backup_production_readonly.sh'), 'utf8');

test('BYPASSRLS alone is not treated as backup authorization', () => {
  const approvedRole = SCRIPT.indexOf('BOS_BACKUP_APPROVED_ROLE');
  const identityPsql = SCRIPT.indexOf('=== 0. identity / read-only preflight');
  assert.ok(approvedRole > 0, 'the approved role requirement must exist');
  assert.ok(identityPsql > 0);
  assert.ok(
    SCRIPT.indexOf('BOS_BACKUP_APPROVED_ROLE is not set') < identityPsql,
    'the approved-role check must run before any connection',
  );
  assert.match(SCRIPT, /BYPASSRLS alone is not authorization/);
});

test('an explicitly approved RLS strategy is required and must match the role', () => {
  assert.match(SCRIPT, /BOS_BACKUP_RLS_STRATEGY/);
  assert.match(SCRIPT, /bypassrls-approved\|superuser-approved/);
  assert.match(SCRIPT, /strategy superuser-approved requires a superuser role/);
  assert.match(SCRIPT, /strategy bypassrls-approved requires BYPASSRLS without superuser/);
  assert.match(SCRIPT, /connected role '\$ROLE_NAME' is not the approved backup role/);
});

test('least privilege is enforced for the backup role', () => {
  assert.match(SCRIPT, /CREATEROLE\/CREATEDB\/REPLICATION, which a backup never needs/);
  assert.match(SCRIPT, /BOS_BACKUP_ALLOW_PRIVILEGED_ROLE=1/);
});

test('the gate runs before the dump and fails closed with exit 3', () => {
  const gate = SCRIPT.indexOf('backup role attribute preflight');
  const dump = SCRIPT.indexOf('=== 1. dump (read-only, $label) ===');
  assert.ok(gate > 0 && dump > gate, 'attribute checks must precede pg_dump');
  const gateSection = SCRIPT.slice(gate, dump);
  assert.match(gateSection, /return 3/);
  assert.match(gateSection, /No dump was taken/);
  assert.match(gateSection, /rls_complete=yes/);
});

test('identity gate proves read-only transaction and TLS before any dump', () => {
  const identity = SCRIPT.slice(
    SCRIPT.indexOf('=== 0. identity / read-only preflight'),
    SCRIPT.indexOf('=== 0b. backup role attribute preflight'),
  );
  assert.match(identity, /begin read only/);
  assert.match(identity, /current_setting\('transaction_read_only'\)/);
  assert.match(identity, /pg_stat_ssl/);
  assert.match(identity, /\[ \"\$transaction_read_only\" = 'on' \]/);
  assert.match(identity, /\[ \"\$tls_enabled\" = 't' \]/);
  assert.match(identity, /psql \"\$url\" -X -A -t -q -w/);
  assert.match(SCRIPT, /pg_dump -w \"\$url\"/);
});

test('the local self-test sets its own role defaults without affecting hosted runs', () => {
  const selfTest = SCRIPT.slice(SCRIPT.indexOf('=== SELF-TEST'), SCRIPT.indexOf('Guarded real run'));
  assert.match(selfTest, /BOS_BACKUP_APPROVED_ROLE="\$\{BOS_BACKUP_APPROVED_ROLE:-postgres\}"/);
  assert.match(selfTest, /BOS_BACKUP_RLS_STRATEGY="\$\{BOS_BACKUP_RLS_STRATEGY:-superuser-approved\}"/);
  assert.doesNotMatch(
    SCRIPT.slice(SCRIPT.indexOf('Guarded real run')),
    /BOS_BACKUP_APPROVED_ROLE:-postgres/,
    'hosted path must never default the approved role',
  );
});

test('documentation states the completeness rule', () => {
  assert.match(SCRIPT, /BYPASSRLS is necessary but never authorization/);
  assert.match(SCRIPT, /fails closed \(exit 3\) before any connection/);
});

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';

const VERIFIER = path.join(ROOT, 'supabase', 'tests', 'verify_backup_archive.sh');

function archiveWith(extraLines) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'bos-archive-probe.'));
  writeFileSync(
    path.join(dir, 'identity-preflight.txt'),
    ['project_ref=obkfgxjzlscungkhbyvq', 'session_read_only=on', ...extraLines].join('\n') + '\n',
  );
  return dir;
}

test('the archive verifier refuses completeness without RLS provenance', () => {
  const dir = archiveWith([]);
  try {
    const run = spawnSync('bash', [VERIFIER, dir, 'obkfgxjzlscungkhbyvq'], { encoding: 'utf8' });
    const output = `${run.stdout}${run.stderr}`;
    assert.equal(run.status, 1, 'an archive with unproven coverage must not verify');
    assert.match(output, /row coverage is unproven/);
    assert.match(output, /no approved backup role/);
    assert.match(output, /no approved RLS strategy/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the archive verifier accepts an archive that records approved provenance', () => {
  const dir = archiveWith([
    'backup_role=bos_recovery_readonly',
    'rls_strategy=bypassrls-approved',
    'rls_complete=yes',
  ]);
  try {
    const run = spawnSync('bash', [VERIFIER, dir, 'obkfgxjzlscungkhbyvq'], { encoding: 'utf8' });
    const output = `${run.stdout}${run.stderr}`;
    assert.doesNotMatch(output, /row coverage is unproven/);
    assert.doesNotMatch(output, /no approved backup role/);
    assert.doesNotMatch(output, /no approved RLS strategy/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
