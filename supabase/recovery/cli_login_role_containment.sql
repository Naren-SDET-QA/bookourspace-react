-- BOOKOURSPACE — cli_login_postgres containment (owner-run, two-phase)
--
-- Purpose: capture role-incident evidence and, only when explicitly armed,
-- remove LOGIN capability from the temporary CLI role.
--
-- This file is intentionally safe by default:
--   1. Phase A only reads. It always runs.
--   2. Phase B is inert unless the session GUC `bos.containment_approved` is
--      'yes'. It never sets a password (use psql \password or the Dashboard so
--      the secret is not typed into a file, shell history, or a report).
--
-- Recommended owner sequence (read the output of each step):
--   psql "$CONNINFO" -X -v ON_ERROR_STOP=1 -f supabase/recovery/cli_login_role_containment.sql
--   psql "$CONNINFO" -X -c "set bos.containment_approved = 'yes';" \
--                      -f supabase/recovery/cli_login_role_containment.sql
--   psql "$CONNINFO" -X -c '\password cli_login_postgres'   # rotate if the role must stay
--   psql "$CONNINFO" -X -f supabase/recovery/cli_login_role_containment.sql   # verify
--
-- Do not drop the role until Phase A shows no ownership or membership
-- dependency; dropping is a separate, separately approved step.

\echo '=== Phase A: role evidence (read-only) ==='

begin read only;

select rolname, rolcanlogin, rolsuper, rolinherit, rolbypassrls,
       rolcreaterole, rolcreatedb, rolreplication, rolconnlimit, rolvaliduntil
from pg_roles
where rolname in ('cli_login_postgres', 'postgres', 'authenticator')
order by rolname;

select member.rolname as member_role, parent.rolname as granted_role,
       m.inherit_option, m.set_option, m.admin_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname = 'cli_login_postgres'
   or parent.rolname = 'cli_login_postgres'
order by member_role, granted_role;

select n.nspname as schema_name, c.relname as object_name, c.relkind,
       pg_get_userbyid(c.relowner) as owner_role
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where pg_get_userbyid(c.relowner) = 'cli_login_postgres'
order by n.nspname, c.relname;

select count(*) as active_sessions,
       coalesce(string_agg(distinct coalesce(client_addr::text, 'local'), ','), '-') as sources
from pg_stat_activity
where usename in ('cli_login_postgres', 'cli_login_postgres.obkfgxjzlscungkhbyvq');

select n.nspname as schema_name, c.relname as object_name, a.privilege_type
from pg_roles r
join pg_class c on true
join pg_namespace n on n.oid = c.relnamespace
join aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a on a.grantee = r.oid
where r.rolname = 'cli_login_postgres'
  and n.nspname in ('public', 'storage', 'auth', 'pg_catalog')
order by n.nspname, c.relname, a.privilege_type;

select d.classid::regclass as class_name, d.deptype
from pg_shdepend d
join pg_roles r on r.oid = d.refobjid
where r.rolname = 'cli_login_postgres';

select datname, rolname, unnest(setconfig) as setting
from pg_db_role_setting s
join pg_roles r on r.oid = s.setrole
join pg_database d on d.oid = s.setdatabase
where r.rolname = 'cli_login_postgres';

rollback;

\echo '=== Phase B: containment (inert unless bos.containment_approved = yes) ==='

do $$
declare
  v_role_exists boolean;
  v_can_login boolean;
  v_allow text := current_setting('bos.containment_approved', true);
begin
  select true, rolcanlogin into v_role_exists, v_can_login
    from pg_roles where rolname = 'cli_login_postgres';

  if not coalesce(v_role_exists, false) then
    raise notice 'cli_login_postgres does not exist in this database; nothing to contain.';
    return;
  end if;

  if v_allow is distinct from 'yes' then
    raise notice 'Phase B skipped: set bos.containment_approved = ''yes'' in this session to arm containment.';
    return;
  end if;

  if not v_can_login then
    raise notice 'cli_login_postgres already has NOLOGIN; no change made.';
    return;
  end if;

  execute 'alter role cli_login_postgres nologin';
  raise notice 'cli_login_postgres set to NOLOGIN. Password rotation is a separate step (psql \\password or Dashboard).';
end
$$;

\echo '=== Phase C: verification ==='

select rolname, rolcanlogin, rolvaliduntil
from pg_roles
where rolname = 'cli_login_postgres';

\echo 'Expected: rolcanlogin = f. If rolvaliduntil is in the past, the credential is already expired.'
\echo 'Rotation reminder: the exposed password is compromised regardless of NOLOGIN; rotate or drop the role.'
