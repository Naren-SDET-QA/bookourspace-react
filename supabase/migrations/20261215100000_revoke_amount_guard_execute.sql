-- Trigger-only amount guards are not an API surface.  Their SECURITY DEFINER
-- privilege is exercised by PostgreSQL trigger execution, while no client or
-- application RPC calls either function directly.
begin;

revoke all on function private.guard_dispute_refund_amount() from public, anon, authenticated, service_role;
revoke all on function private.guard_payment_claim_amount() from public, anon, authenticated, service_role;

commit;
