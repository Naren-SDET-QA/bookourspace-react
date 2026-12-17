import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL = readFileSync(
  path.join(ROOT, 'supabase/recovery/platform_module_flags_listing_only_remediation.sql'),
  'utf8',
);
const TARGETS = ['function_hall', 'hotels', 'pg', 'services'];

test('flag remediation is inert unless armed and refuses a read-only session', () => {
  assert.match(SQL, /current_setting\('bos\.listing_only_flags_approved', true\)/);
  assert.match(SQL, /current_setting\('bos\.listing_only_flags_rollback_approved', true\)/);
  assert.match(SQL, /LISTING_ONLY_FLAGS_READ_ONLY_SESSION/);
  assert.match(SQL, /LISTING_ONLY_FLAGS_CONFLICT/);
  const guard = SQL.indexOf("v_allow is distinct from 'yes'");
  const update = SQL.indexOf('update public.platform_module_flags');
  assert.ok(guard > 0 && update > guard);
});

test('forward update touches exactly the four live true modules', () => {
  for (const key of TARGETS) {
    assert.match(SQL, new RegExp(`'${key}'`));
  }
  assert.match(SQL, /expected 4 true rows/);
  assert.match(SQL, /LISTING_ONLY_FLAGS_UPDATE_COUNT/);
  assert.doesNotMatch(SQL, /update public\.(listings|bookings|media_assets)/i);
  assert.match(SQL, /module_key not in \('function_hall', 'hotels', 'pg', 'services'\)/);
});

test('rollback restores only those four rows and does not enable movies checkout', () => {
  assert.match(SQL, /bos\.listing_only_flags_rollback_approved/);
  assert.match(SQL, /set allow_online_booking = true/);
  assert.doesNotMatch(SQL, /module_key\s*=\s*'movies'/);
  assert.match(SQL, /classes\/movies remain false/);
});

test('preconditions and postchecks are read-only transactions', () => {
  assert.equal([...SQL.matchAll(/begin read only;/g)].length, 2);
  assert.equal([...SQL.matchAll(/^rollback;$/gm)].length, 2);
});
