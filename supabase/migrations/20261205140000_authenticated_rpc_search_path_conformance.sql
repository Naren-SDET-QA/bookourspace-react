-- =============================================================================
-- Authenticated-RPC search_path conformance (2026-12-05).
--
-- supabase/tests/authenticated_rpc_security_audit_test.sql requires every
-- authenticated-executable SECURITY DEFINER function to pin a search_path
-- that starts with pg_catalog and contains pg_temp. Ten functions carried a
-- bare `public` (or `public, extensions`) setting and failed that rule on a
-- fresh chain. This migration conforms them without touching bodies, grants,
-- or behaviour:
--
--   * `pg_catalog` first: builtins (now(), encode(), current_date, …) keep
--     resolving exactly as before (pg_catalog was already searched).
--   * `public` second: every application table reference in these bodies is
--     either schema-qualified (public.*, auth.*, storage.*) or lives in
--     public, so resolution order for app objects is unchanged.
--   * `pg_temp` last: fallback only; it cannot shadow public relations.
--   * `extensions` retained (in third position) exactly where a body calls an
--     extension-schema routine unqualified — digest()/gen_random_bytes() in
--     the two delivery-OTP functions. Dropping it would break them; moving it
--     after public preserves current resolution.
--
-- Bodies were re-read end to end before choosing per-function paths: no
-- function below references an unqualified object outside
-- pg_catalog/public(/extensions for the OTP pair). ALTER … SET is idempotent
-- and touches no ACLs — the stay_confirm_booking grant boundary from
-- 20261205123000 is unchanged by this file.
--
-- The lists below are deliberately UNQUOTED. A quoted string literal would be
-- stored in proconfig with literal double quotes
-- (search_path="pg_catalog, ..."), which fails the audit suite's
-- pg_catalog-prefix match. Verified empirically on PG 17: unquoted stores as
-- search_path=pg_catalog, public, pg_temp and satisfies the rule.
-- =============================================================================

-- Actor-bound stay confirmation: public-only body, no extension calls.
alter function public.stay_confirm_booking_for_actor(uuid, text, uuid)
  set search_path = pg_catalog, public, pg_temp;

-- Read-only predicates over public.* (+ auth.uid()/is_admin() qualified).
alter function public.business_role(uuid)
  set search_path = pg_catalog, public, pg_temp;
alter function public.is_business_member(uuid, text[])
  set search_path = pg_catalog, public, pg_temp;
alter function public.can_access_business(uuid, text[])
  set search_path = pg_catalog, public, pg_temp;
alter function public.business_module_enabled(uuid, text)
  set search_path = pg_catalog, public, pg_temp;
alter function public.service_provider_has_license(uuid, text)
  set search_path = pg_catalog, public, pg_temp;

-- Delivery workflow writers: public.* only, no extension calls.
alter function public.review_delivery_prescription(uuid, text, text)
  set search_path = pg_catalog, public, pg_temp;
alter function public.confirm_service_delivery(uuid)
  set search_path = pg_catalog, public, pg_temp;

-- Delivery OTP pair: digest()/gen_random_bytes() resolve via extensions.
alter function public.verify_delivery_otp(uuid, text)
  set search_path = pg_catalog, public, extensions, pg_temp;
alter function public.create_delivery_otp(uuid)
  set search_path = pg_catalog, public, extensions, pg_temp;
