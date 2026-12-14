#!/usr/bin/env node
/** Start a disposable loopback PostgreSQL cluster, seed one profile, and run the Deno gateway integration test. */
import { spawnSync } from 'node:child_process';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const userId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const db = await startDisposablePostgres({ dirPrefix: 'bos-edge-it.', database: 'edge_it' });
try {
  db.psql(['-d', db.database, '-q', '-v', 'ON_ERROR_STOP=1', '-c',
    `insert into auth.users (id,email,raw_user_meta_data) values ('${userId}','edge@example.test','{}'::jsonb) on conflict (id) do nothing;
     insert into public.profiles (id,email,full_name,role,account_status) values ('${userId}','edge@example.test','Edge User','customer','active')
       on conflict (id) do update set role='customer', account_status='active';`]);
  const run = spawnSync('deno', ['test', '--allow-env', '--allow-read', '--allow-net=127.0.0.1', 'supabase/functions/api-gateway/integration.test.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, BOS_EDGE_TEST_DATABASE_URL: db.url, BOS_EDGE_TEST_USER_ID: userId },
    encoding: 'utf8',
  });
  process.stdout.write(run.stdout || '');
  process.stderr.write(run.stderr || '');
  process.exitCode = run.status ?? 1;
} finally {
  db.stop();
}
