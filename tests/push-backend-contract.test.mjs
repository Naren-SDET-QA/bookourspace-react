import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const register = fs.readFileSync(`${root}/supabase/functions/register-device-token/index.ts`, 'utf8');
const send = fs.readFileSync(`${root}/supabase/functions/send-push-notification/index.ts`, 'utf8');
const sql = fs.readFileSync(`${root}/docs/ai/pending-migrations/20261216000400_push_device_tokens.sql`, 'utf8');

test('device registration is authenticated, account-owned, deduplicated and removable', () => {
  assert.match(register, /admin\.auth\.getUser/);
  assert.match(register, /token_sha256/);
  assert.match(register, /delete\(\)\.eq\('provider'/);
  assert.match(register, /upsert/);
  assert.match(register, /action === 'remove'/);
  assert.doesNotMatch(register, /console\.log\(.*deviceToken/);
});

test('push delivery is admin-authorized and fails closed without provider credentials', () => {
  assert.match(send, /ADMIN_REQUIRED/);
  assert.match(send, /PUSH_PROVIDER_NOT_CONFIGURED/);
  assert.match(send, /PUSH_PROVIDER_ADAPTER_REQUIRED/);
  assert.match(send, /cache-control.*no-store/);
});

test('device-token SQL is RLS-protected and client writes are revoked', () => {
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.push_device_tokens from anon, authenticated/);
  assert.match(sql, /using \(user_id = auth\.uid\(\)\)/);
  assert.match(sql, /unique \(provider, token_sha256\)/);
});
