import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'deploy/cloudrun/verify-deployment-config.py');

test('the Cloud Run configuration audit passes without failures', () => {
  const result = spawnSync('python3', [SCRIPT], { encoding: 'utf8' });
  assert.equal(result.error, undefined, `python3 could not run: ${result.error?.message}`);
  assert.equal(
    result.status,
    0,
    `audit failed:\n${result.stdout}\n${result.stderr}`,
  );
  assert.match(result.stdout, /PASS\s+startup probe uses a documented health path/);
  assert.match(result.stdout, /PASS\s+liveness probe uses a process-only path/);
  assert.match(result.stdout, /PASS\s+production env template declares an explicit production Supabase project/);
  assert.doesNotMatch(result.stdout, /^FAIL\s/m);
});
