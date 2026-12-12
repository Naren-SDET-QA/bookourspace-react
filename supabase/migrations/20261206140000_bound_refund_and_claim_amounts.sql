-- Bound refund-approval and offline-payment-claim amounts.
--
-- Two server-only writes accepted an amount without relating it to the money
-- actually collected for the booking:
--
--   * pg_resolve_dispute stored any refund_approved_paise (and copied it onto
--     bookings.refund_paise), unlike pg_admin_approve_refund which clamps with
--     least(requested, collected). A dispute could approve a refund larger than
--     the customer ever paid.
--   * pg_submit_payment_claim accepted any positive amount up to the global
--     2,000,000,000 cap. After approval that amount is reported as the invoice's
--     offline-collected total, so a provider could attest ₹5,000 collected on a
--     ₹500 reservation.
--
-- These constraints are database-level because both values are written by
-- SECURITY DEFINER functions; a future function edit must not be able to skip
-- the bound.

create schema if not exists private;

create or replace function private.guard_dispute_refund_amount()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_collected bigint;
begin
  if new.refund_approved_paise is null or new.refund_approved_paise <= 0 then
    return new;
  end if;
  select pi.amount_paise
    into v_collected
    from public.payment_intents pi
   where pi.booking_id = new.booking_id
   order by pi.created_at desc
   limit 1;
  if v_collected is not null and new.refund_approved_paise > v_collected then
    raise exception 'REFUND_EXCEEDS_COLLECTED' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_dispute_refund_amount on public.pg_booking_disputes;
create trigger guard_dispute_refund_amount
  before insert or update of refund_approved_paise on public.pg_booking_disputes
  for each row
  execute function private.guard_dispute_refund_amount();

create or replace function private.guard_payment_claim_amount()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_total bigint;
begin
  select coalesce(b.total_paise, round(b.amount * 100)::bigint)
    into v_total
    from public.bookings b
   where b.id = new.booking_id;
  if v_total is not null and v_total > 0 and new.amount_paise > v_total then
    raise exception 'CLAIM_EXCEEDS_BOOKING_TOTAL' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_payment_claim_amount on public.pg_payment_claims;
create trigger guard_payment_claim_amount
  before insert or update of amount_paise on public.pg_payment_claims
  for each row
  execute function private.guard_payment_claim_amount();

comment on function private.guard_dispute_refund_amount() is
  'Rejects a dispute-approved refund larger than the amount actually collected.';
comment on function private.guard_payment_claim_amount() is
  'Rejects an offline payment claim larger than the booking total.';
