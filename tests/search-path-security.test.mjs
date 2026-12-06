import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const migration = fs.readFileSync(
  new URL('../supabase/migrations/20261201000000_pin_catalog_function_search_paths.sql', import.meta.url),
  'utf8',
);
const businessHelpers = fs.readFileSync(
  new URL('../supabase/migrations/20261203120000_pin_business_helper_search_paths.sql', import.meta.url),
  'utf8',
);

test('catalog helper functions pin search_path without widening privileges', () => {
  const expected = [
    ['business_module_for_listing', 'pg_catalog'],
    ['service_catalog_apply_hard_rules', 'pg_catalog, public'],
    ['service_catalog_current_tenant', 'pg_catalog'],
    ['service_catalog_is_medicine', 'pg_catalog'],
    ['service_catalog_validate_config', 'pg_catalog'],
  ];
  for (const [name, searchPath] of expected) {
    assert.match(
      migration,
      new RegExp(`alter function public\\.${name}\\([\\s\\S]*?set search_path = ${searchPath.replace(', ', ',\\s*')};`, 'i'),
    );
  }
  assert.doesNotMatch(migration, /grant\s+execute|revoke\s+execute|create\s+policy/i);
  assert.match(migration, /^BEGIN;/m);
  assert.match(migration, /^COMMIT;/m);
});

test('business authorization helpers pin an empty search_path', () => {
  assert.match(businessHelpers, /create or replace function public\.can_access_business_module/i);
  assert.match(businessHelpers, /create or replace function public\.business_publicly_available/i);
  assert.match(businessHelpers, /set search_path = ''/);
  assert.doesNotMatch(businessHelpers, /grant\s+execute|revoke\s+execute/i);
});
