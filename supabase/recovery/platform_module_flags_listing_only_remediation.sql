-- BOOKOURSPACE — listing-only module-flag remediation
-- PREPARED. NOT EXECUTED. Hosted writes need a separate explicit approval.
--
-- Live 2026-12-17 hosted rows with allow_online_booking=true (exactly four):
--   function_hall, hotels, pg, services
-- Untouched: classes (false), movies (false), ecommerce (false, is_enabled=false).
-- Discovery stays on (is_enabled unchanged). Contact-owner stays on.
--
-- Arming in the same session after preconditions pass:
--   set bos.listing_only_flags_approved = 'yes';
-- Rollback arming:
--   set bos.listing_only_flags_rollback_approved = 'yes';
-- Do not arm both in one session.

\echo '=== Preconditions (read-only) ==='
begin read only;

select current_user as session_user,
       current_setting('transaction_read_only') as transaction_read_only;

select module_key, is_enabled, allow_contact_owner, allow_online_booking,
       requires_owner_approval, booking_approved_at
from public.platform_module_flags
order by module_key;

select count(*) as booking_true_count
from public.platform_module_flags
where allow_online_booking
  and module_key in ('function_hall', 'hotels', 'pg', 'services');

select count(*) as unexpected_true_count
from public.platform_module_flags
where allow_online_booking
  and module_key not in ('function_hall', 'hotels', 'pg', 'services');

rollback;

\echo '=== Remediation (inert unless bos.listing_only_flags_approved = yes) ==='
do $$
declare
  v_allow text := current_setting('bos.listing_only_flags_approved', true);
  v_rollback text := current_setting('bos.listing_only_flags_rollback_approved', true);
  v_match bigint;
  v_other bigint;
  v_updated bigint;
begin
  if v_allow is distinct from 'yes' then
    raise notice 'Remediation skipped: set bos.listing_only_flags_approved = ''yes'' to arm.';
    return;
  end if;
  if v_rollback = 'yes' then
    raise exception 'LISTING_ONLY_FLAGS_CONFLICT: do not arm remediation and rollback together';
  end if;
  if current_setting('transaction_read_only') = 'on' then
    raise exception 'LISTING_ONLY_FLAGS_READ_ONLY_SESSION';
  end if;

  select count(*) into v_match
  from public.platform_module_flags
  where module_key in ('function_hall', 'hotels', 'pg', 'services')
    and allow_online_booking;
  if v_match <> 4 then
    raise exception 'LISTING_ONLY_FLAGS_PRECONDITION: expected 4 true rows, found %', v_match;
  end if;

  select count(*) into v_other
  from public.platform_module_flags
  where allow_online_booking
    and module_key not in ('function_hall', 'hotels', 'pg', 'services');
  if v_other <> 0 then
    raise exception 'LISTING_ONLY_FLAGS_PRECONDITION: unexpected true module_key count=%', v_other;
  end if;

  update public.platform_module_flags
     set allow_online_booking = false,
         notes = case
           when notes like '%[listing-only-20261217]%' then notes
           else coalesce(notes, '') || ' [listing-only-20261217]'
         end,
         updated_at = now()
   where module_key in ('function_hall', 'hotels', 'pg', 'services')
     and allow_online_booking;
  get diagnostics v_updated = row_count;
  if v_updated <> 4 then
    raise exception 'LISTING_ONLY_FLAGS_UPDATE_COUNT: %', v_updated;
  end if;
end
$$;

\echo '=== Rollback (inert unless bos.listing_only_flags_rollback_approved = yes) ==='
do $$
declare
  v_allow text := current_setting('bos.listing_only_flags_rollback_approved', true);
  v_forward text := current_setting('bos.listing_only_flags_approved', true);
  v_false bigint;
  v_updated bigint;
begin
  if v_allow is distinct from 'yes' then
    raise notice 'Rollback skipped: set bos.listing_only_flags_rollback_approved = ''yes'' to arm.';
    return;
  end if;
  if v_forward = 'yes' then
    raise exception 'LISTING_ONLY_FLAGS_CONFLICT: do not arm remediation and rollback together';
  end if;
  if current_setting('transaction_read_only') = 'on' then
    raise exception 'LISTING_ONLY_FLAGS_READ_ONLY_SESSION';
  end if;

  select count(*) into v_false
  from public.platform_module_flags
  where module_key in ('function_hall', 'hotels', 'pg', 'services')
    and not allow_online_booking;
  if v_false <> 4 then
    raise exception 'LISTING_ONLY_FLAGS_ROLLBACK_PRECONDITION: expected 4 false rows, found %', v_false;
  end if;

  update public.platform_module_flags
     set allow_online_booking = true,
         notes = replace(coalesce(notes, ''), ' [listing-only-20261217]', ''),
         updated_at = now()
   where module_key in ('function_hall', 'hotels', 'pg', 'services')
     and not allow_online_booking;
  get diagnostics v_updated = row_count;
  if v_updated <> 4 then
    raise exception 'LISTING_ONLY_FLAGS_ROLLBACK_COUNT: %', v_updated;
  end if;
end
$$;

\echo '=== Post-change verification (read-only) ==='
begin read only;

select module_key, is_enabled, allow_online_booking, notes
from public.platform_module_flags
where module_key in ('function_hall', 'hotels', 'pg', 'services', 'classes', 'movies', 'ecommerce')
order by module_key;

select count(*) filter (where allow_online_booking) as still_true,
       count(*) filter (where not allow_online_booking) as now_false
from public.platform_module_flags
where module_key in ('function_hall', 'hotels', 'pg', 'services');

rollback;

\echo 'Expected after remediation: still_true=0, now_false=4; classes/movies remain false; ecommerce remains false.'
