import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (name) => fs.readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');
const booking = read('20261103210000_pg_booking_lifecycle.sql');
const payment = read('20261103220000_pg_payment_lifecycle.sql');
const actor = read('20261103201000_stay_confirmation_actor_authorization.sql');
const boundary = read('20261107032340_authenticated_rpc_security_boundary_audit.sql');

test('booking and payment RPCs have server-side idempotency and transactional locking', () => {
  assert.match(booking, /p_idempotency_key/);
  assert.match(booking, /pg_advisory_xact_lock/);
  assert.match(booking, /IDEMPOTENCY_CONFLICT/);
  assert.match(payment, /p_idempotency_key/);
  assert.match(payment, /for update/i);
});

test('inventory and actor operations are transactional security-definer functions', () => {
  assert.match(actor, /stay_cancel_booking/);
  assert.match(actor, /security definer/i);
  assert.match(actor, /BOOKING_NOT_OWNED_BY_ACTOR/);
  assert.match(actor, /HOLD_NOT_OWNED_BY_ACTOR/);
  assert.match(boundary, /revoke all on function/i);
  assert.match(boundary, /grant execute on function/i);
});

test('failure recovery paths are explicit instead of silently succeeding', () => {
  assert.match(payment, /sweep_expired_payment_intents/);
  assert.match(payment, /pg_cancel_booking/);
  assert.match(booking, /raise exception/);
  assert.match(actor, /HOLD_EXPIRED_OR_MISSING/);
});
