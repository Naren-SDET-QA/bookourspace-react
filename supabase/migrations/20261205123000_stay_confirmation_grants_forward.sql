-- =============================================================================
-- Stay confirmation grants — forward migration (2026-12-05).
--
-- Why this file exists: the EXECUTE grant below was briefly added by editing a
-- historical migration (20261103201000). Databases that already ran that
-- version never rerun it, so edited history alone cannot land the grant. This
-- forward migration is the delivery vehicle, and the historical file was
-- restored to its original bytes.
--
-- Scope of this file: the GRANT only.
--   * stay_confirm_booking_for_actor(uuid, text, uuid) → EXECUTE for
--     authenticated. This is the only confirm path the API uses
--     (stayApi.ts /api/stays/holds/:token/confirm via withActor, and
--     stayHostApi.ts). It proves hold ownership, booking ownership and
--     verified payment inside one transaction, so the grant is safe.
--
-- The matching REVOKE lives in its own later migration
-- (20261205124500_stay_confirm_booking_revoke_authenticated.sql) so the two
-- decisions can be reviewed, approved and applied independently: granting the
-- actor-bound path and withdrawing the payment-only path are separate risks.
--
-- Idempotent: GRANT of an already-held privilege succeeds without error.
-- =============================================================================

-- Actor-bound confirm path: safe for authenticated callers (ownership-bound).
grant execute on function public.stay_confirm_booking_for_actor(uuid, text, uuid)
  to authenticated;
