import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../supabase/functions/booking-command/index.ts', import.meta.url), 'utf8');

test('booking command is an authenticated, allowlisted RPC boundary', () => {
  assert.match(source, /client\.auth\.getUser\(\)/);
  assert.match(source, /const operations = new Set\(/);
  assert.match(source, /client\.rpc\(body\.operation, rpcArgs\)/);
  assert.doesNotMatch(source, /service_role|SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY/);
  assert.match(source, /body\.operation !== 'string'/);
});

test('booking command preserves server-side idempotency and never accepts arbitrary args', () => {
  assert.match(source, /p_idempotency_key/);
  assert.match(source, /buildRpcArgs\(body\.operation, body\.args\)/);
  assert.match(source, /operation === 'create_stay_checkout'/);
  assert.match(source, /operation === 'pg_create_booking'/);
  assert.match(source, /operation === 'pg_create_payment_intent'/);
  assert.match(source, /operation === 'stay_hold_units'/);
});
