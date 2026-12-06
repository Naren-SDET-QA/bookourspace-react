import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const GUARD = path.join(ROOT, 'scripts', 'prevent-credential-commit.sh');

async function repo() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'bos-staged-secret-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'BookOurSpace test'], { cwd: dir });
  return dir;
}

function runGuard(cwd) {
  return spawnSync('bash', [GUARD], { cwd, encoding: 'utf8' });
}

function stage(cwd, file) {
  execFileSync('git', ['add', '--', file], { cwd });
}

function stagedPatch(cwd) {
  return execFileSync('git', ['diff', '--cached', '--binary'], { cwd, encoding: 'utf8' });
}

test('staged secret-like content is rejected without revealing its value', async () => {
  const cwd = await repo();
  const secret = 'ghp_' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890';
  await writeFile(path.join(cwd, 'notes.md'), `temporary token: ${secret}\n`);
  stage(cwd, 'notes.md');
  const before = stagedPatch(cwd);
  const result = runGuard(cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /notes\.md \(cloud-access-token\)/);
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, /ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890/);
  assert.equal(await readFile(path.join(cwd, 'notes.md'), 'utf8'), `temporary token: ${secret}\n`);
  assert.equal(stagedPatch(cwd), before);
});

test('safe placeholders and documentation are accepted', async () => {
  const cwd = await repo();
  await writeFile(path.join(cwd, 'runbook.md'), 'Use PASSWORD=<owner-secret> and token=__TOKEN_PLACEHOLDER__.\n');
  stage(cwd, 'runbook.md');
  const result = runGuard(cwd);
  assert.equal(result.status, 0, result.stderr);
});

test('unstaged secret-like content is not treated as staged', async () => {
  const cwd = await repo();
  await writeFile(path.join(cwd, 'notes.md'), 'safe documentation\n');
  stage(cwd, 'notes.md');
  execFileSync('git', ['commit', '-qm', 'baseline'], { cwd });
  await writeFile(path.join(cwd, 'notes.md'), 'token: ghp_' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890\n');
  const result = runGuard(cwd);
  assert.equal(result.status, 0, result.stderr);
});

test('rejection does not modify files or the index', async () => {
  const cwd = await repo();
  const content = 'api key: sb_secret_' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ123456\n';
  await writeFile(path.join(cwd, 'config.ts'), content);
  stage(cwd, 'config.ts');
  const before = stagedPatch(cwd);
  const result = runGuard(cwd);
  assert.equal(result.status, 1);
  assert.equal(await readFile(path.join(cwd, 'config.ts'), 'utf8'), content);
  assert.equal(stagedPatch(cwd), before);
});
