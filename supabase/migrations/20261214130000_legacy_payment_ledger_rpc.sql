-- BookOurSpace — P0.3 legacy payment ledger (local design, owner approval required).
--
-- OWNER APPROVAL REQUIRED. This migration is authored and tested locally only.
-- It must not be applied to the hosted database until the owner approves the
-- ledger schema, ownership rules, event identity, grants, rollback plan and
-- live verification plan.
--
-- Scope:
--   * Additive only. Existing payment_intents, payment_provider_events,
--     service_payment_intents/events and venue payment tables are untouched.
--   * No legacy JSON-store record is copied, deleted or settled by this
--     migration. The JSON store remains the write path until the owner
--     approves a separate, explicit backfill and cutover.
--   * Express/Edge endpoints are not rewired by this migration.
--
-- Why the existing tables cannot safely absorb the legacy JSON flows:
--   * payment_intents requires an auth.users UUID owner and a stay booking FK;
--     legacy owners are opaque text ids ("USR-*", "guest", "sess-user-*") and
--     legacy bookings live in the JSON compatibility store.
--   * service_payment_intents requires a UUID service_bookings row.
--   * payment_provider_events lacks booking ownership, currency, provider
--     order/payment references and the legacy refund/authorized event types.
--   * The JSON store itself is a read-modify-write file with no row locks,
--     transactional settlement or append-only audit.
--
-- Security properties:
--   * New tables have RLS enabled with no browser policies.
--   * Browser roles and service_role receive no direct write grants. Only the
--     reviewed SECURITY DEFINER RPCs may write.
--   * Provider events and audit rows are append-only.
--   * Event identity is the primary key; duplicate/concurrent replay is safe.
--   * Payment -> booking ownership, provider payment uniqueness, amount and
--     currency are re-checked inside the settlement RPC.

begin;

-- ---------------------------------------------------------------------------
-- 1. Legacy ledger tables (empty until an owner-approved explicit backfill).
-- ---------------------------------------------------------------------------
create table if not exists public.legacy_payment_bookings (
  booking_id text primary key check (btrim(booking_id) <> ''),
  owner_user_id text not null check (btrim(owner_user_id) <> ''),
  total_amount_paise bigint not null check (total_amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  payment_status text not null default 'pay_later'
    check (payment_status in ('pay_later', 'pending_verification', 'verified', 'refunded', 'failed')),
  payment_provider text,
  payment_reference text,
  refund_paise bigint check (refund_paise is null or refund_paise > 0),
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.legacy_payment_intents (
  intent_id text primary key check (btrim(intent_id) <> ''),
  owner_user_id text not null check (btrim(owner_user_id) <> ''),
  booking_id text references public.legacy_payment_bookings(booking_id) on delete restrict,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  purpose text not null check (purpose in ('booking', 'subscription', 'service')),
  provider text not null default 'razorpay' check (btrim(provider) <> ''),
  provider_order_id text,
  provider_payment_id text,
  merchant_vpa text,
  plan_or_listing text,
  status text not null default 'created'
    check (status in ('created', 'pending', 'pending_provider_reconciliation', 'verified', 'failed', 'rejected', 'refunded')),
  settlement_source text
    check (settlement_source is null or settlement_source = 'trusted_provider_webhook'),
  utr_number text,
  refund_paise bigint check (refund_paise is null or refund_paise > 0),
  refunded_at timestamptz,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint legacy_payment_intents_provider_order_unique unique (provider, provider_order_id),
  constraint legacy_payment_intents_provider_payment_unique unique (provider, provider_payment_id)
);

create index if not exists idx_legacy_payment_intents_booking
  on public.legacy_payment_intents (booking_id, created_at desc);
create index if not exists idx_legacy_payment_intents_owner
  on public.legacy_payment_intents (owner_user_id, created_at desc);

create table if not exists public.legacy_payment_events (
  event_id text primary key check (btrim(event_id) <> ''),
  provider text not null check (btrim(provider) <> ''),
  event_type text not null check (event_type in (
    'payment.captured', 'payment.failed', 'payment.authorized',
    'refund.processed', 'refund.succeeded'
  )),
  intent_id text not null references public.legacy_payment_intents(intent_id) on delete restrict,
  booking_id text references public.legacy_payment_bookings(booking_id) on delete restrict,
  provider_order_id text,
  provider_payment_id text,
  amount_paise bigint not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  payload_sha256 text not null check (btrim(payload_sha256) <> ''),
  outcome text not null check (outcome in ('settled', 'marked_failed', 'refunded', 'replayed', 'ignored')),
  received_at timestamptz not null default now(),
  processed_at timestamptz not null default now()
);

create index if not exists idx_legacy_payment_events_intent
  on public.legacy_payment_events (intent_id, received_at desc);
create index if not exists idx_legacy_payment_events_booking
  on public.legacy_payment_events (booking_id, received_at desc);

create table if not exists public.legacy_payment_utrs (
  utr_number text primary key check (utr_number ~ '^[A-Za-z0-9]{12,22}$'),
  intent_id text not null references public.legacy_payment_intents(intent_id) on delete restrict,
  status text not null check (status in ('pending_provider_reconciliation', 'verified')),
  recorded_at timestamptz not null default now(),
  verified_at timestamptz
);

create table if not exists public.legacy_payment_audit (
  id bigint generated always as identity primary key,
  event_id text not null references public.legacy_payment_events(event_id) on delete restrict,
  intent_id text not null references public.legacy_payment_intents(intent_id) on delete restrict,
  booking_id text references public.legacy_payment_bookings(booking_id) on delete restrict,
  action text not null,
  provider text not null,
  provider_payment_id text,
  amount_paise bigint not null,
  currency text not null,
  previous_intent_status text,
  new_intent_status text,
  previous_booking_payment_status text,
  new_booking_payment_status text,
  created_at timestamptz not null default now()
);

create index if not exists idx_legacy_payment_audit_event
  on public.legacy_payment_audit (event_id);
create index if not exists idx_legacy_payment_audit_intent
  on public.legacy_payment_audit (intent_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. RLS and privileges: service_role reads; only SECURITY DEFINER RPCs write.
-- ---------------------------------------------------------------------------
alter table public.legacy_payment_bookings enable row level security;
alter table public.legacy_payment_intents enable row level security;
alter table public.legacy_payment_events enable row level security;
alter table public.legacy_payment_utrs enable row level security;
alter table public.legacy_payment_audit enable row level security;

revoke all on table public.legacy_payment_bookings from public, anon, authenticated, service_role;
revoke all on table public.legacy_payment_intents from public, anon, authenticated, service_role;
revoke all on table public.legacy_payment_events from public, anon, authenticated, service_role;
revoke all on table public.legacy_payment_utrs from public, anon, authenticated, service_role;
revoke all on table public.legacy_payment_audit from public, anon, authenticated, service_role;

grant select on table public.legacy_payment_bookings to service_role;
grant select on table public.legacy_payment_intents to service_role;
grant select on table public.legacy_payment_events to service_role;
grant select on table public.legacy_payment_utrs to service_role;
grant select on table public.legacy_payment_audit to service_role;

-- Payment events and audit rows are financial history: append-only for every
-- role, including the table owner.
create or replace function private.reject_legacy_payment_ledger_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'LEGACY_PAYMENT_LEDGER_APPEND_ONLY' using errcode = '42501';
end;
$$;

revoke all on function private.reject_legacy_payment_ledger_mutation()
  from public, anon, authenticated, service_role;

drop trigger if exists legacy_payment_events_append_only_row on public.legacy_payment_events;
create trigger legacy_payment_events_append_only_row
  before update or delete on public.legacy_payment_events
  for each row execute function private.reject_legacy_payment_ledger_mutation();

drop trigger if exists legacy_payment_events_append_only_truncate on public.legacy_payment_events;
create trigger legacy_payment_events_append_only_truncate
  before truncate on public.legacy_payment_events
  for each statement execute function private.reject_legacy_payment_ledger_mutation();

drop trigger if exists legacy_payment_audit_append_only_row on public.legacy_payment_audit;
create trigger legacy_payment_audit_append_only_row
  before update or delete on public.legacy_payment_audit
  for each row execute function private.reject_legacy_payment_ledger_mutation();

drop trigger if exists legacy_payment_audit_append_only_truncate on public.legacy_payment_audit;
create trigger legacy_payment_audit_append_only_truncate
  before truncate on public.legacy_payment_audit
  for each statement execute function private.reject_legacy_payment_ledger_mutation();

-- ---------------------------------------------------------------------------
-- 3. Explicit, idempotent registration for an owner-approved backfill.
--    Nothing calls these automatically. They never fabricate a verified state.
-- ---------------------------------------------------------------------------
create or replace function public.register_legacy_payment_booking(
  p_booking_id text,
  p_owner_user_id text,
  p_total_amount_paise bigint,
  p_currency text default 'INR'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking_id text := nullif(btrim(coalesce(p_booking_id, '')), '');
  v_owner text := nullif(btrim(coalesce(p_owner_user_id, '')), '');
  v_currency text := upper(coalesce(nullif(btrim(p_currency), ''), 'INR'));
  v_existing public.legacy_payment_bookings%rowtype;
begin
  if v_booking_id is null or v_owner is null then
    raise exception 'INVALID_LEGACY_PAYMENT_BOOKING' using errcode = '22023';
  end if;
  if p_total_amount_paise is null or p_total_amount_paise <= 0 then
    raise exception 'INVALID_LEGACY_PAYMENT_AMOUNT' using errcode = '22023';
  end if;
  if v_currency <> 'INR' then
    raise exception 'PAYMENT_CURRENCY_MISMATCH' using errcode = '22023';
  end if;

  select * into v_existing from public.legacy_payment_bookings where booking_id = v_booking_id;
  if v_existing.booking_id is not null then
    if v_existing.owner_user_id <> v_owner
       or v_existing.total_amount_paise <> p_total_amount_paise
       or v_existing.currency <> v_currency then
      raise exception 'LEGACY_PAYMENT_BOOKING_CONFLICT' using errcode = '23514';
    end if;
    return jsonb_build_object('ok', true, 'replayed', true, 'bookingId', v_existing.booking_id);
  end if;

  insert into public.legacy_payment_bookings
    (booking_id, owner_user_id, total_amount_paise, currency)
  values (v_booking_id, v_owner, p_total_amount_paise, v_currency);

  return jsonb_build_object('ok', true, 'replayed', false, 'bookingId', v_booking_id);
end;
$$;

create or replace function public.register_legacy_payment_intent(
  p_intent_id text,
  p_owner_user_id text,
  p_amount_paise bigint,
  p_currency text,
  p_purpose text,
  p_provider text,
  p_provider_order_id text default null,
  p_booking_id text default null,
  p_merchant_vpa text default null,
  p_plan_or_listing text default null,
  p_status text default 'created'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intent_id text := nullif(btrim(coalesce(p_intent_id, '')), '');
  v_owner text := nullif(btrim(coalesce(p_owner_user_id, '')), '');
  v_currency text := upper(coalesce(nullif(btrim(p_currency), ''), 'INR'));
  v_purpose text := lower(btrim(coalesce(p_purpose, '')));
  v_provider text := nullif(btrim(coalesce(p_provider, '')), '');
  v_order_id text := nullif(btrim(coalesce(p_provider_order_id, '')), '');
  v_booking_id text := nullif(btrim(coalesce(p_booking_id, '')), '');
  v_status text := lower(btrim(coalesce(p_status, 'created')));
  v_existing public.legacy_payment_intents%rowtype;
  v_booking public.legacy_payment_bookings%rowtype;
begin
  if v_intent_id is null or v_owner is null or v_provider is null then
    raise exception 'INVALID_LEGACY_PAYMENT_INTENT' using errcode = '22023';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'INVALID_LEGACY_PAYMENT_AMOUNT' using errcode = '22023';
  end if;
  if v_currency <> 'INR' then
    raise exception 'PAYMENT_CURRENCY_MISMATCH' using errcode = '22023';
  end if;
  if v_purpose not in ('booking', 'subscription', 'service') then
    raise exception 'INVALID_LEGACY_PAYMENT_PURPOSE' using errcode = '22023';
  end if;
  if v_status not in ('created', 'pending_provider_reconciliation') then
    raise exception 'LEGACY_STATUS_REQUIRES_PROVIDER_EVENT' using errcode = '22023';
  end if;
  if v_booking_id is not null then
    select * into v_booking from public.legacy_payment_bookings where booking_id = v_booking_id;
    if v_booking.booking_id is null then
      raise exception 'INTENT_NOT_BOUND_TO_BOOKING' using errcode = 'P0001';
    end if;
    if v_booking.owner_user_id <> v_owner then
      raise exception 'PAYMENT_BINDING_MISMATCH' using errcode = '42501';
    end if;
    if v_booking.total_amount_paise <> p_amount_paise or v_booking.currency <> v_currency then
      raise exception 'PAYMENT_AMOUNT_MISMATCH' using errcode = '22023';
    end if;
  end if;

  select * into v_existing from public.legacy_payment_intents where intent_id = v_intent_id;
  if v_existing.intent_id is not null then
    if v_existing.owner_user_id <> v_owner
       or v_existing.booking_id is distinct from v_booking_id
       or v_existing.amount_paise <> p_amount_paise
       or v_existing.currency <> v_currency
       or v_existing.purpose <> v_purpose
       or v_existing.provider <> v_provider
       or v_existing.provider_order_id is distinct from v_order_id then
      raise exception 'LEGACY_PAYMENT_INTENT_CONFLICT' using errcode = '23514';
    end if;
    return jsonb_build_object(
      'ok', true, 'replayed', true, 'intentId', v_existing.intent_id,
      'bookingId', v_existing.booking_id, 'status', v_existing.status
    );
  end if;

  if v_order_id is not null and exists (
    select 1 from public.legacy_payment_intents
     where provider = v_provider and provider_order_id = v_order_id
  ) then
    raise exception 'LEGACY_PROVIDER_ORDER_CONFLICT' using errcode = '23505';
  end if;

  insert into public.legacy_payment_intents
    (intent_id, owner_user_id, booking_id, amount_paise, currency, purpose,
     provider, provider_order_id, merchant_vpa, plan_or_listing, status)
  values
    (v_intent_id, v_owner, v_booking_id, p_amount_paise, v_currency, v_purpose,
     v_provider, v_order_id, nullif(btrim(coalesce(p_merchant_vpa, '')), ''),
     nullif(btrim(coalesce(p_plan_or_listing, '')), ''), v_status);

  return jsonb_build_object(
    'ok', true, 'replayed', false, 'intentId', v_intent_id,
    'bookingId', v_booking_id, 'status', v_status
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. UTR recording: reconciliation only, never settlement.
-- ---------------------------------------------------------------------------
create or replace function public.record_legacy_upi_utr(
  p_intent_id text,
  p_utr_number text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_intent_id text := nullif(btrim(coalesce(p_intent_id, '')), '');
  v_utr text := btrim(coalesce(p_utr_number, ''));
  v_intent public.legacy_payment_intents%rowtype;
  v_existing public.legacy_payment_utrs%rowtype;
  v_inserted int := 0;
begin
  if v_intent_id is null then
    raise exception 'PAYMENT_INTENT_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_utr !~ '^[A-Za-z0-9]{12,22}$' then
    raise exception 'INVALID_UTR_FORMAT' using errcode = '22023';
  end if;

  select * into v_intent from public.legacy_payment_intents
   where intent_id = v_intent_id for update;
  if v_intent.intent_id is null then
    raise exception 'PAYMENT_INTENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_intent.status in ('verified', 'refunded') then
    if v_intent.utr_number is distinct from v_utr then
      raise exception 'VERIFIED_UTR_IMMUTABLE' using errcode = 'P0001';
    end if;
    if v_intent.settlement_source is distinct from 'trusted_provider_webhook'
       or v_intent.provider_payment_id is null
       or v_intent.verified_at is null then
      raise exception 'UNTRUSTED_LEGACY_VERIFICATION' using errcode = 'P0001';
    end if;
    return jsonb_build_object(
      'ok', true, 'replayed', true, 'verified', true,
      'intentId', v_intent.intent_id, 'status', v_intent.status,
      'utrNumber', v_utr, 'amount', v_intent.amount_paise / 100.0
    );
  end if;
  if v_intent.status not in ('created', 'pending', 'pending_provider_reconciliation', 'failed') then
    raise exception 'PAYMENT_INTENT_NOT_SETTLEABLE' using errcode = '42501';
  end if;

  insert into public.legacy_payment_utrs (utr_number, intent_id, status)
  values (v_utr, v_intent.intent_id, 'pending_provider_reconciliation')
  on conflict (utr_number) do nothing;
  get diagnostics v_inserted = row_count;

  select * into v_existing from public.legacy_payment_utrs where utr_number = v_utr;
  if v_inserted = 0 then
    if v_existing.intent_id <> v_intent.intent_id then
      raise exception 'DUPLICATE_UTR_REPLAY' using errcode = 'P0001';
    end if;
    if v_existing.status = 'verified' then
      raise exception 'VERIFIED_UTR_IMMUTABLE' using errcode = 'P0001';
    end if;
    update public.legacy_payment_intents
       set utr_number = v_utr,
           status = 'pending_provider_reconciliation',
           updated_at = now()
     where intent_id = v_intent.intent_id;
    return jsonb_build_object(
      'ok', true, 'replayed', true, 'verified', false,
      'status', 'pending_provider_reconciliation', 'intentId', v_intent.intent_id,
      'utrNumber', v_utr
    );
  end if;

  update public.legacy_payment_intents
     set utr_number = v_utr,
         status = 'pending_provider_reconciliation',
         updated_at = now()
   where intent_id = v_intent.intent_id;

  return jsonb_build_object(
    'ok', true, 'replayed', false, 'verified', false,
    'status', 'pending_provider_reconciliation', 'intentId', v_intent.intent_id,
    'utrNumber', v_utr,
    'message', 'UTR recorded for reconciliation only. No payment or booking was settled.'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Provider event settlement for the legacy ledger.
-- ---------------------------------------------------------------------------
create or replace function public.record_legacy_payment_event(
  p_event_id text,
  p_event_type text,
  p_provider text,
  p_provider_order_id text default null,
  p_provider_payment_id text default null,
  p_amount_paise bigint default null,
  p_currency text default 'INR',
  p_payload_sha256 text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id text := nullif(btrim(coalesce(p_event_id, '')), '');
  v_event_type text := lower(btrim(coalesce(p_event_type, '')));
  v_provider text := nullif(btrim(coalesce(p_provider, '')), '');
  v_order_id text := nullif(btrim(coalesce(p_provider_order_id, '')), '');
  v_payment_id text := nullif(btrim(coalesce(p_provider_payment_id, '')), '');
  v_currency text := upper(coalesce(nullif(btrim(p_currency), ''), 'INR'));
  v_payload_sha text := nullif(btrim(coalesce(p_payload_sha256, '')), '');
  v_intent public.legacy_payment_intents%rowtype;
  v_booking public.legacy_payment_bookings%rowtype;
  v_existing public.legacy_payment_events%rowtype;
  v_prev_intent text;
  v_prev_booking text;
  v_outcome text;
  v_inserted int := 0;
  v_audit_id bigint;
  v_has_booking boolean := false;
begin
  if v_event_id is null or v_provider is null or v_payload_sha is null then
    raise exception 'INVALID_PROVIDER_EVENT' using errcode = '22023';
  end if;
  if v_event_type not in (
    'payment.captured', 'payment.failed', 'payment.authorized',
    'refund.processed', 'refund.succeeded'
  ) then
    raise exception 'INVALID_PROVIDER_EVENT_TYPE' using errcode = '22023';
  end if;
  if v_currency <> 'INR' then
    raise exception 'PAYMENT_CURRENCY_MISMATCH' using errcode = '22023';
  end if;

  -- An already-recorded event is an exact replay; no amount or state is
  -- re-validated against today's row and nothing changes.
  select * into v_existing from public.legacy_payment_events where event_id = v_event_id;
  if v_existing.event_id is not null then
    select * into v_intent from public.legacy_payment_intents where intent_id = v_existing.intent_id;
    return jsonb_build_object(
      'ok', true, 'replayed', true, 'eventId', v_event_id,
      'eventType', v_existing.event_type, 'intentId', v_existing.intent_id,
      'bookingId', coalesce(v_existing.booking_id, v_intent.booking_id),
      'status', coalesce(v_intent.status, 'unknown'), 'outcome', v_existing.outcome
    );
  end if;

  -- Resolve the server-owned intent from the provider order/payment reference.
  if v_event_type in ('refund.processed', 'refund.succeeded') then
    if v_payment_id is not null then
      select * into v_intent from public.legacy_payment_intents
       where provider = v_provider and provider_payment_id = v_payment_id
       order by created_at desc limit 1 for update;
    end if;
    if v_intent.intent_id is null then
      raise exception 'RAZORPAY_PAYMENT_NOT_FOUND' using errcode = 'P0002';
    end if;
  else
    if v_order_id is not null then
      select * into v_intent from public.legacy_payment_intents
       where provider = v_provider and provider_order_id = v_order_id
       order by created_at desc limit 1 for update;
    elsif v_payment_id is not null then
      select * into v_intent from public.legacy_payment_intents
       where provider = v_provider and provider_payment_id = v_payment_id
       order by created_at desc limit 1 for update;
    end if;
    if v_intent.intent_id is null then
      raise exception 'RAZORPAY_ORDER_NOT_FOUND' using errcode = 'P0002';
    end if;
  end if;

  -- Amount and currency are verified against the server-owned intent.
  if v_event_type in ('refund.processed', 'refund.succeeded') then
    if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > v_intent.amount_paise then
      raise exception 'REFUND_EXCEEDS_PAYMENT' using errcode = '22023';
    end if;
  elsif p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise <> v_intent.amount_paise then
    raise exception 'PAYMENT_AMOUNT_MISMATCH' using errcode = '22023';
  end if;
  if v_currency <> v_intent.currency then
    raise exception 'PAYMENT_CURRENCY_MISMATCH' using errcode = '22023';
  end if;

  -- Capture and refund must be bound to a booking owned by the intent owner.
  if v_intent.booking_id is null
     and v_event_type in ('payment.captured', 'refund.processed', 'refund.succeeded') then
    raise exception 'INTENT_NOT_BOUND_TO_BOOKING' using errcode = 'P0001';
  end if;
  if v_intent.booking_id is not null then
    select * into v_booking from public.legacy_payment_bookings
     where booking_id = v_intent.booking_id for update;
    if v_booking.booking_id is null then
      raise exception 'INTENT_NOT_BOUND_TO_BOOKING' using errcode = 'P0001';
    end if;
    v_has_booking := true;
    if v_booking.owner_user_id <> v_intent.owner_user_id then
      raise exception 'PAYMENT_BINDING_MISMATCH' using errcode = '42501';
    end if;
    if v_booking.currency <> v_intent.currency then
      raise exception 'PAYMENT_CURRENCY_MISMATCH' using errcode = '22023';
    end if;
    if v_event_type in ('payment.captured', 'refund.processed', 'refund.succeeded')
       and (v_booking.total_amount_paise <> v_intent.amount_paise) then
      raise exception 'PAYMENT_AMOUNT_MISMATCH' using errcode = '22023';
    end if;
  end if;

  -- Decide the outcome while the intent/booking rows are locked.
  if v_event_type = 'payment.captured' then
    if v_payment_id is null then
      raise exception 'INVALID_PROVIDER_EVENT' using errcode = '22023';
    end if;
    if v_intent.status = 'verified' then
      if v_intent.provider_payment_id is distinct from v_payment_id then
        raise exception 'PAYMENT_INTENT_ALREADY_SETTLED' using errcode = 'P0001';
      end if;
      v_outcome := 'replayed';
    elsif v_intent.status = 'refunded' then
      raise exception 'PAYMENT_INTENT_ALREADY_SETTLED' using errcode = 'P0001';
    elsif v_intent.status not in ('created', 'pending', 'pending_provider_reconciliation') then
      raise exception 'PAYMENT_INTENT_NOT_SETTLEABLE' using errcode = '42501';
    else
      if exists (
        select 1 from public.legacy_payment_intents i
         where i.provider = v_provider
           and i.provider_payment_id = v_payment_id
           and i.intent_id <> v_intent.intent_id
      ) then
        raise exception 'DUPLICATE_RAZORPAY_PAYMENT_REPLAY' using errcode = 'P0001';
      end if;
      if v_has_booking
         and v_booking.payment_status in ('verified', 'refunded')
         and coalesce(v_booking.payment_reference, '') <> v_payment_id then
        raise exception 'CROSS_BOOKING_SETTLEMENT' using errcode = 'P0001';
      end if;
      v_outcome := 'settled';
    end if;
  elsif v_event_type = 'payment.failed' then
    if v_intent.status in ('created', 'pending', 'pending_provider_reconciliation') then
      v_outcome := 'marked_failed';
    else
      v_outcome := 'ignored';
    end if;
  elsif v_event_type = 'payment.authorized' then
    v_outcome := 'ignored';
  else
    if v_intent.status not in ('verified', 'refunded') then
      raise exception 'PAYMENT_NOT_VERIFIED' using errcode = '42501';
    end if;
    if v_intent.status = 'refunded' then
      if v_intent.refund_paise is distinct from p_amount_paise then
        raise exception 'REFUND_ALREADY_PROCESSED' using errcode = 'P0001';
      end if;
      v_outcome := 'replayed';
    else
      v_outcome := 'refunded';
    end if;
  end if;

  -- Record the provider event before mutating state. The event primary key is
  -- the concurrency/replay guard; a racing duplicate inserts nothing.
  insert into public.legacy_payment_events
    (event_id, provider, event_type, intent_id, booking_id, provider_order_id,
     provider_payment_id, amount_paise, currency, payload_sha256, outcome)
  values
    (v_event_id, v_provider, v_event_type, v_intent.intent_id, v_intent.booking_id,
     v_order_id, v_payment_id, p_amount_paise, v_currency, v_payload_sha, v_outcome)
  on conflict (event_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    select * into v_existing from public.legacy_payment_events where event_id = v_event_id;
    select * into v_intent from public.legacy_payment_intents where intent_id = v_existing.intent_id;
    return jsonb_build_object(
      'ok', true, 'replayed', true, 'eventId', v_event_id,
      'eventType', v_existing.event_type, 'intentId', v_existing.intent_id,
      'bookingId', coalesce(v_existing.booking_id, v_intent.booking_id),
      'status', coalesce(v_intent.status, 'unknown'), 'outcome', v_existing.outcome
    );
  end if;

  v_prev_intent := v_intent.status;
  v_prev_booking := case when v_has_booking then v_booking.payment_status else null end;

  if v_outcome = 'settled' then
    begin
      update public.legacy_payment_intents
         set status = 'verified',
             provider_payment_id = v_payment_id,
             settlement_source = 'trusted_provider_webhook',
             verified_at = coalesce(verified_at, now()),
             updated_at = now()
       where intent_id = v_intent.intent_id;
    exception when unique_violation then
      -- A concurrent capture of another intent with the same provider payment
      -- won the unique payment-id constraint. Nothing from this event commits.
      raise exception 'DUPLICATE_RAZORPAY_PAYMENT_REPLAY' using errcode = 'P0001';
    end;
    update public.legacy_payment_bookings
       set payment_status = 'verified',
           payment_provider = v_provider,
           payment_reference = v_payment_id,
           updated_at = now()
     where booking_id = v_intent.booking_id;
  elsif v_outcome = 'marked_failed' then
    update public.legacy_payment_intents
       set status = 'failed', updated_at = now()
     where intent_id = v_intent.intent_id;
  elsif v_outcome = 'refunded' then
    update public.legacy_payment_intents
       set status = 'refunded',
           refund_paise = p_amount_paise,
           refunded_at = coalesce(refunded_at, now()),
           updated_at = now()
     where intent_id = v_intent.intent_id;
    update public.legacy_payment_bookings
       set payment_status = 'refunded',
           refund_paise = p_amount_paise,
           refunded_at = coalesce(refunded_at, now()),
           updated_at = now()
     where booking_id = v_intent.booking_id;
  end if;

  select * into v_intent from public.legacy_payment_intents where intent_id = v_intent.intent_id;
  if v_has_booking then
    select * into v_booking from public.legacy_payment_bookings where booking_id = v_intent.booking_id;
  end if;

  insert into public.legacy_payment_audit
    (event_id, intent_id, booking_id, action, provider, provider_payment_id,
     amount_paise, currency, previous_intent_status, new_intent_status,
     previous_booking_payment_status, new_booking_payment_status)
  values
    (v_event_id, v_intent.intent_id, v_intent.booking_id, v_outcome, v_provider,
     v_payment_id, p_amount_paise, v_currency, v_prev_intent, v_intent.status,
     v_prev_booking, case when v_has_booking then v_booking.payment_status else null end)
  returning id into v_audit_id;

  return jsonb_build_object(
    'ok', true, 'replayed', v_outcome = 'replayed', 'eventId', v_event_id,
    'eventType', v_event_type, 'intentId', v_intent.intent_id,
    'bookingId', v_intent.booking_id, 'status', v_intent.status,
    'bookingPaymentStatus', case when v_has_booking then v_booking.payment_status else null end,
    'outcome', v_outcome, 'refundPaise', v_intent.refund_paise,
    'auditId', v_audit_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Function privileges: server-only. No browser role may invoke these.
-- ---------------------------------------------------------------------------
revoke all on function public.register_legacy_payment_booking(text, text, bigint, text)
  from public, anon, authenticated;
grant execute on function public.register_legacy_payment_booking(text, text, bigint, text)
  to service_role;

revoke all on function public.register_legacy_payment_intent(text, text, bigint, text, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.register_legacy_payment_intent(text, text, bigint, text, text, text, text, text, text, text, text)
  to service_role;

revoke all on function public.record_legacy_upi_utr(text, text)
  from public, anon, authenticated;
grant execute on function public.record_legacy_upi_utr(text, text)
  to service_role;

revoke all on function public.record_legacy_payment_event(text, text, text, text, text, bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.record_legacy_payment_event(text, text, text, text, text, bigint, text, text)
  to service_role;

commit;
