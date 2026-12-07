-- BOOKOURSPACE R-1 scope revision — DRAFT ONLY; NOT APPROVED; NOT EXECUTED.
--
-- Historical R-1 artifact remains unchanged:
--   supabase/recovery/recovery_role_least_privilege_remediation.sql
-- This draft adds only the PUBLIC schema-usage change required to make the
-- approved extensions_usage=false postcondition reachable.

begin;

-- Arming gate: this revision is inert unless the owner session sets the flag.
do $$
begin
  if current_setting('bos.change_b_public_usage_revision_approved', true) is distinct from 'yes' then
    raise exception 'CHANGE_B_NOT_ARMED: set bos.change_b_public_usage_revision_approved = ''yes'' in this session';
  end if;
end
$$;

-- Retain the original direct revoke and remove inherited PUBLIC USAGE.
revoke usage on schema extensions from bos_recovery_readonly;
revoke usage on schema extensions from public;

-- Required postconditions. Any mismatch must abort before COMMIT.
do $$
declare
  v_count bigint;
begin
  if coalesce(has_schema_privilege('bos_recovery_readonly', to_regnamespace('extensions'), 'USAGE'), false) then
    raise exception 'POSTCHECK_FAILED: bos_recovery_readonly still has effective extensions USAGE';
  end if;

  if exists (
    select 1
    from pg_namespace n
    cross join lateral aclexplode(n.nspacl) a
    where n.nspname = 'extensions'
      and a.grantee = 0
      and a.privilege_type = 'USAGE'
  ) then
    raise exception 'POSTCHECK_FAILED: PUBLIC still has extensions USAGE';
  end if;

  -- Explicitly approved application roles retain access after PUBLIC is revoked.
  select count(*) into v_count
  from (values ('postgres'), ('anon'), ('authenticated'), ('service_role'), ('dashboard_user')) as r(rolname)
  where not coalesce(has_schema_privilege(r.rolname, to_regnamespace('extensions'), 'USAGE'), false);
  if v_count <> 0 then
    raise exception 'POSTCHECK_FAILED: % explicitly approved role(s) lost extensions USAGE', v_count;
  end if;
end
$$;

commit;

-- Rollback is a separate approved operation, never an automatic fallback:
-- grant usage on schema extensions to public;
