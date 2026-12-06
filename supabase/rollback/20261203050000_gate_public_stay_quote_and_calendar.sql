-- Captured on obkfgxjzlscungkhbyvq. CREATE OR REPLACE preserves the original ACLs
-- because the forward migration also leaves them untouched.
-- Both owned by postgres, with EXECUTE for postgres, anon, authenticated and service_role.
-- This rollback restores the prior exposure. Use only with separate approval.
BEGIN;

CREATE OR REPLACE FUNCTION public.stay_night_calendar(p_listing_id text, p_from date, p_to date)
 RETURNS TABLE(night date, free_units integer, total_units integer, min_price_paise integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_property uuid;
begin
  if p_from is null or p_to is null or p_from >= p_to then
    raise exception 'INVALID_STAY_RANGE' using errcode = '22023';
  end if;
  if (p_to - p_from) > 120 then
    raise exception 'CALENDAR_RANGE_TOO_LARGE' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.stay_properties p
      join public.listings l on l.id = p.listing_id
     where p.listing_id = p_listing_id and p.is_active and l.status = 'active'
  ) then
    raise exception 'LISTING_NOT_FOUND' using errcode = 'P0002';
  end if;
  select p.id into v_property from public.stay_properties p where p.listing_id = p_listing_id limit 1;
  return query
    select d::date as night,
           count(u.id) filter (
             where not exists (
               select 1 from public.stay_allocations a
                where a.unit_id = u.id
                  and a.status in ('held', 'confirmed')
                  and (a.status = 'confirmed' or a.expires_at > now())
                  and a.stay_dates @> d::date
             )
             and not exists (
               select 1 from public.stay_blocks b
                where b.unit_id = u.id and b.is_active and b.stay_dates @> d::date
             )
           )::int as free_units,
           count(u.id)::int as total_units,
           (select min(rt.base_price_paise) from public.stay_room_types rt
             where rt.property_id = v_property and rt.is_active)::int as min_price_paise
      from generate_series(p_from::timestamp, (p_to - 1)::timestamp, interval '1 day') as d
      left join public.stay_room_types rt on rt.property_id = v_property and rt.is_active
      left join public.stay_units u on u.room_type_id = rt.id and u.is_active
     group by d
     order by d;
end;
$function$;

CREATE OR REPLACE FUNCTION public.stay_price_quote(p_room_type_id uuid, p_check_in date, p_check_out date, p_units integer)
 RETURNS TABLE(nights integer, units integer, base_price_paise integer, subtotal_paise bigint, cleaning_fee_paise bigint, service_fee_paise bigint, tax_percent numeric, taxes_paise bigint, total_paise bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with base as (
    select greatest(1, (p_check_out - p_check_in))::int as nights,
           greatest(1, least(coalesce(p_units, 1), 5))::int as units,
           rt.base_price_paise,
           coalesce(p.cleaning_fee_paise, 0)::bigint as cleaning_fee_paise,
           coalesce(p.service_fee_bps, 0)::numeric as service_fee_bps,
           coalesce(p.tax_percent, 0)::numeric as tax_percent
      from public.stay_room_types rt
      join public.stay_properties p on p.id = rt.property_id
     where rt.id = p_room_type_id
  ), calc as (
    select nights, units, base_price_paise,
           nights::bigint * base_price_paise * units as subtotal_paise,
           cleaning_fee_paise,
           round((nights::bigint * base_price_paise * units) * service_fee_bps / 10000.0)::bigint as service_fee_paise,
           tax_percent
      from base
  ), taxed as (
    select *, round((subtotal_paise + cleaning_fee_paise + service_fee_paise) * tax_percent / 100.0)::bigint as taxes_paise
      from calc
  )
  select nights, units, base_price_paise, subtotal_paise, cleaning_fee_paise,
         service_fee_paise, tax_percent, taxes_paise,
         subtotal_paise + cleaning_fee_paise + service_fee_paise + taxes_paise as total_paise
    from taxed;
$function$;

COMMIT;
