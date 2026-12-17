-- Rollback for 20261214130000_legacy_payment_ledger_rpc.sql.
--
-- This removes only the additive legacy ledger objects. It does not touch
-- payment_intents, payment_provider_events, service_payment_* or venue_* tables,
-- and it does not touch the legacy JSON store.
begin;

drop function if exists public.record_legacy_payment_event(text, text, text, text, text, bigint, text, text);
drop function if exists public.record_legacy_upi_utr(text, text);
drop function if exists public.register_legacy_payment_intent(text, text, bigint, text, text, text, text, text, text, text, text);
drop function if exists public.register_legacy_payment_booking(text, text, bigint, text);

drop table if exists public.legacy_payment_audit;
drop table if exists public.legacy_payment_utrs;
drop table if exists public.legacy_payment_events;
drop table if exists public.legacy_payment_intents;
drop table if exists public.legacy_payment_bookings;

drop function if exists private.reject_legacy_payment_ledger_mutation();

commit;
