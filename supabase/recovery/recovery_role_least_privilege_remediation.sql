-- BOOKOURSPACE — recovery role least-privilege remediation
-- PREPARED FOR OWNER REVIEW; NOT EXECUTED BY THIS WORKFLOW.
--
-- Removes ONLY the drift identified in
-- docs/recovery/BOOKOURSPACE_RECOVERY_ROLE_LEAST_PRIVILEGE_REMEDIATION.md:
--
--   1. 16 direct SELECT grants on schema `auth` (approved scope: auth NOTHING).
--   2. default SELECT on future tables created in schema `auth`.
--   3. default SELECT on future tables created in schema `storage` (approved
--      scope allows only storage.buckets and storage.objects rows).
--   4. USAGE on schema `extensions` (approved scope: extensions NOTHING).
--
-- This file never ADDS a privilege, never changes a password, and never touches
-- public/storage data grants, the intended public default privilege, role
-- attributes, memberships or data.
--
-- Inert unless the owner arms the SAME session:
--   set bos.recovery_role_least_privilege_approved = 'yes';
-- Run with ON_ERROR_STOP=1 over the approved owner session. Phase B and Phase C
-- share one transaction; any postcheck failure aborts the whole change.

-- === Phase A: read-only evidence (always runs, changes nothing) ===
begin read only;

select rolname, rolcanlogin, rolsuper, rolcreaterole, rolcreatedb,
       rolbypassrls, rolreplication, rolinherit, rolconnlimit, rolvaliduntil
from pg_roles
where rolname = 'bos_recovery_readonly';

select n.nspname as schema_name, c.relname, c.relkind, a.privilege_type
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
cross join lateral aclexplode(c.relacl) a
where a.grantee = 'bos_recovery_readonly'::regrole::oid
  and n.nspname in ('auth', 'extensions')
order by 1, 2, 4;

select n.nspname as schema_name, a.privilege_type
from pg_namespace n
cross join lateral aclexplode(n.nspacl) a
where a.grantee = 'bos_recovery_readonly'::regrole::oid
order by 1, 2;

select n.nspname as schema_name, d.defaclobjtype, pg_get_userbyid(d.defaclrole) as owner_name,
       a.privilege_type
from pg_default_acl d
left join pg_namespace n on n.oid = d.defaclnamespace
cross join lateral aclexplode(d.defaclacl) a
where a.grantee = 'bos_recovery_readonly'::regrole::oid
order by 1, 2, 4;

select has_schema_privilege('bos_recovery_readonly', to_regnamespace('auth'), 'USAGE') as auth_usage,
       has_schema_privilege('bos_recovery_readonly', to_regnamespace('extensions'), 'USAGE') as extensions_usage,
       has_table_privilege('bos_recovery_readonly', to_regclass('auth.users'), 'SELECT') as auth_users_select;

rollback;

-- === Phase B: remove drift (inert unless armed) ===
begin;

do $$
declare
  v_allow text := current_setting('bos.recovery_role_least_privilege_approved', true);
begin
  if v_allow is distinct from 'yes' then
    raise notice 'Phase B skipped: set bos.recovery_role_least_privilege_approved = ''yes'' in this session to arm.';
    return;
  end if;

  if current_user <> 'postgres' then
    raise exception 'REMEDIATION_REQUIRES_DATABASE_OWNER: current_user=%', current_user;
  end if;

  if not exists (select 1 from pg_roles where rolname = 'bos_recovery_readonly') then
    raise exception 'ROLE_ABSENT: bos_recovery_readonly';
  end if;

  execute 'revoke select on all tables in schema auth from bos_recovery_readonly';
  execute 'revoke select on all sequences in schema auth from bos_recovery_readonly';
  execute 'alter default privileges in schema auth revoke select on tables from bos_recovery_readonly';
  execute 'alter default privileges in schema storage revoke select on tables from bos_recovery_readonly';
  execute 'revoke usage on schema extensions from bos_recovery_readonly';
end
$$;

-- === Phase C: postchecks (abort before COMMIT on any mismatch) ===
do $$
declare
  v_count bigint;
  v_owner text;
begin
  if current_setting('bos.recovery_role_least_privilege_approved', true) is distinct from 'yes' then
    raise notice 'Postchecks skipped because remediation was not armed.';
    return;
  end if;

  -- 1. auth must hold no direct grant for the recovery role.
  select count(*) into v_count
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  cross join lateral aclexplode(c.relacl) a
  where a.grantee = 'bos_recovery_readonly'::regrole::oid
    and n.nspname = 'auth';
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: % auth relation grant(s) remain', v_count;
  end if;

  -- 2/3. default SELECT must be gone from auth and storage, kept in public.
  select count(*) into v_count
  from pg_default_acl d
  join pg_namespace n on n.oid = d.defaclnamespace
  cross join lateral aclexplode(d.defaclacl) a
  where a.grantee = 'bos_recovery_readonly'::regrole::oid
    and n.nspname in ('auth', 'storage');
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: % default privilege row(s) remain in auth/storage', v_count;
  end if;
  if not exists (
    select 1
    from pg_default_acl d
    join pg_namespace n on n.oid = d.defaclnamespace
    cross join lateral aclexplode(d.defaclacl) a
    where a.grantee = 'bos_recovery_readonly'::regrole::oid
      and n.nspname = 'public' and d.defaclobjtype = 'r'
  ) then
    raise exception 'POSTCHECK_FAILED: intended public default SELECT was lost';
  end if;

  -- 4. extensions must be unreachable.
  if coalesce(has_schema_privilege('bos_recovery_readonly', to_regnamespace('extensions'), 'USAGE'), false) then
    raise exception 'POSTCHECK_FAILED: USAGE on schema extensions remains';
  end if;

  -- Intended recovery scope must be intact.
  select count(*) into v_count
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'm')
    and not has_table_privilege('bos_recovery_readonly', c.oid, 'SELECT');
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: % public table(s) lost SELECT', v_count;
  end if;

  select count(*) into v_count
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'p', 'm')
    and (has_table_privilege('bos_recovery_readonly', c.oid, 'INSERT')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'UPDATE')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'DELETE')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'TRUNCATE'));
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: % public table(s) became writable', v_count;
  end if;

  select count(*) into v_count
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('auth', 'extensions', 'public')
    and c.relkind in ('r', 'p', 'm')
    and has_table_privilege('bos_recovery_readonly', c.oid, 'INSERT');
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: % table(s) writable outside approved scope', v_count;
  end if;

  if not coalesce(has_table_privilege('bos_recovery_readonly', to_regclass('storage.buckets'), 'SELECT'), false)
     or not coalesce(has_table_privilege('bos_recovery_readonly', to_regclass('storage.objects'), 'SELECT'), false) then
    raise exception 'POSTCHECK_FAILED: storage.buckets/storage.objects SELECT was lost';
  end if;

  -- Role attributes must not change.
  select count(*) into v_count
  from pg_roles
  where rolname = 'bos_recovery_readonly'
    and (not rolcanlogin or rolsuper or rolcreaterole or rolcreatedb
         or rolbypassrls or rolreplication);
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: role attributes are not the approved set';
  end if;

  select count(*) into v_count
  from pg_auth_members
  where member = 'bos_recovery_readonly'::regrole;
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: role is a member of % role(s)', v_count;
  end if;

  select pg_get_userbyid(defaclrole) into v_owner
  from pg_default_acl d
  join pg_namespace n on n.oid = d.defaclnamespace
  where n.nspname = 'public'
  limit 1;
  if v_owner is not null and v_owner <> 'postgres' then
    raise exception 'POSTCHECK_FAILED: public default ACL owner is % (expected postgres)', v_owner;
  end if;
end
$$;

commit;

-- === Post-change evidence: re-run this file unarmed; Phase A must show no drift ===
