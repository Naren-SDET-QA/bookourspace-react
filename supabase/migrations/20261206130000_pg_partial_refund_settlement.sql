-- Reconcile partial refunds against the approved amount.
--
-- pg_razorpay_settle_verified_payment previously required every event amount to
-- equal the full payment_intents.amount_paise. pg_admin_approve_refund
-- deliberately allows a partial amount (least(requested, collected)) and writes
-- bookings.refund_paise, so a legitimate partial refund moved real money at the
-- provider and was then rejected as PAYMENT_AMOUNT_MISMATCH forever: the booking
-- stayed refund_pending and its allocation was never released.
--
-- Capture and failure events keep the strict full-amount check. A refund now
-- settles when it matches the approved bookings.refund_paise and is at most the
-- collected amount. The function signature and grants are unchanged.

create or replace function public.pg_razorpay_settle_verified_payment(
  p_event_id text,
  p_order_id text,
  p_event_type text,
  p_provider_reference text,
  p_payload_amount_paise bigint,
  p_payload_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_intent public.payment_intents;
  v_booking public.bookings;
  v_inserted int;
  v_amount bigint;
begin
  if p_event_id is null or p_order_id is null or p_provider_reference is null or p_payload_hash is null then
    raise exception 'INVALID_PROVIDER_EVENT' using errcode = '22023';
  end if;
  if p_event_type not in ('payment.captured', 'payment.failed', 'refund.succeeded') then
    raise exception 'INVALID_PROVIDER_EVENT_TYPE' using errcode = '22023';
  end if;

  insert into public.payment_provider_events
    (event_id, provider, intent_id, event_type, payload_sha256, amount_paise)
  values (p_event_id, 'razorpay', null, p_event_type, p_payload_hash, p_payload_amount_paise)
  on conflict (event_id) do nothing;
  get diagnostics v_inserted = row_count;

  -- A refund carries the payment reference, a capture carries the order.
  if p_event_type = 'refund.succeeded' then
    select * into v_intent
      from public.payment_intents
     where provider = 'razorpay'
       and provider_payment_reference = p_provider_reference
     order by created_at desc
     limit 1;
  else
    select * into v_intent
      from public.payment_intents
     where provider = 'razorpay'
       and provider_order_id = p_order_id
     order by created_at desc
     limit 1;
  end if;

  if v_intent.id is null then
    raise exception 'RAZORPAY_INTENT_NOT_FOUND' using errcode = 'P0002';
  end if;

  select * into v_booking from public.bookings where id = v_intent.booking_id for update;
  if v_booking.id is null or v_booking.payload ->> 'source' <> 'pg_booking' then
    raise exception 'PG_BOOKING_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- A replayed event changes nothing.
  if v_inserted = 0 then
    return jsonb_build_object('ok', true, 'replayed', true, 'bookingId', v_booking.id,
                              'intentStatus', v_intent.status, 'bookingPaymentStatus', v_booking.payment_status);
  end if;

  if v_intent.provider <> 'razorpay' then
    raise exception 'PAYMENT_PROVIDER_MISMATCH' using errcode = '42501';
  end if;
  if v_booking.payment_mode <> 'razorpay' then
    raise exception 'PAYMENT_PROVIDER_MISMATCH' using errcode = '42501';
  end if;

  -- The authoritative amount is the one PostgreSQL computed for the
  -- reservation. The payload amount only has to agree with it.
  v_amount := v_intent.amount_paise;
  -- A capture or failure must report the full intent amount. A refund reports
  -- the amount the administrator actually approved, which may be partial.
  if p_payload_amount_paise is null or p_payload_amount_paise <= 0
     or p_payload_amount_paise > v_amount then
    raise exception 'PAYMENT_AMOUNT_MISMATCH' using errcode = '22023';
  end if;
  if p_event_type <> 'refund.succeeded' and p_payload_amount_paise <> v_amount then
    raise exception 'PAYMENT_AMOUNT_MISMATCH' using errcode = '22023';
  end if;

  if p_event_type = 'payment.captured' then
    if v_intent.status not in ('created', 'pending') then
      raise exception 'PAYMENT_INTENT_NOT_SETTLEABLE' using errcode = '42501';
    end if;
    if v_intent.expires_at < now() then
      raise exception 'PAYMENT_INTENT_EXPIRED' using errcode = '22023';
    end if;
    update public.payment_intents
       set status = 'verified', provider_payment_id = p_provider_reference,
           provider_payment_reference = p_provider_reference,
           verified_at = now(), updated_at = now()
     where id = v_intent.id;
    update public.bookings
       set payment_status = 'verified', payment_utr = p_provider_reference, updated_at = now()
     where id = v_booking.id and payment_status <> 'verified';
  elsif p_event_type = 'payment.failed' then
    update public.payment_intents set status = 'failed', updated_at = now()
     where id = v_intent.id and status in ('created', 'pending');
    update public.bookings
       set payment_status = 'failed', updated_at = now()
     where id = v_booking.id and payment_status = 'pending_verification';
  else
    if v_intent.status <> 'verified' then
      raise exception 'PAYMENT_NOT_VERIFIED' using errcode = '42501';
    end if;
    if v_booking.payment_status <> 'refund_pending' then
      raise exception 'REFUND_NOT_EXPECTED' using errcode = '42501';
    end if;
    -- Compare against the approved refund, not the full intent. The approval
    -- path allows a partial refund (least(requested, intent amount)); requiring
    -- equality with the intent left every partial refund permanently pending
    -- while the provider had already moved the money.
    if coalesce(v_booking.refund_paise, 0) <= 0 then
      raise exception 'REFUND_NOT_APPROVED' using errcode = '42501';
    end if;
    if p_payload_amount_paise <> v_booking.refund_paise then
      raise exception 'REFUND_AMOUNT_MISMATCH' using errcode = '22023';
    end if;
    update public.payment_intents
       set status = 'refunded', refund_paise = p_payload_amount_paise, refunded_at = now(), updated_at = now()
     where id = v_intent.id;
    update public.bookings
       set payment_status = 'refunded', status = 'cancelled', cancelled_at = now(), updated_at = now()
     where id = v_booking.id;
    update public.stay_allocations
       set status = 'released', updated_at = now()
     where booking_id = v_booking.id and status in ('held', 'confirmed');
  end if;

  insert into public.pg_admin_audit (booking_id, actor, actor_role, action, reason, detail)
  values (v_booking.id, null, 'system', 'razorpay_' || p_event_type, 'razorpay webhook reconciliation',
          jsonb_build_object('intentId', v_intent.id, 'providerReference', p_provider_reference,
                              'amountPaise', p_payload_amount_paise, 'orderId', p_order_id));

  update public.payment_provider_events set processed_at = now() where event_id = p_event_id;

  select * into v_booking from public.bookings where id = v_intent.booking_id;
  return jsonb_build_object('ok', true, 'replayed', false, 'bookingId', v_booking.id,
                            'intentId', v_intent.id, 'intentStatus', v_intent.status,
                            'bookingPaymentStatus', v_booking.payment_status);
end;
$$;
