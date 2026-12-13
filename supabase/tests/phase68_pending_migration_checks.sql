-- Phase 68 pending-migration preflight and postflight checks.
--
-- READ-ONLY. Run as a DBA against the authorized hosted production project
-- before and after the 12-file pending set. Do not run the postflight as the
-- proof of a migration that was not applied.
--
-- Recommended session settings before each file:
--   set lock_timeout = '5s';
--   set statement_timeout = '60s';
--
-- The 12 files and their order are recorded in
-- docs/release/BOOKOURSPACE_PHASE68_ZERO_BLOCKER_CLOSURE_REPORT.md.

\echo '=== PREFLIGHT: applied migration ledger (latest 30) ==='
select version, name, inserted_at
  from supabase_migrations.schema_migrations
 order by version desc
 limit 30;

\echo '=== PREFLIGHT: required booking columns ==='
select column_name, data_type, is_nullable, column_default
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'bookings'
   and column_name in ('payment_status','payment_mode','total_paise','payment_utr',
                       'qr_signature','qr_pass_token','refund_paise','updated_at')
 order by column_name;

\echo '=== PREFLIGHT: required roles and schemas ==='
select rolname from pg_roles where rolname in ('anon','authenticated','service_role') order by rolname;
select nspname from pg_namespace where nspname = 'private';

\echo '=== PREFLIGHT: records that exceed the new bounds (review only, not mutated) ==='
select d.id, d.booking_id, d.refund_approved_paise, pi.amount_paise as last_intent_paise
  from public.pg_booking_disputes d
  join lateral (
    select amount_paise from public.payment_intents p
     where p.booking_id = d.booking_id order by p.created_at desc limit 1
  ) pi on true
 where d.refund_approved_paise is not null
   and d.refund_approved_paise > pi.amount_paise;

select c.id, c.booking_id, c.amount_paise, b.total_paise
  from public.pg_payment_claims c
  join public.bookings b on b.id = c.booking_id
 where b.total_paise is not null and b.total_paise > 0
   and c.amount_paise > b.total_paise;

\echo '=== PREFLIGHT: long-running transactions on affected tables ==='
select pid, state, now() - xact_start as age, left(query, 120) as query
  from pg_stat_activity
 where xact_start is not null
   and now() - xact_start > interval '30 seconds'
   and query ~* '(bookings|payment_intents|pg_booking_disputes|pg_payment_claims)'
 order by age desc;

-- ===========================================================================
-- POSTFLIGHT: run only after all 12 files are applied.
-- ===========================================================================

\echo '=== POSTFLIGHT: three Phase 66 migrations are in the ledger ==='
select version, name
  from supabase_migrations.schema_migrations
 where version in ('20261206120000','20261206130000','20261206140000')
 order by version;

\echo '=== POSTFLIGHT: money-guard triggers exist ==='
select tgname, tgrelid::regclass as table_name
  from pg_trigger
 where not tgisinternal
   and tgname in ('guard_booking_money_columns','guard_dispute_refund_amount','guard_payment_claim_amount')
 order by tgname;

\echo '=== POSTFLIGHT: client write privileges on bookings are revoked ==='
select has_table_privilege('authenticated','public.bookings','INSERT') as auth_insert,
       has_table_privilege('authenticated','public.bookings','UPDATE') as auth_update,
       has_table_privilege('authenticated','public.bookings','DELETE') as auth_delete,
       has_table_privilege('anon','public.bookings','INSERT') as anon_insert,
       has_table_privilege('authenticated','public.bookings','SELECT') as auth_select;

\echo '=== POSTFLIGHT: partial refunds settle against the approved amount ==='
select pg_get_functiondef('public.pg_razorpay_settle_verified_payment'::regproc) ~
       'p_payload_amount_paise <> v_booking.refund_paise' as has_approved_refund_compare;

\echo '=== POSTFLIGHT: trusted RPCs remain denied to authenticated ==='
select p.proname,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('create_booking_atomic','stay_hold_units','stay_cancel_allocation',
                     'create_service_payment_intent','create_stay_checkout',
                     'pg_create_payment_intent','record_live_edit_cinema_audit',
                     'finalize_media_asset','stay_confirm_booking')
 order by p.proname;
