import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const gateway = fs.readFileSync(new URL('../supabase/functions/api-gateway/handler.ts', import.meta.url), 'utf8');
const plan = fs.readFileSync(new URL('../docs/release/BOOKOURSPACE_SUPABASE_AUTH_FRONTEND_MIGRATION_PLAN.md', import.meta.url), 'utf8');

test('Supabase auth gateway does not mint legacy sessions', () => {
  assert.match(gateway, /auth\/me/);
  assert.match(gateway, /Supabase Auth Bearer|Authorization/);
  assert.match(gateway, /authenticated:\s*true/);
  assert.doesNotMatch(gateway, /sessionToken\s*:/);
});

test('auth migration preserves users and requires server-authoritative role checks', () => {
  assert.match(plan, /auth\.users/);
  assert.match(plan, /profiles\.id = auth\.users\.id/);
  assert.match(plan, /server-side `profiles`\/RLS/);
  assert.match(plan, /cross-user/);
  assert.match(plan, /rollback/);
});
