import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_SQL_PATH,
  EXPECTED_BEFORE_STATE,
  PINNED_SQL_SHA256,
  TARGET_REF,
  prepareR1Remediation,
} from '../scripts/prepare-r1-remediation.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GUARD = path.join(REPO_ROOT, 'scripts/prepare-r1-remediation.mjs');
const CANONICAL_RECORD = fs.readFileSync(
  path.join(REPO_ROOT, 'docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md'),
  'utf8',
);
const CANONICAL_REGISTER = fs.readFileSync(
  path.join(REPO_ROOT, 'BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md'),
  'utf8',
);

const CHANGE_REF = 'CHG-R1-2026-001';
const BLOCK = {
  'R-1 Decision': 'APPROVED',
  'Change reference': CHANGE_REF,
  Approver: 'Dana Owner — Platform Owner',
  'Approval date/time': '2026-12-06T10:00+05:30',
  'Execution window': '2026-12-06T10:00+05:30 to 2026-12-06T11:00+05:30',
  'Conditions/exclusions': 'none',
  'Signature/record link': 'https://records.example.invalid/r1-signoff',
};

function approvedRecord() {
  return CANONICAL_RECORD.split('\n')
    .map((line) => {
      if (/^\| \*\*Record status\*\*/.test(line)) {
        return '| **Record status** | **APPROVED — owner-completed (test fixture).** |';
      }
      const cells = line.split('|');
      if (line.trim().startsWith('|') && cells.length === 5 && /^\s*\d+\s*$/.test(cells[1])) {
        const id = Number(cells[1]);
        const value = [BLOCK['R-1 Decision'], BLOCK['Change reference'], BLOCK.Approver,
          BLOCK['Approval date/time'], BLOCK['Execution window'], BLOCK['Conditions/exclusions']][id - 1];
        if (value) {
          cells[3] = ` ${value} `;
          return cells.join('|');
        }
        if (id >= 7 && id <= 12) {
          cells[3] = ' ☑ ';
          return cells.join('|');
        }
      }
      if (line.startsWith('R-1 Decision:')) return `R-1 Decision:            ${BLOCK['R-1 Decision']}   (APPROVED / DENIED)`;
      for (const [label, value] of Object.entries(BLOCK)) {
        if (line.startsWith(`${label}:`)) return `${label}: ${value}`;
      }
      if (/^Confirmations 7[–-]12:/.test(line)) {
        return 'Confirmations 7–12:      ☑ ☑ ☑ ☑ ☑ ☑ (all required)';
      }
      return line;
    })
    .join('\n');
}

const APPROVED_ENTRY = `- R-1 — ${CHANGE_REF} — APPROVED by Dana Owner — Platform Owner on 2026-12-06T10:00+05:30 (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md).`;

function approvedRegister() {
  return CANONICAL_REGISTER
    .replace(/^- R-1 — .*$/m, APPROVED_ENTRY)
    .replace('- None. No restricted operation was performed.', APPROVED_ENTRY);
}

const VALID_GATE1 = {
  target_ref: TARGET_REF,
  sql_sha256: PINNED_SQL_SHA256,
  captured_at: '2026-12-06T10:05:00+05:30',
  before_state: { ...EXPECTED_BEFORE_STATE },
};

function makeFixtures(t, overrides = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r1-guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const recordPath = path.join(dir, 'record.md');
  const registerPath = path.join(dir, 'register.md');
  const sqlPath = path.join(dir, 'remediation.sql');
  const gate1Path = path.join(dir, 'gate1.json');
  fs.writeFileSync(recordPath, overrides.recordText ?? approvedRecord());
  fs.writeFileSync(registerPath, overrides.registerText ?? approvedRegister());
  fs.writeFileSync(sqlPath, overrides.sqlText ?? fs.readFileSync(DEFAULT_SQL_PATH, 'utf8'));
  fs.writeFileSync(gate1Path, JSON.stringify(overrides.gate1 ?? VALID_GATE1));
  return { recordPath, registerPath, sqlPath, gate1Path };
}

test('the canonical approved record still cannot produce an armed payload without Gate 1 evidence', () => {
  const result = prepareR1Remediation({ gate1EvidencePath: null });
  assert.equal(result.ok, false);
  assert.equal(result.sql, null);
  assert.ok(result.blockers.some((blocker) => /Gate 1 before-state evidence/.test(blocker)));
});

test('a complete approval plus matching Gate 1 evidence emits only the reviewed payload', (t) => {
  const paths = makeFixtures(t);
  const result = prepareR1Remediation({
    recordPath: paths.recordPath,
    registerPath: paths.registerPath,
    sqlPath: paths.sqlPath,
    gate1EvidencePath: paths.gate1Path,
  });
  assert.deepEqual(result.blockers, []);
  assert.equal(result.ok, true);
  assert.match(result.sql, /^-- R-1 ACL remediation — armed payload/m);
  assert.match(result.sql, /set bos\.recovery_role_least_privilege_approved = 'yes';/);
  assert.equal((result.sql.match(/revoke /gi) ?? []).length >= 4, true);
});

test('a tampered SQL file is refused by the pinned hash', (t) => {
  const paths = makeFixtures(t, {
    sqlText: `${fs.readFileSync(DEFAULT_SQL_PATH, 'utf8')}\n-- unapproved tamper\n`,
  });
  const result = prepareR1Remediation({
    recordPath: paths.recordPath,
    registerPath: paths.registerPath,
    sqlPath: paths.sqlPath,
    gate1EvidencePath: paths.gate1Path,
  });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Pinned SQL hash/.test(blocker)));
});

test('a Gate 1 before-state mismatch is refused', (t) => {
  const paths = makeFixtures(t, {
    gate1: { ...VALID_GATE1, before_state: { ...EXPECTED_BEFORE_STATE, auth_grants: 0 } },
  });
  const result = prepareR1Remediation({
    recordPath: paths.recordPath,
    registerPath: paths.registerPath,
    sqlPath: paths.sqlPath,
    gate1EvidencePath: paths.gate1Path,
  });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Gate 1 before-state match/.test(blocker)));
});

test('missing Gate 1 evidence is refused', (t) => {
  const paths = makeFixtures(t);
  const result = prepareR1Remediation({
    recordPath: paths.recordPath,
    registerPath: paths.registerPath,
    sqlPath: paths.sqlPath,
    gate1EvidencePath: null,
  });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.some((blocker) => /Gate 1 before-state evidence/.test(blocker)));
});

test('CLI emits no SQL on refusal and the armed payload only on success', (t) => {
  const blocked = spawnSync(process.execPath, [GUARD, '--gate1-evidence', path.join(REPO_ROOT, 'missing.json')], {
    encoding: 'utf8',
  });
  assert.equal(blocked.status, 2);
  assert.equal(blocked.stdout, '');

  const paths = makeFixtures(t);
  const allowed = spawnSync(
    process.execPath,
    [GUARD, '--record', paths.recordPath, '--register', paths.registerPath, '--sql', paths.sqlPath, '--gate1-evidence', paths.gate1Path],
    { encoding: 'utf8' },
  );
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.match(allowed.stdout, /set bos\.recovery_role_least_privilege_approved = 'yes';/);
});
