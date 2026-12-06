-- =============================================================================
-- Revoke authenticated EXECUTE on the payment-only stay confirmation path.
--
-- Audited 2026-12-05: public.stay_confirm_booking(uuid, text) checks
-- payment_status = 'verified' and nothing else — no hold ownership, no booking
-- ownership, no auth.uid() binding. Its own header states that only the server
-- may turn a hold into a paid stay. An authenticated grant would expose it
-- through PostgREST RPC to any authenticated user holding a hold token and a
-- booking id, i.e. a payment-confirmation bypass.
--
-- Why a forward migration rather than an edit: the historical file
-- (20261101000002) already revokes it from public/anon/authenticated at
-- creation and grants it to service_role, so databases built from the migration
-- set are correct. A grant was briefly written into history on 2026-12-05; any
-- database that ran that version keeps the widened ACL unless a later,
-- forward-only statement converges it. Editing history does not re-run.
--
-- Deliberately independent of 20261205123000 (the actor-bound grant): this file
-- stands alone, so withdrawing the payment-only path needs no approval of, and
-- no dependency on, the grant for the ownership-bound path. Applying it alone
-- is safe on any database; applying the grant alone leaves this path exposed,
-- which is why this file sorts after it.
--
-- Idempotent: REVOKE of a never-held privilege succeeds without error.
-- =============================================================================

revoke execute on function public.stay_confirm_booking(uuid, text)
  from authenticated;
