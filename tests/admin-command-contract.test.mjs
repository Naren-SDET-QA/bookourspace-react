import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../supabase/functions/admin-command/index.ts', import.meta.url), 'utf8');

test('admin command requires a caller JWT and uses an explicit operation allowlist', () => {
  assert.match(source, /client\.auth\.getUser\(\)/);
  assert.match(source, /const operations = new Set\(/);
  assert.match(source, /client\.rpc\(body\.operation, args\)/);
  assert.doesNotMatch(source, /SERVICE_ROLE|service_role|SUPABASE_SECRET/);
});

test('admin command binds actor identity server-side and validates refund input', () => {
  assert.match(source, /p_actor: actor/);
  assert.match(source, /Number\.isSafeInteger\(amount\) && amount > 0/);
  assert.match(source, /pg_admin_adjust_booking/);
  assert.match(source, /pg_admin_approve_refund/);
  assert.match(source, /platform_admin_save_module_settings/);
});
