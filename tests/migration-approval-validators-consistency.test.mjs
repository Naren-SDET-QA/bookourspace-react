import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { validateMigrationApprovals } from '../scripts/validate-migration-approvals.mjs';
import {
  readPendingMigrations,
  validateMigrationApproval,
} from '../scripts/validate-migration-approval.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLURAL = path.join(ROOT, 'scripts/validate-migration-approvals.mjs');
const MUMBAI_INSTALLER = path.join(ROOT, 'supabase/install_mumbai_migrations.sh');

test('both R-6 validators derive the same pending set', () => {
  const pending = readPendingMigrations();
  assert.equal(pending.length, 15, 'authoritative pending set must stay at the reviewed file count');
  const result = validateMigrationApprovals();
  assert.equal(result.pending, pending.length, 'plural validator must check every pending migration');
});

test('both R-6 validators refuse the canonical unapproved state', () => {
  const plural = validateMigrationApprovals();
  assert.equal(plural.ok, false);
  assert.ok(plural.problems.some((problem) => /no per-migration approval evidence file supplied/.test(problem)));

  const first = readPendingMigrations()[0];
  const singular = validateMigrationApproval({ migration: first.file });
  assert.equal(singular.ok, false);
});

test('the aggregate validator enforces one evidence-backed approval per file', (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'r6-aggregate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidencePath = path.join(dir, 'approvals.json');
  writeFileSync(
    evidencePath,
    JSON.stringify({
      target_ref: 'obkfgxjzlscungkhbyvq',
      certifying_preflight: { status: 'PASS' },
      recovery_verification: { status: 'VERIFIED' },
      approvals: [],
    }),
  );
  const result = validateMigrationApprovals({ approvalsPath: evidencePath });
  assert.equal(result.ok, false);
  assert.equal(result.pending, 15);
  // Empty approvals must produce one blocker per pending migration, not one aggregate pass.
  assert.equal(result.problems.length, 15, result.problems.join('\n'));
  assert.ok(result.problems.every((problem) => /no approval for/.test(problem)));
});

test('the plural validator has no hardcoded pending-version list', () => {
  const source = readFileSync(PLURAL, 'utf8');
  assert.doesNotMatch(source, /PENDING_VERSIONS/, 'pending set must come from the reviewed validator');
  assert.match(source, /readPendingMigrations/, 'plural validator must import the authoritative pending set');
  // Guard against a future edit that hardcodes the reviewed versions again.
  const literalVersions = source.match(/'2026\d{10}'/g) ?? [];
  assert.equal(literalVersions.length, 0, 'no migration versions may be hardcoded in the plural validator');
});

test('the Mumbai apply path checks approvals before opening a database connection', () => {
  const installer = readFileSync(MUMBAI_INSTALLER, 'utf8');
  const approvalGuard = installer.indexOf('scripts/validate-migration-approvals.mjs');
  const connectionGuard = installer.indexOf('DATABASE_URL=');
  assert.ok(approvalGuard >= 0, 'Mumbai installer must invoke the approval validator');
  assert.ok(connectionGuard > approvalGuard, 'approval validation must precede DATABASE_URL handling');
});
