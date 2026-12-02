#!/usr/bin/env node
/**
 * Double-apply preflight for migration apply windows.
 *
 * Why this exists
 * ---------------
 * `20261129100000_application_session_revocations.sql` is single-shot: applying
 * it a second time raises
 *   policy "application_session_revocations_server_only" ... already exists
 * The first apply is DDL inside `begin; ... commit;`, so a retry, a duplicated
 * window, or a re-run after a partial window fails halfway through a file that
 * the ledger may or may not have recorded. Editing an already-applied migration
 * to make it idempotent is not allowed (it rewrites history), so the guard lives
 * here instead.
 *
 * What it does (all non-destructive)
 * ----------------------------------
 *   1. Refuses any non-loopback target. It runs against a disposable cluster or
 *      a local restore of the hosted snapshot, never the hosted database.
 *   2. Refuses a candidate whose working-tree sha256 no longer matches
 *      `supabase/MIGRATION_MANIFEST.json` (the "fix it by editing the file"
 *      shortcut).
 *   3. Probe A: applies the file inside `BEGIN; ... ROLLBACK;`. If the objects
 *      already exist the migration has already been applied to this target, so
 *      a second apply is refused (DOUBLE_APPLY_REFUSED).
 *   4. Probe B: applies the file twice inside one `BEGIN; ... ROLLBACK;`. The
 *      second application sees the first one's uncommitted objects, exactly like
 *      a real second apply, so a non-idempotent migration is classified
 *      `single-shot` with the real PostgreSQL error.
 *   5. Records a claim per target+version in a window state file. A second
 *      preflight for the same version inside the same window is refused even
 *      when the first one has not committed anything yet.
 *
 * Nothing is ever committed: every probe ends in ROLLBACK, and the state file
 * lives outside the repository.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { assertLoopbackTarget, sanitizeSqlForRollbackDryRun } from './migration-dry-run.mjs';

export const WINDOW_TTL_MS = 12 * 60 * 60 * 1000;
export const DEFAULT_STATE_PATH = path.join(os.tmpdir(), 'bos-migration-apply-window.json');

const ALREADY_EXISTS = /already exists|duplicate key value|duplicate object/i;

export function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

export function targetIdentity(connectionString) {
  const parsed = assertLoopbackTarget(connectionString);
  const database = String(parsed.pathname || '').replace(/^\//, '');
  return `${parsed.hostname}:${parsed.port || '5432'}/${database}`;
}

function runPsql(connectionString, sqlText) {
  const res = spawnSync('psql', [connectionString, '-X', '-q', '-v', 'ON_ERROR_STOP=1'], {
    input: sqlText,
    encoding: 'utf8',
    env: { ...process.env, LC_ALL: 'C', LANG: 'C' },
  });
  if (res.error) throw new Error(`PREFLIGHT_PSQL_UNAVAILABLE: ${res.error.message}`);
  const detail = [res.stderr, res.stdout].filter(Boolean).join('\n').trim();
  return { ok: res.status === 0, detail };
}

/**
 * Classifies one migration against one target without committing anything.
 * Returns 'idempotent' | 'single-shot' | 'already-applied'.
 */
export function classifyDoubleApply({ connectionString, sql, filename = 'migration.sql' }) {
  assertLoopbackTarget(connectionString);
  let body;
  try {
    body = sanitizeSqlForRollbackDryRun(sql, filename).sql;
  } catch (error) {
    throw new Error(`PREFLIGHT_UNSUPPORTED_SQL: ${filename}: ${error.message}`);
  }
  if (!body.trim()) throw new Error(`PREFLIGHT_EMPTY_MIGRATION: ${filename}`);

  const single = runPsql(connectionString, `begin;\n${body}\nrollback;\n`);
  if (!single.ok) {
    if (ALREADY_EXISTS.test(single.detail)) {
      return { classification: 'already-applied', detail: single.detail };
    }
    throw new Error(`PREFLIGHT_PROBE_FAILED: ${filename} does not apply cleanly on this target:\n${single.detail}`);
  }

  const doubled = runPsql(connectionString, `begin;\n${body}\n${body}\nrollback;\n`);
  if (doubled.ok) return { classification: 'idempotent', detail: '' };

  if (!ALREADY_EXISTS.test(doubled.detail)) {
    // A failure that is not a re-apply collision means we cannot prove the
    // migration is safe to run once; refuse rather than guess.
    throw new Error(`PREFLIGHT_PROBE_FAILED: ${filename} failed on a second apply for an unexpected reason:\n${doubled.detail}`);
  }
  return { classification: 'single-shot', detail: doubled.detail };
}

export function readWindowState(statePath = DEFAULT_STATE_PATH) {
  if (!fs.existsSync(statePath)) return { schemaVersion: 1, target: null, claims: [] };
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch (error) {
    throw new Error(`PREFLIGHT_STATE_UNREADABLE: ${statePath}: ${error.message}`);
  }
  if (!parsed || !Array.isArray(parsed.claims)) {
    throw new Error(`PREFLIGHT_STATE_INVALID: ${statePath} has no claims array`);
  }
  return { schemaVersion: 1, ...parsed };
}

export function writeWindowState(statePath, state) {
  const dir = path.dirname(statePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${statePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, statePath);
}

function liveClaims(state, target, now = Date.now()) {
  return (state.claims || []).filter((claim) => {
    if (claim.target !== target) return false;
    const at = Date.parse(claim.at);
    return Number.isFinite(at) && now - at < WINDOW_TTL_MS;
  });
}

/** Pure checksum pin check so it can be exercised without a database. */
export function assertManifestChecksums({ candidates, manifest }) {
  const pinned = new Map((manifest?.migrations || []).map((m) => [m.file, m]));
  const unpinned = [];
  for (const candidate of candidates) {
    const entry = pinned.get(candidate.file);
    if (!entry) {
      unpinned.push(candidate.file);
      continue;
    }
    const actual = sha256(fs.readFileSync(candidate.absolutePath, 'utf8'));
    if (actual !== entry.sha256) {
      throw new Error(
        `PREFLIGHT_CHECKSUM_MISMATCH: ${candidate.file} is pinned as ${entry.sha256} but the working tree is ${actual}. ` +
          'Do not edit an applied migration to make it idempotent; add a new forward migration instead.',
      );
    }
  }
  return { checked: candidates.length - unpinned.length, unpinned };
}

/**
 * Runs the full preflight for one apply window. Throws DOUBLE_APPLY_REFUSED
 * (never writes claims) when any candidate has already been applied to the
 * target or already claimed in the current window.
 */
export function runApplyPreflight({
  connectionString,
  candidateFiles,
  statePath = DEFAULT_STATE_PATH,
  newWindow = false,
  manifestPath = path.join(process.cwd(), 'supabase', 'MIGRATION_MANIFEST.json'),
  now = new Date(),
}) {
  const target = targetIdentity(connectionString);

  const candidates = candidateFiles.map((file) => {
    const absolutePath = path.resolve(file);
    const content = fs.readFileSync(absolutePath, 'utf8');
    return {
      file: path.relative(process.cwd(), absolutePath).split(path.sep).join('/'),
      absolutePath,
      name: path.basename(absolutePath),
      version: (path.basename(absolutePath).match(/^(\d{14})/) || [])[1] || path.basename(absolutePath),
      content,
      sha256: sha256(content),
    };
  });
  if (candidates.length === 0) throw new Error('PREFLIGHT_NO_CANDIDATES: pass --migration or --since');

  let manifest = null;
  if (fs.existsSync(manifestPath)) {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  }
  const pins = manifest ? assertManifestChecksums({ candidates, manifest }) : { checked: 0, unpinned: candidates.map((c) => c.file) };

  const previous = readWindowState(statePath);
  const claims = newWindow ? [] : liveClaims(previous, target, now.getTime());
  const refused = new Set(claims.map((claim) => claim.version));

  const results = [];
  for (const candidate of candidates) {
    if (refused.has(candidate.version)) {
      const claim = claims.find((entry) => entry.version === candidate.version);
      throw new Error(
        `DOUBLE_APPLY_REFUSED: ${candidate.name} was already attempted on ${target} in this apply window at ${claim.at}. ` +
          'Confirm the first attempt did not commit, then start a new window with --new-window.',
      );
    }

    const { classification, detail } = classifyDoubleApply({
      connectionString,
      sql: candidate.content,
      filename: candidate.name,
    });

    if (classification === 'already-applied') {
      throw new Error(
        `DOUBLE_APPLY_REFUSED: ${candidate.name} is already applied to ${target}; applying it again would fail mid-file. ` +
          'Verify the ledger for this version before opening a new window.',
      );
    }

    results.push({ ...candidate, classification, detail });
  }

  const state = {
    schemaVersion: 1,
    target,
    claims: [
      ...claims,
      ...results.map((result) => ({
        version: result.version,
        file: result.file,
        sha256: result.sha256,
        classification: result.classification,
        target,
        at: now.toISOString(),
      })),
    ],
  };
  writeWindowState(statePath, state);

  return {
    target,
    statePath,
    checksum: pins,
    migrations: results.map((result) => ({
      version: result.version,
      file: result.file,
      classification: result.classification,
      detail: result.detail,
    })),
  };
}

export function selectCandidates({ migrations, since, explicit }) {
  if (explicit.length > 0) return explicit;
  if (!since) return [];
  return migrations
    .filter((migration) => migration.version > since)
    .map((migration) => path.resolve(process.cwd(), migration.file));
}

function parseArgs(argv) {
  const options = { migrations: [], since: null, target: process.env.BOS_MIGRATION_TARGET_URL || '', statePath: DEFAULT_STATE_PATH, newWindow: false, manifestPath: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--target') options.target = argv[++i] || '';
    else if (arg === '--migration') options.migrations.push(argv[++i] || '');
    else if (arg === '--since') options.since = argv[++i] || null;
    else if (arg === '--state') options.statePath = path.resolve(argv[++i] || DEFAULT_STATE_PATH);
    else if (arg === '--manifest') options.manifestPath = path.resolve(argv[++i]);
    else if (arg === '--new-window') options.newWindow = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`PREFLIGHT_UNKNOWN_ARG: ${arg}`);
  }
  return options;
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  if (options.help) {
    console.log('usage: migration-apply-preflight.mjs --target <loopback postgres url> (--migration <file> | --since <version>) [--state <path>] [--new-window]');
    return;
  }
  if (!options.target) {
    console.error('PREFLIGHT_TARGET_REQUIRED: pass --target <loopback postgres url>. Hosted targets are refused by design.');
    process.exit(1);
  }

  const manifestPath = options.manifestPath || path.join(process.cwd(), 'supabase', 'MIGRATION_MANIFEST.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : null;
  const candidateFiles = selectCandidates({
    migrations: manifest?.migrations || [],
    since: options.since,
    explicit: options.migrations.map((file) => path.resolve(process.cwd(), file)),
  });
  if (candidateFiles.length === 0) {
    console.error('PREFLIGHT_NO_CANDIDATES: pass --migration <file> (repeatable) or --since <14-digit version>.');
    process.exit(1);
  }

  try {
    const summary = runApplyPreflight({
      connectionString: options.target,
      candidateFiles,
      statePath: options.statePath,
      newWindow: options.newWindow,
      manifestPath,
    });
    for (const migration of summary.migrations) {
      const note = migration.classification === 'single-shot'
        ? `single-shot (second apply raises: ${(migration.detail.split('\n').find((line) => ALREADY_EXISTS.test(line)) || 'already exists').trim()})`
        : migration.classification;
      console.log(`[preflight] ${migration.file} -> ${note}`);
    }
    if (summary.checksum.unpinned.length > 0) {
      console.log(`[preflight] warning: not pinned in MIGRATION_MANIFEST.json: ${summary.checksum.unpinned.join(', ')}`);
    }
    console.log(`PASS: ${summary.migrations.length} migration(s) cleared for a single apply on ${summary.target}. Window state: ${summary.statePath}`);
  } catch (error) {
    console.error(error.message);
    process.exit(/DOUBLE_APPLY_REFUSED/.test(error.message) ? 2 : 1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
