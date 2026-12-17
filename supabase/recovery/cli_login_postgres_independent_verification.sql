-- BOOKOURSPACE — independent verification for cli_login_postgres
-- READ ONLY. Never executed as a write. Never prints a password hash.
--
-- Method: Homebrew supabase >= 3.4
--   db query --read-only --remote=obkfgxjzlscungkhbyvq -f this-file
-- Session must be supabase_read_only_user with transaction_read_only=on.
-- PATH CLI 2.117.0 is forbidden (createLoginRole read_only:false).

\echo '=== independent verification: cli_login_postgres (read-only) ==='

begin read only;

select current_user as session_user,
       current_setting('transaction_read_only') as transaction_read_only;

select r.rolname,
       r.oid,
       r.rolcanlogin,
       r.rolsuper,
       r.rolinherit,
       r.rolcreaterole,
       r.rolcreatedb,
       r.rolreplication,
       r.rolbypassrls,
       r.rolconnlimit,
       r.rolvaliduntil,
       (a.rolpassword is null) as password_null,
       (a.rolpassword is not null) as password_present
from pg_roles r
join pg_authid a on a.oid = r.oid
where r.rolname = 'cli_login_postgres';

select member.rolname as member_role,
       parent.rolname as granted_role,
       m.admin_option,
       m.inherit_option,
       m.set_option,
       grantor.rolname as grantor
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
join pg_roles grantor on grantor.oid = m.grantor
where member.rolname = 'cli_login_postgres'
   or parent.rolname = 'cli_login_postgres'
order by member_role, granted_role;

select count(*) as owned_relations
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where pg_get_userbyid(c.relowner) = 'cli_login_postgres';

select count(*) as table_acl_grants
from information_schema.role_table_grants
where grantee = 'cli_login_postgres';

select count(*) as routine_acl_grants
from information_schema.routine_privileges
where grantee = 'cli_login_postgres';

select count(*) as shdepend_rows
from pg_shdepend d
join pg_roles r on r.oid = d.refobjid
where r.rolname = 'cli_login_postgres';

select count(*) as role_settings
from pg_db_role_setting s
join pg_roles r on r.oid = s.setrole
where r.rolname = 'cli_login_postgres';

select count(*) as active_sessions
from pg_stat_activity
where usename in ('cli_login_postgres', 'cli_login_postgres.obkfgxjzlscungkhbyvq');

rollback;

\echo 'Closure requires: role absent, or NOLOGIN + password_null + 0 postgres memberships + 0 sessions.'
\echo 'Do not treat NOLOGIN or an expired rolvaliduntil as closure while postgres membership remains.'
