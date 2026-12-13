-- Booking money and verification fields are server-owned.
--
-- The row-level policies on public.bookings correctly limit *which* rows a
-- customer or provider may touch, but they do not limit *which columns* an
-- UPDATE may change. A signed-in customer could therefore PATCH their own
-- booking to payment_status = 'verified' (and copy or keep a QR token), and
-- every server read of that row — receipts, check-in, host workspace — would
-- treat an unpaid booking as paid.
--
-- This trigger makes the money/verification columns writable only by trusted
-- server contexts: SECURITY DEFINER functions owned by the database owner, or
-- a transaction that has explicitly switched to service_role. Everything else
-- may still create a booking with default payment state and update ordinary
-- fields, but cannot mint payment state.

create schema if not exists private;

create or replace function private.guard_booking_money_columns()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  trusted boolean;
begin
  trusted := coalesce(current_setting('request.jwt.claim.role', true), '') = 'service_role'
    or current_user in ('postgres', 'supabase_admin', 'service_role', 'supabase_auth_admin');

  if trusted then
    if tg_op = 'UPDATE' then
      new.updated_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- A non-server insert may only create the default, unverified booking.
    if new.payment_status is distinct from 'pay_later'
       or new.payment_mode is distinct from 'pay_later'
       or new.payment_utr is not null
       or new.qr_signature is not null
       or new.qr_pass_token is not null
       or new.total_paise is not null
       or new.refund_paise is not null then
      raise exception 'BOOKING_PAYMENT_FIELDS_SERVER_MANAGED' using errcode = '42501';
    end if;
    return new;
  end if;

  if new.payment_status is distinct from old.payment_status
     or new.payment_mode is distinct from old.payment_mode
     or new.payment_utr is distinct from old.payment_utr
     or new.qr_signature is distinct from old.qr_signature
     or new.qr_pass_token is distinct from old.qr_pass_token
     or new.total_paise is distinct from old.total_paise
     or new.refund_paise is distinct from old.refund_paise then
    raise exception 'BOOKING_PAYMENT_FIELDS_SERVER_MANAGED' using errcode = '42501';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists guard_booking_money_columns on public.bookings;
create trigger guard_booking_money_columns
  before insert or update on public.bookings
  for each row
  execute function private.guard_booking_money_columns();

-- Defence in depth: bookings are created and settled by server-side RPCs and
-- the API, never by direct browser table writes. Revoke the write privileges
-- explicitly so a hosted project's default grants (which the local disposable
-- chain does not reproduce) cannot leave the table client-writable. SELECT
-- remains, filtered by the row-level policies.
revoke insert, update, delete on public.bookings from anon;
revoke insert, update, delete on public.bookings from authenticated;
-- A role still inherits privileges granted to PUBLIC. Revoke those too; the
-- explicit anon/authenticated revoke above is not sufficient if a hosting
-- default privilege ever grants the table to PUBLIC.
revoke insert, update, delete on public.bookings from public;
grant select on public.bookings to authenticated;

comment on function private.guard_booking_money_columns() is
  'Rejects client writes to booking payment/verification columns; only server contexts may set them.';
