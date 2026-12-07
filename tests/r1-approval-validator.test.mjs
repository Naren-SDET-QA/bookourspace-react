import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  DEFAULT_RECORD_PATH,
  DEFAULT_REGISTER_PATH,
  REPO_ROOT,
  validateR1Approval,
} from '../scripts/validate-r1-approval.mjs';

const VALIDATOR = path.join(REPO_ROOT, 'scripts/validate-r1-approval.mjs');
const CANONICAL_RECORD = fs.readFileSync(DEFAULT_RECORD_PATH, 'utf8');
const CANONICAL_REGISTER = fs.readFileSync(DEFAULT_REGISTER_PATH, 'utf8');

const VALUES = {
  decision: 'APPROVED',
  changeRef: 'CHG-R1-2026-001',
  approver: 'Dana Owner — Platform Owner',
  approvedAt: '2026-12-06T10:00+05:30',
  window: '2026-12-06T10:00+05:30–2026-12-06T11:00+05:30',
  conditions: 'none',
  signature: 'https://records.example.invalid/r1-signoff',
};

const BLOCK_LINES = {
  'R-1 Decision': (value) => `R-1 Decision:            ${value}   (APPROVED / DENIED)`,
  'Change reference': (value) => `Change reference:        ${value}`,
  Approver: (value) => `Approver:                ${value}`,
  'Approval date/time': (value) => `Approval date/time:      ${value}`,
  'Execution window': (value) => `Execution window:        ${value}`,
  'Conditions/exclusions': (value) => `Conditions/exclusions:   ${value}`,
  'Signature/record link': (value) => `Signature/record link:   ${value}`,
};

// Fixtures are always written to a temp directory. The canonical record and
// register are only ever read; nothing here approves R-1.
function fixtures(t, recordText, registerText) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'r1-approval-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const recordPath = path.join(dir, 'R-1-ACL-REMEDIATION-APPROVAL-RECORD.md');
  const registerPath = path.join(dir, 'BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md');
  fs.writeFileSync(recordPath, recordText);
  fs.writeFileSync(registerPath, registerText);
  return { recordPath, registerPath };
}

function fillRecord(overrides = {}) {
  const values = { ...VALUES, ...overrides };
  const byRow = {
    1: values.decision,
    2: values.changeRef,
    3: values.approver,
    4: values.approvedAt,
    5: values.window,
    6: values.conditions,
  };
  const blockByLabel = {
    'R-1 Decision': values.decision,
    'Change reference': values.changeRef,
    Approver: values.approver,
    'Approval date/time': values.approvedAt,
    'Execution window': values.window,
    'Conditions/exclusions': values.conditions,
    'Signature/record link': values.signature,
  };
  return CANONICAL_RECORD.split('\n')
    .map((line) => {
      const cells = line.split('|');
      if (line.trim().startsWith('|') && cells.length === 5 && /^\s*\d+\s*$/.test(cells[1])) {
        const id = Number(cells[1]);
        if (byRow[id]) {
          cells[3] = ` ${byRow[id]} `;
          return cells.join('|');
        }
      }
      if (/^\| \*\*Record status\*\*/.test(line)) {
        return '| **Record status** | **APPROVED — owner-completed (test fixture).** |';
      }
      for (const [label, value] of Object.entries(blockByLabel)) {
        if (label === 'R-1 Decision' && line.startsWith('R-1 Decision:')) {
          return BLOCK_LINES['R-1 Decision'](value);
        }
        if (line.startsWith(`${label}:`)) return BLOCK_LINES[label](value);
      }
      return line;
    })
    .join('\n');
}

function tickConfirmations(text) {
  return text
    .split('\n')
    .map((line) => {
      const cells = line.split('|');
      if (line.trim().startsWith('|') && cells.length === 5 && /^\s*(7|8|9|10|11|12)\s*$/.test(cells[1])) {
        cells[3] = ' ☑ ';
        return cells.join('|');
      }
      if (/^Confirmations 7[–-]12:/.test(line)) {
        return 'Confirmations 7–12:      ☑ ☑ ☑ ☑ ☑ ☑ (all required)';
      }
      return line;
    })
    .join('\n');
}

function untick(text, id) {
  return text
    .split('\n')
    .map((line) => {
      const cells = line.split('|');
      if (line.trim().startsWith('|') && cells.length === 5 && Number(cells[1]) === id) {
        cells[3] = ' ☐ ';
        return cells.join('|');
      }
      return line;
    })
    .join('\n');
}

function completedRecord(overrides = {}) {
  return tickConfirmations(fillRecord(overrides));
}

function registerWith(entry) {
  // The canonical register now records a real R-1 approval (CHG-R1-20261206-01).
  // Replace that entry so fixtures control the register exactly; keep the old
  // empty placeholder replacement for a register reverted to the pre-approval
  // text.
  return CANONICAL_REGISTER
    .replace(/^- R-1 — .*$/m, entry)
    .replace('- None. No restricted operation was performed.', entry);
}

const R1_ENTRY = `- R-1 — ${VALUES.changeRef} — APPROVED by ${VALUES.approver} on ${VALUES.approvedAt} (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md).`;

function expectFailure(t, recordText, registerText, matcher) {
  const paths = fixtures(t, recordText, registerText);
  const result = validateR1Approval(paths);
  assert.equal(result.ok, false, 'validator must reject this fixture');
  assert.ok(result.blockers.length > 0, 'a failing record must name blockers');
  if (matcher) {
    assert.ok(
      result.blockers.some((blocker) => matcher.test(blocker)),
      `expected a blocker matching ${matcher}, got:\n${result.blockers.join('\n')}`,
    );
  }
  return result;
}

test('the canonical record is complete and approved for CHG-R1-20261206-01', () => {
  const result = validateR1Approval();
  assert.deepEqual(result.blockers, []);
  assert.equal(result.ok, true);
});

test('reports the execution window separately from paperwork completeness', (t) => {
  const expiredPaths = fixtures(
    t,
    completedRecord({ window: '2026-01-01T00:00:00Z–2026-01-01T01:00:00Z' }),
    registerWith(R1_ENTRY),
  );
  const expired = validateR1Approval(expiredPaths);
  assert.equal(expired.ok, true, expired.blockers.join('\n'));
  assert.equal(expired.window.state, 'CLOSED');

  const now = Date.now();
  const openWindow = `${new Date(now - 60 * 60 * 1000).toISOString()}–${new Date(now + 60 * 60 * 1000).toISOString()}`;
  const openPaths = fixtures(t, completedRecord({ window: openWindow }), registerWith(R1_ENTRY));
  const open = validateR1Approval(openPaths);
  assert.equal(open.ok, true, open.blockers.join('\n'));
  assert.equal(open.window.state, 'OPEN');
});

test('a fully owner-completed record and matching register entry pass', (t) => {
  const paths = fixtures(t, completedRecord(), registerWith(R1_ENTRY));
  const result = validateR1Approval(paths);
  assert.deepEqual(result.blockers, []);
  assert.equal(result.ok, true);
});

test('every one of the six owner fields is required', (t) => {
  const cases = [
    ['decision', /Decision/],
    ['changeRef', /Change reference/],
    ['approver', /Approver/],
    ['approvedAt', /Approval date/],
    ['window', /Execution window/],
    ['conditions', /Conditions/],
  ];
  for (const [key, matcher] of cases) {
    expectFailure(t, completedRecord({ [key]: '____' }), registerWith(R1_ENTRY), matcher);
  }
});

test('an execution window must be a start AND end, each with a timezone', (t) => {
  // A single timestamp previously satisfied the separator/timezone heuristic.
  expectFailure(
    t,
    completedRecord({ window: '2026-12-06T10:00+05:30' }),
    registerWith(R1_ENTRY),
    /Execution window/,
  );
  expectFailure(
    t,
    completedRecord({ window: '10:00-11:00' }),
    registerWith(R1_ENTRY),
    /Execution window/,
  );
  // Correct range remains accepted.
  const paths = fixtures(
    t,
    completedRecord({ window: '2026-12-06T10:00:00+05:30 to 2026-12-06T11:00:00+05:30' }),
    registerWith(R1_ENTRY),
  );
  const result = validateR1Approval(paths);
  assert.deepEqual(result.blockers, []);
});

test('a single unticked confirmation blocks the record', (t) => {
  expectFailure(
    t,
    untick(completedRecord(), 10),
    registerWith(R1_ENTRY),
    /Confirmations 7-12.*10 unticked/,
  );
});

test('a missing signature blocks the record', (t) => {
  expectFailure(t, completedRecord({ signature: '____' }), registerWith(R1_ENTRY), /Signature/);
});

test('the register entry must exist and match the record change reference', (t) => {
  expectFailure(t, completedRecord(), CANONICAL_REGISTER, /Register entry/);
  expectFailure(
    t,
    completedRecord(),
    registerWith(R1_ENTRY.replace(VALUES.changeRef, 'CHG-SOMETHING-ELSE')),
    /change reference/,
  );
});

test('DENIED is recorded but keeps the gate closed', (t) => {
  expectFailure(
    t,
    completedRecord({ decision: 'DENIED' }),
    registerWith(R1_ENTRY.replace('APPROVED', 'DENIED')),
    /DENIED/,
  );
});

test('a contradictory §1/§5 value is rejected', (t) => {
  const record = completedRecord().replace(
    'Conditions/exclusions:   none',
    'Conditions/exclusions:   none, and no other exclusions',
  );
  expectFailure(t, record, registerWith(R1_ENTRY), /contradictory/);
});

test('the CLI exits 0 on the approved canonical record and 1 on an incomplete fixture', (t) => {
  const canonical = spawnSync(process.execPath, [VALIDATOR], { encoding: 'utf8' });
  assert.equal(canonical.status, 0, canonical.stdout + canonical.stderr);
  assert.match(canonical.stdout, /RESULT: RECORD COMPLETE/);
  // Paperwork is complete, but the canonical execution window has closed.
  assert.match(canonical.stdout, /EXECUTION WINDOW: CLOSED/);

  const paths = fixtures(t, completedRecord({ changeRef: '____' }), registerWith(''));
  const incomplete = spawnSync(
    process.execPath,
    [VALIDATOR, '--record', paths.recordPath, '--register', paths.registerPath],
    { encoding: 'utf8' },
  );
  assert.equal(incomplete.status, 1, incomplete.stdout + incomplete.stderr);
  assert.match(incomplete.stdout, /RESULT: NOT READY/);
});

test('validating the canonical files never writes to them', () => {
  const hash = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const before = [hash(DEFAULT_RECORD_PATH), hash(DEFAULT_REGISTER_PATH)];
  validateR1Approval();
  spawnSync(process.execPath, [VALIDATOR], { encoding: 'utf8' });
  assert.deepEqual([hash(DEFAULT_RECORD_PATH), hash(DEFAULT_REGISTER_PATH)], before);
});
