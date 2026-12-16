\set ON_ERROR_STOP on
-- Provider A/B isolation for the five bookable modules plus quarantined media.
-- Disposable cluster only. Does not contact hosted Supabase.

begin;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ab100000-0000-4000-8000-00000000000a', 'provider-a@example.test', '{}'::jsonb),
  ('ab100000-0000-4000-8000-00000000000b', 'provider-b@example.test', '{}'::jsonb),
  ('ab100000-0000-4000-8000-00000000000c', 'customer-a@example.test', '{}'::jsonb)
on conflict (id) do nothing;

reset role;
update public.profiles set role = 'provider', account_status = 'active', verified = true
 where id in ('ab100000-0000-4000-8000-00000000000a', 'ab100000-0000-4000-8000-00000000000b');
update public.profiles set role = 'customer', account_status = 'active', verified = true
 where id = 'ab100000-0000-4000-8000-00000000000c';

insert into public.listings (id, owner_id, title, category_id, subcategory, entity_type, price, price_unit, status, payload)
values
  ('ab-stay-a', 'ab100000-0000-4000-8000-00000000000a', 'Stay A', 'hotel_stay', 'hotel', 'property', 2000, 'night', 'active', '{}'::jsonb),
  ('ab-pg-a', 'ab100000-0000-4000-8000-00000000000a', 'PG A', 'pg_hostels', 'pg', 'pg', 8000, 'month', 'active', '{}'::jsonb),
  ('ab-svc-a', 'ab100000-0000-4000-8000-00000000000a', 'Service A', 'services', 'clean', 'service', 500, 'visit', 'active', '{}'::jsonb),
  ('ab-class-a', 'ab100000-0000-4000-8000-00000000000a', 'Class A', 'class-academic', 'Academic', 'course', 1000, 'course', 'active', '{}'::jsonb),
  ('ab-venue-a', 'ab100000-0000-4000-8000-00000000000a', 'Venue A', 'venues', 'hall', 'venue', 15000, 'hour', 'active', '{}'::jsonb)
on conflict (id) do nothing;

insert into public.service_bookings
  (idempotency_key, listing_id, customer_id, provider_id, category_id, subcategory,
   scheduled_date, time_slot, slot_key, service_address, customer_phone, status,
   payment_mode, payment_status, amount, amount_basis)
values
  ('ab100000-0000-4000-8000-00000000aa01', 'ab-svc-a', 'ab100000-0000-4000-8000-00000000000c',
   'ab100000-0000-4000-8000-00000000000a', 'services', 'clean',
   current_date + 3, '10:00 AM', '10:00 am', '12 Isolation Road Hyderabad', '+919000000001',
   'requested', 'pay_after_service', 'due', 500, 'listing_price')
on conflict do nothing;

insert into public.bookings
  (id, user_id, listing_id, listing_title, provider_id, customer_name, customer_phone,
   scheduled_date, scheduled_time, amount, status, payload, payment_status)
values
  ('ab-stay-booking-a', 'ab100000-0000-4000-8000-00000000000c', 'ab-stay-a', 'Stay A',
   'ab100000-0000-4000-8000-00000000000a', 'Customer A', '9000000001',
   to_char(current_date + 10, 'YYYY-MM-DD'), '14:00', 2000, 'confirmed', '{"source":"stay"}'::jsonb, 'verified'),
  ('ab-pg-booking-a', 'ab100000-0000-4000-8000-00000000000c', 'ab-pg-a', 'PG A',
   'ab100000-0000-4000-8000-00000000000a', 'Customer A', '9000000001',
   to_char(current_date + 10, 'YYYY-MM-DD'), '12:00', 8000, 'confirmed', '{"source":"pg_booking"}'::jsonb, 'verified')
on conflict (id) do nothing;

insert into public.venue_bookings
  (id, listing_id, owner_user_id, customer_user_id, idempotency_key, request_fingerprint,
   slot_type, starts_at, ends_at, protected_period, guest_count, addon_ids,
   price_breakdown, total_paise, deposit_paise, payment_mode, payment_status, status,
   cancellation_policy)
values
  ('ab100000-0000-4000-8000-00000000aa11', 'ab-venue-a',
   'ab100000-0000-4000-8000-00000000000a', 'ab100000-0000-4000-8000-00000000000c',
   'ab100000-0000-4000-8000-00000000aa12', '{}'::jsonb, 'hourly',
   '2031-01-01 10:00:00+00', '2031-01-01 11:00:00+00',
   tstzrange('2031-01-01 10:00:00+00', '2031-01-01 11:00:00+00', '[)'), 1, '{}',
   '{}'::jsonb, 15000, 0, 'pay_at_venue', 'obligation_recorded', 'pending_owner', '{}'::jsonb)
on conflict (id) do nothing;

insert into public.class_batches
  (id, listing_id, title, delivery_mode, fee_unit, online_fee, offline_fee, capacity,
   waitlist_capacity, start_date, days_of_week, start_time, end_time, area, faculty_name, status)
values
  ('ab100000-0000-4000-8000-00000000aa21', 'ab-class-a', 'Isolation Batch',
   'offline', 'course', 0, 1000, 10, 0, current_date + 30, 'Mon-Fri', '18:00', '20:00',
   'Isolation Area', 'Isolation Faculty', 'active')
on conflict (id) do nothing;

insert into public.media_assets (
  id, owner_id, module_key, parent_type, parent_id, bucket_id, object_path,
  media_kind, media_format, privacy, file_size_bytes, width, height,
  checksum_sha256, variants, display_order, alt_text, caption, processing_status
)
values (
  'ab100000-0000-4000-8000-00000000aa31',
  'ab100000-0000-4000-8000-00000000000a',
  'services', 'provider_listing', 'ab-svc-a', 'bos-public-media',
  'ab100000-0000-4000-8000-00000000000a/services/provider_listing/ab-svc-a/original.jpg',
  'image', 'jpeg', 'public', 1000, 800, 600, repeat('c', 64), '[]'::jsonb,
  0, 'Quarantined isolation image', '', 'quarantined'
)
on conflict (id) do nothing;

select set_config('request.jwt.claim.sub', 'ab100000-0000-4000-8000-00000000000c', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"ab100000-0000-4000-8000-00000000000c","role":"authenticated"}', true);
set local role authenticated;
select public.class_enroll(
  'ab100000-0000-4000-8000-00000000aa21', 'offline', 'pay_at_institute',
  'ab100000-0000-4000-8000-00000000aa41'
);
reset role;

select set_config('request.jwt.claim.sub', 'ab100000-0000-4000-8000-00000000000b', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claims', '{"sub":"ab100000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

do $$
declare leaked int;
begin
  select count(*) into leaked from public.service_bookings
   where provider_id = 'ab100000-0000-4000-8000-00000000000a';
  if leaked <> 0 then
    raise exception 'FAIL service_bookings leaked to provider B: %', leaked;
  end if;

  select count(*) into leaked from public.bookings
   where listing_id in ('ab-stay-a', 'ab-pg-a')
     and provider_id = 'ab100000-0000-4000-8000-00000000000a';
  if leaked <> 0 then
    raise exception 'FAIL stay/pg bookings leaked to provider B: %', leaked;
  end if;

  select count(*) into leaked from public.venue_bookings
   where owner_user_id = 'ab100000-0000-4000-8000-00000000000a';
  if leaked <> 0 then
    raise exception 'FAIL venue_bookings leaked to provider B: %', leaked;
  end if;

  select count(*) into leaked from public.class_enrollments
   where listing_id = 'ab-class-a';
  if leaked <> 0 then
    raise exception 'FAIL class_enrollments leaked to provider B: %', leaked;
  end if;

  select count(*) into leaked from public.media_assets
   where id = 'ab100000-0000-4000-8000-00000000aa31';
  if leaked <> 0 then
    raise exception 'FAIL quarantined media leaked to provider B: %', leaked;
  end if;

  raise notice 'PASS provider B cannot read provider A stay, PG, service, venue, class or quarantined media rows';
end $$;

rollback;
