# BookOurSpace Phase 11 Supabase Security Status

## SECURITY DEFINER

Current advisor inventory: 12 anon-callable and 64 authenticated-callable functions. Read-only catalog evidence shows mixed intended use: public discovery/availability/quote helpers and authenticated booking/admin/business operations. Existing local SQL includes actor, owner, account-status and Super Admin checks plus earlier security hardening migrations.

Status: **BLOCKED BY EVIDENCE** for function-by-function hosted closure. No blanket revoke is safe.

## Search paths

The five helper functions are covered by local migration `20261201000000_pin_catalog_function_search_paths.sql`, manifest and regression test. This is local-only; hosted status remains unverified.

Status: **FIXED LOCALLY / BLOCKED HOSTED**.

## RLS

The eight no-policy tables are `private.api_rate_limit_windows`, `public.account_closure_audit`, `public.business_backfill_review`, `public.india_locations`, `public.media_asset_publication_audit`, `public.service_delivery_otps`, `public.user_access_audit_events`, and `public.venue_payment_events`. Read-only grants showed no anon/authenticated table grants; access was primarily postgres/service_role. No permissive policy is justified.

Customer, booking, listing, payment, media and admin negative tests pass locally; hosted effective policy behavior is not proven.

## Auth

Leaked-password protection remains reported disabled. Password, OAuth, session and refresh settings are not fully inspectable from this repository/session. Status: **AWAITING OWNER APPROVAL** for provider-console change.

## Extensions

`pg_trgm` is installed in `public`. Local location search depends on it. No install, relocation, upgrade or removal was attempted. Status: **AWAITING OWNER APPROVAL**.

## Recommended least privilege

Capture each function ACL/body/call site, approve only role-specific changes, retain backend-only RLS deny-by-default tables, and verify advisor results after each approved hosted operation.
