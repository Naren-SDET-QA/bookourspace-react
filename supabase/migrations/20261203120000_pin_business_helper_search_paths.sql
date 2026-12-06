-- Pin the search path on the two business-authorization helpers that RLS
-- policies call while evaluating as `anon` / `authenticated`.
--
-- Both bodies fully qualify every relation (`public.*`), so an empty search
-- path changes no behaviour. The helpers must stay executable by anon and
-- authenticated: RLS policies run as the querying role, and revoking EXECUTE
-- would make anon-visible rows unreadable. CREATE OR REPLACE preserves the
-- existing ownership and EXECUTE ACLs, so no grant is widened or narrowed.
--
-- Verified on a disposable PostgreSQL 17 cluster: 12 anon-executable
-- SECURITY DEFINER functions remain, and every one of them now reports
-- search_path="".
BEGIN;

create or replace function public.can_access_business_module(p_business_id uuid, p_roles text[] default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.can_access_business(p_business_id, p_roles)
     and exists (
       select 1
         from public.businesses b
         join public.business_module_access a on a.business_id = b.id and a.module_type = b.module_type
        where b.id = p_business_id
          and a.enabled = true
          and a.approval_status = 'approved'
     )
$$;

create or replace function public.business_publicly_available(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.businesses b
      join public.business_module_access a on a.business_id = b.id and a.module_type = b.module_type
     where b.id = p_business_id
       and b.is_enabled = true
       and b.approval_status = 'approved'
       and a.enabled = true
       and a.approval_status = 'approved'
  )
$$;

COMMIT;
