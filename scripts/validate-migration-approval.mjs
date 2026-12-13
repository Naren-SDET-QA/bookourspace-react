#!/usr/bin/env node
/**
 * Fail-closed per-migration approval gate for R-6.
 *
 * Execution model: the reviewed pending migrations are applied by the database
 * owner in an approved session. This script is the authorization check that
 * must pass, per file, immediately before that file is applied. It never
 * connects to Supabase and never writes anything.
 *
 * An authorization file (owner-controlled; this repository does not create one)
 * is JSON:
 *
 *   {
 *     "target_ref": "obkfgxjzlscungkhbyvq",
 *     "certifying_preflight": { "status": "PASS", "captured_at": "<ISO-8601>", "evidence": "<path or id>" },
 *     "recovery_verification": { "status": "VERIFIED", "recovery_point": "<WAL-G timestamp>", "evidence": "<path or id>" },
 *     "approvals": [
 *       {
 *         "version": "20261203050000",
 *         "file": "supabase/migrations/20261203050000_gate_public_stay_quote_and_calendar.sql",
 *         "sha256": "<64 hex, must equal the manifest and the working tree>",
 *         "decision": "APPROVED",
 *         "change_ref": "<ticket/change id>",
 *         "approver": "<name and role>",
 *         "approved_at": "<ISO-8601 with timezone>",
 *         "window_start": "<ISO-8601 with timezone>",
 *         "window_end": "<ISO-8601 with timezone>",
 *         "scope": "single-file apply: <file> @ <sha256>",
 *         "conditions": "none | <recorded conditions>"
 *       }
 *     ]
 *   }
 *
 * One approval authorizes exactly one file. The requested migration must:
 *   - belong to the current pending set (validator's PENDING_FILES),
 *   - have a manifest hash equal to its working-tree hash,
 *   - have exactly one approval whose version, file and sha256 all match,
 *   - be APPROVED with a non-placeholder change reference, a two-part approver
 *     identity, ISO timestamps, and now inside the approved window,
 *   - have a scope that names this file/hash and no other pending migration,
 *   - have a matching "APPROVED … <version> … <change_ref> … <sha256>" entry in
 *     the owner approval register,
 *   - have certifying preflight status PASS and recovery status VERIFIED.
 *
 * Any missing, duplicated, mismatched, expired, tampered, PREPARED or
 * cross-file approval exits 2 with no authorization.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TARGET_REF = 'obkfgxjzlscungkhbyvq';
export const DEFAULT_APPROVALS_PATH = path.join(
  REPO_ROOT,
  'docs/release/approvals/R-6-migration-approvals.json',
);
export const DEFAULT_REGISTER_PATH = path.join(
  REPO_ROOT,
  'BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md',
);
export const PENDING_VALIDATOR_PATH = path.join(
  REPO_ROOT,
  'supabase/tests/validate_pending_production_migrations.sh',
);
export const MANIFEST_PATH = path.join(REPO_ROOT, 'supabase/MIGRATION_MANIFEST.json');

const ISO_WITH_TZ = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})/;
const PLACEHOLDER = /^(|_+|[-–—]{2,}|\.{2,}|…|tbd|todo|pending|n\/a|na|\?+)$/i;
const sha256 = (text) => createHash('sha256').update(text).digest('hex');
const normalize = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** Pending set is defined once, by the reviewed validator's PENDING_FILES. */
export function readPendingMigrations(validatorPath = PENDING_VALIDATOR_PATH) {
  const text = fs.readFileSync(validatorPath, 'utf8');
  const vars = Object.fromEntries(
    [...text.matchAll(/^([A-Z_]+)='([^']+)'/gm)].map(([, name, value]) => [name, value]),
  );
  const array = text.match(/PENDING_FILES=\(([\s\S]*?)\)/);
  if (!array) throw new Error('PENDING_FILES not found in validator');
  const files = array[1]
    .split(/\s+/)
    .map((token) => token.replace(/^"|"$/g, ''))
    .filter((token) => token && token !== '\\')
    .map((token) => {
      const variable = token.match(/^\$([A-Z_]+)$/);
      if (!variable) throw new Error(`unexpected PENDING_FILES token: ${token}`);
      const file = vars[variable[1]];
      if (!file) throw new Error(`PENDING_FILES references unknown variable ${variable[1]}`);
      return file;
    });
  return files.map((file) => ({
    file,
    version: path.basename(file).slice(0, 14),
    absolutePath: path.join(REPO_ROOT, file),
  }));
}

function sectionBody(text, headingPrefix) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim().toLowerCase().startsWith(headingPrefix.toLowerCase()));
  if (start === -1) return null;
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^#{1,2}\s/.test(lines[i])) break;
    body.push(lines[i]);
  }
  return body.join('\n');
}

function registerEntry(registerText, approval, version) {
  const body = sectionBody(registerText, '## Approved in this session');
  if (body === null) return { ok: false, detail: "no '## Approved in this session' section" };
  const entries = body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line));
  const approved = entries.filter(
    (line) => /\bAPPROVED\b/i.test(line) && !/\bNOT APPROVED\b/i.test(line) && !/\bDENIED\b/i.test(line),
  );
  const match = approved.find(
    (line) =>
      line.includes(approval.change_ref) &&
      line.includes(version) &&
      line.includes(approval.sha256),
  );
  if (!match) {
    return {
      ok: false,
      detail: `no APPROVED register entry containing change_ref, version ${version} and the approved sha256`,
    };
  }
  return { ok: true, detail: match.length > 140 ? `${match.slice(0, 137)}…` : match };
}

function isPlaceholder(value) {
  return PLACEHOLDER.test(normalize(value));
}

/**
 * @returns {{ok: boolean, blockers: string[], checks: {label: string, ok: boolean, detail: string}[], migration: object|null}}
 */
export function validateMigrationApproval(options = {}) {
  const checks = [];
  let requested = null;
  const add = (label, ok, detail = '') => checks.push({ label, ok, detail });
  const finish = () => {
    const blockers = checks.filter((check) => !check.ok).map((check) => `${check.label}: ${check.detail}`);
    return {
      ok: blockers.length === 0,
      blockers,
      checks,
      migration: requested,
    };
  };

  let pending;
  try {
    pending = readPendingMigrations(options.validatorPath ?? PENDING_VALIDATOR_PATH);
  } catch (error) {
    add('Pending migration set', false, error.message);
    return finish();
  }

  const requestedArg = options.migration;
  if (!requestedArg) {
    add('Requested migration', false, 'no --migration file or version supplied');
    return finish();
  }
  const basename = path.basename(String(requestedArg));
  requested =
    pending.find((entry) => entry.file === requestedArg || path.basename(entry.file) === basename) ??
    pending.find((entry) => entry.version === String(requestedArg)) ??
    null;
  if (!requested) {
    add(
      'Requested migration is pending',
      false,
      `${requestedArg} is not in the current pending set (${pending.length} files); it may be applied already or not reviewed`,
    );
    return finish();
  }
  add('Requested migration is pending', true, `${requested.version} ${requested.file}`);

  // Working tree + manifest hashes must agree before any approval is trusted.
  let actualSha = null;
  let manifestSha = null;
  try {
    actualSha = sha256(fs.readFileSync(requested.absolutePath, 'utf8'));
    add('Working-tree hash', true, actualSha);
  } catch (error) {
    add('Working-tree hash', false, `cannot read ${requested.file} (${error.code ?? error.message})`);
  }
  try {
    const manifest = JSON.parse(fs.readFileSync(options.manifestPath ?? MANIFEST_PATH, 'utf8'));
    manifestSha = manifest.migrations.find((migration) => migration.file === requested.file)?.sha256 ?? null;
    add('Manifest hash', manifestSha === actualSha, manifestSha ?? 'not pinned in manifest');
  } catch (error) {
    add('Manifest hash', false, `cannot read manifest (${error.code ?? error.message})`);
  }

  // Approval evidence.
  let approvalsFile = null;
  const approvalsPath = options.approvalsPath ?? DEFAULT_APPROVALS_PATH;
  try {
    approvalsFile = JSON.parse(fs.readFileSync(approvalsPath, 'utf8'));
    add('Approval evidence file', true, approvalsPath);
  } catch (error) {
    add(
      'Approval evidence file',
      false,
      `no readable per-migration approval evidence at ${approvalsPath} (${error.code ?? error.message}); no migration is authorized`,
    );
    return finish();
  }

  add(
    'Canonical target identity',
    approvalsFile.target_ref === TARGET_REF,
    `evidence target_ref=${String(approvalsFile.target_ref)} (expected ${TARGET_REF})`,
  );
  add(
    'Certifying preflight PASS',
    approvalsFile.certifying_preflight?.status === 'PASS',
    `evidence status=${String(approvalsFile.certifying_preflight?.status)} (expected PASS)`,
  );
  add(
    'Recovery verification VERIFIED',
    approvalsFile.recovery_verification?.status === 'VERIFIED',
    `evidence status=${String(approvalsFile.recovery_verification?.status)} (expected VERIFIED)`,
  );

  const matches = (Array.isArray(approvalsFile.approvals) ? approvalsFile.approvals : []).filter(
    (approval) =>
      approval?.version === requested.version ||
      approval?.file === requested.file,
  );
  if (matches.length === 0) {
    add('Per-migration approval', false, `no approval for ${requested.version} ${requested.file}`);
    return finish();
  }
  if (matches.length > 1) {
    add('Per-migration approval', false, `duplicate approvals for ${requested.version} (${matches.length})`);
    return finish();
  }

  const approval = matches[0];
  add(
    'Approval identifies exactly this migration',
    approval.version === requested.version && approval.file === requested.file,
    `approval version=${String(approval.version)} file=${String(approval.file)}`,
  );
  add(
    'Approval decision APPROVED',
    approval.decision === 'APPROVED',
    `decision=${String(approval.decision)}`,
  );
  add(
    'Approval pins the working-tree hash',
    approval.sha256 === actualSha,
    `approval=${String(approval.sha256)} workspace=${String(actualSha)}`,
  );

  const changeRef = normalize(approval.change_ref);
  add(
    'Change reference',
    changeRef.length >= 3 && !isPlaceholder(changeRef),
    changeRef || 'blank/template value',
  );
  const approver = normalize(approval.approver);
  add(
    'Approver identity',
    approver.split(/\s+/).filter(Boolean).length >= 2 && !isPlaceholder(approver),
    approver || 'blank/template value',
  );
  const approvedAt = normalize(approval.approved_at);
  add('Approval timestamp', ISO_WITH_TZ.test(approvedAt), approvedAt || 'missing timezone-aware timestamp');

  const start = Date.parse(normalize(approval.window_start));
  const end = Date.parse(normalize(approval.window_end));
  const now = options.now instanceof Date ? options.now.getTime() : Date.now();
  add('Approval window', Number.isFinite(start) && Number.isFinite(end), `${approval.window_start} → ${approval.window_end}`);
  add(
    'Approval window is current',
    Number.isFinite(start) && Number.isFinite(end) && now >= start && now <= end,
    `now=${new Date(now).toISOString()} start=${approval.window_start} end=${approval.window_end}`,
  );

  const scope = normalize(approval.scope);
  const otherPending = pending.filter((entry) => entry.file !== requested.file).map((entry) => entry.file);
  add(
    'Scope names exactly this migration',
    scope.includes(requested.file) &&
      scope.includes(String(actualSha)) &&
      !otherPending.some((file) => scope.includes(file)),
    scope || 'blank/template value',
  );

  // Matching owner-register entry (PRODUCTION_OWNER_APPROVAL_REGISTER).
  const registerPath = options.registerPath ?? DEFAULT_REGISTER_PATH;
  try {
    const registerText = fs.readFileSync(registerPath, 'utf8');
    const entry = registerEntry(registerText, { ...approval, change_ref: changeRef }, requested.version);
    add('Approval register entry', entry.ok, entry.detail);
  } catch (error) {
    add('Approval register entry', false, `cannot read ${registerPath} (${error.code ?? error.message})`);
  }

  return finish();
}

export function formatReport(result) {
  const lines = ['Per-migration approval gate (local only — no hosted connection, no execution)'];
  for (const check of result.checks) {
    lines.push(`  ${check.ok ? 'PASS' : 'FAIL'}  ${check.label.padEnd(38)} ${check.detail}`);
  }
  lines.push('');
  if (result.ok) {
    lines.push(`RESULT: ${result.migration.version} is authorized FOR THIS FILE ONLY. No other migration is authorized.`);
    lines.push('Execution must still happen only inside the approved window through the approved owner session.');
  } else {
    lines.push(`RESULT: REFUSED — ${result.blockers.length} blocker(s). No migration is authorized.`);
  }
  return lines.join('\n');
}

function main(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log('usage: node scripts/validate-migration-approval.mjs --migration <file-or-version> [--approvals <json>] [--register <file>]');
      console.log('Refuses with exit 2 unless the exact pending file has one complete, current, registered APPROVED entry and PASS/VERIFIED gating evidence.');
      return 0;
    }
    if (['--migration', '--approvals', '--register'].includes(arg)) {
      const value = argv[i + 1];
      if (!value) {
        console.error(`missing value for ${arg}`);
        return 2;
      }
      if (arg === '--migration') options.migration = value;
      if (arg === '--approvals') options.approvalsPath = path.resolve(value);
      if (arg === '--register') options.registerPath = path.resolve(value);
      i += 1;
      continue;
    }
    console.error(`unknown argument: ${arg}`);
    return 2;
  }
  const result = validateMigrationApproval(options);
  if (!result.ok) {
    console.error(formatReport(result));
    return 2;
  }
  console.log(formatReport(result));
  return 0;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = main(process.argv.slice(2));
}
