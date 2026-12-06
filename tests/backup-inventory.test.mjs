import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { findForbiddenInvocations } from '../scripts/guard-supabase-cli.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'supabase/recovery/list_physical_backups.sh');

test('backup inventory script lists backups and never restores', () => {
  const source = fs.readFileSync(SCRIPT, 'utf8');
  assert.match(source, /supabase backups list/);
  assert.match(source, /supabase backups list --project-ref=\"\$EXPECTED_REF\" --output-format json/);
  assert.doesNotMatch(source, /supabase backups list --remote=/);
  assert.equal(
    findForbiddenInvocations(source).filter((finding) => finding.id === 'backups-restore').length,
    0,
  );
  assert.deepEqual(
    findForbiddenInvocations(source.split('\n').find((line) => /supabase backups list/.test(line))),
    [],
  );
  assert.ok(
    findForbiddenInvocations('supabase backups restore --timestamp 1').some((finding) => finding.id === 'backups-restore'),
  );

  const blocked = spawnSync('bash', [SCRIPT, '--restore'], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { PATH: process.env.PATH },
  });
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /takes no arguments/);
});

test('backup inventory parser prints PITR and recovery points from Management API JSON', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bos-backups.'));
  try {
    const bin = path.join(tmp, 'bin');
    fs.mkdirSync(bin);
    const payload = {
      pitr_enabled: false,
      walg_enabled: true,
      region: 'ap-south-1',
      backups: [
        { status: 'COMPLETED', inserted_at: '2026-12-04T02:38:57.087Z', is_physical_backup: true },
        { status: 'COMPLETED', inserted_at: '2026-11-27T02:38:57.506Z', is_physical_backup: true },
      ],
    };
    fs.writeFileSync(
      path.join(bin, 'supabase'),
      `#!/usr/bin/env bash\nprintf '%s\\n' '${JSON.stringify(payload)}'\n`,
      { mode: 0o700 },
    );
    const result = spawnSync('bash', [SCRIPT], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { PATH: `${bin}:${process.env.PATH}` },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /pitr_enabled=False|pitr_enabled=false/);
    assert.match(result.stdout, /walg_enabled=True|walg_enabled=true/);
    assert.match(result.stdout, /recovery_point_newest=2026-12-04T02:38:57.087Z/);
    assert.match(result.stdout, /NO_RESTORE/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
