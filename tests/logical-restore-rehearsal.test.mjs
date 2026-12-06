import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'supabase/recovery/logical_restore_rehearsal.sh');

function run(env = {}) {
  return spawnSync('bash', [SCRIPT], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: process.env.HOME, LC_ALL: 'C', LANG: 'C', ...env },
  });
}

test('restore rehearsal refuses a hosted URL and missing disposable flag', () => {
  const url = run({
    BOS_RESTORE_DISPOSABLE: '1',
    BOS_RESTORE_DUMP: 'postgresql://postgres.obkfgxjzlscungkhbyvq@aws-0-ap-south-1.pooler.supabase.com:5432/postgres',
  });
  assert.equal(url.status, 2);
  assert.match(url.stderr, /filesystem path, not a URL/);

  const missing = run({ BOS_RESTORE_DUMP: '/tmp/does-not-exist.dump' });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /BOS_RESTORE_DISPOSABLE=1/);

  const alias = run({
    BOS_RESTORE_DISPOSABLE: '1',
    BOS_RESTORE_PGDMP: 'postgresql://postgres@aws-0-ap-south-1.pooler.supabase.com:5432/postgres',
  });
  assert.equal(alias.status, 2);
  assert.match(alias.stderr, /filesystem path, not a URL/);
});

test('restore rehearsal refuses to run without a recorded approval reference', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-restore-approval.'));
  const dump = path.join(work, 'probe.dump');
  try {
    fs.writeFileSync(dump, 'PGDMPmock-archive-for-approval-gate-test');
    const missing = run({ BOS_RESTORE_DISPOSABLE: '1', BOS_RESTORE_DUMP: dump });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /BOS_RESTORE_APPROVAL_REF/);

    const malformed = run({
      BOS_RESTORE_DISPOSABLE: '1',
      BOS_RESTORE_DUMP: dump,
      BOS_RESTORE_APPROVAL_REF: 'bad ref with spaces',
    });
    assert.equal(malformed.status, 2);
    assert.match(malformed.stderr, /A-Za-z0-9/);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});

test('restore rehearsal restores a local custom dump onto disposable PostgreSQL 17', () => {
  const sourceUrl = process.env.BOS_TEST_DATABASE_URL;
  const adminUrl = process.env.BOS_TEST_PG_ADMIN_URL;
  if (!sourceUrl || !adminUrl) {
    test.skip('requires the unit-suite disposable PostgreSQL');
    return;
  }

  const parsed = new URL(sourceUrl);
  const admin = new URL(adminUrl);
  assert.equal(parsed.hostname, '127.0.0.1');
  assert.equal(admin.hostname, '127.0.0.1');
  const psqlEnv = { ...process.env, LC_ALL: 'C', LANG: 'C' };
  const psqlBase = ['-h', parsed.hostname, '-p', parsed.port, '-U', 'postgres'];
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-restore-dump.'));
  const dump = path.join(work, 'probe.dump');
  try {
    const probe = spawnSync('psql', [...psqlBase, '-d', parsed.pathname.slice(1), '-v', 'ON_ERROR_STOP=1', '-c',
      'create table if not exists public.restore_rehearsal_probe (id int primary key); insert into public.restore_rehearsal_probe values (1) on conflict do nothing;'],
      { encoding: 'utf8', env: psqlEnv });
    assert.equal(probe.status, 0, probe.stderr);

    const dumped = spawnSync('pg_dump',
      [...psqlBase, '-d', parsed.pathname.slice(1), '-Fc', '-t', 'public.restore_rehearsal_probe', '-f', dump],
      { encoding: 'utf8', env: psqlEnv });
    assert.equal(dumped.status, 0, dumped.stderr);
    assert.equal(fs.readFileSync(dump).subarray(0, 5).toString(), 'PGDMP');

    const restored = run({
      BOS_RESTORE_DISPOSABLE: '1',
      BOS_RESTORE_DUMP: dump,
      BOS_RESTORE_APPROVAL_REF: 'test-approval-ref',
    });
    assert.equal(restored.status, 0, restored.stderr || restored.stdout);
    assert.match(restored.stdout, /PASS: disposable PostgreSQL 17 restore rehearsal/);
    assert.match(restored.stdout, /NO_HOSTED_TARGET/);
    assert.doesNotMatch(`${restored.stdout}${restored.stderr}`, /PGPASSWORD|postgres:\/\//);

    const target = 'bos_restore_target';
    const drop = spawnSync('psql', [...psqlBase, '-d', admin.pathname.slice(1), '-v', 'ON_ERROR_STOP=1', '-c',
      `drop database if exists ${target}`],
      { encoding: 'utf8', env: psqlEnv });
    assert.equal(drop.status, 0, drop.stderr);
    const create = spawnSync('psql', [...psqlBase, '-d', admin.pathname.slice(1), '-v', 'ON_ERROR_STOP=1', '-c',
      `create database ${target}`],
      { encoding: 'utf8', env: psqlEnv });
    assert.equal(create.status, 0, create.stderr);
    const inCluster = spawnSync('pg_restore',
      ['-h', parsed.hostname, '-p', parsed.port, '-U', 'postgres', '--no-owner', '--no-acl', `--dbname=${target}`, dump],
      { encoding: 'utf8', env: psqlEnv });
    assert.equal(inCluster.status, 0, inCluster.stderr);
    const count = spawnSync('psql', [...psqlBase, '-d', target, '-tAc', 'select count(*) from public.restore_rehearsal_probe;'],
      { encoding: 'utf8', env: psqlEnv });
    assert.equal(count.status, 0, count.stderr);
    assert.equal(count.stdout.trim(), '1');
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
});
