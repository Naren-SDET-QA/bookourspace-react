-- BookOurSpace Phase 6 — Admin-editable login screen & branding.
--
-- REVIEWED BUT UNAPPLIED. Adds one singleton configuration row with a draft and
-- a published JSON document. Images are stored as Storage/asset references only
-- (never bytes), and writes are server/service-role only: authenticated admins
-- can read, but only the API can validate and write configuration.

begin;

create table if not exists public.login_branding_config (
  id            text primary key check (id = 'default'),
  draft         jsonb not null default '{}'::jsonb
                check (jsonb_typeof(draft) = 'object' and pg_column_size(draft) <= 65536),
  published     jsonb
                check (published is null or (jsonb_typeof(published) = 'object' and pg_column_size(published) <= 65536)),
  version       integer not null default 0 check (version >= 0),
  updated_by    uuid references public.profiles(id) on delete set null,
  updated_at    timestamptz not null default now(),
  published_by  uuid references public.profiles(id) on delete set null,
  published_at  timestamptz,
  constraint login_branding_published_metadata_check
    check (published is null or published_at is not null)
);

alter table public.login_branding_config enable row level security;
revoke all on table public.login_branding_config from public, anon, authenticated;
grant select on table public.login_branding_config to authenticated;
grant select, insert, update, delete on table public.login_branding_config to service_role;

drop policy if exists "Active admins read login branding" on public.login_branding_config;
create policy "Active admins read login branding" on public.login_branding_config
  for select to authenticated
  using (public.venue_is_active_admin());

-- No client write grant/policy exists: updates, publish and restore are only
-- reachable through the admin-authorized API which performs validation and
-- stores references to already-verified Storage objects.


-- Public read-only Storage bucket for login branding artwork. Uploads remain
-- Admin-API/service-role only; readers need no session because the login screen
-- is public. Objects are referenced by URL in the config above; no bytes are
-- stored in PostgreSQL.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bos-login-branding', 'bos-login-branding', true, 5242880,
        array['image/png','image/jpeg','image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['image/png','image/jpeg','image/webp'];

drop policy if exists "Public reads login branding artwork" on storage.objects;
create policy "Public reads login branding artwork" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'bos-login-branding');

commit;
