import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_REGISTER_PATH,
  MANIFEST_PATH,
  REPO_ROOT,
  TARGET_REF,
  readPendingMigrations,
  validateMigrationApproval,
} from '../scripts/validate-migration-approval.mjs';

const GUARD = path.join(REPO_ROOT, 'scripts/validate-migration-approval.mjs');
const CANONICAL_REGISTER = fs.readFileSync(DEFAULT_REGISTER_PATH, 'utf8');
const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
const PENDING = readPendingMigrations();

const shaFor = (file) => MANIFEST.migrations.find((migration) => migration.file === file)?.sha256;
const iso = (msFromNow) => new Date(Date.now() + msFromNow).toISOString();

function approvalFor(migration, overrides = {}) {
  const sha256 = shaFor(migration.file);
  return {
    version: migration.version,
    file: migration.file,
    sha256,
    decision: 'APPROVED',
    change_ref: `CHG-${migration.version}`,
    approver: 'Dana Owner — Platform Owner',
    approved_at: iso(-2 * 60 * 60 * 1000),
    window_start: iso(-60 * 60 * 1000),
    window_end: iso(60 * 60 * 1000),
    scope: `single-file apply: ${migration.file} @ ${sha256}`,
    conditions: 'none',
    ...overrides,
  };
}

function evidence(approvals, overrides = {}) {
  return {
    target_ref: TARGET_REF,
    certifying_preflight: { status: 'PASS', captured_at: iso(-2 * 60 * 60 * 1000), evidence: 'certifying-preflight.txt' },
    recovery_verification: { status: 'VERIFIED', recovery_point: '2026-12-05T02:38:54Z', evidence: 'restore-rehearsal.txt' },
    approvals,
    ...overrides,
  };
}

function registerWith(approval) {
  const entry = `- ${approval.version} — ${approval.change_ref} — APPROVED by ${approval.approver} on ${approval.approved_at} — sha256 ${approval.sha256} (single-file apply).`;
  // The canonical register records a real R-1 approval now; replace it so the
  // fixture register holds only the migration entry under test.
  return CANONICAL_REGISTER
    .replace(/^- R-1 — .*$/m, entry)
    .replace('- None. No restricted operation was performed.', entry);
}

function fixtures(t, { approvals, registerText } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r6-approval-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const approvalsPath = path.join(dir, 'approvals.json');
  const registerPath = path.join(dir, 'register.md');
  if (approvals !== null) fs.writeFileSync(approvalsPath, JSON.stringify(approvals));
  fs.writeFileSync(registerPath, registerText ?? registerWith(approvalFor(PENDING[0])));
  return { approvalsPath, registerPath };
}

function validate(migration, options) {
  return validateMigrationApproval({ migration, ...options });
}

test('missing approval evidence refuses every migration', (t) => {
  const paths = fixtures(t, { approvals: null });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Approval evidence file/.test(blocker)));
});

test('a PREPARED/blank approval is refused', (t) => {
  const approval = approvalFor(PENDING[0], { decision: 'PREPARED' });
  const paths = fixtures(t, { approvals: evidence([approval]), registerText: registerWith(approval) });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Approval decision APPROVED/.test(blocker)));
});

test('a hash mismatch is refused', (t) => {
  const approval = approvalFor(PENDING[0], { sha256: 'deadbeef'.repeat(8) });
  const paths = fixtures(t, { approvals: evidence([approval]), registerText: registerWith(approval) });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /pins the working-tree hash/.test(blocker)));
});

test('a wrong target project is refused', (t) => {
  const approval = approvalFor(PENDING[0]);
  const paths = fixtures(t, {
    approvals: evidence([approval], { target_ref: 'not-the-project' }),
    registerText: registerWith(approval),
  });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Canonical target identity/.test(blocker)));
});

test('a missing register entry is refused', (t) => {
  const approval = approvalFor(PENDING[0]);
  const paths = fixtures(t, { approvals: evidence([approval]), registerText: CANONICAL_REGISTER });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Approval register entry/.test(blocker)));
});

test('an expired approval window is refused', (t) => {
  const approval = approvalFor(PENDING[0], {
    window_start: iso(-48 * 60 * 60 * 1000),
    window_end: iso(-24 * 60 * 60 * 1000),
  });
  const paths = fixtures(t, { approvals: evidence([approval]), registerText: registerWith(approval) });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /window is current/.test(blocker)));
});

test('a failing certifying preflight refuses authorization', (t) => {
  const approval = approvalFor(PENDING[0]);
  const paths = fixtures(t, {
    approvals: evidence([approval], { certifying_preflight: { status: 'FAIL' } }),
    registerText: registerWith(approval),
  });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Certifying preflight PASS/.test(blocker)));
});

test('duplicate approvals for one migration are refused', (t) => {
  const approval = approvalFor(PENDING[0]);
  const paths = fixtures(t, { approvals: evidence([approval, { ...approval }]), registerText: registerWith(approval) });
  const result = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /duplicate approvals/.test(blocker)));
});

test('one approval cannot authorize another migration', (t) => {
  const approvalA = approvalFor(PENDING[0]);
  const paths = fixtures(t, { approvals: evidence([approvalA]), registerText: registerWith(approvalA) });
  const allowed = validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(allowed.ok, true, allowed.blockers.join('\n'));
  const refused = validate(PENDING[1].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(refused.ok, false);
  assert.ok(refused.blockers.some((blocker) => /no approval for/.test(blocker)));
});

test('a migration outside the pending set is refused (set drift)', (t) => {
  const paths = fixtures(t, { approvals: evidence([]), registerText: CANONICAL_REGISTER });
  const appliedFile = 'supabase/migrations/20261127170000_business_backfill_review_server_only.sql';
  const result = validate(appliedFile, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /not in the current pending set/.test(blocker)));
});

test('each migration can be authorized independently, one file only', (t) => {
  const approvalA = approvalFor(PENDING[0]);
  const approvalB = approvalFor(PENDING[1]);
  const entryLine = (approval) =>
    `- ${approval.version} — ${approval.change_ref} — APPROVED by ${approval.approver} on ${approval.approved_at} — sha256 ${approval.sha256} (single-file apply).`;
  const registerText = CANONICAL_REGISTER
    .replace(/^- R-1 — .*$/m, `${entryLine(approvalB)}\n${entryLine(approvalA)}`)
    .replace('- None. No restricted operation was performed.', `${entryLine(approvalB)}\n${entryLine(approvalA)}`);
  const paths = fixtures(t, { approvals: evidence([approvalA, approvalB]), registerText });
  assert.equal(validate(PENDING[0].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath }).ok, true);
  assert.equal(validate(PENDING[1].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath }).ok, true);
  const unauthorised = validate(PENDING[2].file, { approvalsPath: paths.approvalsPath, registerPath: paths.registerPath });
  assert.equal(unauthorised.ok, false);
});

test('CLI authorizes one file and refuses without evidence', (t) => {
  const approval = approvalFor(PENDING[0]);
  const paths = fixtures(t, { approvals: evidence([approval]), registerText: registerWith(approval) });
  const allowed = spawnSync(
    process.execPath,
    [GUARD, '--migration', PENDING[0].file, '--approvals', paths.approvalsPath, '--register', paths.registerPath],
    { encoding: 'utf8' },
  );
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.match(allowed.stdout, /authorized FOR THIS FILE ONLY/);

  const refused = spawnSync(process.execPath, [GUARD, '--migration', PENDING[0].file], { encoding: 'utf8' });
  assert.equal(refused.status, 2);
  assert.doesNotMatch(refused.stdout, /authorized/);
});
