-- BOOKOURSPACE — sample-record protection
-- PREPARED. NOT EXECUTED. Does not delete any sample records.
--
-- Classified hosted set (live 2026-12-17, Homebrew 3.4 read-only):
--   media_assets 1739b44f-3a47-4d0f-a1fd-0e42a2088747
--     parent bos-media-test-20261105, owner 887f5e06-e06d-4bee-a5a2-081f6cbd32ec
--   storage.objects (bos-public-media, owner 887f5e06-e06d-4bee-a5a2-081f6cbd32ec):
--     .../original-ec263ce3fce94b09.jpg (138395 bytes)
--     .../w320-ec263ce3fce94b09.webp (9962 bytes)
--   8 Auth users / 8 profiles (1 super admin, 1 provider, 6 customers)
--   listings / bookings / payments: 0 rows
--
-- Arming:
--   set bos.sample_protection_apply_approved = 'yes';
-- This creates fail-closed BEFORE DELETE guards. It never deletes rows.

\echo '=== Classified inventory (read-only) ==='
begin read only;

select id, owner_id, parent_id, parent_type, module_key, privacy, processing_status
from public.media_assets
where id = '1739b44f-3a47-4d0f-a1fd-0e42a2088747'
   or parent_id = 'bos-media-test-20261105';

select bucket_id, name, owner
from storage.objects
where bucket_id = 'bos-public-media'
  and name like '887f5e06-e06d-4bee-a5a2-081f6cbd32ec/services/provider_listing/1739b44f-3a47-4d0f-a1fd-0e42a2088747/%';

select count(*) as auth_users from auth.users;
select count(*) as profiles from public.profiles;
select count(*) as listings from public.listings;

rollback;

\echo '=== Apply guards (inert unless bos.sample_protection_apply_approved = yes) ==='
do $$
begin
  if current_setting('bos.sample_protection_apply_approved', true) is distinct from 'yes' then
    raise notice 'Sample protection skipped: set bos.sample_protection_apply_approved = ''yes'' to arm.';
    return;
  end if;
  if current_setting('transaction_read_only') = 'on' then
    raise exception 'SAMPLE_PROTECTION_READ_ONLY_SESSION';
  end if;

  create schema if not exists private;

  create table if not exists private.sample_record_inventory (
    kind text not null,
    record_id text not null,
    notes text not null,
    primary key (kind, record_id)
  );

  insert into private.sample_record_inventory (kind, record_id, notes) values
    ('media_assets', '1739b44f-3a47-4d0f-a1fd-0e42a2088747', 'bos-media-test-20261105'),
    ('auth_users', '887f5e06-e06d-4bee-a5a2-081f6cbd32ec', 'super_admin sample identity'),
    ('auth_users', '1b1a1ed6-c53b-4de2-a7b8-f95bbb09f6a4', 'provider sample identity'),
    ('auth_users', '054f934b-9735-4a60-a598-3ad1c84a4829', 'customer sample identity'),
    ('auth_users', '0b9efa02-150d-409d-b38e-7dbeb2df5565', 'customer sample identity'),
    ('auth_users', '0bb430f4-d86a-43cc-8d9f-8398cbc30b21', 'customer sample identity'),
    ('auth_users', '45fb3b1c-b701-4fd3-a168-eb0d85ae036d', 'customer sample identity'),
    ('auth_users', 'a979701c-8821-4ce2-8ae1-a1139ee4a158', 'customer sample identity'),
    ('auth_users', 'c9693d02-09e3-4fca-99cb-c445488155e1', 'customer sample identity'),
    ('storage_object', '887f5e06-e06d-4bee-a5a2-081f6cbd32ec/services/provider_listing/1739b44f-3a47-4d0f-a1fd-0e42a2088747/original-ec263ce3fce94b09.jpg', 'bos-public-media original'),
    ('storage_object', '887f5e06-e06d-4bee-a5a2-081f6cbd32ec/services/provider_listing/1739b44f-3a47-4d0f-a1fd-0e42a2088747/w320-ec263ce3fce94b09.webp', 'bos-public-media variant')
  on conflict (kind, record_id) do nothing;

  create or replace function private.protect_sample_media_assets()
  returns trigger
  language plpgsql
  as $fn$
  begin
    if old.id = '1739b44f-3a47-4d0f-a1fd-0e42a2088747'::uuid
       or old.parent_id = 'bos-media-test-20261105' then
      raise exception 'SAMPLE_RECORD_PROTECTED: media_assets %', old.id
        using errcode = '42501';
    end if;
    return old;
  end
  $fn$;

  create or replace function private.protect_sample_storage_objects()
  returns trigger
  language plpgsql
  as $fn$
  begin
    if old.bucket_id = 'bos-public-media'
       and old.name like '887f5e06-e06d-4bee-a5a2-081f6cbd32ec/services/provider_listing/1739b44f-3a47-4d0f-a1fd-0e42a2088747/%' then
      raise exception 'SAMPLE_RECORD_PROTECTED: storage.objects %', old.name
        using errcode = '42501';
    end if;
    return old;
  end
  $fn$;

  create or replace function private.protect_sample_auth_users()
  returns trigger
  language plpgsql
  as $fn$
  begin
    if old.id in (
      '887f5e06-e06d-4bee-a5a2-081f6cbd32ec'::uuid,
      '1b1a1ed6-c53b-4de2-a7b8-f95bbb09f6a4'::uuid,
      '054f934b-9735-4a60-a598-3ad1c84a4829'::uuid,
      '0b9efa02-150d-409d-b38e-7dbeb2df5565'::uuid,
      '0bb430f4-d86a-43cc-8d9f-8398cbc30b21'::uuid,
      '45fb3b1c-b701-4fd3-a168-eb0d85ae036d'::uuid,
      'a979701c-8821-4ce2-8ae1-a1139ee4a158'::uuid,
      'c9693d02-09e3-4fca-99cb-c445488155e1'::uuid
    ) then
      raise exception 'SAMPLE_RECORD_PROTECTED: auth.users %', old.id
        using errcode = '42501';
    end if;
    return old;
  end
  $fn$;

  drop trigger if exists trg_protect_sample_media_assets on public.media_assets;
  create trigger trg_protect_sample_media_assets
    before delete on public.media_assets
    for each row execute function private.protect_sample_media_assets();

  drop trigger if exists trg_protect_sample_storage_objects on storage.objects;
  create trigger trg_protect_sample_storage_objects
    before delete on storage.objects
    for each row execute function private.protect_sample_storage_objects();

  drop trigger if exists trg_protect_sample_auth_users on auth.users;
  create trigger trg_protect_sample_auth_users
    before delete on auth.users
    for each row execute function private.protect_sample_auth_users();
end
$$;
