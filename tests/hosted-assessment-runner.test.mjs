import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUNNER = path.join(ROOT, 'supabase/recovery/run_hosted_readonly_assessment.sh');
const ASSESSMENT = fs.readFileSync(path.join(ROOT, 'supabase/recovery/production_assessment_readonly.sql'), 'utf8');

test('hosted assessment runner refuses arguments and never invokes the Supabase CLI', () => {
  const source = fs.readFileSync(RUNNER, 'utf8');
  assert.doesNotMatch(source, /^\s*supabase\s+/m);
  assert.match(source, /logical_recovery_preflight\.sh/);
  assert.match(source, /production_assessment_readonly\.sql/);

  const blocked = spawnSync('bash', [RUNNER, '--dry-run'], { cwd: ROOT, encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /takes no arguments/);
});

test('assessment SQL stays read-only and covers RLS, grants, Storage, RPCs, and the CLI role', () => {
  assert.match(ASSESSMENT, /begin read only;/);
  assert.match(ASSESSMENT, /rollback;/);
  assert.doesNotMatch(ASSESSMENT, /^\s*(insert|update|delete|drop|alter|grant|revoke|create)\b/im);
  assert.match(ASSESSMENT, /storage\.buckets/);
  assert.match(ASSESSMENT, /cli_login_postgres/);
  assert.match(ASSESSMENT, /CLI_LOGIN_EVIDENCE/);
  assert.match(ASSESSMENT, /member_of_postgres/);
  assert.match(ASSESSMENT, /relrowsecurity/);
  assert.match(ASSESSMENT, /security_invoker|reloptions/);
});

test('runner fails closed without the recovery role and does not open a connection as postgres', () => {
  const result = spawnSync('bash', [RUNNER], {
    cwd: ROOT,
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      BOS_RECOVERY_PROJECT_REF: 'obkfgxjzlscungkhbyvq',
      BOS_RECOVERY_HOST: 'aws-0-ap-south-1.pooler.supabase.com',
      BOS_RECOVERY_PORT: '5432',
      BOS_RECOVERY_DBNAME: 'postgres',
      BOS_RECOVERY_DBUSER: 'postgres.obkfgxjzlscungkhbyvq',
      PGPASSFILE: '/tmp/does-not-exist-pgpass',
      PGSSLROOTCERT: '/tmp/does-not-exist-ca.pem',
    },
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /postgres owner login/);
  assert.match(result.stderr, /No connection was opened/);
});
