import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (rel) => fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
const migration = read('supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql');
const stripComments = (sql) => sql.replace(/--.*$/gm, '');
const sql = stripComments(migration);
const rollback = read('supabase/rollback/20261214_legacy_payment_ledger_rollback.sql');
const platformApi = read('src/server/platformApi.ts');
const server = read('server.ts');
const gateway = read('supabase/functions/api-gateway/handler.ts');
const repository = read('src/server/legacyPaymentLedgerRepository.ts');

test('legacy payment ledger migration is additive, owner-approval-gated and does not migrate records', () => {
  assert.match(migration, /OWNER APPROVAL REQUIRED/);
  assert.match(migration, /No legacy JSON-store record is copied, deleted or settled/);
  assert.match(migration, /Existing payment_intents, payment_provider_events/);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.payment_intents/i);
  assert.doesNotMatch(sql, /update\s+public\.payment_intents/i);
  assert.doesNotMatch(sql, /delete\s+from\s+public\.payment_intents/i);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.payment_provider_events/i);
  assert.doesNotMatch(sql, /update\s+public\.payment_provider_events/i);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.service_payment_intents/i);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.venue_payment_intents/i);
  for (const table of [
    'legacy_payment_bookings', 'legacy_payment_intents', 'legacy_payment_events',
    'legacy_payment_utrs', 'legacy_payment_audit',
  ]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${table}`));
  }
});

test('legacy ledger enforces event identity, ownership, amount/currency, replay and append-only audit', () => {
  assert.match(sql, /event_id text primary key/);
  assert.match(sql, /legacy_payment_intents_provider_payment_unique/);
  assert.match(sql, /legacy_payment_intents_provider_order_unique/);
  assert.match(sql, /booking_id text references public\.legacy_payment_bookings/);
  assert.match(sql, /PAYMENT_BINDING_MISMATCH/);
  assert.match(sql, /PAYMENT_AMOUNT_MISMATCH/);
  assert.match(sql, /PAYMENT_CURRENCY_MISMATCH/);
  assert.match(sql, /DUPLICATE_RAZORPAY_PAYMENT_REPLAY/);
  assert.match(sql, /CROSS_BOOKING_SETTLEMENT/);
  assert.match(sql, /INTENT_NOT_BOUND_TO_BOOKING/);
  assert.match(sql, /on conflict \(event_id\) do nothing/);
  assert.match(sql, /legacy_payment_events_append_only_row/);
  assert.match(sql, /legacy_payment_audit_append_only_row/);
  assert.match(sql, /LEGACY_PAYMENT_LEDGER_APPEND_ONLY/);
  assert.match(sql, /LEGACY_STATUS_REQUIRES_PROVIDER_EVENT/);
});

test('legacy ledger RPCs are fixed-search_path, definer-only service-role writes', () => {
  for (const fn of [
    'register_legacy_payment_booking', 'register_legacy_payment_intent',
    'record_legacy_upi_utr', 'record_legacy_payment_event',
  ]) {
    assert.match(sql, new RegExp(`create or replace function public\\.${fn}`));
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}[\\s\\S]*?from public, anon, authenticated`));
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}[\\s\\S]*?to service_role`));
  }
  assert.equal((sql.match(/security definer/g) || []).length >= 5, true);
  assert.equal((sql.match(/set search_path = ''/g) || []).length >= 5, true);
  assert.doesNotMatch(sql, /grant execute on function public\.(register_legacy|record_legacy)[^;]*\bto (public|anon|authenticated)\b/i);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all) on table public\.legacy_payment/);
  for (const table of [
    'legacy_payment_bookings', 'legacy_payment_intents', 'legacy_payment_events',
    'legacy_payment_utrs', 'legacy_payment_audit',
  ]) {
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(sql, new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated, service_role`));
  }
});

test('payment endpoints use the existing ledger RPCs only in explicit postgres mode', () => {
  assert.match(platformApi, /legacyPaymentLedger\?: LegacyPaymentLedgerRepository \| null/);
  assert.match(platformApi, /deps\.legacyPaymentLedger\.recordEvent\(/);
  assert.match(platformApi, /deps\.legacyPaymentLedger\.getIntent\(/);
  assert.match(platformApi, /deps\.legacyPaymentLedger\.ensureOrderIntent\(/);
  assert.match(platformApi, /mirrorLedgerEventToLegacyStore\(/);
  assert.match(platformApi, /app\.post\('\/api\/payments\/razorpay\/webhook'/);
  assert.match(platformApi, /app\.post\('\/api\/payments\/webhook'/);
  assert.match(server, /app\.post\('\/api\/payments\/verify-upi'/);
  assert.match(server, /BOS_LEGACY_PAYMENT_LEDGER/);
  assert.match(server, /LegacyPaymentLedgerRepository/);
  assert.match(server, /legacyPaymentLedgerRepository\.recordUtr\(/);
  assert.match(server, /legacyPaymentLedger: legacyPaymentLedgerRepository/);
  assert.match(repository, /public\.record_legacy_payment_event/);
  assert.match(repository, /public\.record_legacy_upi_utr/);
  assert.match(repository, /public\.register_legacy_payment_intent/);
  assert.doesNotMatch(repository, /insert\s+into\s+public\.legacy_payment/i);
  assert.doesNotMatch(gateway, /record_legacy_payment_event|record_legacy_upi_utr|register_legacy_payment_/);
  const migrationFiles = fs.readdirSync(new URL('../supabase/migrations', import.meta.url));
  const legacyMigrations = migrationFiles.filter((name) => name.endsWith('.sql')).map((name) =>
    fs.readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8'),
  ).filter((text) => text.includes('function public.record_legacy_payment_event'));
  assert.equal(legacyMigrations.length, 1, 'ledger settlement RPC must have one canonical migration');
  assert.match(rollback, /drop table if exists public\.legacy_payment_audit/);
  assert.doesNotMatch(rollback, /drop table.*public\.(payment_intents|payment_provider_events|service_payment|venue_payment)/);
  assert.match(rollback, /does not touch/);
});
