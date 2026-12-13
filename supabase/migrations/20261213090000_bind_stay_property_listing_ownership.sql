-- Phase 68 — bind stay inventory to the listing the caller actually owns.
--
-- The Phase 3 business-ownership policies authorized writes to
-- public.stay_properties by row ownership/business membership only. They never
-- checked that `listing_id` belongs to an authorized listing, so an
-- authenticated user could attach a property (and its room types/units) to a
-- verified stay listing they do not own: an inventory-squatting denial of
-- service for the real owner and attacker-controlled room names/prices in the
-- public projection. The checkout RPC re-derives the listing owner, which is
-- why this is not a money-takeover defect, but the table-level policy is wrong.
--
-- This migration pins:
--   * stay_properties.owner_user_id = listings.owner_id
--   * stay_properties.business_id   = listings.business_id
-- and keeps the existing business-membership/admin allowances for the actor.
--
-- Idempotent: create or replace + drop policy if exists. Forward-fix only.

begin;

-- Security definer so the predicate can see the listing row even when the
-- caller's own RLS visibility would hide a pending listing; the function only
-- answers yes for the listing's own owner, an authorized business manager, or
-- an active admin.
create or replace function private.stay_property_listing_is_authorized(
  p_listing_id text,
  p_business_id uuid,
  p_owner_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, private
as $$
  select exists (
    select 1
      from public.listings l
     where l.id = p_listing_id
       and l.owner_id = p_owner_user_id
       and l.business_id is not distinct from p_business_id
       and (
         l.owner_id = (select auth.uid())
         or (
           l.business_id is not null
           and public.can_access_business_module(l.business_id, array['owner', 'manager'])
         )
         or public.is_admin()
       )
  );
$$;

revoke all on function private.stay_property_listing_is_authorized(text, uuid, uuid) from public;
grant execute on function private.stay_property_listing_is_authorized(text, uuid, uuid) to authenticated, service_role;

-- INSERT: a new property must point at a listing the actor owns/manages, and its
-- ownership columns must match that listing. A draft with no listing_id keeps
-- the previous ownership-only rule.
drop policy if exists "Business owners/managers write stay properties" on public.stay_properties;
create policy "Business owners/managers write stay properties" on public.stay_properties for insert to authenticated
with check (
  public.is_active_user()
  and (
    (business_id is null and owner_user_id = (select auth.uid()))
    or (business_id is not null and public.can_access_business_module(business_id, array['owner', 'manager']))
  )
  and (
    listing_id is null
    or private.stay_property_listing_is_authorized(listing_id, business_id, owner_user_id)
  )
);

-- UPDATE: the same binding applies to the new row, so listing_id/owner_user_id
-- cannot be moved to a victim listing after insert.
drop policy if exists "Business owners/managers update stay properties" on public.stay_properties;
create policy "Business owners/managers update stay properties" on public.stay_properties for update to authenticated
using (
  (business_id is null and owner_user_id = (select auth.uid()))
  or public.can_access_business_module(business_id, array['owner', 'manager'])
  or public.is_admin()
)
with check (
  (
    (business_id is null and owner_user_id = (select auth.uid()))
    or public.can_access_business_module(business_id, array['owner', 'manager'])
    or public.is_admin()
  )
  and (
    listing_id is null
    or private.stay_property_listing_is_authorized(listing_id, business_id, owner_user_id)
  )
);

comment on function private.stay_property_listing_is_authorized(text, uuid, uuid) is
  'True only when the stay property points at a listing owned by the same user/business and the acting user may manage it.';

comment on policy "Business owners/managers write stay properties" on public.stay_properties is
  'Phase 68: a property may only be attached to a listing the actor owns/manages.';
comment on policy "Business owners/managers update stay properties" on public.stay_properties is
  'Phase 68: listing ownership/business binding is re-checked on update.';

commit;
