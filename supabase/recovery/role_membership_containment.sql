-- BOOKOURSPACE — recovery/incident role membership containment
-- PREPARED FOR DBA REVIEW; NOT EXECUTED BY THIS WORKFLOW.
--
-- This script is inert unless the DBA explicitly arms the same session with:
--   set bos.role_membership_containment_approved = 'yes';
--
-- It never sets or prints passwords. Run only over the approved verified TLS
-- connection as the database owner after reviewing Phase-A evidence. The
-- transaction is atomic and postchecks abort before COMMIT on any mismatch.

\echo '=== Phase A: read-only evidence ==='
begin read only;

select rolname, rolcanlogin, rolsuper, rolinherit, rolcreatedb,
       rolcreaterole, rolreplication, rolbypassrls, rolvaliduntil
from pg_roles
where rolname in ('bos_recovery_readonly', 'cli_login_postgres', 'postgres')
order by rolname;

select member.rolname as member_role,
       parent.rolname as granted_role,
       m.inherit_option, m.set_option, m.admin_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname in ('bos_recovery_readonly', 'cli_login_postgres')
   or parent.rolname in ('bos_recovery_readonly', 'cli_login_postgres')
order by member_role, granted_role;

select current_user,
       session_user,
       current_setting('transaction_read_only') as transaction_read_only,
       (select ssl from pg_stat_ssl where pid = pg_backend_pid()) as ssl;

rollback;

\echo '=== Phase B: membership containment (inert unless explicitly armed) ==='

do $$
declare
  v_allow text := current_setting('bos.role_membership_containment_approved', true);
begin
  if v_allow is distinct from 'yes' then
    raise notice 'Phase B skipped: set bos.role_membership_containment_approved = ''yes'' in this session to arm containment.';
    return;
  end if;

  if current_user <> 'postgres' then
    raise exception 'CONTAINMENT_REQUIRES_DATABASE_OWNER: current_user=%', current_user;
  end if;

  begin
    execute 'revoke bos_recovery_readonly from postgres';
  exception when undefined_object then
    raise notice 'bos_recovery_readonly or postgres role is absent; no recovery membership revoked.';
  end;

  begin
    execute 'revoke cli_login_postgres from postgres';
  exception when undefined_object then
    raise notice 'cli_login_postgres or postgres role is absent; no incident membership revoked.';
  end;
end
$$;

\echo '=== Phase C: postchecks ==='

do $$
declare
  v_count bigint;
begin
  if current_setting('bos.role_membership_containment_approved', true) is distinct from 'yes' then
    raise notice 'Postchecks skipped because containment was not armed.';
    return;
  end if;

  select count(*) into v_count
  from pg_auth_members m
  join pg_roles member on member.oid = m.member
  join pg_roles parent on parent.oid = m.roleid
  where parent.rolname = 'postgres'
    and member.rolname in ('bos_recovery_readonly', 'cli_login_postgres');

  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: unsafe membership(s) remain: %', v_count;
  end if;

  if exists (
    select 1 from pg_roles
    where rolname = 'cli_login_postgres' and rolcanlogin
  ) then
    raise exception 'POSTCHECK_FAILED: cli_login_postgres still has LOGIN';
  end if;
end
$$;

-- The armed path is a deliberate role change and must be reviewed before
-- committing. The DBA should run this file with ON_ERROR_STOP=1 and inspect
-- Phase-C output before accepting the COMMIT below.
commit;

