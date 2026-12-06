import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Handoff-completeness guard for the owner approval series (R-1…R-6) and the
 * external release-gate rows in the canonical blocker tracker.
 *
 * A handoff is actionable only when the document itself states:
 *   1. the owner action (the fields the owner fills in / the decision to record),
 *   2. the canonical record (the approval's home, and the path must exist),
 *   3. the required status transition (the governance ladder),
 *   4. the execution dependency (what must happen before it can advance).
 *
 * It reads owner paperwork, never approves it: blank fields are expected today.
 */

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APPROVALS = 'docs/release/approvals';
const PACKET = 'docs/release/BOOKOURSPACE_OWNER_APPROVAL_REQUESTS_20261205.md';
const TRACKER = 'BOOKOURSPACE_FINAL_PRODUCTION_BLOCKER_CLOSURE.md';
const REGISTER = 'BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md';
const ARROW = '(?:→|->)';

const RECORDS = [
  ['R-1', `${APPROVALS}/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md`],
  ['R-2', `${APPROVALS}/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md`],
  ['R-3', `${APPROVALS}/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md`],
  ['R-4', `${APPROVALS}/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md`],
  ['R-5', `${APPROVALS}/R-5-WALG-RPO-PITR-DECISION-RECORD.md`],
];

const read = (relative) => fs.readFileSync(path.join(REPO_ROOT, relative), 'utf8');
const cells = (line) => line.split('|').slice(1, -1).map((cell) => cell.trim());

/** One paragraph: the lines from `index` up to the next blank line, joined. */
function paragraph(lines, index) {
  const body = [];
  for (let i = index; i < lines.length && lines[i].trim() !== ''; i += 1) body.push(lines[i]);
  return body.join(' ');
}

/** Data rows of the first table at/after line `from` whose header satisfies `isHeader`; null if absent. */
function table(lines, isHeader, from = 0) {
  const start = lines.findIndex(
    (line, index) => index >= from && line.trim().startsWith('|') && isHeader(cells(line)),
  );
  if (start === -1) return null;
  const rows = [];
  for (let i = start + 2; i < lines.length && lines[i].trim().startsWith('|'); i += 1) rows.push(cells(lines[i]));
  return rows;
}

/** @returns {string[]} the handoff fields this R-1…R-5 record does not state. */
function checkRecordFields(text) {
  const lines = text.split(/\r?\n/);
  const problems = [];

  const ownerFields = table(lines, (header) => /^owner entry$/i.test(header.at(-1))) ?? [];
  if (ownerFields.filter((row) => /^\d+$/.test(row[0])).length < 2) {
    problems.push('owner action: no numbered "Owner entry" field table');
  }

  if (!text.includes(REGISTER)) problems.push(`canonical record: does not name ${REGISTER}`);

  const ladderStart = lines.findIndex((line) => /status ladder/i.test(line));
  const ladder = ladderStart === -1 ? '' : paragraph(lines, ladderStart);
  const transition = new RegExp(`PREPARED[\\s\\S]*${ARROW}[\\s\\S]*APPROVED`).test(ladder);
  if (!transition) problems.push('status transition: no PREPARED → … → APPROVED ladder');

  if (!/execution (?:dependency|is forbidden)/i.test(text)) {
    problems.push('execution dependency: no "Execution dependency"/"Execution is forbidden" statement');
  }
  return problems;
}

/** The R-6 section of the owner packet (up to the next level-2 heading). */
function r6Section(packetText) {
  const lines = packetText.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+R-6\b/.test(line.trim()));
  if (start === -1) return '';
  const body = [];
  for (let i = start + 1; i < lines.length && !/^##\s/.test(lines[i]); i += 1) body.push(lines[i]);
  return body.join('\n');
}

/** @returns {string[]} the handoff fields the R-6 packet section does not state. */
function checkR6Fields(section) {
  const problems = [];

  const required = section.match(/\*\*Required record:\*\*([\s\S]*?)(?:\n\n|$)/);
  if (!required || !/APPROVED\/DENIED/.test(required[1])) {
    problems.push('owner action: no per-migration "Required record" naming APPROVED/DENIED');
  }

  if (!/\*\*Canonical record:\*\*/.test(section) || !section.includes(REGISTER)) {
    problems.push(`canonical record: no "Canonical record:" pointer to ${REGISTER}`);
  }

  const ladder = new RegExp(
    `PREPARED[\\s\\S]{0,40}?${ARROW}[\\s\\S]{0,160}?APPROVED[\\s\\S]{0,160}?EXECUTED[\\s\\S]{0,160}?VERIFIED`,
  ).test(section);
  if (!ladder) problems.push('status transition: no PREPARED → APPROVED → EXECUTED → VERIFIED ladder');

  if (!/recovery evidence archived[\s\S]{0,200}preflight/i.test(section)) {
    problems.push('execution dependency: no "recovery evidence archived … preflight PASS" precondition');
  }
  return problems;
}

/** @returns {{gates: string[], problems: string[]}} the external release-gate handoff table. */
function checkExternalRows(trackerText, exists = (relative) => fs.existsSync(path.join(REPO_ROOT, relative))) {
  const lines = trackerText.split(/\r?\n/);
  const heading = lines.findIndex((line) => /^###\s+External release-gate handoff$/.test(line.trim()));
  const rows = heading === -1 ? null : table(lines, (header) => /^gate$/i.test(header[0]), heading);
  if (!rows) return { gates: [], problems: ['external handoff: no table under "### External release-gate handoff"'] };

  const problems = [];
  if (rows.length < 5) problems.push(`external handoff: expected ≥5 gate rows, found ${rows.length}`);

  for (const row of rows) {
    const gate = row[0];
    if (row.length !== 5) {
      problems.push(`${gate}: expected 5 columns, found ${row.length}`);
      continue;
    }
    const [, action, record, transition, dependency] = row;
    if (action.length < 20) problems.push(`${gate}: owner action is missing or too thin`);

    const cited = [...record.matchAll(/`([^`]+\.md)`/g)].map((match) => match[1]);
    if (cited.length === 0) problems.push(`${gate}: canonical record names no document path`);
    for (const relative of cited) {
      if (!exists(relative)) problems.push(`${gate}: canonical record "${relative}" does not exist`);
    }

    if (!new RegExp(`PREPARED[\\s\\S]*${ARROW}[\\s\\S]*APPROVED`).test(transition)) {
      problems.push(`${gate}: status transition must run PREPARED → … → APPROVED`);
    }
    if (dependency.length < 30) problems.push(`${gate}: execution dependency is missing or too thin`);
  }
  return { gates: rows.map((row) => row[0]), problems };
}

function assertNoProblems(problems, label) {
  assert.deepEqual(problems, [], `${label} is missing handoff fields:\n- ${problems.join('\n- ')}`);
}

test('every R-1…R-6 handoff and external-gate row records the four handoff fields', () => {
  for (const [id, relative] of RECORDS) {
    assertNoProblems(checkRecordFields(read(relative)), `${id} (${relative})`);
    // The owner reads the packet, so each record must stay reachable from it.
    assert.ok(read(PACKET).includes(relative), `packet does not link ${id} record ${relative}`);
  }

  assertNoProblems(checkR6Fields(r6Section(read(PACKET))), 'R-6 packet section');

  const external = checkExternalRows(read(TRACKER));
  assertNoProblems(external.problems, 'External release-gate handoff');
  assert.equal(external.gates.length, 5, 'external handoff must cover hosting, providers, signing, legal and launch');
});

test('the guard fails when any one handoff field is removed', () => {
  const r3 = read(RECORDS[2][1]);
  // R-3 states its dependency twice (own line and inside the ladder paragraph).
  const noDependency = r3
    .replace(/\*\*Execution dependency:\*\*[\s\S]*?\n\n/, '')
    .replace(/execution is forbidden[^.]*\./gi, '');

  assert.match(checkRecordFields(noDependency).join(), /execution dependency/);
  assert.match(checkRecordFields(r3.replace(/\*\*Status ladder:\*\*[\s\S]*?\n\n/, '')).join(), /status transition/);
  assert.match(checkRecordFields(r3.replaceAll(REGISTER, 'THE_REGISTER.md')).join(), /canonical record/);
  assert.match(
    checkRecordFields(r3.replace(/## Owner completion fields[\s\S]*?(?=\n## )/, '')).join(),
    /owner action/,
  );

  const section = r6Section(read(PACKET));
  assert.match(checkR6Fields(section.replace(/\*\*Canonical record:\*\*[\s\S]*?\n\n/, '')).join(), /canonical record/);
  assert.match(checkR6Fields(section.replace('per-migration APPROVED/DENIED', 'per-migration decision')).join(), /owner action/);
  assert.match(
    checkR6Fields(section.replace(/recovery evidence archived[\s\S]{0,200}preflight/i, 'when ready')).join(),
    /execution dependency/,
  );

  const tracker = read(TRACKER);
  const noRecord = tracker.replace(
    '`docs/release/BOOKOURSPACE_FINAL_RELEASE_BLOCKERS.md` RB-03/RB-04; `ProfileScreen` legal screen reference',
    'the legal screen reference',
  );
  assert.notEqual(noRecord, tracker, 'the legal row must cite its record for this mutation to be meaningful');
  assert.match(checkExternalRows(noRecord).problems.join(), /canonical record/);
  assert.match(checkExternalRows(tracker, () => false).problems.join(), /does not exist/);
  const noTransition = tracker.replace(/\|\s*`BLOCKED → PREPARED → APPROVED → VERIFIED`\s*\|/g, '| approved |');
  assert.match(checkExternalRows(noTransition).problems.join(), /status transition/);
});
