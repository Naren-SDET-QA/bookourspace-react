#!/usr/bin/env node
/**
 * Focused validation of the R-6 push-device-tokens transaction wrapper.
 * Disposable loopback PostgreSQL only; never touches hosted systems.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/release/evidence/r6/R6-PUSH-WRAPPER-VALIDATION.json');
const PUSH = path.join(ROOT, 'docs/ai/pending-migrations/20261216000400_push_device_tokens.sql');
const sql = fs.readFileSync(PUSH, 'utf8');
const checks = [];
const add = (name, pass, detail) => checks.push({ name, pass: Boolean(pass), ...(detail ? { detail } : {}) });

function psql(url, text) {
  const file = path.join(os.tmpdir(), `bos-r6-push-${process.pid}-${Math.random().toString(36).slice(2)}.sql`);
  fs.writeFileSync(file, text);
  const res = spawnSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-f', file], { encoding: 'utf8' });
  fs.rmSync(file, { force: true });
  return { status: res.status, stderr: (res.stderr || '').trim().split('\n').slice(-2).join(' | ') };
}

async function state(pool) {
  const rows = await pool.query(`
    select to_regclass('public.push_device_tokens')::text as tbl,
           to_regprocedure('public.touch_push_device_token(uuid)')::text as fn,
           (select count(*) from pg_policies where schemaname='public' and tablename='push_device_tokens')::int as policies`);
  return rows.rows[0];
}

async function cleanup(pool) {
  await pool.query('drop function if exists public.touch_push_device_token(uuid); drop table if exists public.push_device_tokens;');
}

async function main() {
  const db = await startDisposablePostgres({ dirPrefix: 'bos-r6-push-wrap.', database: 'r6_push_wrap' });
  const pool = new Pool({ connectionString: db.url });
  try {
    add('push-file-has-no-transaction-boundary', !/^\s*(begin|commit)\s*;\s*$/im.test(sql), 'file contains no BEGIN/COMMIT');
    add('preapply-absent', (await state(pool)).tbl === null);
    const url = db.url;

    // A. Wrapped failure must roll back all objects.
    const failWrapped = psql(url, `begin;\n${sql}\nselect 1/0;\nrollback;\n`);
    const afterFail = await state(pool);
    add('wrapped-failure-aborts', failWrapped.status !== 0, failWrapped.stderr);
    add('wrapped-failure-rolls-back-all', afterFail.tbl === null && afterFail.fn === null && afterFail.policies === 0, afterFail);

    // B. Explicit transaction success.
    const okWrapped = psql(url, `begin;\n${sql}\ncommit;\n`);
    const afterSuccess = await state(pool);
    add('explicit-transaction-success', okWrapped.status === 0 && afterSuccess.tbl === 'push_device_tokens' && afterSuccess.fn !== null && afterSuccess.policies === 1, { status: okWrapped.status, state: afterSuccess });
    await cleanup(pool);

    // C. Unwrapped failure demonstrates partial apply risk (why wrapper is mandatory).
    const failUnwrapped = psql(url, `${sql}\nselect 1/0;\n`);
    const afterPartial = await state(pool);
    add('unwrapped-failure-leaves-partial-objects', failUnwrapped.status !== 0 && afterPartial.tbl === 'push_device_tokens', { status: failUnwrapped.status, state: afterPartial });
    await cleanup(pool);

    // D. psql --single-transaction works for the wrapper-free file.
    const file = path.join(os.tmpdir(), `bos-r6-push-single-${process.pid}.sql`);
    fs.copyFileSync(PUSH, file);
    const single = spawnSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '-f', file], { encoding: 'utf8' });
    fs.rmSync(file, { force: true });
    const afterSingle = await state(pool);
    add('single-transaction-flag-success', single.status === 0 && afterSingle.tbl === 'push_device_tokens' && afterSingle.fn !== null && afterSingle.policies === 1, { status: single.status, state: afterSingle });
    await cleanup(pool);

    const failed = checks.filter((c) => !c.pass).map((c) => c.name);
    const result = {
      generatedAt: new Date().toISOString(),
      scope: 'disposable loopback PostgreSQL; push migration transaction-wrapper validation only',
      hostedTouched: false,
      verdict: failed.length === 0 ? 'PASS' : 'FAIL',
      failedChecks: failed,
      checks,
      conclusion: 'push migration must be executed with psql --single-transaction or an explicit BEGIN/COMMIT wrapper; raw psql -f can leave partially applied objects on failure',
    };
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result, null, 2));
    if (failed.length) process.exitCode = 1;
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
