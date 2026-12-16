import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const handler = read('supabase/functions/api-gateway/handler.ts');
const remaining = read('supabase/functions/api-gateway/remainingRoutes.ts');
const runtime = read('supabase/functions/api-gateway/runtime.ts');
const index = read('supabase/functions/api-gateway/index.ts');
const proxy = read('functions/api/[[path]].ts');
const mapping = read('docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md');
const migrations = fs.readdirSync(new URL('../supabase/migrations', import.meta.url)).map((f) => fs.readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8')).join('\n');

const tupleRe = /\['(GET|POST|PUT|PATCH|DELETE)', '([^']+)'\]/g;
const implementedBlock = handler.match(/export const IMPLEMENTED_ROUTES = \[([\s\S]*?)\] as const;/)?.[1] || '';
const remainingBlock = remaining.match(/export const REMAINING_ROUTE_INVENTORY: ReadonlyArray<readonly \[string, string\]> = \[([\s\S]*?)\];/)?.[1] || '';
const implemented = [...new Set([...implementedBlock.matchAll(tupleRe), ...remainingBlock.matchAll(tupleRe)].map((m) => `${m[1]} ${m[2]}`))];

test('implemented routes are a strict subset of the 287-route no-GCP map', () => {
  const rows = [...mapping.matchAll(/^\| (GET|POST|PUT|PATCH|DELETE) \| `([^`]+)` \|/gm)].map((m) => `${m[1]} ${m[2]}`);
  assert.equal(rows.length, 287);
  for (const route of implemented) assert.ok(rows.includes(route), `route map missing ${route}`);
  assert.equal(implemented.length, 281);
  assert.equal(new Set(implemented).size, 281);
});

test('gateway preserves RLS/auth via transaction-local claims, existing RPCs and fail-closed rate limits', () => {
  for (const marker of [/auth\.uid\(\)/, /BOS_SERVER_HMAC_SECRET/, /timingSafeEqualHex/, /x-razorpay-signature/, /x-bos-signature/]) {
    assert.match(handler, marker);
  }
  for (const marker of [/set local role/, /request\.jwt\.claims/, /request\.jwt\.claim\.sub/, /private\.consume_api_rate_limit/, /auth\/v1\/user/]) {
    assert.match(runtime, marker);
  }
  for (const fn of ['pg_create_booking', 'pg_owner_upsert_inventory', 'venue_create_booking', 'stay_availability', 'stay_hold_units', 'stay_confirm_booking_for_actor', 'stay_release_hold', 'pg_create_payment_intent', 'pg_razorpay_settle_verified_payment', 'pg_settle_verified_payment', 'create_booking_atomic', 'service_listing_profile', 'service_listing_slots', 'create_stay_checkout', 'attach_stay_booking_guest_details', 'settle_stay_provider_event', 'create_service_payment_intent', 'stay_cancel_booking', 'settle_stay_provider_event', 'refund_service_payment', 'settle_service_payment', 'venue_settle_verified_payment', 'pg_admin_booking_overview', 'pg_admin_adjust_booking', 'pg_admin_waive_fee', 'pg_admin_approve_refund', 'is_current_user_super_admin', 'manage_user_access', 'venue_booking_action', 'venue_owner_reschedule_booking', 'venue_open_dispute', 'venue_resolve_dispute', 'class_cancel_enrollment', 'refund_stay_payment', 'service_booking_transition_for_actor', 'stay_price_quote', 'pg_cancel_booking', 'pg_booking_payment_state', 'pg_owner_update_booking', 'create_stay_owner_draft', 'submit_stay_listing_for_review', 'save_stay_listing_documents']) {
    assert.ok(handler.includes(`public.${fn}`), `handler is missing reviewed RPC ${fn}`);
    assert.ok(migrations.includes(`function public.${fn}`), `migration RPC not found: ${fn}`);
  }
  assert.doesNotMatch(handler, /create table|alter table|drop table/i, 'gateway must not embed DDL/migrations');
  assert.match(handler, /loadProfile\(client, \['customer'\]\)/);
  assert.match(handler, /DIRECT_INVOCATION_FORBIDDEN/);
  assert.match(handler, /x-bos-edge-proxy-secret/);
  assert.match(handler, /pg_advisory_xact_lock/);
  assert.match(handler, /setRole\('service_role', ctx\.auth!\.id\)/);
  assert.match(runtime, /BOS_EDGE_DATABASE_URL/);
  assert.match(runtime, /EDGE_DATABASE_TARGET_UNAPPROVED/);
  assert.match(runtime, /https:\/\/project\.supabase\.co|\/auth\/v1\/user/);
  assert.match(index, /Deno\.serve/);
});

test('no GCP, OpenAI or browser-side privileged secrets are introduced', () => {
  for (const source of [handler, runtime, index, proxy]) {
    assert.doesNotMatch(source, /run\.app|googleapis|google\.cloud|openai/i);
    assert.doesNotMatch(source, /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"][^'"]+|service_role_key\s*[:=]\s*['"][^'"]+/i);
  }
});

test('Pages boundary supports an owner-approved Supabase Edge Function path without weakening the default proxy', () => {
  assert.match(proxy, /resolveEdgePath/);
  assert.match(proxy, /BOOKOURSPACE_EDGE_FUNCTION_PATH/);
  assert.match(proxy, /BOOKOURSPACE_EDGE_PROXY_SECRET/);
  assert.match(proxy, /x-bos-edge-proxy-secret/);
  assert.match(proxy, /origin\.hostname\.endsWith\('\.supabase\.co'\)/);
  assert.match(proxy, /cf-connecting-ip/);
  assert.match(proxy, /x-bos-client-ip/);
  assert.match(proxy, /API_ORIGIN_NOT_CONFIGURED/);
  assert.match(proxy, /API_UPSTREAM_UNAVAILABLE/);
  assert.match(proxy, /responseHeaders\.delete\('set-cookie'\)/);
  assert.doesNotMatch(proxy, /x-bos-client-ip.*ALLOWED_REQUEST_HEADERS/s);
});
