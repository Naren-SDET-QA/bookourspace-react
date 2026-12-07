-- BOOKOURSPACE — R-1 Change A: recovery-role membership containment.
-- PREPARED FOR OWNER/DBA REVIEW; NOT EXECUTED BY THIS WORKFLOW.
--
-- Scope is exactly one membership: remove postgres from bos_recovery_readonly.
-- It deliberately does NOT touch cli_login_postgres. That incident membership is
-- R-4, has its own provider/owner disposition, and must never ride along with
-- this change. The broader role_membership_containment.sql is not a substitute
-- for this artifact because it revokes both memberships.
--
-- Arming: the owner/DBA sets the flag below in the same session, inside the
-- approved execution window, for the exact approved project, after fresh Gate 1
-- membership/role/effective-privilege evidence has been captured and matched.
-- The executing role must be the grantor of the membership or hold ADMIN OPTION
-- on bos_recovery_readonly; otherwise the REVOKE fails closed.
--
-- Rollback is a separate approved change:
--   grant bos_recovery_readonly to postgres;
-- It is never an automatic fallback and must not run under this approval.

begin;

do $$
declare
  v_member boolean;
begin
  if current_user <> 'postgres' then
    raise exception 'CHANGE_A_REQUIRES_DATABASE_OWNER: current_user=%', current_user;
  end if;
  if current_setting('bos.change_a_membership_containment_approved', true) is distinct from 'yes' then
    raise exception 'CHANGE_A_NOT_ARMED: set bos.change_a_membership_containment_approved = ''yes'' in this session';
  end if;

  select exists (
    select 1
    from pg_auth_members m
    join pg_roles child on child.oid = m.member
    join pg_roles parent on parent.oid = m.roleid
    where child.rolname = 'postgres'
      and parent.rolname = 'bos_recovery_readonly'
  ) into v_member;
  if not v_member then
    raise exception 'CHANGE_A_NO_MEMBERSHIP: postgres is not a member of bos_recovery_readonly; nothing to revoke';
  end if;
end
$$;

revoke bos_recovery_readonly from postgres;

do $$
begin
  if exists (
    select 1
    from pg_auth_members m
    join pg_roles child on child.oid = m.member
    join pg_roles parent on parent.oid = m.roleid
    where child.rolname = 'postgres'
      and parent.rolname = 'bos_recovery_readonly'
  ) then
    raise exception 'POSTCHECK_FAILED: postgres still holds bos_recovery_readonly';
  end if;
end
$$;

commit;
