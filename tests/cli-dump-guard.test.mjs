import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  assertSafeSupabaseInvocation,
  findForbiddenInvocations,
  isReadOnlyFlag,
  redactCommandLine,
  scanRepository,
} from '../scripts/guard-supabase-cli.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GUARD = path.join(ROOT, 'scripts', 'guard-supabase-cli.mjs');
const PREFLIGHT = path.join(ROOT, 'supabase', 'recovery', 'logical_recovery_preflight.sh');

const run = (args) => spawnSync(process.execPath, [GUARD, ...args], { cwd: ROOT, encoding: 'utf8' });

test('functions list is inventory-only and backups restore is forbidden', () => {
  assert.deepEqual(findForbiddenInvocations('supabase functions list --remote=obkfgxjzlscungkhbyvq'), []);
  assert.ok(
    findForbiddenInvocations('supabase functions deploy billing').some((finding) => finding.id === 'functions-mutate'),
  );
  assert.ok(
    findForbiddenInvocations('supabase backups restore --project-ref obkfgxjzlscungkhbyvq').some(
      (finding) => finding.id === 'backups-restore',
    ),
  );
  assert.deepEqual(findForbiddenInvocations('supabase backups list --remote=obkfgxjzlscungkhbyvq'), []);
});

test('dump and dump --dry-run are both classified as forbidden', () => {
  const dryRun = findForbiddenInvocations('supabase db dump --dry-run --project-ref obkfgxjzlscungkhbyvq');
  assert.ok(dryRun.some((finding) => finding.id === 'db-dump-dry-run'), 'dry-run must be recognised');
  assert.ok(dryRun.some((finding) => finding.id === 'db-dump'), 'the underlying dump command must be recognised');

  const plain = findForbiddenInvocations('supabase db dump --schema public');
  assert.deepEqual(plain.map((finding) => finding.id), ['db-dump']);
});

test('--dry-run is never classified as a read-only flag', () => {
  assert.equal(isReadOnlyFlag('--dry-run'), false);
  assert.equal(isReadOnlyFlag('--dry-run=1'), false);
  assert.equal(isReadOnlyFlag('--help'), true);
  assert.equal(isReadOnlyFlag('--version'), true);
  assert.equal(isReadOnlyFlag('--data-only'), false);
});

test('the guard throws on dump and allows non-Supabase commands', () => {
  assert.throws(() => assertSafeSupabaseInvocation('supabase db dump --dry-run'), /FORBIDDEN_SUPABASE_CLI/);
  assert.throws(() => assertSafeSupabaseInvocation(['supabase', 'db', 'dump']), /FORBIDDEN_SUPABASE_CLI/);
  assert.equal(assertSafeSupabaseInvocation('psql -c "select 1"'), true);
  assert.equal(assertSafeSupabaseInvocation('node scripts/guard-supabase-cli.mjs --scan'), true);
});

test('prose that names the command is not treated as an invocation', () => {
  // Reports and comments must remain able to describe the incident.
  assert.deepEqual(findForbiddenInvocations('Never run `supabase db dump --dry-run` here.'), []);
  assert.deepEqual(findForbiddenInvocations('# Prose about supabase db push is documentation.'), []);
});

test('guard CLI exits non-zero on dump and zero on a safe command', () => {
  const blocked = run(['--check', 'supabase db dump --dry-run']);
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /FORBIDDEN_SUPABASE_CLI/);

  const allowed = run(['--check', 'psql -c "select 1"']);
  assert.equal(allowed.status, 0);
  assert.match(allowed.stdout, /PASS/);
});

test('guard output never emits a credential assignment', () => {
  const blocked = run(['--check', 'PGPASSWORD=supersecretvalue supabase db dump --dry-run']);
  assert.equal(blocked.status, 1);
  assert.equal(`${blocked.stdout}${blocked.stderr}`.includes('supersecretvalue'), false);
  assert.equal(`${blocked.stdout}${blocked.stderr}`.includes('PGPASSWORD=supersecretvalue'), false);
});

test('redaction removes credential values from a command line', () => {
  const redacted = redactCommandLine('PGPASSWORD=supersecretvalue pg_dump postgres://u:p@h/db');
  assert.equal(redacted.includes('supersecretvalue'), false);
  assert.equal(redacted.includes('postgres://u:p@h/db'), false);
});

test('no executable workflow file in the repository invokes the Supabase CLI dump', () => {
  // Regression: the incident happened because nothing statically prevented it.
  assert.deepEqual(scanRepository(ROOT), []);

  const scan = run(['--scan']);
  assert.equal(scan.status, 0, scan.stderr);
  assert.match(scan.stdout, /PASS/);
});

test('the recovery preflight refuses CLI arguments and cannot run the Supabase CLI', () => {
  const source = readFileSync(PREFLIGHT, 'utf8');

  // Static: the script never invokes the CLI, and its guard rejects opt-ins.
  assert.deepEqual(findForbiddenInvocations(source), []);
  assert.match(source, /this preflight takes no arguments; it never runs Supabase CLI commands/);
  assert.match(source, /BOS_RECOVERY_SUPABASE_CLI/);
  assert.doesNotMatch(source, /\bexport\s+PGPASSWORD=/, 'preflight must not export a password');
  assert.doesNotMatch(source, /sudo|supabase\s+db\s+dump/, 'preflight must not shell out to the CLI');

  // Behavioural: an argument stops execution before any psql call.
  const guarded = spawnSync('bash', [PREFLIGHT, '--dry-run'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
  });
  assert.equal(guarded.status, 2, 'a stray argument must fail closed with exit 2');
  assert.match(guarded.stderr, /BLOCKED: this preflight takes no arguments/);
});

test('the recovery preflight is wired into the guard documentation set', () => {
  const source = readFileSync(PREFLIGHT, 'utf8');
  assert.match(source, /dry-run is therefore not a read-only mode/i);
});
