import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'supabase/recovery/cli_login_incident_status.sh');

function run(env = {}) {
  return spawnSync('bash', [SCRIPT], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env },
  });
}

test('cli_login incident status refuses postgres and stays open without live evidence', () => {
  const postgres = run({ BOS_RECOVERY_DBUSER: 'postgres.obkfgxjzlscungkhbyvq' });
  assert.equal(postgres.status, 2);
  assert.match(postgres.stderr, /postgres and cli_login_postgres are refused/);
  assert.match(postgres.stderr, /No connection was opened/);

  const missing = run({});
  assert.equal(missing.status, 2);
  assert.match(missing.stdout, /INCIDENT_OPEN/);
  assert.match(missing.stdout, /NO_ROLE_CHANGE/);
  assert.doesNotMatch(`${missing.stdout}${missing.stderr}`, /INCIDENT_CLOSED/);
});

test('cli_login incident closes only with fresh bos_recovery_readonly catalog evidence', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-cli-login.'));
  try {
    const stale = path.join(tmp, 'stale.txt');
    fs.writeFileSync(
      stale,
      [
        'CLI_LOGIN_EVIDENCE',
        'role_exists=t',
        'rolcanlogin=f',
        'active_sessions=0',
        'member_of_postgres=t',
        'evidence_role=bos_recovery_readonly',
        'captured_at=2026-12-03T12:00:00Z',
      ].join('\n'),
    );
    const open = run({ BOS_CLI_LOGIN_EVIDENCE: stale });
    assert.equal(open.status, 2);
    assert.match(open.stdout, /INCIDENT_OPEN/);

    const fresh = path.join(tmp, 'fresh.txt');
    fs.writeFileSync(
      fresh,
      [
        'CLI_LOGIN_EVIDENCE',
        'role_exists=t',
        'rolcanlogin=f',
        'active_sessions=0',
        'member_of_postgres=f',
        'evidence_role=bos_recovery_readonly',
        `captured_at=${new Date().toISOString()}`,
      ].join('\n'),
    );
    const closed = run({ BOS_CLI_LOGIN_EVIDENCE: fresh });
    assert.equal(closed.status, 0, closed.stdout + closed.stderr);
    assert.match(closed.stdout, /INCIDENT_CLOSED/);
    assert.match(closed.stdout, /NO_ROLE_CHANGE/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
