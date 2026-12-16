import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const script = await readFile(new URL('../scripts/dev-with-stays-db.sh', import.meta.url), 'utf8');

test('dev-with-stays-db falls back to disposable Docker PostgreSQL on host SHMMNI', () => {
  assert.match(script, /start_stays_docker\(\)/);
  assert.match(script, /cleanup_stays_docker/);
  assert.match(script, /pgvector\/pgvector:pg17/);
  assert.match(script, /shmget\|shared memory/);
  assert.match(script, /host initdb exhausted SHMMNI|host PostgreSQL exhausted SHMMNI/);
});

test('Docker fallback covers both initdb and pg_ctl shared-memory failures', () => {
  const initdbBlock = script.slice(script.indexOf('if [ ! -f "$DATA_DIR/PG_VERSION" ]'), script.indexOf('if [ -z "$DOCKER_NAME" ]'));
  const pgctlBlock = script.slice(script.indexOf('if [ -z "$DOCKER_NAME" ]'), script.indexOf('PSQL=('));
  assert.match(initdbBlock, /start_stays_docker/);
  assert.match(pgctlBlock, /start_stays_docker/);
  assert.match(pgctlBlock, /No space left on device/);
  assert.match(script, /-p "127\.0\.0\.1:\$\{DB_PORT\}:5432"/);
  assert.doesNotMatch(script, /docker run[^\n]*0\.0\.0\.0/);
});
