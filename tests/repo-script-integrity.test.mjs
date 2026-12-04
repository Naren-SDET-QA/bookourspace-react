import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

// Regression guards for repository scripts. These run without PostgreSQL, the
// network, or any hosted service: every assertion is a static parse or a path
// existence check.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT_DIRS = ['scripts', 'deploy', 'supabase/tests'];
const SKIP_DIRS = new Set(['node_modules', '.git', '.local', '.agents', 'dist', 'build', 'test-results']);

const bashAvailable = spawnSync('bash', ['-c', 'true']).status === 0;

function walk(dir, predicate, out = []) {
  const absolute = path.join(ROOT, dir);
  if (!fs.existsSync(absolute)) return out;
  for (const entry of fs.readdirSync(absolute, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), predicate, out);
    } else if (predicate(entry.name)) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

function shellScripts() {
  return SCRIPT_DIRS.flatMap((dir) => walk(dir, (name) => name.endsWith('.sh')));
}

function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

function linesInvokingGradle(text) {
  return text.split('\n').filter((line) => line.includes('./gradlew'));
}

test('every shell script parses', { skip: !bashAvailable && 'bash is unavailable' }, () => {
  const scripts = shellScripts();
  assert.ok(scripts.length > 0, 'expected at least one shell script to check');

  const failures = [];
  for (const script of scripts) {
    const result = spawnSync('bash', ['-n', path.join(ROOT, script)], { encoding: 'utf8' });
    if (result.status !== 0) {
      failures.push(`${script}: ${(result.stderr || '').trim()}`);
    }
  }

  assert.deepEqual(failures, [], `shell scripts failed to parse:\n${failures.join('\n')}`);
});

test('the Gradle wrapper is always invoked through bash', () => {
  // android/gradlew is tracked as mode 100644, so a bare `./gradlew` fails with
  // "Permission denied". Both known entry points must call it through bash.
  const sources = ['package.json', ...shellScripts()];
  const workflowDir = path.join(ROOT, '.github', 'workflows');
  if (fs.existsSync(workflowDir)) {
    for (const entry of fs.readdirSync(workflowDir)) {
      if (entry.endsWith('.yml') || entry.endsWith('.yaml')) sources.push(path.join('.github', 'workflows', entry));
    }
  }

  const offenders = [];
  for (const source of sources) {
    for (const line of linesInvokingGradle(read(source))) {
      if (!/bash\s+\.\/gradlew/.test(line)) {
        offenders.push(`${source}: ${line.trim()}`);
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `invoke the wrapper as \`bash ./gradlew ...\` instead of \`./gradlew ...\`:\n${offenders.join('\n')}`,
  );
});

test('both Gradle entry points keep the bash invocation', () => {
  const packageJson = JSON.parse(read('package.json'));
  assert.match(packageJson.scripts['cap:android:debug'], /bash \.\/gradlew assembleDebug/);

  const productionBuild = read(path.join('deploy', 'native', 'build-production.sh'));
  assert.match(productionBuild, /bash \.\/gradlew bundleRelease/);
});

test('package.json scripts reference existing repository files', () => {
  const packageJson = JSON.parse(read('package.json'));
  const missing = [];
  const pathLike = /^(scripts|tests|supabase|deploy|ios|android|docs)\//;

  for (const [name, command] of Object.entries(packageJson.scripts)) {
    for (const rawToken of command.split(/[\s'"|&;()]+/)) {
      const token = rawToken.trim();
      if (!token || token.includes('*') || token.startsWith('-') || token.includes('=')) continue;
      if (!pathLike.test(token)) continue;
      if (!fs.existsSync(path.join(ROOT, token))) missing.push(`${name} -> ${token}`);
    }
  }

  assert.deepEqual(missing, [], `package.json scripts reference missing paths:\n${missing.join('\n')}`);
});

test('the Maps validation harness fails closed on a filtered or skipped test', () => {
  const harness = read(path.join('supabase', 'tests', 'run_location_search_validation.sh'));

  // The harness must select exactly the intended case and reject a skip.
  assert.match(harness, /--test-reporter=tap/);
  assert.match(harness, /--test-name-pattern="\^\$\{TEST_TITLE\}\$"/);
  assert.match(harness, /\$0 == "ok 1 - " title/);
  assert.match(harness, /\$0 == "# tests 1"/);
  assert.match(harness, /\$0 == "# pass 1"/);
  assert.match(harness, /\$0 == "# skipped 0"/);
  assert.match(harness, /exit 1/);

  const source = read(path.join('tests', 'location-search-api.test.mjs'));
  const names = [...source.matchAll(/^test\(\s*'((?:[^'\\]|\\.)*)'/gm)].map((match) => match[1]);
  const title = 'PostgreSQL-backed location API is paged, cacheable, private at table level, and fast on cache hits';

  assert.equal(names.filter((name) => name === title).length, 1, 'the harness title must match exactly one test');
  const metacharacters = ['\\', '^', '$', '.', '|', '?', '*', '+', '(', ')', '[', ']', '{', '}'];
  assert.deepEqual(
    metacharacters.filter((character) => title.includes(character)),
    [],
    'the harness title must not contain regex metacharacters',
  );
});

test('scratch-directory harnesses verify an ownership marker before deleting', () => {
  // Each harness creates a temp cluster under $TMPDIR and deletes it on exit.
  // Deleting without re-checking the marker risks removing an unrelated path
  // if a variable is ever mis-set, so every cleanup must refuse on mismatch.
  const harnesses = [
    { file: 'supabase/tests/run_local_validation.sh', marker: /marker\.read_text\(\)/ },
    { file: 'supabase/tests/run_location_search_validation.sh', marker: /marker\.read_text\(\)/ },
    { file: 'supabase/tests/run_session_revocation_two_instance.sh', marker: /\[ -f "\$TMP_ROOT\/\.owned" \]/ },
    { file: 'supabase/tests/run_advertisement_persistence.sh', marker: /\[ -f "\$TMP_ROOT\/\.owned" \]/ },
    { file: 'supabase/tests/backup_production_readonly.sh', marker: /\[ -f "\$restore_root\/\.owned" \]/ },
    { file: 'supabase/tests/run_dev_backup.sh', marker: /\[ -f "\$restore_root\/\.owned" \]/ },
    { file: 'scripts/verify_backup_restore.sh', marker: /\[ -f "\$TMP_ROOT\/\.owned" \]/ },
  ];
  const deletion = /rm -rf "\$(?:TMP_ROOT|restore_root|ROOT)"|shutil\.rmtree\(root\)/;

  for (const { file, marker } of harnesses) {
    const source = read(file);
    assert.match(source, /mktemp -d/, `${file} must create a fresh scratch directory`);
    assert.match(source, marker, `${file} must compare the ownership marker`);
    assert.match(source, /Refusing cleanup/, `${file} must refuse cleanup when ownership cannot be proven`);
    assert.match(source, deletion, `${file} must delete only its own scratch root`);

    const markerIndex = source.search(marker);
    const deleteIndex = source.search(deletion);
    assert.ok(markerIndex < deleteIndex, `${file} must verify the marker before deleting`);
  }
});

test('the disposable unit suite strips hosted credentials before running', () => {
  const runner = read(path.join('tests', 'run-unit-suite.mjs'));

  assert.match(runner, /hostedMarkers/, 'the runner must detect hosted project markers');
  assert.match(runner, /obkfgxjzlscungkhbyvq/, 'the runner must treat the configured ref as a hosted marker');
  assert.match(runner, /delete env\[name\]/, 'the runner must drop hosted-bearing variables');
  assert.match(runner, /VITE_SUPABASE_PROJECT_ID = 'local'/, 'the runner must force a local client target');
  assert.match(runner, /BOS_TEST_DATABASE_DISPOSABLE/, 'the runner must mark its database disposable');
  assert.match(runner, /BOS_ALLOW_REMOTE_DEVELOPMENT_DATABASE/, 'the runner must refuse remote development databases');
});
