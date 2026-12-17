-- BOOKOURSPACE — cli_login_postgres cleanup plan
-- PREPARED FOR PROVIDER/DBA REVIEW. NOT EXECUTED BY THIS WORKFLOW.
--
-- Live 2026-12-17 read-only catalog (Homebrew 3.4, supabase_read_only_user):
--   oid 20321; NOLOGIN; NOINHERIT; not super/createdb/createrole/replication/bypassrls
--   rolvaliduntil 2026-12-17 04:39:32.807809+00 (expired)
--   password_present = true (hash exists; never print it)
--   member of postgres (grantor supabase_admin, ADMIN=false, INHERIT=false, SET=true)
--   0 owned relations, 0 table/routine ACLs, 0 pg_shdepend, 0 sessions, 0 role settings
--
-- Classification: persistent CLI leftover from v1.createLoginRole (CLI 2.117.0),
-- re-minted (validity was extended after the original 2026-11-29 expiry). This is
-- not a scheduled temporary role.
--
-- Login access today: the role cannot authenticate while NOLOGIN holds, even with
-- a stored password. If LOGIN is restored, SET ROLE postgres is possible.
-- Available owner postgres historically failed REVOKE with SQLSTATE 42501.
-- Removal needs supabase_admin / provider support (R-4 / A29).
--
-- Correct membership revoke (do not invert):
--   REVOKE postgres FROM cli_login_postgres;
-- The older role_membership_containment.sql statement
--   REVOKE cli_login_postgres FROM postgres
-- targets the opposite grant and must not be used as the cleanup for this incident.
--
-- Arming (same session, after independent verification):
--   set bos.cli_login_cleanup_approved = 'yes';   -- NOLOGIN, CONNECTION LIMIT 0, PASSWORD NULL, REVOKE
--   set bos.cli_login_drop_approved = 'yes';       -- DROP ROLE only after membership is gone
-- Drop is a separate flag. This file never prints or sets a password value.

\echo '=== Phase A: read-only evidence ==='
begin read only;

select r.rolname, r.rolcanlogin, r.rolvaliduntil,
       (a.rolpassword is null) as password_null,
       (a.rolpassword is not null) as password_present
from pg_roles r
join pg_authid a on a.oid = r.oid
where r.rolname = 'cli_login_postgres';

select member.rolname as member_role, parent.rolname as granted_role,
       m.set_option, m.inherit_option, m.admin_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname = 'cli_login_postgres'
   or parent.rolname = 'cli_login_postgres';

select count(*) as active_sessions
from pg_stat_activity
where usename in ('cli_login_postgres', 'cli_login_postgres.obkfgxjzlscungkhbyvq');

rollback;

\echo '=== Phase B: neutralize (inert unless bos.cli_login_cleanup_approved = yes) ==='
do $$
declare
  v_allow text := current_setting('bos.cli_login_cleanup_approved', true);
  v_sessions bigint;
begin
  if v_allow is distinct from 'yes' then
    raise notice 'Phase B skipped: set bos.cli_login_cleanup_approved = ''yes'' to arm neutralization.';
    return;
  end if;
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception 'CLI_LOGIN_CLEANUP_REQUIRES_OWNER: current_user=%', current_user;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'cli_login_postgres') then
    raise notice 'cli_login_postgres already absent.';
    return;
  end if;
  select count(*) into v_sessions
  from pg_stat_activity
  where usename in ('cli_login_postgres', 'cli_login_postgres.obkfgxjzlscungkhbyvq');
  if v_sessions <> 0 then
    raise exception 'CLI_LOGIN_CLEANUP_BLOCKED: % live session(s)', v_sessions;
  end if;
  execute 'alter role cli_login_postgres nologin';
  execute 'alter role cli_login_postgres connection limit 0';
  execute 'alter role cli_login_postgres password null';
  execute 'revoke postgres from cli_login_postgres';
  raise notice 'Neutralized: NOLOGIN, CONNECTION LIMIT 0, PASSWORD NULL, membership revoked.';
end
$$;

\echo '=== Phase C: drop (inert unless bos.cli_login_drop_approved = yes) ==='
do $$
declare
  v_allow text := current_setting('bos.cli_login_drop_approved', true);
  v_member boolean;
begin
  if v_allow is distinct from 'yes' then
    raise notice 'Phase C skipped: set bos.cli_login_drop_approved = ''yes'' to arm DROP ROLE.';
    return;
  end if;
  if current_setting('bos.cli_login_cleanup_approved', true) is distinct from 'yes' then
    raise exception 'CLI_LOGIN_DROP_REQUIRES_CLEANUP_ARM';
  end if;
  if current_user not in ('postgres', 'supabase_admin') then
    raise exception 'CLI_LOGIN_DROP_REQUIRES_OWNER: current_user=%', current_user;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'cli_login_postgres') then
    raise notice 'cli_login_postgres already absent.';
    return;
  end if;
  select exists (
    select 1
    from pg_auth_members m
    join pg_roles member on member.oid = m.member
    join pg_roles parent on parent.oid = m.roleid
    where member.rolname = 'cli_login_postgres'
      and parent.rolname = 'postgres'
  ) into v_member;
  if v_member then
    raise exception 'CLI_LOGIN_DROP_BLOCKED: postgres membership still present';
  end if;
  execute 'drop role cli_login_postgres';
  raise notice 'Dropped cli_login_postgres.';
end
$$;

\echo '=== Phase D: postchecks ==='
do $$
declare
  v_armed boolean := current_setting('bos.cli_login_cleanup_approved', true) = 'yes';
  v_members bigint;
begin
  if not v_armed then
    raise notice 'Postchecks skipped because cleanup was not armed.';
    return;
  end if;
  if exists (select 1 from pg_roles where rolname = 'cli_login_postgres' and rolcanlogin) then
    raise exception 'POSTCHECK_FAILED: cli_login_postgres still has LOGIN';
  end if;
  select count(*) into v_members
  from pg_auth_members m
  join pg_roles member on member.oid = m.member
  join pg_roles parent on parent.oid = m.roleid
  where member.rolname = 'cli_login_postgres'
    and parent.rolname = 'postgres';
  if v_members <> 0 then
    raise exception 'POSTCHECK_FAILED: postgres membership remains';
  end if;
  if current_setting('bos.cli_login_drop_approved', true) = 'yes'
     and exists (select 1 from pg_roles where rolname = 'cli_login_postgres') then
    raise exception 'POSTCHECK_FAILED: role still present after drop arm';
  end if;
end
$$;
