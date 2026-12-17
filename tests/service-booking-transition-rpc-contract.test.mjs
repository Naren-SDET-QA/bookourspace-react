import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(new URL('../supabase/migrations/20261214120000_service_booking_transition_rpc.sql', import.meta.url), 'utf8');
const handler = fs.readFileSync(new URL('../supabase/functions/api-gateway/handler.ts', import.meta.url), 'utf8');
const repository = fs.readFileSync(new URL('../src/server/serviceBookingRepository.ts', import.meta.url), 'utf8');
const serviceApi = fs.readFileSync(new URL('../src/server/serviceBookingApi.ts', import.meta.url), 'utf8');

test('service transition migration is explicitly owner-approval-gated and actor-bound', () => {
  assert.match(source, /OWNER APPROVAL REQUIRED/);
  assert.match(source, /create or replace function public\.service_booking_transition_for_actor/);
  assert.match(source, /security definer/i);
  assert.match(source, /set search_path = ''/);
  assert.match(source, /v_actor uuid := auth\.uid\(\)/);
  assert.match(source, /from public\.profiles where id = v_actor/);
  assert.match(source, /v_profile\.account_status <> 'active'/);
  assert.match(source, /service_bookings where id = p_booking_id for update/);
  assert.match(source, /add column if not exists action text/);
  assert.match(source, /insert into public\.service_booking_events/);
  assert.match(source, /\(booking_id, actor_id, actor_role, from_status, to_status, note, action, reason\)/);
  assert.match(source, /revoke all on function public\.service_booking_transition_for_actor\(uuid, text, text, date, text\) from public, anon/);
  assert.match(source, /grant execute on function public\.service_booking_transition_for_actor\(uuid, text, text, date, text\) to authenticated/);
  assert.doesNotMatch(source, /grant execute on function public\.service_booking_transition_for_actor[^;]*\bto (public|anon)\b/i);
});

test('transition RPC supports only the approved actions and server-side state machine', () => {
  for (const action of ['accept', 'reject', 'start', 'complete', 'reschedule', 'cancel']) {
    assert.match(source, new RegExp(`'${action}'`));
  }
  assert.match(source, /INVALID_SERVICE_ACTION/);
  assert.match(source, /BOOKING_FORBIDDEN/);
  assert.match(source, /PROVIDER_ACTION_REQUIRED/);
  assert.match(source, /RESCHEDULE_PROVIDER_ONLY/);
  assert.match(source, /BOOKING_STATE_CONFLICT/);
  assert.match(source, /COMPLETED_BOOKING_CANNOT_BE_CANCELLED/);
  assert.match(source, /CUSTOMER_CANCEL_WINDOW_CLOSED/);
  assert.match(source, /PROVIDER_CANCEL_WINDOW_CLOSED/);
  assert.match(source, /BOOKING_EXPIRED/);
  assert.match(source, /SERVICE_SLOT_ALREADY_BOOKED/);
  assert.match(source, /OTP_REQUIRED_FOR_CONFIRMATION/);
  assert.match(source, /DELIVERY_CONFIRMATION_REQUIRED/);
  assert.match(source, /PRESCRIPTION_NOT_VERIFIED/);
  assert.match(source, /SERVICE_DOCUMENTS_NOT_VERIFIED/);
  assert.match(source, /LICENSED_PHARMACY_REQUIRED/);
  assert.match(source, /refundEligible/);
  assert.match(source, /payment integrity|never marks the payment/i);
});

test('gateway actions route sends only action/reason/schedule and never client actor or status fields', () => {
  assert.match(handler, /service_booking_transition_for_actor\(\$1::uuid,\$2,\$3,\$4::date,\$5\)/);
  assert.match(handler, /Only action\/reason\/reschedule fields cross the boundary/);
  assert.doesNotMatch(handler, /service_booking_transition_for_actor[^`]*actorId|p_actor[^`]*service_booking_transition/);
});

test('Express ServiceBookingRepository delegates transitions to the same actor-bound RPC', () => {
  assert.match(
    repository,
    /select public\.service_booking_transition_for_actor\(\$1::uuid, \$2, \$3, \$4::date, \$5\) as result/,
  );
  const start = repository.indexOf('async transition(');
  const end = repository.indexOf('async confirmDelivery(');
  assert.ok(start > 0 && end > start, 'transition method boundaries not found');
  const transitionBody = repository.slice(start, end);
  assert.doesNotMatch(transitionBody, /update public\.service_bookings/i);
  assert.doesNotMatch(transitionBody, /appendEvent\(/);
  assert.doesNotMatch(transitionBody, /for update/i);
  assert.match(transitionBody, /await this\.requireActiveProfile\(client, actor\)/);
  assert.match(serviceApi, /repository\.transition\(actor, String\(request\.params\.id \|\| ''\), action, request\.body \|\| \{\}\)/);
});
