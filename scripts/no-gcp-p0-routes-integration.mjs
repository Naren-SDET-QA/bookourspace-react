#!/usr/bin/env node
/** Disposable PostgreSQL 17.11 integration for the new P0.4/P0.5 service, venue and class gateway routes. */
import { spawnSync } from 'node:child_process';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';

const db = await startDisposablePostgres({ dirPrefix: 'bos-p0-routes.', database: 'p0_routes' });
try {
  const run = spawnSync('deno', ['test', '--allow-env', '--allow-read', '--allow-net=127.0.0.1', 'supabase/functions/api-gateway/p0-routes.integration.test.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, BOS_EDGE_TEST_DATABASE_URL: db.url },
    encoding: 'utf8',
  });
  process.stdout.write(run.stdout || '');
  process.stderr.write(run.stderr || '');
  process.exitCode = run.status ?? 1;
} finally {
  db.stop();
}
