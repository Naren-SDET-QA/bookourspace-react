import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VALIDATOR = path.join(ROOT, 'supabase/tests/validate_pending_production_migrations.sh');
const INSTALLER = path.join(ROOT, 'supabase/install_production_migrations.sh');

function validatorPendingFiles() {
  const text = readFileSync(VALIDATOR, 'utf8');
  const vars = Object.fromEntries(
    [...text.matchAll(/^([A-Z_]+)='([^']+)'/gm)].map(([, name, value]) => [name, value]),
  );
  const arrayMatch = text.match(/PENDING_FILES=\(([\s\S]*?)\)/);
  assert.ok(arrayMatch, 'validator must define PENDING_FILES');
  return arrayMatch[1]
    .split(/\s+/)
    .map((token) => token.replace(/^"|"$/g, ''))
    .filter((token) => token && token !== '\\')
    .map((token) => {
      const variable = token.match(/^\$([A-Z_]+)$/);
      assert.ok(variable, `unexpected validator pending token: ${token}`);
      return vars[variable[1]];
    });
}

function installerPendingFiles() {
  const text = readFileSync(INSTALLER, 'utf8');
  const arrayMatch = text.match(/PENDING_FILES=\(([\s\S]*?)\)/);
  assert.ok(arrayMatch, 'installer must define PENDING_FILES');
  return arrayMatch[1]
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.startsWith('supabase/migrations/'));
}

test('installer and validator agree on every pending migration', () => {
  const validator = new Set(validatorPendingFiles());
  const installer = new Set(installerPendingFiles());
  assert.equal(installer.size, validator.size, `installer has ${installer.size} pending files, validator has ${validator.size}`);
  for (const file of validator) {
    assert.ok(installer.has(file), `installer is missing pending migration ${file}`);
  }
  for (const file of installer) {
    assert.ok(validator.has(file), `installer lists a migration the validator does not: ${file}`);
  }
});

test('every pending migration referenced by the installer exists', () => {
  for (const file of installerPendingFiles()) {
    assert.ok(readFileSync(path.join(ROOT, file), 'utf8').length > 0, `missing or empty: ${file}`);
  }
});

test('the installer path keeps its fail-closed preflight requirement', () => {
  const text = readFileSync(INSTALLER, 'utf8');
  assert.match(text, /BOS_MIGRATION_PREFLIGHT_TARGET/);
  assert.match(text, /--apply requires BOS_MIGRATION_PREFLIGHT_TARGET/);
  assert.match(text, /never supabase db push|Never supabase db push/i);
  // The wrapper must still stop before any hosted apply.
  assert.match(text, /Production installer stopped before/);
});

test('the installer enforces per-migration approval on the --apply path', () => {
  const text = readFileSync(INSTALLER, 'utf8');
  assert.match(text, /BOS_MIGRATION_APPROVALS/);
  assert.match(text, /--apply requires BOS_MIGRATION_APPROVALS/);
  assert.match(text, /scripts\/validate-migration-approval\.mjs/);
  assert.match(text, /Per-migration approval refused/);
});
