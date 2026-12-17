-- Pending owner approval: native push device-token ownership and lifecycle.
-- Never apply this file directly to hosted production.
create table if not exists public.push_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('fcm', 'apns')),
  token text not null,
  token_sha256 text not null,
  platform text not null check (platform in ('android', 'ios')),
  app_id text not null check (app_id = 'com.bookourspace.app'),
  enabled boolean not null default true,
  failure_count integer not null default 0 check (failure_count between 0 and 20),
  last_seen_at timestamptz not null default now(),
  invalidated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, token_sha256)
);

create index if not exists idx_push_device_tokens_user_enabled
  on public.push_device_tokens (user_id, enabled) where enabled is true;

alter table public.push_device_tokens enable row level security;
revoke all on public.push_device_tokens from anon, authenticated;
grant select on public.push_device_tokens to authenticated;

create policy push_device_tokens_select_own
  on public.push_device_tokens for select to authenticated
  using (user_id = auth.uid());

create or replace function public.touch_push_device_token(p_id uuid)
returns void
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  update public.push_device_tokens
     set last_seen_at = now(), updated_at = now(), enabled = true, invalidated_at = null
   where id = p_id and user_id = auth.uid();
end;
$$;

revoke all on function public.touch_push_device_token(uuid) from public, anon, authenticated;
grant execute on function public.touch_push_device_token(uuid) to authenticated;
