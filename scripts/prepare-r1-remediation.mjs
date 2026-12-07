#!/usr/bin/env node
/**
 * Fail-closed payload guard for the R-1 ACL remediation.
 *
 * Execution model: the five REVOKEs are run by the database owner in an
 * approved SQL session. This script is the ONLY sanctioned way to produce the
 * armed payload. It refuses to print anything unless ALL of the following hold:
 *
 *   1. the canonical R-1 approval record and the matching approval-register
 *      entry are complete and consistent (scripts/validate-r1-approval.mjs);
 *   2. the SQL file's SHA-256 equals the pinned hash for this change;
 *   3. the file still contains exactly the five reviewed REVOKE statements and
 *      the inert arming gate;
 *   4. a Gate 1 before-state evidence file proves the target project and the
 *      exact before-state the approval was based on.
 *
 * A refusal exits 2 and prints no SQL. A pass prints the armed payload plus the
 * arming flag, for the approved owner session only.
 *
 * LIMITATION (documented, not hidden): this is a process guard on the supported
 * path. A database owner can still run arbitrary SQL manually; no local script
 * can technically prevent that. This guard removes the accidental/bypass path
 * where a session is armed without a complete approval and a matching
 * before-state.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_RECORD_PATH, validateR1Approval } from './validate-r1-approval.mjs';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TARGET_REF = 'obkfgxjzlscungkhbyvq';
export const PINNED_SQL_SHA256 =
  'cbc7f2af4ee42631b47ac55b7d092ee4fb846a37bfba2b2a26a0c698259387e3';
export const DEFAULT_SQL_PATH = path.join(
  REPO_ROOT,
  'supabase/recovery/recovery_role_least_privilege_remediation.sql',
);
export const EXPECTED_BEFORE_STATE = Object.freeze({
  auth_grants: 16,
  outer_defaults: 2,
  extensions_usage: true,
  public_readable: 92,
  public_total: 92,
  public_writable: 0,
  role_login: true,
  role_memberships: 0,
});
const WINDOW_RANGE =
  /(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2}))\s*(?:-{1,2}|–|—|\bto\b|\buntil\b)\s*(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2}))/i;

export const REQUIRED_REVOKES = Object.freeze([
  'revoke select on all tables in schema auth from bos_recovery_readonly',
  'revoke select on all sequences in schema auth from bos_recovery_readonly',
  'alter default privileges in schema auth revoke select on tables from bos_recovery_readonly',
  'alter default privileges in schema storage revoke select on tables from bos_recovery_readonly',
  'revoke usage on schema extensions from bos_recovery_readonly',
]);

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function readJson(filePath, label, add) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (error) {
    add(label, false, `cannot read/parse ${filePath} (${error.code ?? error.message})`);
    return null;
  }
}

/**
 * @returns {{ok: boolean, blockers: string[], sql: string|null, checks: {label: string, ok: boolean, detail: string}[]}}
 */
export function prepareR1Remediation(options = {}) {
  const sqlPath = options.sqlPath ?? DEFAULT_SQL_PATH;
  const gate1Path = options.gate1EvidencePath;
  const checks = [];
  const add = (label, ok, detail = '') => checks.push({ label, ok, detail });
  const finish = () => {
    const blockers = checks.filter((check) => !check.ok).map((check) => `${check.label}: ${check.detail}`);
    const ok = blockers.length === 0;
    return { ok, blockers, sql: ok ? buildPayload() : null, checks };
  };
  const buildPayload = () => {
    const sql = fs.readFileSync(sqlPath, 'utf8');
    return `-- R-1 ACL remediation — armed payload (approval-validated)\nset bos.recovery_role_least_privilege_approved = 'yes';\n\n${sql}`;
  };

  // 1. Canonical approval + register entry.
  const approval = validateR1Approval({
    recordPath: options.recordPath,
    registerPath: options.registerPath,
  });
  add(
    'Canonical R-1 approval and register entry',
    approval.ok,
    approval.ok ? 'record complete and register entry matches' : approval.blockers.join(' | '),
  );

  // 1b. The approval is only usable inside its recorded execution window.
  // Completeness alone must never arm a payload after the window has closed or
  // before it opens.
  const recordPath = options.recordPath ?? DEFAULT_RECORD_PATH;
  const now = options.now === undefined ? Date.now() : new Date(options.now).getTime();
  let windowText = null;
  try {
    const recordText = fs.readFileSync(recordPath, 'utf8');
    windowText = recordText.match(/^Execution window:\s*(.+)$/m)?.[1] ?? null;
  } catch {
    windowText = null;
  }
  const windowMatch = windowText ? windowText.match(WINDOW_RANGE) : null;
  if (!Number.isFinite(now)) {
    add('Execution window current', false, `invalid clock value for window comparison`);
  } else if (!windowMatch) {
    add('Execution window current', false, 'record has no parseable start/end execution window');
  } else {
    const start = Date.parse(windowMatch[1]);
    const end = Date.parse(windowMatch[2]);
    const current = start <= now && now <= end;
    add(
      'Execution window current',
      current,
      current
        ? `inside ${windowMatch[1]} to ${windowMatch[2]}`
        : `window ${windowMatch[1]} to ${windowMatch[2]} is not open now (${new Date(now).toISOString()})`,
    );
  }

  // 2. Pinned SQL artifact.
  let sql = null;
  try {
    sql = fs.readFileSync(sqlPath, 'utf8');
  } catch (error) {
    add('Pinned SQL artifact', false, `cannot read ${sqlPath} (${error.code ?? error.message})`);
  }
  if (sql !== null) {
    const actual = sha256(sql);
    add(
      'Pinned SQL hash',
      actual === PINNED_SQL_SHA256,
      actual === PINNED_SQL_SHA256 ? actual : `working tree is ${actual}, approved is ${PINNED_SQL_SHA256}`,
    );
    const lower = sql.toLowerCase();
    const missing = REQUIRED_REVOKES.filter((statement) => !lower.includes(statement));
    add(
      'Exactly the five reviewed REVOKEs',
      missing.length === 0,
      missing.length === 0 ? 'all five present' : `missing: ${missing.join('; ')}`,
    );
    add(
      'Inert arming gate present',
      sql.includes("current_setting('bos.recovery_role_least_privilege_approved', true)"),
      "requires bos.recovery_role_least_privilege_approved = 'yes' in the same session",
    );
  }

  // 3. Gate 1 before-state evidence.
  if (!gate1Path) {
    add('Gate 1 before-state evidence', false, 'no --gate1-evidence file supplied');
  } else {
    const gate1 = readJson(gate1Path, 'Gate 1 before-state evidence', add);
    if (gate1 !== null) {
      add(
        'Gate 1 target project',
        gate1.target_ref === TARGET_REF,
        `evidence target_ref=${String(gate1.target_ref)} (expected ${TARGET_REF})`,
      );
      add(
        'Gate 1 SQL hash',
        gate1.sql_sha256 === PINNED_SQL_SHA256,
        `evidence sql_sha256=${String(gate1.sql_sha256)}`,
      );
      const before = gate1.before_state ?? {};
      const drift = Object.keys(EXPECTED_BEFORE_STATE).filter(
        (key) => before[key] !== EXPECTED_BEFORE_STATE[key],
      );
      add(
        'Gate 1 before-state match',
        drift.length === 0,
        drift.length === 0
          ? 'before-state matches the approved fingerprint'
          : `drift in: ${drift.map((key) => `${key}=${JSON.stringify(before[key])}`).join(', ')}`,
      );
      add(
        'Gate 1 capture timestamp',
        typeof gate1.captured_at === 'string' && gate1.captured_at.length >= 10,
        `captured_at=${String(gate1.captured_at)}`,
      );
    }
  }

  return finish();
}

export function formatReport(result) {
  const lines = ['R-1 remediation payload guard (local only — no hosted connection)'];
  for (const check of result.checks) {
    lines.push(`  ${check.ok ? 'PASS' : 'FAIL'}  ${check.label.padEnd(38)} ${check.detail}`);
  }
  lines.push('');
  lines.push(
    result.ok
      ? 'RESULT: PAYLOAD EMITTED — approved owner session only. Capture after-state and run the certifying preflight.'
      : `RESULT: REFUSED — ${result.blockers.length} blocker(s). No armed SQL was produced.`,
  );
  return lines.join('\n');
}

function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log('usage: node scripts/prepare-r1-remediation.mjs --gate1-evidence <file> [--record <file>] [--register <file>] [--sql <file>]');
      console.log('Gate 1 evidence JSON: {"target_ref":"obkfgxjzlscungkhbyvq","sql_sha256":"…","captured_at":"…","before_state":{…}}');
      return 0;
    }
    if (['--gate1-evidence', '--record', '--register', '--sql'].includes(arg)) {
      const value = argv[i + 1];
      if (!value) {
        console.error(`missing value for ${arg}`);
        return 2;
      }
      if (arg === '--gate1-evidence') options.gate1EvidencePath = path.resolve(value);
      if (arg === '--record') options.recordPath = path.resolve(value);
      if (arg === '--register') options.registerPath = path.resolve(value);
      if (arg === '--sql') options.sqlPath = path.resolve(value);
      i += 1;
      continue;
    }
    console.error(`unknown argument: ${arg}`);
    return 2;
  }

  const result = prepareR1Remediation(options);
  if (!result.ok) {
    console.error(formatReport(result));
    return 2;
  }
  console.error(formatReport(result));
  // Payload on stdout only; diagnostics stay on stderr.
  process.stdout.write(result.sql ?? '');
  return 0;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
