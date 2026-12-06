-- BOOKOURSPACE PRODUCTION READ-ONLY ASSESSMENT — NO WRITES
--
-- Purpose: produce the evidence for the production remediation plan
-- (BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md) in one read-only pass.
--
-- How to run (either path):
--   1. Owner SQL editor (HTTPS): paste this file. It contains only SELECTs and
--      ends in ROLLBACK; it neither writes nor creates objects.
--   2. Approved read-only role:
--        psql "$CONNINFO" -X -v ON_ERROR_STOP=1 \
--          -v ON_ERROR_STOP=1 -f supabase/recovery/production_assessment_readonly.sql
--      after `bash supabase/recovery/logical_recovery_preflight.sh` prints PASS.
--
-- Every statement is inside a read-only transaction. Expectations:
--   * ledger holds 85 rows with later local versions still pending (see section 2)
--   * 12 anon-executable and 64 authenticated-executable SECURITY DEFINER
--     functions are expected; the exact list is section 5
--   * sections 10-15 cover RLS-off tables, GRANTs, Storage, views, RPCs,
--     and cli_login_postgres containment evidence
--
-- This file is tooling, not a report. Do not edit it to add writes.

begin read only;

-- 1. Connection identity and session guarantees -----------------------------
select current_database() as database_name,
       current_user,
       current_setting('server_version') as server_version,
       current_setting('transaction_read_only') as transaction_read_only,
       (select ssl from pg_stat_ssl where pid = pg_backend_pid()) as tls_enabled;

-- 2. Migration ledger parity -------------------------------------------------
select version, name
from supabase_migrations.schema_migrations
order by version;

-- 3. Table-level security posture -------------------------------------------
select n.nspname as schema_name,
       c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as force_rls,
       (select count(*) from pg_policies p
         where p.schemaname = n.nspname and p.tablename = c.relname) as policy_count
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage')
  and c.relkind in ('r', 'p')
order by n.nspname, c.relname;

-- 4. RLS enabled but no policy (rows unreachable / or wide-open depending) ---
select n.nspname as schema_name, c.relname as table_name
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage')
  and c.relkind in ('r', 'p')
  and c.relrowsecurity
  and not exists (
    select 1 from pg_policies p
     where p.schemaname = n.nspname and p.tablename = c.relname
  )
order by n.nspname, c.relname;

-- 5. SECURITY DEFINER functions and their EXECUTE exposure -------------------
-- has_function_privilege() honours PUBLIC grants, so it is the authoritative
-- check for anon/authenticated reachability.
select n.nspname as schema_name,
       p.oid::regprocedure as routine_signature,
       pg_get_userbyid(p.proowner) as owner_role,
       p.prosecdef as security_definer,
       p.proconfig as function_settings,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public')
  and p.prosecdef
order by anon_can_execute desc, authenticated_can_execute desc, p.oid::regprocedure::text;

-- 6. Policies themselves (for least-privilege review) ------------------------
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- 7. Extensions and placement ------------------------------------------------
select e.extname, n.nspname as installed_schema, e.extversion
from pg_extension e
join pg_namespace n on n.oid = e.extnamespace
order by e.extname;

-- 8. CLI temporary-login-role incident evidence ------------------------------
select rolname, rolcanlogin, rolsuper, rolcreaterole, rolcreatedb,
       rolbypassrls, rolreplication, rolconnlimit, rolvaliduntil
from pg_roles
where rolname in ('cli_login_postgres', 'postgres', 'authenticator',
                  'anon', 'authenticated', 'service_role')
order by rolname;

select member.rolname as member_role, parent.rolname as granted_role,
       m.inherit_option, m.set_option, m.admin_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname in ('cli_login_postgres', 'postgres')
   or parent.rolname in ('cli_login_postgres', 'postgres')
order by member_role, granted_role;

-- 9. Object ownership that the read-only role must not inherit --------------
select n.nspname as schema_name, count(*) as objects_owned
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage')
  and pg_get_userbyid(c.relowner) = current_user
group by n.nspname;

-- 10. Tables with RLS disabled (must be empty in exposed schemas) -----------
select n.nspname as schema_name, c.relname as table_name
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage')
  and c.relkind in ('r', 'p')
  and not c.relrowsecurity
order by n.nspname, c.relname;

-- 11. GRANT inventory for API roles ----------------------------------------
select n.nspname as schema_name,
       c.relname as table_name,
       r.rolname as grantee,
       a.privilege_type
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
cross join aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
join pg_roles r on r.oid = a.grantee
where n.nspname in ('public', 'storage')
  and c.relkind in ('r', 'p', 'v', 'm')
  and r.rolname in ('anon', 'authenticated', 'service_role', 'public')
order by n.nspname, c.relname, r.rolname, a.privilege_type;

-- 12. Storage buckets and object-policy names -------------------------------
select id, name, public, file_size_limit, allowed_mime_types
from storage.buckets
order by name;

select policyname, roles, cmd
from pg_policies
where schemaname = 'storage'
order by tablename, policyname;

-- 13. Views and security_invoker --------------------------------------------
select n.nspname as schema_name,
       c.relname as view_name,
       c.reloptions as view_options
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public', 'storage')
  and c.relkind = 'v'
order by n.nspname, c.relname;

-- 14. Non-trigger public RPCs callable by anon or authenticated -------------
select p.oid::regprocedure as routine_signature,
       p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.prokind = 'f'
  and (has_function_privilege('anon', p.oid, 'EXECUTE')
    or has_function_privilege('authenticated', p.oid, 'EXECUTE'))
order by anon_can_execute desc, p.oid::regprocedure::text;

-- 15. cli_login_postgres containment: privileges, sessions, dependencies ----
select n.nspname as schema_name, c.relname as object_name, a.privilege_type
from pg_roles r
join pg_class c on true
join pg_namespace n on n.oid = c.relnamespace
join aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a on a.grantee = r.oid
where r.rolname = 'cli_login_postgres'
  and n.nspname in ('public', 'storage', 'auth')
order by n.nspname, c.relname, a.privilege_type;

select count(*) as active_sessions
from pg_stat_activity
where usename in ('cli_login_postgres', 'cli_login_postgres.obkfgxjzlscungkhbyvq');

select d.classid::regclass as class_name, d.deptype
from pg_shdepend d
join pg_roles r on r.oid = d.refobjid
where r.rolname = 'cli_login_postgres';

select
  'CLI_LOGIN_EVIDENCE' as evidence_kind,
  exists(select 1 from pg_roles where rolname = 'cli_login_postgres') as role_exists,
  (select rolcanlogin from pg_roles where rolname = 'cli_login_postgres') as rolcanlogin,
  (select rolconnlimit from pg_roles where rolname = 'cli_login_postgres') as rolconnlimit,
  (select rolvaliduntil from pg_roles where rolname = 'cli_login_postgres') as rolvaliduntil,
  (select count(*) from pg_stat_activity
    where usename in ('cli_login_postgres', 'cli_login_postgres.obkfgxjzlscungkhbyvq')) as active_sessions,
  exists (
    select 1
    from pg_auth_members m
    join pg_roles member on member.oid = m.member
    join pg_roles parent on parent.oid = m.roleid
    where member.rolname = 'cli_login_postgres'
      and parent.rolname = 'postgres'
  ) as member_of_postgres,
  current_user as evidence_role,
  now() as captured_at;

-- Edge Functions cannot be queried from PostgreSQL. Inventory them separately
-- with the Management API `functions list` (zero deployed as of 2026-12-04).

rollback;
