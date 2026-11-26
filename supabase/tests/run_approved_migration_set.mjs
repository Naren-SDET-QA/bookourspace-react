#!/usr/bin/env node
// =============================================================================
// BookOurSpace — approved migration set runner (LOCAL / explicit target only)
//
// Applies an explicitly allowlisted, hash-verified subset of supabase/migrations
// in the exact order recorded in supabase/migration-allowlists/*.json.
//
// Design rules (see HOSTED_DEV_MIGRATION_EXECUTION_PROPOSAL_20261122.md §5):
//   * The target connection is read from BOS_MIGRATION_TARGET_URL and must be a
//     loopback host. Cloud/pooler hosts are refused outright, so this tool
//     cannot be pointed at production by accident.
//   * Every file is re-hashed and compared with MIGRATION_MANIFEST.json before
//     anything runs. Unknown, modified, duplicated, excluded or no-op versions
//     abort the run with no SQL executed.
//   * Transaction boundaries are decided from the SQL text, not assumed. Files
//     with no transaction control are wrapped in --single-transaction; files
//     with exactly one leading BEGIN and one trailing COMMIT run as written;
//     anything ambiguous is refused.
//   * A run holds a PostgreSQL advisory lock plus a local pid lock, so two
//     operators cannot apply the set at the same time.
//   * The migration ledger (supabase_migrations.schema_migrations) is NEVER
//     written. The receipt records what actually ran and prints the repair
//     command an owner may run afterwards.
//   * The run stops at the first failure. --resume continues after the failed
//     file, skipping versions this tool already recorded as successful.
//
// Usage:
//   BOS_MIGRATION_TARGET_URL=postgres://... BOS_MIGRATION_CONFIRM=host:port/db \
//     node supabase/tests/run_approved_migration_set.mjs --dry-run
//   ... node supabase/tests/run_approved_migration_set.mjs            # apply
//   ... node supabase/tests/run_approved_migration_set.mjs --resume   # continue
//
// Exit codes: 0 ok · 2 validation · 3 already applied/resume needed ·
//             4 locked · 5 unsafe transaction shape · 6 execution failure
// =============================================================================
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadPolicy,
  evaluateClassification,
  assertLocalPrototypeAllowlist,
  MigrationPolicyError,
} from './lib/migration_deployment_policy.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../..');
const TOOL_VERSION = '1.0.0';
const LOCK_NAMESPACE = 'bos_approved_migration_runner_v1';
const EXIT = { OK: 0, VALIDATION: 2, NOTHING_TO_DO: 3, LOCKED: 4, UNSAFE_TX: 5, FAILED: 6 };
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1']);

function fail(code, message, extra = {}) {
  console.error(`REFUSED (${code}): ${message}`);
  for (const [k, v] of Object.entries(extra)) console.error(`  ${k}: ${v}`);
  process.exit(code);
}

function parseArgs(argv) {
  const args = {
    manifest: 'supabase/MIGRATION_MANIFEST.json',
    allowlist: 'supabase/migration-allowlists/hosted-dev-20261122.json',
    receipts: 'supabase/.migration-runs',
    dryRun: false,
    resume: false,
    log: null,
    psql: process.env.BOS_MIGRATION_PSQL || 'psql',
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--resume') args.resume = true;
    else if (a === '--manifest') args.manifest = argv[++i];
    else if (a === '--allowlist') args.allowlist = argv[++i];
    else if (a === '--receipts') args.receipts = argv[++i];
    else if (a === '--log') args.log = argv[++i];
    else if (a === '--psql') args.psql = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log('See the header of this file for usage and exit codes.');
      process.exit(0);
    } else fail(EXIT.VALIDATION, `unknown argument ${a}`);
  }
  return args;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const redact = (text, secrets) => {
  let out = String(text ?? '');
  for (const s of secrets) if (s) out = out.split(s).join('***');
  out = out.replace(/postgres(?:ql)?:\/\/[^\s'"]+/gi, 'postgres://***');
  out = out.replace(/\bpassword\s*=\s*[^\s;]+/gi, 'password=***');
  return out;
};

// ---------------------------------------------------------------------------
// Target validation — refuses anything that is not a loopback database.
// ---------------------------------------------------------------------------
function resolveTarget() {
  const raw = process.env.BOS_MIGRATION_TARGET_URL || '';
  if (!raw) fail(EXIT.VALIDATION, 'BOS_MIGRATION_TARGET_URL is not set');
  if (/prod|supabase\.co|pooler|amazonaws|azure|gcp/i.test(raw)) {
    fail(EXIT.VALIDATION, 'target URL looks like a cloud/production host; this runner only accepts loopback targets');
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    fail(EXIT.VALIDATION, 'BOS_MIGRATION_TARGET_URL is not a valid URL');
  }
  if (!/^postgres(ql)?:$/.test(url.protocol)) fail(EXIT.VALIDATION, 'target URL must use postgres:// or postgresql://');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!LOOPBACK.has(host)) {
    fail(EXIT.VALIDATION, `target host ${host} is not loopback; refusing to run`);
  }
  const port = url.port || '5432';
  const database = decodeURIComponent(url.pathname.replace(/^\//, '')) || 'postgres';
  const user = decodeURIComponent(url.username || 'postgres');
  const password = decodeURIComponent(url.password || '');
  const identity = `${host}:${port}/${database}`;
  const confirm = process.env.BOS_MIGRATION_CONFIRM || '';
  if (confirm !== identity) {
    fail(EXIT.VALIDATION, `BOS_MIGRATION_CONFIRM must equal the exact target identity "${identity}"`);
  }
  return { host, port, database, user, password, identity, raw };
}

function psqlEnv(target) {
  const env = { ...process.env, PGHOST: target.host, PGPORT: target.port, PGUSER: target.user, PGDATABASE: target.database, PGAPPNAME: 'bos-approved-migration-runner', PGCONNECT_TIMEOUT: '10' };
  if (target.password) env.PGPASSWORD = target.password;
  return env;
}

// ---------------------------------------------------------------------------
// Manifest + allowlist verification.
// ---------------------------------------------------------------------------
function verifySet(args, target) {
  const manifestPath = path.resolve(REPO_ROOT, args.manifest);
  const allowlistPath = path.resolve(REPO_ROOT, args.allowlist);
  for (const p of [manifestPath, allowlistPath]) if (!fs.existsSync(p)) fail(EXIT.VALIDATION, `missing file ${path.relative(REPO_ROOT, p)}`);

  const manifest = readJson(manifestPath);
  const allowlist = readJson(allowlistPath);
  if (!Array.isArray(manifest.migrations) || manifest.migrations.length === 0) fail(EXIT.VALIDATION, 'manifest has no migrations array');

  const manifestByVersion = new Map();
  let lastOrder = 0;
  for (const m of manifest.migrations) {
    if (!/^\d{14}$/.test(m.version)) fail(EXIT.VALIDATION, `manifest version ${m.version} is not 14 digits`);
    if (manifestByVersion.has(m.version)) fail(EXIT.VALIDATION, `manifest has duplicate version ${m.version}`);
    if (!(m.order > lastOrder)) fail(EXIT.VALIDATION, `manifest order is not strictly ascending at ${m.version}`);
    lastOrder = m.order;
    manifestByVersion.set(m.version, m);
  }

  const bucket = (name) => {
    const list = allowlist[name];
    if (!Array.isArray(list)) fail(EXIT.VALIDATION, `allowlist.${name} must be an array`);
    const seen = new Set();
    for (const e of list) {
      if (!e || typeof e.version !== 'string') fail(EXIT.VALIDATION, `allowlist.${name} has an entry without a version`);
      if (seen.has(e.version)) fail(EXIT.VALIDATION, `allowlist.${name} lists ${e.version} twice`);
      seen.add(e.version);
      if (!manifestByVersion.has(e.version)) fail(EXIT.VALIDATION, `allowlist.${name} references unknown migration ${e.version}`);
    }
    return list;
  };

  const applied = bucket('alreadyApplied');
  const apply = bucket('apply');
  const excluded = bucket('excluded');
  const noop = bucket('noop');

  if (apply.length === 0) fail(EXIT.VALIDATION, 'allowlist.apply is empty');

  // Deployment eligibility. This runner is loopback-only, but its allowlist is a
  // hosted-intent plan, so it must obey the same classification: a local-only
  // migration may never appear in the executable set, and the repository
  // manifest must still match the reviewed classification digest. A superseded
  // allowlist is tolerated only as a local prototype input and is reported.
  const isRepositoryManifest = path.resolve(manifestPath) === path.resolve(REPO_ROOT, 'supabase/MIGRATION_MANIFEST.json');
  let classification;
  try {
    const policy = loadPolicy(REPO_ROOT);
    classification = evaluateClassification({ manifest, policy, enforceReviewedSet: isRepositoryManifest });
    const governance = assertLocalPrototypeAllowlist({ allowlist, allowlistPath, classified: classification, policy });
    if (governance.warning) console.warn(`NOTE: ${governance.warning}`);
  } catch (error) {
    if (error instanceof MigrationPolicyError) fail(EXIT.VALIDATION, `${error.code}: ${error.message}`, error.detail);
    throw error;
  }

  const applySet = new Set(apply.map((e) => e.version));
  for (const [label, list] of [['excluded', excluded], ['noop', noop], ['alreadyApplied', applied]]) {
    for (const e of list) {
      if (applySet.has(e.version)) fail(EXIT.VALIDATION, `${e.version} appears in both apply and ${label}`);
    }
  }
  for (const e of noop) {
    if (excluded.some((x) => x.version === e.version)) fail(EXIT.VALIDATION, `${e.version} appears in both noop and excluded`);
  }

  // The apply set must be exactly hosted-eligible − alreadyApplied − excluded − noop.
  const expected = classification.hostedVersions
    .filter((v) => !new Set([...applied, ...excluded, ...noop].map((e) => e.version)).has(v));
  const missing = expected.filter((v) => !applySet.has(v));
  const extra = [...applySet].filter((v) => !expected.includes(v));
  if (missing.length || extra.length) {
    fail(EXIT.VALIDATION, 'allowlist.apply does not match manifest minus applied/excluded/noop', {
      missingFromApply: missing.join(', ') || 'none',
      unexpectedInApply: extra.join(', ') || 'none',
    });
  }

  // Approved order = manifest order, ascending, with no gaps in the apply set.
  const ordered = apply.map((e) => e.version);
  if (ordered.join(',') !== [...ordered].sort().join(',')) fail(EXIT.VALIDATION, 'allowlist.apply is not in ascending version order');

  // Hash verification for every entry in every bucket.
  const secrets = [target.password];
  const checked = [];
  for (const group of [['apply', apply], ['excluded', excluded], ['noop', noop], ['alreadyApplied', applied]]) {
    for (const e of group[1]) {
      const m = manifestByVersion.get(e.version);
      const abs = path.resolve(REPO_ROOT, m.file);
      if (!fs.existsSync(abs)) fail(EXIT.VALIDATION, `manifest file missing on disk: ${m.file}`);
      const actual = sha256(fs.readFileSync(abs));
      if (actual !== m.sha256) {
        fail(EXIT.VALIDATION, `hash mismatch against manifest for ${m.file}`, {
          expected: m.sha256, actual, note: 'the working tree differs from the pinned manifest',
        });
      }
      if (e.sha256 && e.sha256 !== actual) {
        fail(EXIT.VALIDATION, `allowlist sha256 mismatch for ${m.file}`, { allowlist: e.sha256, actual });
      }
      checked.push({ group: group[0], version: e.version, file: m.file, sha256: actual, order: m.order });
    }
  }

  const allowlistSha = sha256(JSON.stringify({ apply, excluded, noop }));
  return { manifest, allowlist, manifestByVersion, apply, excluded, noop, allowlistSha, checked, secrets };
}

// ---------------------------------------------------------------------------
// SQL transaction classification — strips comments, dollar-quoted bodies and
// string literals first, then looks at top-level transaction control only.
// ---------------------------------------------------------------------------
function stripSql(sql) {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i];
    const two = sql.slice(i, i + 2);
    if (two === '--') {
      while (i < n && sql[i] !== '\n') i += 1;
      continue;
    }
    if (two === '/*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (sql.slice(i, i + 2) === '/*') { depth += 1; i += 2; continue; }
        if (sql.slice(i, i + 2) === '*/') { depth -= 1; i += 2; continue; }
        i += 1;
      }
      out += ' ';
      continue;
    }
    if (c === "'") {
      i += 1;
      while (i < n) {
        if (sql[i] === "'" && sql[i + 1] === "'") { i += 2; continue; }
        if (sql[i] === "'") { i += 1; break; }
        i += 1;
      }
      out += " '' ";
      continue;
    }
    if (c === '"') {
      i += 1;
      while (i < n) {
        if (sql[i] === '"' && sql[i + 1] === '"') { i += 2; continue; }
        if (sql[i] === '"') { i += 1; break; }
        i += 1;
      }
      out += ' "id" ';
      continue;
    }
    if (c === '$') {
      const tagMatch = /^\$[A-Za-z_0-9]*\$/.exec(sql.slice(i));
      if (tagMatch) {
        const tag = tagMatch[0];
        const end = sql.indexOf(tag, i + tag.length);
        if (end === -1) { i += tag.length; out += ' '; continue; }
        i = end + tag.length;
        out += ' $$BODY$$ ';
        continue;
      }
    }
    out += c;
    i += 1;
  }
  return out;
}

function transactionProfile(sql) {
  const stripped = stripSql(sql);
  const statements = stripped.split(';').map((s) => s.trim()).filter(Boolean);
  const controlOf = (s) => {
    const m = /^(begin|start\s+transaction|commit|end|rollback|savepoint|release)\b/i.exec(s);
    return m ? m[1].toLowerCase().replace(/\s+/g, ' ').replace('start transaction', 'begin') : null;
  };
  const control = statements.map(controlOf).filter(Boolean);
  if (control.length === 0) return { mode: 'wrap', reason: 'no transaction control statements; wrapped in --single-transaction' };
  const firstIsBegin = controlOf(statements[0]) === 'begin';
  const lastIsCommit = ['commit', 'end'].includes(controlOf(statements[statements.length - 1]));
  if (control.length === 2 && firstIsBegin && lastIsCommit) {
    return { mode: 'self', reason: 'single leading BEGIN and trailing COMMIT; runs as written with ON_ERROR_STOP=1' };
  }
  return {
    mode: 'unsafe',
    reason: `ambiguous transaction control (${control.join(' → ')}); refusing to assume atomicity`,
  };
}

// ---------------------------------------------------------------------------
// Locks.
// ---------------------------------------------------------------------------
function acquirePidLock(identity) {
  const key = sha256(identity).slice(0, 16);
  const lockPath = path.join(os.tmpdir(), `bos-migration-runner-${key}.lock`);
  if (fs.existsSync(lockPath)) {
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
    const pid = Number.parseInt(raw.split(/\s+/)[0], 10);
    let alive = false;
    if (Number.isInteger(pid) && pid > 0) {
      try { process.kill(pid, 0); alive = true; } catch { alive = false; }
    }
    if (alive) fail(EXIT.LOCKED, `another runner holds the local lock for ${identity} (pid ${pid})`);
    fs.unlinkSync(lockPath);
  }
  fs.writeFileSync(lockPath, `${process.pid} ${new Date().toISOString()}\n`, { mode: 0o600 });
  return {
    release() { try { fs.unlinkSync(lockPath); } catch {} },
  };
}

async function acquireDbLock(env, psql) {
  const child = spawn(psql, ['-X', '-q', '-A', '-t'], { env, stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '';
  let err = '';
  child.stdout.on('data', (d) => { out += d.toString(); });
  child.stderr.on('data', (d) => { err += d.toString(); });
  child.on('error', () => {});
  child.stdin.write(`select pg_try_advisory_lock(hashtext('${LOCK_NAMESPACE}'));\n`);
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (/^t$/m.test(out.trim())) {
      return {
        release() {
          try { child.stdin.write(`select pg_advisory_unlock(hashtext('${LOCK_NAMESPACE}'));\n`); } catch {}
          try { child.stdin.end(); } catch {}
          setTimeout(() => { try { child.kill('SIGTERM'); } catch {} }, 250);
        },
      };
    }
    if (/^f$/m.test(out.trim())) {
      try { child.stdin.end(); } catch {}
      try { child.kill('SIGTERM'); } catch {}
      fail(EXIT.LOCKED, 'another session already holds the migration advisory lock on this database');
    }
    if (child.exitCode !== null) break;
    await new Promise((r) => setTimeout(r, 120));
  }
  try { child.stdin.end(); } catch {}
  try { child.kill('SIGTERM'); } catch {}
  fail(EXIT.LOCKED, 'could not acquire the advisory lock (connection error)', { psql: redact(err.trim().slice(0, 300), []) });
}

// ---------------------------------------------------------------------------
// Prior receipts — the only record of what this tool already applied.
// ---------------------------------------------------------------------------
function loadPriorRuns(receiptDir, identity, allowlistSha) {
  const dir = path.resolve(REPO_ROOT, receiptDir);
  if (!fs.existsSync(dir)) return { successes: new Set(), failures: [], runs: 0 };
  const successes = new Set();
  const failures = [];
  let runs = 0;
  for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    let receipt;
    try { receipt = readJson(path.join(dir, name)); } catch { continue; }
    if (receipt.targetIdentity !== identity || receipt.allowlistSha !== allowlistSha) continue;
    runs += 1;
    for (const e of receipt.entries || []) {
      if (e.status === 'success') successes.add(e.version);
      else if (e.status === 'failed') failures.push({ receipt: name, version: e.version });
    }
  }
  return { successes, failures, runs };
}

// ---------------------------------------------------------------------------
// Execution.
// ---------------------------------------------------------------------------
function applyOne(entry, profile, env, psql) {
  const abs = path.resolve(REPO_ROOT, entry.file);
  const args = ['-X', '-q', '-v', 'ON_ERROR_STOP=1'];
  if (profile.mode === 'wrap') args.push('--single-transaction');
  args.push('-f', abs);
  const started = Date.now();
  const res = spawnSync(psql, args, { env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  return {
    durationMs: Date.now() - started,
    exitCode: res.status === null ? -1 : res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
    error: res.error ? String(res.error.message || res.error) : '',
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const target = args.dryRun ? null : resolveTarget();
  const set = verifySet(args, target || { password: '' });
  const secrets = set.secrets;

  const contexts = set.apply.map((e) => {
    const abs = path.resolve(REPO_ROOT, e.file);
    return { entry: e, profile: transactionProfile(fs.readFileSync(abs, 'utf8')) };
  });
  const unsafe = contexts.filter((c) => c.profile.mode === 'unsafe');
  if (unsafe.length) {
    fail(EXIT.UNSAFE_TX, 'files with ambiguous transaction control must be reviewed before execution', Object.fromEntries(
      unsafe.map((c) => [c.entry.version, `${c.entry.file} — ${c.profile.reason}`]),
    ));
  }

  const identity = target ? target.identity : '(dry-run: no target)';
  const prior = target ? loadPriorRuns(args.receipts, identity, set.allowlistSha) : { successes: new Set(), failures: [], runs: 0 };
  const pending = contexts.filter((c) => !prior.successes.has(c.entry.version));

  if (args.dryRun) {
    console.log('DRY RUN — no database connection, no SQL executed');
    console.log(`allowlist      : ${args.allowlist} (sha256 ${set.allowlistSha.slice(0, 16)}…)`);
    console.log(`apply entries  : ${set.apply.length} (verified against manifest)`);
    console.log(`excluded       : ${set.excluded.map((e) => e.version).join(', ') || 'none'}`);
    console.log(`no-op          : ${set.noop.map((e) => e.version).join(', ') || 'none'}`);
    console.log(`transactional  : ${contexts.filter((c) => c.profile.mode === 'wrap').length} wrapped, ${contexts.filter((c) => c.profile.mode === 'self').length} self-managed`);
    console.log('plan:');
    for (const c of contexts) console.log(`  ${c.entry.version}  ${c.profile.mode.padEnd(4)}  ${c.entry.file}`);
    process.exit(EXIT.OK);
  }

  if (prior.failures.length && !args.resume) {
    fail(EXIT.NOTHING_TO_DO, 'a previous run failed; inspect the receipt and pass --resume to continue', {
      failed: prior.failures.map((f) => f.version).join(', '),
    });
  }
  if (pending.length === 0) {
    fail(EXIT.NOTHING_TO_DO, `all ${set.apply.length} versions are already recorded as successful for ${identity}`);
  }
  if (prior.successes.size > 0 && !args.resume) {
    fail(EXIT.NOTHING_TO_DO, 'some versions are already recorded; pass --resume to apply the remainder', {
      recorded: String(prior.successes.size), remaining: String(pending.length),
    });
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const receiptDir = path.resolve(REPO_ROOT, args.receipts);
  fs.mkdirSync(receiptDir, { recursive: true });
  const receiptPath = path.join(receiptDir, `run-${stamp}-${process.pid}.json`);

  const pidLock = acquirePidLock(identity);
  const env = psqlEnv(target);
  const dbLock = await acquireDbLock(env, args.psql);

  const receipt = {
    tool: 'run_approved_migration_set',
    toolVersion: TOOL_VERSION,
    allowlist: args.allowlist,
    allowlistSha: set.allowlistSha,
    targetIdentity: identity,
    startedAt: new Date().toISOString(),
    resume: args.resume,
    priorRuns: prior.runs,
    mode: 'apply',
    entries: [],
  };

  const logEntries = [];
  const logEvent = (event, extra = {}) => {
    const line = { ts: new Date().toISOString(), event, ...extra };
    logEntries.push(line);
    if (args.log) {
      try {
        fs.mkdirSync(path.dirname(path.resolve(REPO_ROOT, args.log)), { recursive: true });
        fs.appendFileSync(path.resolve(REPO_ROOT, args.log), `${JSON.stringify(line)}\n`, { mode: 0o600 });
      } catch {}
    }
  };
  logEvent('run_start', { targetIdentity: identity, resume: args.resume, pending: pending.length, priorRuns: prior.runs, allowlistSha: set.allowlistSha });
  let failed = null;
  try {
    for (const c of pending) {
      const res = applyOne(c.entry, c.profile, env, args.psql);
      const record = {
        version: c.entry.version,
        file: c.entry.file,
        sha256: c.entry.sha256,
        transactionMode: c.profile.mode,
        durationMs: res.durationMs,
        status: res.exitCode === 0 ? 'success' : 'failed',
        exitCode: res.exitCode,
      };
      if (res.exitCode !== 0) {
        record.errorTail = redact(`${res.stderr}\n${res.error}`.trim(), secrets).split('\n').slice(-12).join('\n');
      }
      receipt.entries.push(record);
      logEvent(record.status === 'success' ? 'migration_applied' : 'migration_failed', {
        version: c.entry.version, file: c.entry.file, sha256: c.entry.sha256,
        transactionMode: c.profile.mode, durationMs: res.durationMs, exitCode: res.exitCode,
      });
      console.log(`${record.status === 'success' ? 'PASS' : 'FAIL'}  ${c.entry.version}  ${c.profile.mode.padEnd(4)}  ${(res.durationMs / 1000).toFixed(2)}s  ${c.entry.name}`);
      if (record.status === 'failed') { failed = record; break; }
    }
  } finally {
    receipt.finishedAt = new Date().toISOString();
    const successes = receipt.entries.filter((e) => e.status === 'success').map((e) => e.version);
    receipt.summary = {
      attempted: receipt.entries.length,
      succeeded: successes.length,
      failed: receipt.entries.filter((e) => e.status === 'failed').length,
      skippedAlreadyApplied: set.apply.length - pending.length,
      remaining: set.apply.length - (prior.successes.size + successes.length),
    };
    receipt.ledger = {
      written: false,
      note: 'This runner never writes supabase_migrations.schema_migrations. Record the versions that succeeded only, after owner approval.',
      repairCommand: successes.length
        ? `npx supabase migration repair --linked --status applied ${successes.join(' ')}`
        : null,
    };
    fs.writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
    logEvent('run_finished', {
      succeeded: receipt.summary.succeeded, failed: receipt.summary.failed,
      remaining: receipt.summary.remaining, receipt: path.relative(REPO_ROOT, receiptPath),
      ledgerWritten: false,
    });
    dbLock.release();
    pidLock.release();
  }

  console.log('');
  console.log(`receipt        : ${path.relative(REPO_ROOT, receiptPath)}`);
  console.log(`applied        : ${receipt.summary.succeeded} of ${set.apply.length} (this run ${receipt.summary.attempted - receipt.summary.failed}, skipped ${receipt.summary.skippedAlreadyApplied})`);
  console.log('ledger         : untouched (no supabase_migrations writes)');
  if (receipt.ledger.repairCommand) console.log('owner action   :', receipt.ledger.repairCommand);
  if (failed) {
    console.error('');
    console.error(`STOPPED at ${failed.version} (${failed.file}) after ${receipt.summary.succeeded} successful file(s).`);
    console.error('Earlier files are recorded in the receipt; the failed file is rolled back if its transaction mode was wrap or self.');
    console.error('Fix the cause, then re-run with --resume. No ledger row was written.');
    process.exit(EXIT.FAILED);
  }
  process.exit(EXIT.OK);
}

main().catch((e) => {
  console.error(`UNEXPECTED: ${e && e.stack ? e.stack : e}`);
  process.exit(1);
});
