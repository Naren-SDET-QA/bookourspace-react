-- P0.19-05 local candidate: persist Super Admin listing reasons and failed
-- manual money attempts. Browser and authenticated roles get no direct write.
begin;

create table if not exists public.super_admin_audit_events (
  id bigint generated always as identity primary key,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (char_length(action) between 1 and 80),
  outcome text not null check (outcome in ('succeeded', 'rejected')),
  target_id text check (target_id is null or char_length(target_id) <= 160),
  reason text not null check (char_length(btrim(reason)) between 5 and 500),
  detail jsonb not null default '{}'::jsonb check (jsonb_typeof(detail) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists super_admin_audit_actor_recent
  on public.super_admin_audit_events (actor_user_id, created_at desc);
create index if not exists super_admin_audit_target_recent
  on public.super_admin_audit_events (target_id, created_at desc);

alter table public.super_admin_audit_events enable row level security;
revoke all on table public.super_admin_audit_events from public, anon, authenticated;
grant select on table public.super_admin_audit_events to authenticated;
grant insert on table public.super_admin_audit_events to service_role;
grant execute on function public.is_current_user_super_admin() to service_role;
grant execute on function private.is_current_user_super_admin() to service_role;

drop policy if exists "Super Admin reads own money attempt audit" on public.super_admin_audit_events;
create policy "Super Admin reads own money attempt audit"
  on public.super_admin_audit_events for select to authenticated
  using (actor_user_id = (select auth.uid()) and public.is_current_user_super_admin());

create or replace function private.reject_super_admin_audit_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'SUPER_ADMIN_AUDIT_APPEND_ONLY' using errcode = '42501';
end;
$$;
revoke all on function private.reject_super_admin_audit_mutation() from public, anon, authenticated, service_role;

drop trigger if exists super_admin_audit_append_only on public.super_admin_audit_events;
create trigger super_admin_audit_append_only
  before update or delete on public.super_admin_audit_events
  for each row execute function private.reject_super_admin_audit_mutation();

drop trigger if exists super_admin_audit_no_truncate on public.super_admin_audit_events;
create trigger super_admin_audit_no_truncate
  before truncate on public.super_admin_audit_events
  for each statement execute function private.reject_super_admin_audit_mutation();

commit;
