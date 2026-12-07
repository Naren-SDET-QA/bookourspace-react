#!/usr/bin/env node
/**
 * Read-only completeness validator for the R-1 owner approval gate.
 *
 * Reads — and only reads:
 *   - docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md
 *   - BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md
 *
 * Exit 0 only when the record carries all six owner fields (§1 or §5, never
 * contradictory), all six safety confirmations (7–12), the signature/record
 * link, a status line that reads APPROVED, and a matching APPROVED R-1 entry
 * under "Approved in this session" in the register. Anything else exits 1 and
 * prints the exact blockers.
 *
 * A pass means the owner's paperwork is complete. It is not execution
 * authority: Gate 1 (SQL SHA-256 + before-state fingerprint) still runs before
 * any REVOKE. This validator never contacts Supabase or any hosted system, and
 * never writes to the record or the register.
 *
 * Usage:
 *   node scripts/validate-r1-approval.mjs
 *   node scripts/validate-r1-approval.mjs --record <path> --register <path>
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_RECORD_PATH = path.join(
  REPO_ROOT,
  'docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md',
);
export const DEFAULT_REGISTER_PATH = path.join(
  REPO_ROOT,
  'BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md',
);

const TICKED = new Set(['☑', '✓', '✔', '✅', 'x', 'X']);
const ISO_WITH_TZ = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})/;
// An execution window must be a start AND end, each with a timezone. A single
// timestamp previously passed because its date hyphens matched the separator,
// so an incomplete window could look complete.
const WINDOW_RANGE =
  /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2}))\s*(?:-{1,2}|–|—|\bto\b|\buntil\b)\s*(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2}))/i;
// An "owner entry" that matches this is still an empty template, not a decision.
// "none" is deliberately absent: it is the docs' required value for no conditions.
const PLACEHOLDER = /^(|_+|[-–—]{2,}|\.{2,}|…|tbd|todo|pending|n\/a|na|\?+)$/i;

const FIELDS = [
  {
    id: 1,
    key: 'decision',
    label: 'Decision',
    row: 1,
    block: 'R-1 Decision',
    check: (value) => {
      if (/^APPROVED$/i.test(value)) return null;
      if (/^DENIED$/i.test(value)) return 'owner recorded DENIED — the gate must stay closed';
      return 'must read exactly APPROVED or DENIED';
    },
  },
  { id: 2, key: 'changeRef', label: 'Change reference', row: 2, block: 'Change reference', check: () => null },
  {
    id: 3,
    key: 'approver',
    label: 'Approver name and role',
    row: 3,
    block: 'Approver',
    check: (value) =>
      value.split(/\s+/).filter(Boolean).length >= 2
        ? null
        : 'must name both the approver and their role',
  },
  {
    id: 4,
    key: 'approvedAt',
    label: 'Approval date/time',
    row: 4,
    block: 'Approval date/time',
    check: (value) =>
      ISO_WITH_TZ.test(value) ? null : 'must be an ISO 8601 timestamp with an explicit timezone offset',
  },
  {
    id: 5,
    key: 'window',
    label: 'Execution window',
    row: 5,
    block: 'Execution window',
    check: (value) =>
      WINDOW_RANGE.test(value)
        ? null
        : 'must give a start and end timestamp, each with a timezone',
  },
  { id: 6, key: 'conditions', label: 'Conditions/exclusions', row: 6, block: 'Conditions/exclusions', check: () => null },
];

const SIGNATURE = {
  id: 7,
  key: 'signature',
  label: 'Signature/record link',
  block: 'Signature/record link',
  check: (value) =>
    value.length >= 3 ? null : 'is too short to be a signature or record link',
};

const normalize = (value) => String(value ?? '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
const isBlank = (value) => PLACEHOLDER.test(normalize(value));

/** Body of a level-2 section, stopping at the next level-1/2 heading. */
function sectionBody(text, headingPrefix) {
  const lines = text.split(/\r?\n/);
  const prefix = headingPrefix.toLowerCase();
  const start = lines.findIndex((line) => line.trim().toLowerCase().startsWith(prefix));
  if (start === -1) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^#{1,2}\s/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n');
}

/** Numbered 3-column table rows: id -> { label, value }. */
function parseTableRows(body) {
  const rows = new Map();
  for (const line of (body ?? '').split(/\r?\n/)) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 3 || !/^\d+$/.test(cells[0])) continue;
    rows.set(Number(cells[0]), { label: cells[1], value: cells[2] });
  }
  return rows;
}

/** The §5 completion block: "Label: value" lines (the decision hint is dropped). */
function parseBlock(body) {
  const out = {};
  for (const line of (body ?? '').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9][^:]{0,40}):\s*(.*)$/);
    if (!match) continue;
    out[match[1].trim()] = match[2]
      .replace(/\(APPROVED\s*\/\s*DENIED\)\s*$/i, '')
      .trim();
  }
  return out;
}

/**
 * Resolve one owner field from §5 (preferred) or §1. A field filled differently
 * in both places is contradictory and fails rather than silently picking one.
 */
function resolveField(spec, tableRows, block) {
  const rawBlock = block[spec.block];
  const rawTable = spec.row === undefined ? undefined : tableRows.get(spec.row)?.value;
  const blockValue = rawBlock === undefined ? null : normalize(rawBlock);
  const tableValue = rawTable === undefined ? null : normalize(rawTable);
  const blockPresent = blockValue !== null && !isBlank(blockValue);
  const tablePresent = tableValue !== null && !isBlank(tableValue);

  if (blockPresent && tablePresent && blockValue.toLowerCase() !== tableValue.toLowerCase()) {
    return { value: '', source: 'both', detail: `§5 says "${blockValue}" but §1 says "${tableValue}" — contradictory` };
  }
  if (!blockPresent && !tablePresent) {
    return { value: '', source: 'none', detail: 'blank in both §1 and §5' };
  }
  return blockPresent
    ? { value: blockValue, source: '§5', detail: '' }
    : { value: tableValue, source: '§1', detail: '' };
}

function confirmationState(cell) {
  const value = String(cell ?? '').replace(/[`[\]]/g, '').trim();
  if (value === '' || value === '☐') return 'unticked';
  return TICKED.has(value) ? 'ticked' : 'unrecognised';
}

function checkConfirmations(tableRows, block) {
  if (!tableRows) return { ok: false, detail: '§2 safety confirmations section not found' };
  const problems = [];
  for (let id = 7; id <= 12; id += 1) {
    const row = tableRows.get(id);
    if (!row) {
      problems.push(`${id} row missing`);
      continue;
    }
    const state = confirmationState(row.value);
    if (state === 'unticked') problems.push(`${id} unticked`);
    else if (state === 'unrecognised') problems.push(`${id} has unrecognised mark "${row.value}"`);
  }
  // The §5 summary line must not still display unticked boxes: that would make
  // the record contradictory even if the §2 rows were ticked.
  const summary = block['Confirmations 7–12'] ?? block['Confirmations 7-12'];
  if (summary === undefined) {
    problems.push('§5 "Confirmations 7–12" line missing');
  } else {
    const unticked = (summary.match(/☐/g) ?? []).length;
    const ticked = (summary.match(/[☑✓✔✅]/g) ?? []).length;
    if (unticked > 0) problems.push('§5 summary line still shows unticked boxes');
    else if (ticked < 6) problems.push('§5 summary line shows fewer than six ticks');
  }
  return problems.length === 0
    ? { ok: true, detail: 'all six ticked in §2 and §5' }
    : { ok: false, detail: problems.join('; ') };
}

function checkStatus(recordText) {
  const match = recordText.match(/^\|\s*\*\*Record status\*\*\s*\|\s*\*\*(.+?)\*\*\s*\|/m);
  if (!match) return { ok: false, detail: 'record status line not found' };
  const status = normalize(match[1]);
  if (/\bNOT APPROVED\b/i.test(status) || /\bPREPARED\b/i.test(status) || /\bAWAITING\b/i.test(status)) {
    return { ok: false, detail: `still reads "${status}"` };
  }
  if (!/\bAPPROVED\b/i.test(status)) return { ok: false, detail: `does not read APPROVED ("${status}")` };
  return { ok: true, detail: `"${status}"` };
}

function checkRegisterEntry(registerText, changeRef) {
  const body = sectionBody(registerText, '## Approved in this session');
  if (body === null) return { ok: false, detail: "no '## Approved in this session' section" };
  const entries = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line));
  if (entries.length === 0) return { ok: false, detail: 'section lists no entries' };
  const r1Entries = entries.filter((line) => /\bR-1\b/i.test(line));
  if (r1Entries.length === 0) {
    return { ok: false, detail: "no R-1 entry (section still records 'None')" };
  }
  const approved = r1Entries.find(
    (line) => /\bAPPROVED\b/i.test(line) && !/\bNOT APPROVED\b/i.test(line) && !/\bDENIED\b/i.test(line),
  );
  if (!approved) return { ok: false, detail: 'R-1 entry does not record APPROVED' };
  if (changeRef && !approved.toLowerCase().includes(changeRef.toLowerCase())) {
    return { ok: false, detail: `R-1 entry does not match the record's change reference (${changeRef})` };
  }
  return { ok: true, detail: approved.length > 120 ? `${approved.slice(0, 117)}…` : approved };
}

/**
 * @returns {{ok: boolean, blockers: string[], checks: {label: string, ok: boolean, detail: string}[], recordPath: string, registerPath: string}}
 */
export function validateR1Approval(options = {}) {
  const recordPath = options.recordPath ?? DEFAULT_RECORD_PATH;
  const registerPath = options.registerPath ?? DEFAULT_REGISTER_PATH;
  const checks = [];
  const add = (label, ok, detail = '') => checks.push({ label, ok, detail });
  const finish = () => {
    const blockers = checks.filter((check) => !check.ok).map((check) => `${check.label}: ${check.detail}`);
    return { ok: blockers.length === 0, blockers, checks, recordPath, registerPath };
  };

  let recordText;
  let registerText;
  try {
    recordText = fs.readFileSync(recordPath, 'utf8');
  } catch (error) {
    add('Record file', false, `cannot read ${recordPath} (${error.code ?? error.message})`);
  }
  try {
    registerText = fs.readFileSync(registerPath, 'utf8');
  } catch (error) {
    add('Register file', false, `cannot read ${registerPath} (${error.code ?? error.message})`);
  }
  if (recordText === undefined || registerText === undefined) return finish();

  const table1 = parseTableRows(sectionBody(recordText, '## 1.'));
  const table2 = parseTableRows(sectionBody(recordText, '## 2.'));
  const block = parseBlock(sectionBody(recordText, '## 5.'));

  for (const spec of FIELDS) {
    const resolved = resolveField(spec, table1, block);
    if (!resolved.value) {
      add(`Field ${spec.id} ${spec.label}`, false, resolved.detail || 'not filled by the owner');
      continue;
    }
    if (resolved.source === 'both') {
      add(`Field ${spec.id} ${spec.label}`, false, resolved.detail);
      continue;
    }
    const problem = spec.check(resolved.value);
    add(`Field ${spec.id} ${spec.label}`, !problem, problem ?? `filled (${resolved.source})`);
  }

  const signature = resolveField(SIGNATURE, table1, block);
  if (!signature.value) {
    add(SIGNATURE.label, false, signature.detail || 'not filled by the owner');
  } else if (signature.source === 'both') {
    add(SIGNATURE.label, false, signature.detail);
  } else {
    const problem = SIGNATURE.check(signature.value);
    add(SIGNATURE.label, !problem, problem ?? `filled (${signature.source})`);
  }

  const confirmations = checkConfirmations(table2, block);
  add('Confirmations 7-12', confirmations.ok, confirmations.detail);

  const status = checkStatus(recordText);
  add('Record status', status.ok, status.detail);

  const changeRef = resolveField(FIELDS[1], table1, block).value;
  const register = checkRegisterEntry(registerText, changeRef);
  add('Register entry', register.ok, register.detail);

  // Execution-window status is reported separately from paperwork completeness.
  // A complete record whose window is closed or not yet open is still "not
  // executable"; the CLI prints this line and the sanctioned preparer refuses.
  const windowValue = resolveField(FIELDS[4], table1, block).value;
  const windowMatch = windowValue.match(WINDOW_RANGE);
  let windowState = { state: 'UNKNOWN', start: null, end: null };
  if (windowMatch) {
    const start = Date.parse(windowMatch[1]);
    const end = Date.parse(windowMatch[2]);
    const current = Date.now();
    windowState = {
      state: current < start ? 'NOT_OPEN' : current > end ? 'CLOSED' : 'OPEN',
      start: windowMatch[1],
      end: windowMatch[2],
    };
  }

  const result = finish();
  result.window = windowState;
  return result;
}

export function formatReport(result) {
  const lines = [
    'R-1 approval record validation (read-only — no hosted access, no file writes)',
    `  record:   ${result.recordPath}`,
    `  register: ${result.registerPath}`,
    '',
  ];
  for (const check of result.checks) {
    lines.push(`  ${check.ok ? 'PASS' : 'FAIL'}  ${check.label.padEnd(32)} ${check.detail}`);
  }
  lines.push('');
  if (result.window && result.window.state !== 'UNKNOWN') {
    lines.push(`EXECUTION WINDOW: ${result.window.state} (${result.window.start} to ${result.window.end}).`);
    lines.push('  Completeness does not authorize execution; the sanctioned preparer also refuses a');
    lines.push('  window that is not open.');
    lines.push('');
  }
  if (result.ok) {
    lines.push('RESULT: RECORD COMPLETE — six owner fields, six confirmations, signature and the');
    lines.push('matching register entry are present. Next: re-run Gate 1 (SQL SHA-256 + before-state)');
    lines.push('before any REVOKE. A pass here is paperwork completeness, not execution authority.');
  } else {
    lines.push(`RESULT: NOT READY — ${result.blockers.length} blocker(s). R-1 stays PREPARED; no REVOKE is authorized.`);
    for (const blocker of result.blockers) lines.push(`  - ${blocker}`);
  }
  return lines.join('\n');
}

function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log('usage: node scripts/validate-r1-approval.mjs [--record <path>] [--register <path>]');
      return 0;
    }
    if (arg === '--record' || arg === '--register') {
      const value = argv[i + 1];
      if (!value) {
        console.error(`missing value for ${arg}`);
        return 2;
      }
      options[arg === '--record' ? 'recordPath' : 'registerPath'] = path.resolve(value);
      i += 1;
      continue;
    }
    console.error(`unknown argument: ${arg}`);
    return 2;
  }
  const result = validateR1Approval(options);
  console.log(formatReport(result));
  return result.ok ? 0 : 1;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
