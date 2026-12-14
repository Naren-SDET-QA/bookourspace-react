-- BookOurSpace — P0.4 atomic service-booking lifecycle transition RPC.
--
-- OWNER APPROVAL REQUIRED. This migration is authored and tested locally only.
-- It must not be applied to the hosted database until the owner approves the
-- RPC design, grants, audit columns and live verification plan.
--
-- Security properties:
--   * Actor identity comes only from transaction-local JWT claims (auth.uid()).
--   * Caller role is re-derived from public.profiles, never supplied by a client.
--   * SECURITY DEFINER with fixed search_path = ''; explicit schema qualification.
--   * Row lock on the booking serializes concurrent transitions.
--   * Booking, payment and delivery state are authoritative server-side values.
--   * Audit row records actor, action, previous state, new state, reason and time.

-- ---------------------------------------------------------------------------
-- 1. Audit trail: record the explicit action and reason on existing event rows.
--    Existing inserts that omit these columns stay valid (nullable).
-- ---------------------------------------------------------------------------
alter table public.service_booking_events
  add column if not exists action text,
  add column if not exists reason text;

alter table public.service_booking_events
  drop constraint if exists service_booking_events_action_check;
alter table public.service_booking_events
  add constraint service_booking_events_action_check
  check (action is null or action in ('accept', 'reject', 'start', 'complete', 'reschedule', 'cancel'));

-- ---------------------------------------------------------------------------
-- 2. Slot key normalizer (mirrors the repository's canonical HH:MM key).
--    Not exposed as an API RPC.
-- ---------------------------------------------------------------------------
create or replace function public.service_booking_normalize_slot_key(p_slot text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(upper(btrim(coalesce(p_slot, ''))), '\s+', ' ', 'g');
  m text[];
  h integer;
  mi integer;
  mer text;
begin
  if v = '' then
    return null;
  end if;
  m := regexp_match(v, '^([0-9]{1,2}):([0-9]{2}) ?(AM|PM)?$');
  if m is not null then
    h := m[1]::integer;
    mi := m[2]::integer;
    mer := m[3];
    if mi > 59 then
      return null;
    end if;
    if mer is not null then
      if h < 1 or h > 12 then
        return null;
      end if;
      h := h % 12;
      if mer = 'PM' then
        h := h + 12;
      end if;
    end if;
    if h > 23 then
      return null;
    end if;
    return lpad(h::text, 2, '0') || ':' || lpad(mi::text, 2, '0');
  end if;
  m := regexp_match(v, '^([0-9]{1,2}) ?(AM|PM)$');
  if m is not null then
    h := m[1]::integer;
    if h < 1 or h > 12 then
      return null;
    end if;
    return lpad(((h % 12) + case when m[2] = 'PM' then 12 else 0 end)::text, 2, '0') || ':00';
  end if;
  return null;
end;
$$;

revoke all on function public.service_booking_normalize_slot_key(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Actor-bound transition RPC.
-- ---------------------------------------------------------------------------
create or replace function public.service_booking_transition_for_actor(
  p_booking_id uuid,
  p_action text,
  p_reason text default null,
  p_scheduled_date date default null,
  p_time_slot text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_booking public.service_bookings%rowtype;
  v_before public.service_bookings%rowtype;
  v_actor_role text;
  v_target text;
  v_to_status text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_date date := p_scheduled_date;
  v_time text := nullif(btrim(coalesce(p_time_slot, '')), '');
  v_slot_key text;
  v_day_count integer := 0;
  v_match_count integer := 0;
  v_idempotent boolean := false;
  v_event_id uuid;
  v_refund_eligible boolean := false;
  v_payment_verified boolean := false;
  v_config jsonb := '{}'::jsonb;
  v_requires_admin boolean := false;
  v_requires_docs boolean := false;
  v_medicine boolean := false;
  v_max_advance integer;
  v_doc jsonb;
  v_profile_delivery public.service_delivery_profiles%rowtype;
  v_has_profile boolean := false;
  v_otp_consumed boolean := false;
begin
  -- 1. Derive actor from verified transaction-local JWT claims only.
  if v_actor is null then
    raise exception 'UNAUTHORIZED' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_actor;
  if not found or v_profile.account_status <> 'active' then
    raise exception 'ACTIVE_PROFILE_REQUIRED' using errcode = '42501';
  end if;
  if v_profile.role not in ('customer', 'provider', 'admin') then
    raise exception 'FORBIDDEN_ROLE' using errcode = '42501';
  end if;
  v_actor_role := v_profile.role;

  -- 2. Validate action and lock the authoritative booking row.
  if p_booking_id is null then
    raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002';
  end if;
  if p_action is null or p_action not in ('accept', 'reject', 'start', 'complete', 'reschedule', 'cancel') then
    raise exception 'INVALID_SERVICE_ACTION' using errcode = '22023';
  end if;
  select * into v_booking from public.service_bookings where id = p_booking_id for update;
  if not found then
    raise exception 'BOOKING_NOT_FOUND' using errcode = 'P0002';
  end if;
  if v_booking.customer_id <> v_actor and v_booking.provider_id <> v_actor and v_profile.role <> 'admin' then
    raise exception 'BOOKING_FORBIDDEN' using errcode = '42501';
  end if;
  v_before := v_booking;
  v_config := case when jsonb_typeof(v_booking.config_snapshot) = 'object' then v_booking.config_snapshot else '{}'::jsonb end;

  -- 3. Role permissions per action.
  if p_action in ('accept', 'reject', 'start', 'complete')
     and v_booking.provider_id <> v_actor and v_profile.role <> 'admin' then
    raise exception 'PROVIDER_ACTION_REQUIRED' using errcode = '42501';
  end if;
  if p_action = 'reschedule'
     and v_booking.provider_id <> v_actor and v_profile.role <> 'admin' then
    raise exception 'RESCHEDULE_PROVIDER_ONLY' using errcode = '42501';
  end if;
  if v_reason is not null and length(v_reason) > 500 then
    raise exception 'REASON_TOO_LONG' using errcode = '22023';
  end if;

  -- 4. Reschedule path: validate future date/slot, availability and conflicts.
  if p_action = 'reschedule' then
    if v_booking.status not in ('requested', 'accepted') then
      raise exception 'BOOKING_NOT_RESCHEDULABLE' using errcode = 'P0001';
    end if;
    if v_date is null then
      raise exception 'INVALID_SERVICE_DATE' using errcode = '22023';
    end if;
    if v_date < current_date then
      raise exception 'SERVICE_DATE_IN_PAST' using errcode = '22023';
    end if;
    if v_time is null or length(v_time) > 60 then
      raise exception 'INVALID_TIME_SLOT' using errcode = '22023';
    end if;
    v_slot_key := public.service_booking_normalize_slot_key(v_time);
    if v_slot_key is null then
      raise exception 'INVALID_TIME_SLOT' using errcode = '22023';
    end if;
    v_max_advance := nullif(v_config #>> '{validation,maxAdvanceDays}', '')::integer;
    if v_max_advance is not null and v_date > current_date + v_max_advance then
      raise exception 'SERVICE_DATE_TOO_FAR' using errcode = '22023';
    end if;
    if v_booking.scheduled_date = v_date and v_booking.time_slot = v_time and v_booking.slot_key = v_slot_key then
      v_idempotent := true;
    else
      select count(*)::integer, (count(*) filter (where s.slot_key = v_slot_key))::integer
        into v_day_count, v_match_count
        from public.service_listing_slots(v_booking.listing_id, v_date, v_date) s;
      if v_day_count = 0 then
        raise exception 'SERVICE_DATE_UNAVAILABLE' using errcode = 'P0001';
      end if;
      if v_match_count = 0 then
        raise exception 'SERVICE_SLOT_UNAVAILABLE' using errcode = 'P0001';
      end if;
      if exists (
        select 1 from public.service_bookings b
         where b.provider_id = v_booking.provider_id
           and b.scheduled_date = v_date
           and b.id <> v_booking.id
           and b.status in ('requested', 'accepted', 'in_progress')
           and (b.slot_key = v_slot_key or lower(btrim(b.time_slot)) = lower(v_time))
      ) then
        raise exception 'SERVICE_SLOT_ALREADY_BOOKED' using errcode = 'P0001';
      end if;
      begin
        update public.service_bookings
           set scheduled_date = v_date, time_slot = v_time, slot_key = v_slot_key
         where id = v_booking.id;
      exception when unique_violation then
        raise exception 'SERVICE_SLOT_ALREADY_BOOKED' using errcode = 'P0001';
      end;
    end if;
    v_to_status := v_before.status;
  else
    v_target := case p_action
      when 'accept' then 'accepted'
      when 'reject' then 'rejected'
      when 'start' then 'in_progress'
      when 'complete' then 'completed'
      when 'cancel' then 'cancelled'
      else null
    end;
    if v_target is null then
      raise exception 'INVALID_SERVICE_ACTION' using errcode = '22023';
    end if;

    -- Idempotent replay: already in the requested target state.
    if v_booking.status = v_target then
      v_idempotent := true;
    else
      if p_action in ('accept', 'reject') and v_booking.scheduled_date < current_date then
        raise exception 'BOOKING_EXPIRED' using errcode = 'P0001';
      end if;

      if p_action = 'cancel' then
        if v_booking.status = 'completed' then
          raise exception 'COMPLETED_BOOKING_CANNOT_BE_CANCELLED' using errcode = 'P0001';
        end if;
        if v_booking.status not in ('requested', 'accepted', 'in_progress') then
          raise exception 'BOOKING_STATE_CONFLICT' using errcode = 'P0001';
        end if;
        if v_profile.role = 'customer' and v_booking.status not in ('requested', 'accepted') then
          raise exception 'CUSTOMER_CANCEL_WINDOW_CLOSED' using errcode = 'P0001';
        end if;
        if v_profile.role = 'provider' and v_booking.status not in ('requested', 'accepted') then
          raise exception 'PROVIDER_CANCEL_WINDOW_CLOSED' using errcode = 'P0001';
        end if;
      elsif p_action = 'accept' then
        if v_booking.status <> 'requested' then
          raise exception 'BOOKING_STATE_CONFLICT' using errcode = 'P0001';
        end if;
        v_requires_admin := coalesce((v_config #>> '{approvalWorkflow,requiresAdminApproval}')::boolean, false);
        if v_requires_admin and v_profile.role <> 'admin' then
          raise exception 'ADMIN_APPROVAL_REQUIRED' using errcode = 'P0001';
        end if;
        v_medicine := lower(coalesce(v_booking.category_id, '')) ~ '(medicine|pharmacy|prescription|drug)'
          or lower(coalesce(v_config->>'name', '')) ~ '(medicine|pharmacy|prescription|drug)'
          or coalesce(v_config->>'deliveryKind', '') = 'medicine_delivery'
          or coalesce((v_config->>'requiresLicensedPharmacy')::boolean, false);
        if v_medicine and not exists (
          select 1 from public.service_provider_credentials c
           where c.provider_id = v_booking.provider_id
             and c.tenant_id = 'default'
             and c.credential_type = 'pharmacy_license'
             and c.status = 'verified'
             and (c.expires_on is null or c.expires_on >= current_date)
             and (c.category_id is null or c.category_id = v_booking.category_id)
        ) then
          raise exception 'LICENSED_PHARMACY_REQUIRED' using errcode = 'P0001';
        end if;
      elsif p_action = 'reject' then
        if v_booking.status <> 'requested' then
          raise exception 'BOOKING_STATE_CONFLICT' using errcode = 'P0001';
        end if;
      elsif p_action = 'start' then
        if v_booking.status <> 'accepted' then
          raise exception 'BOOKING_STATE_CONFLICT' using errcode = 'P0001';
        end if;
      elsif p_action = 'complete' then
        if v_booking.status <> 'in_progress' then
          raise exception 'BOOKING_STATE_CONFLICT' using errcode = 'P0001';
        end if;
        select * into v_profile_delivery from public.service_delivery_profiles where booking_id = v_booking.id;
        v_has_profile := found;
        if v_has_profile then
          if v_profile_delivery.prescription_required and v_profile_delivery.prescription_status <> 'verified' then
            raise exception 'PRESCRIPTION_NOT_VERIFIED' using errcode = 'P0001';
          end if;
          if v_profile_delivery.delivery_confirmation_enabled then
            if v_profile_delivery.otp_enabled then
              select exists (
                select 1 from public.service_delivery_otps o
                 where o.booking_id = v_booking.id and o.consumed_at is not null
              ) into v_otp_consumed;
              if not v_otp_consumed then
                raise exception 'OTP_REQUIRED_FOR_CONFIRMATION' using errcode = 'P0001';
              end if;
            end if;
            if v_profile_delivery.delivery_confirmed_at is null then
              raise exception 'DELIVERY_CONFIRMATION_REQUIRED' using errcode = 'P0001';
            end if;
          end if;
        end if;
        v_requires_docs := coalesce((v_config #>> '{approvalWorkflow,requiresDocumentVerification}')::boolean, false);
        if v_requires_docs and jsonb_typeof(v_config->'documents') = 'array' then
          for v_doc in select value from jsonb_array_elements(v_config->'documents') loop
            if coalesce((v_doc->>'required')::boolean, false)
               and coalesce((v_doc->>'verificationRequired')::boolean, false) then
              if not exists (
                select 1 from public.service_booking_documents d
                 where d.booking_id = v_booking.id
                   and d.document_key = v_doc->>'key'
                   and d.status = 'verified'
              ) then
                raise exception 'SERVICE_DOCUMENTS_NOT_VERIFIED' using errcode = 'P0001';
              end if;
            end if;
          end loop;
        end if;
      end if;

      if p_action in ('reject', 'cancel') and (v_reason is null or length(v_reason) < 3) then
        raise exception 'CANCELLATION_REASON_REQUIRED' using errcode = '22023';
      end if;

      -- Refund eligibility is reported, never mutated here. Payment integrity is
      -- preserved: cancellation never marks the payment refunded or settled.
      select exists (
        select 1 from public.service_payment_intents i
         where i.booking_id = v_booking.id and i.status = 'verified'
      ) into v_payment_verified;
      v_refund_eligible := p_action in ('cancel', 'reject')
        and v_booking.status in ('requested', 'accepted')
        and v_payment_verified;

      update public.service_bookings
         set status = v_target,
             cancellation_reason = case when v_target in ('cancelled', 'rejected') then v_reason else cancellation_reason end,
             accepted_at = case when v_target = 'accepted' then now() else accepted_at end,
             started_at = case when v_target = 'in_progress' then now() else started_at end,
             completed_at = case when v_target = 'completed' then now() else completed_at end,
             cancelled_at = case when v_target in ('cancelled', 'rejected') then now() else cancelled_at end
       where id = v_booking.id;
    end if;
    v_to_status := v_target;
  end if;

  -- 5. Append the audit event only when state actually changed.
  if not v_idempotent then
    insert into public.service_booking_events
      (booking_id, actor_id, actor_role, from_status, to_status, note, action, reason)
    values
      (v_booking.id, v_actor, v_actor_role, v_before.status, v_to_status,
       coalesce(v_reason, 'Service booking ' || p_action), p_action, v_reason)
    returning id into v_event_id;
  else
    if p_action in ('cancel', 'reject') then
      select exists (
        select 1 from public.service_payment_intents i
         where i.booking_id = v_booking.id and i.status = 'verified'
      ) into v_payment_verified;
      v_refund_eligible := v_before.status in ('requested', 'accepted') and v_payment_verified;
    end if;
  end if;

  select * into v_booking from public.service_bookings where id = p_booking_id;

  return jsonb_build_object(
    'booking', jsonb_build_object(
      'id', v_booking.id,
      'bookingRef', v_booking.booking_ref,
      'listingId', v_booking.listing_id,
      'customerId', v_booking.customer_id,
      'providerId', v_booking.provider_id,
      'status', v_booking.status,
      'paymentStatus', v_booking.payment_status,
      'paymentMode', v_booking.payment_mode,
      'amount', v_booking.amount,
      'currency', v_booking.currency,
      'scheduledDate', v_booking.scheduled_date,
      'timeSlot', v_booking.time_slot,
      'slotKey', v_booking.slot_key,
      'cancellationReason', v_booking.cancellation_reason,
      'acceptedAt', v_booking.accepted_at,
      'startedAt', v_booking.started_at,
      'completedAt', v_booking.completed_at,
      'cancelledAt', v_booking.cancelled_at,
      'updatedAt', v_booking.updated_at
    ),
    'idempotent', v_idempotent,
    'action', p_action,
    'fromStatus', v_before.status,
    'toStatus', v_to_status,
    'actorRole', v_actor_role,
    'refundEligible', v_refund_eligible,
    'auditEventId', v_event_id
  );
end;
$$;

revoke all on function public.service_booking_transition_for_actor(uuid, text, text, date, text) from public, anon;
grant execute on function public.service_booking_transition_for_actor(uuid, text, text, date, text) to authenticated;

commit;
