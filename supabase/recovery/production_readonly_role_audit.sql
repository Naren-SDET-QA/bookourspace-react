-- BOOKOURSPACE RECOVERY ROLE AUDIT — READ ONLY
-- Execute only after the role and secure connection are explicitly approved.

begin read only;

select current_database() as database_name,
       current_user,
       current_setting('transaction_read_only') as transaction_read_only,
       ssl,
       version() as server_version
from pg_stat_ssl
where pid = pg_backend_pid();

select rolname, rolcanlogin, rolsuper, rolinherit, rolcreaterole,
       rolcreatedb, rolbypassrls, rolreplication, rolconnlimit, rolvaliduntil
from pg_roles
where rolname = 'bos_recovery_readonly';

select member.rolname as member_role, parent.rolname as granted_role,
       m.inherit_option, m.set_option, m.admin_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname = 'bos_recovery_readonly';

select n.nspname as schema_name,
       has_schema_privilege('bos_recovery_readonly', n.oid, 'USAGE') as can_usage,
       has_schema_privilege('bos_recovery_readonly', n.oid, 'CREATE') as can_create
from pg_namespace n
where n.nspname in ('public','auth','storage','extensions')
order by n.nspname;

select n.nspname as schema_name, c.relname, c.relkind,
       pg_get_userbyid(c.relowner) as owner_name
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relowner = 'bos_recovery_readonly'::regrole;

select table_schema, table_name,
       has_table_privilege('bos_recovery_readonly', format('%I.%I', table_schema, table_name), 'SELECT') as can_select,
       has_table_privilege('bos_recovery_readonly', format('%I.%I', table_schema, table_name), 'INSERT') as can_insert,
       has_table_privilege('bos_recovery_readonly', format('%I.%I', table_schema, table_name), 'UPDATE') as can_update,
       has_table_privilege('bos_recovery_readonly', format('%I.%I', table_schema, table_name), 'DELETE') as can_delete,
       has_table_privilege('bos_recovery_readonly', format('%I.%I', table_schema, table_name), 'TRIGGER') as can_trigger
from information_schema.tables
where table_schema in ('public','auth','storage')
order by table_schema, table_name;

select n.nspname as schema_name, c.relname as sequence_name,
       has_sequence_privilege('bos_recovery_readonly',
         format('%I.%I', n.nspname, c.relname), 'SELECT') as can_select,
       has_sequence_privilege('bos_recovery_readonly',
         format('%I.%I', n.nspname, c.relname), 'USAGE') as can_usage,
       has_sequence_privilege('bos_recovery_readonly',
         format('%I.%I', n.nspname, c.relname), 'UPDATE') as can_update
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public','auth','storage') and c.relkind = 'S'
order by n.nspname, c.relname;

select n.nspname as routine_schema, p.oid::regprocedure as routine_signature,
       has_function_privilege('bos_recovery_readonly', p.oid, 'EXECUTE') as can_execute
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname in ('public','auth','storage','extensions')
order by n.nspname, p.oid::regprocedure::text;

select has_table_privilege('bos_recovery_readonly',
         'pg_catalog.pg_largeobject', 'SELECT') as can_read_largeobject_bytes,
       has_table_privilege('bos_recovery_readonly',
         'pg_catalog.pg_largeobject_metadata', 'SELECT') as can_read_largeobject_metadata,
       count(*) as large_object_count
from pg_largeobject_metadata;

select n.nspname as schema_name, c.relname,
       c.relrowsecurity as rls_enabled,
       c.relforcerowsecurity as force_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname in ('public','auth','storage')
  and c.relkind in ('r','p')
  and c.relrowsecurity
order by n.nspname, c.relname;

select has_database_privilege('bos_recovery_readonly', current_database(), 'CONNECT') as can_connect,
       has_database_privilege('bos_recovery_readonly', current_database(), 'CREATE') as can_create_database,
       has_database_privilege('bos_recovery_readonly', current_database(), 'TEMP') as can_create_temp;

rollback;
