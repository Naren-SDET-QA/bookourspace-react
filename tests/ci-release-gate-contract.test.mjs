import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CI_PATH = path.join(ROOT, '.github/workflows/ci.yml');
const PENDING_VALIDATOR = path.join(ROOT, 'supabase/tests/validate_pending_production_migrations.sh');
const require = createRequire(import.meta.url);
const YAML = require('yaml');

const CI_TEXT = readFileSync(CI_PATH, 'utf8');

function checksSteps() {
  const workflow = YAML.parse(CI_TEXT);
  const steps = workflow?.jobs?.checks?.steps;
  assert.ok(Array.isArray(steps), 'CI checks job must define a steps array');
  return steps;
}

function checksJobRuns() {
  return checksSteps()
    .map((step) => String(step.run ?? ''))
    .join('\n');
}

test('CI workflow parses and keeps the core release gates', () => {
  const runs = checksJobRuns();
  for (const required of [
    'npm ci',
    'npm test',
    'npm run lint',
    'npm run build',
    'scripts/check-client-bundle-secrets.mjs',
    'scripts/prevent-credential-commit.sh',
  ]) {
    assert.ok(runs.includes(required), `CI checks job must run: ${required}`);
  }
});

test('CI verifies the migration manifest and pending migration package', () => {
  const runs = checksJobRuns();
  assert.ok(
    runs.includes('node supabase/tests/migration_manifest.mjs'),
    'CI must verify the migration manifest checksums',
  );
  assert.ok(
    runs.includes('bash supabase/tests/validate_pending_production_migrations.sh'),
    'CI must validate the pending production migration package',
  );
});

test('CI verifies the recovery preflight guards', () => {
  const runs = checksJobRuns();
  assert.ok(
    runs.includes('bash supabase/tests/logical_recovery_preflight_guard_test.sh'),
    'CI must run the fail-closed recovery preflight guard suite',
  );
});

test('secret scanning covers full history with a pinned, verified binary', () => {
  const runs = checksJobRuns();
  assert.match(runs, /gitleaks git \. --config \.gitleaks\.toml --no-banner --redact --log-opts=--all --exit-code 1/,
    'gitleaks must scan the full history and fail the job');
  assert.match(runs, /gitleaks_\$\{GITLEAKS_VERSION\}_linux_x64\.tar\.gz/, 'the release tarball must be downloaded explicitly');
  assert.match(runs, /sha256sum --check --strict/, 'the downloaded scanner must be checksum-verified');
  assert.match(runs, /GITLEAKS_SHA256=[a-f0-9]{64}/, 'the expected scanner checksum must be pinned');
  assert.match(runs, /--config \.gitleaks\.toml/, 'the reviewed allowlist must be applied');
  const steps = checksSteps();
  const checkout = steps.find((step) => String(step.uses ?? '').includes('actions/checkout'));
  assert.equal(checkout?.with?.['fetch-depth'], 0, 'full history requires fetch-depth: 0');
});

test('the CI checks job provisions PostgreSQL so DB suites cannot silently skip', () => {
  const runs = checksJobRuns();
  // The suite requires the PostgreSQL 17 client (pg_dump/pg_restore/initdb);
  // Ubuntu's default package is 16, so CI installs 17 from the PGDG repository.
  assert.match(runs, /apt-get install -y -qq postgresql-17 postgresql-client-17/);
  assert.match(runs, /apt\.postgresql\.org/);
  assert.match(runs, /\/usr\/lib\/postgresql\/17\/bin", 'the disposable cluster needs initdb/pg_ctl on PATH');
});

test('security and migration gates fail closed', () => {
  const gatePattern = /migration|recovery|secret|credential|gitleaks|safety boundary/i;
  for (const step of checksSteps()) {
    const label = `${step.name ?? ''} ${step.uses ?? ''} ${step.run ?? ''}`;
    if (!gatePattern.test(label)) continue;
    assert.notEqual(
      step['continue-on-error'],
      true,
      `gate must not be allowed to fail without failing the job: ${step.name}`,
    );
    assert.doesNotMatch(
      String(step.run ?? ''),
      /\|\|\s*true/,
      `gate must not swallow failures with "|| true": ${step.name}`,
    );
  }
});

test('pending migration validator uses a portable SHA-256 utility', () => {
  const script = readFileSync(PENDING_VALIDATOR, 'utf8');
  assert.match(script, /command -v sha256sum/, 'must prefer sha256sum on Linux CI');
  assert.match(script, /shasum -a 256/, 'must keep the macOS shasum fallback');
  assert.match(script, /no SHA-256 utility found/, 'must fail closed when neither utility exists');
  // The old macOS-only direct call must not be used by expect_sha again.
  assert.doesNotMatch(
    script,
    /actual="\$\(shasum -a 256/,
    'expect_sha must not call shasum directly',
  );
});
