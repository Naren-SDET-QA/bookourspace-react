-- Secret-free, read-only production evidence query pack.
-- Run only through an approved read-only SQL channel against the confirmed
-- production project. This file contains no writes or credential handling.

select current_database() as database_name,
       current_user as executing_role,
       current_setting('server_version') as server_version;

select n.nspname as schema_name,
       c.relname as relation_name,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as force_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname not in ('pg_catalog', 'information_schema')
  and c.relkind in ('r', 'p', 'v', 'm')
order by 1, 2;

select schemaname, tablename, policyname, permissive, roles, cmd,
       qual, with_check
from pg_policies
where schemaname not in ('pg_catalog', 'information_schema')
order by 1, 2, 3;

select n.nspname as schema_name, c.relname as relation_name,
       grantee, privilege_type
from information_schema.role_table_grants g
join pg_namespace n on n.nspname = g.table_schema
join pg_class c on c.relname = g.table_name and c.relnamespace = n.oid
where g.table_schema not in ('pg_catalog', 'information_schema')
order by 1, 2, 3, 4;

select rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb,
       rolcanlogin, rolreplication, rolbypassrls
from pg_roles
where rolname in ('anon', 'authenticated', 'service_role', 'supabase_admin', 'postgres')
order by 1;

select n.nspname as schema_name, p.proname,
       pg_get_function_identity_arguments(p.oid) as identity_arguments,
       l.lanname as language, p.prosecdef as security_definer,
       p.proconfig
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
join pg_language l on l.oid = p.prolang
where n.nspname = 'public'
  and (p.prosecdef or p.proname in ('is_admin', 'revoke_user_sessions'))
order by 1, 2, 3;

select id, name, public as is_public
from storage.buckets
order by id;

select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'storage'
order by 1, 2, 3;
