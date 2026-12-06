-- BOOKOURSPACE RECOVERY ROLE PROVISIONING — PREPARED, NOT EXECUTED
-- Target: obkfgxjzlscungkhbyvq / postgres database
-- Requires separate owner approval and execution by an authorized database owner.
-- Never place a password in this file. Set it through the approved secret path.
--
-- APPROVED RECOVERY SCOPE
-- docs/recovery/BOOKOURSPACE_READ_ONLY_BACKUP_RECOVERY_CAPABILITY_ASSESSMENT.md
-- (§ "Data-bearing schemas", § "Approve backup scope") approves `public` +
-- `storage` data, with `auth` deferred. Each grant below is enumerated and
-- annotated; nothing is granted because it might be convenient.
--
--   public     : application data — every table and sequence, SELECT only.
--   storage    : storage.buckets and storage.objects rows only.
--   auth       : NOTHING. auth.users holds password hashes, MFA factors and
--                sessions; refresh tokens are stored alongside. An auth restore
--                into a different project is unsafe, so this role must not be
--                able to read any of it.
--   extensions : NOTHING. No recovery object is defined there.
--
-- Write privileges are absent by construction and re-asserted by the POSTCHECK
-- block before COMMIT.
--
-- RLS CAVEAT (blocking, see logical_recovery_preflight.sh): this role is
-- NOBYPASSRLS, so rows protected by RLS stay policy-scoped. A table with RLS
-- enabled and no SELECT-applicable policy cannot be dumped completely through
-- this role. The preflight fails closed when it detects that condition rather
-- than certifying an incomplete recovery artifact. Resolving it requires an
-- owner decision (a policy, a per-table grant the owner approves, or an
-- explicitly approved BYPASSRLS dump identity) — none of which this file does.

begin;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'bos_recovery_readonly') then
    raise exception 'ROLE_ALREADY_EXISTS: bos_recovery_readonly';
  end if;
end
$$;

-- LOGIN is required for the preflight's own connection and is asserted there.
-- Every elevated attribute is explicitly disabled rather than left to defaults.
create role bos_recovery_readonly
  login
  nosuperuser
  nocreatedb
  nocreaterole
  noinherit
  noreplication
  nobypassrls
  connection limit 2;

-- Password is provisioned separately through the approved secret manager or
-- owner-only passfile workflow; it is deliberately absent from this SQL.
comment on role bos_recovery_readonly is
  'BookOurSpace logical recovery only (public + storage rows); no auth access, no schema ownership, no write grants.';

-- Required relations must exist, otherwise fail with a readable message.
do $$
begin
  if to_regnamespace('storage') is null then
    raise exception 'REQUIRED_SCHEMA_MISSING: storage';
  end if;
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise exception 'REQUIRED_RELATION_MISSING: storage.buckets / storage.objects';
  end if;
  if to_regnamespace('supabase_migrations') is null then
    raise exception 'REQUIRED_SCHEMA_MISSING: supabase_migrations';
  end if;
  if to_regclass('supabase_migrations.schema_migrations') is null then
    raise exception 'REQUIRED_RELATION_MISSING: supabase_migrations.schema_migrations';
  end if;
end
$$;

-- GRANT 1 — database connect.
grant connect on database postgres to bos_recovery_readonly;

-- GRANT 2 — schema USAGE for the two schemas in the approved scope only.
-- No USAGE on `auth` or `extensions`.
grant usage on schema public, storage to bos_recovery_readonly;

-- GRANT 3 — application data. `public` is the approved recovery scope, so the
-- whole schema is read: restore fidelity requires every table, and excluding
-- tables would silently produce a partial artifact.
grant select on all tables in schema public to bos_recovery_readonly;

-- GRANT 4 — sequence values, read-only. SELECT exposes last_value for restore
-- fidelity; USAGE and UPDATE are deliberately withheld because they advance
-- the sequence (nextval/setval are writes).
grant select on all sequences in schema public to bos_recovery_readonly;

-- GRANT 5 — storage object metadata, enumerated relations only. Only these two
-- are needed to recover bucket and object rows; the remaining storage_* tables
-- (multipart upload parts, migrations) are not part of the recovery scope.
grant select on table storage.buckets to bos_recovery_readonly;
grant select on table storage.objects to bos_recovery_readonly;

-- GRANT 6 — migration ledger, read-only. The hosted assessment needs the
-- applied version list; this is catalog metadata, not application PII.
grant usage on schema supabase_migrations to bos_recovery_readonly;
grant select on table supabase_migrations.schema_migrations to bos_recovery_readonly;

-- Defence in depth: remove writes even if a later grant or a Supabase upgrade
-- adds them. These are scoped to this role and change nothing for PUBLIC or the
-- application roles.
revoke insert, update, delete, truncate, references, trigger
  on all tables in schema public, storage from bos_recovery_readonly;
revoke update, usage
  on all sequences in schema public, storage from bos_recovery_readonly;
revoke create on schema public, storage from bos_recovery_readonly;

-- auth is out of scope. Revoking here is a no-op today and keeps it that way if
-- a future grant or default privilege ever targets this role.
revoke all on all tables in schema auth from bos_recovery_readonly;
revoke all on all sequences in schema auth from bos_recovery_readonly;
revoke usage, create on schema auth from bos_recovery_readonly;
revoke usage, create on schema extensions from bos_recovery_readonly;

-- Large-object access is audited separately. PostgreSQL large-object ACLs are
-- object-specific; do not grant them blindly. Add only the approved OIDs after
-- the audit confirms the recovery scope requires them.

-- Default privileges: keep future `public` tables inside the approved scope so
-- that a new table cannot silently drop out of recovery. No defaults for `auth`
-- or `storage` — those schemas must never be readable by inheritance.
-- Execute this statement as the role that creates application tables (postgres),
-- otherwise the defaults do not apply to its future objects.
alter default privileges in schema public grant select on tables to bos_recovery_readonly;
alter default privileges in schema public grant select on sequences to bos_recovery_readonly;

-- POSTCHECK — refuse to commit a role that can write or read outside scope.
-- This runs as the provisioning owner, so it checks the granted state directly.
do $$
declare
  n bigint;
  offenders text;
begin
  -- Exactly no write privilege on anything in scope.
  select string_agg(format('%I.%I', nc.nspname, c.relname), ', ')
    into offenders
  from pg_class c
  join pg_namespace nc on nc.oid = c.relnamespace
  where nc.nspname in ('public', 'storage', 'auth')
    and c.relkind in ('r', 'p', 'm', 'f')
    and (has_table_privilege('bos_recovery_readonly', c.oid, 'INSERT')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'UPDATE')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'DELETE')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'TRUNCATE')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'REFERENCES')
      or has_table_privilege('bos_recovery_readonly', c.oid, 'TRIGGER'));
  if offenders is not null then
    raise exception 'POSTCHECK_FAILED: write privilege on: %', offenders;
  end if;

  -- Exactly no sequence advance privilege.
  select string_agg(format('%I.%I', nc.nspname, c.relname), ', ')
    into offenders
  from pg_class c
  join pg_namespace nc on nc.oid = c.relnamespace
  where nc.nspname in ('public', 'storage', 'auth')
    and c.relkind = 'S'
    and (has_sequence_privilege('bos_recovery_readonly', c.oid, 'USAGE')
      or has_sequence_privilege('bos_recovery_readonly', c.oid, 'UPDATE'));
  if offenders is not null then
    raise exception 'POSTCHECK_FAILED: sequence write privilege on: %', offenders;
  end if;

  -- auth must be entirely unreachable.
  if to_regnamespace('auth') is not null then
    if has_schema_privilege('bos_recovery_readonly', 'auth', 'USAGE') then
      raise exception 'POSTCHECK_FAILED: unexpected USAGE on schema auth';
    end if;
    select string_agg(format('auth.%I', c.relname), ', ')
      into offenders
    from pg_class c
    join pg_namespace nc on nc.oid = c.relnamespace
    where nc.nspname = 'auth'
      and c.relkind in ('r', 'p', 'm', 'f')
      and has_table_privilege('bos_recovery_readonly', c.oid, 'SELECT');
    if offenders is not null then
      raise exception 'POSTCHECK_FAILED: auth SELECT grant on: %', offenders;
    end if;
  end if;

  -- supabase_migrations: ledger SELECT only, no writes.
  if has_table_privilege('bos_recovery_readonly', 'supabase_migrations.schema_migrations', 'INSERT')
     or has_table_privilege('bos_recovery_readonly', 'supabase_migrations.schema_migrations', 'UPDATE')
     or has_table_privilege('bos_recovery_readonly', 'supabase_migrations.schema_migrations', 'DELETE')
     or has_schema_privilege('bos_recovery_readonly', 'supabase_migrations', 'CREATE') then
    raise exception 'POSTCHECK_FAILED: write or CREATE on supabase_migrations';
  end if;

  -- storage: only the two enumerated relations may be readable.
  select string_agg(format('storage.%I', c.relname), ', ')
    into offenders
  from pg_class c
  join pg_namespace nc on nc.oid = c.relnamespace
  where nc.nspname = 'storage'
    and c.relkind in ('r', 'p', 'm', 'f')
    and c.relname not in ('buckets', 'objects')
    and has_table_privilege('bos_recovery_readonly', c.oid, 'SELECT');
  if offenders is not null then
    raise exception 'POSTCHECK_FAILED: storage SELECT outside allowlist on: %', offenders;
  end if;

  -- No schema CREATE anywhere.
  select string_agg(nc.nspname, ', ')
    into offenders
  from pg_namespace nc
  where nc.nspname in ('public', 'storage', 'auth', 'extensions')
    and has_schema_privilege('bos_recovery_readonly', nc.oid, 'CREATE');
  if offenders is not null then
    raise exception 'POSTCHECK_FAILED: schema CREATE on: %', offenders;
  end if;

  -- Role owns nothing, belongs to nothing, and keeps its attributes.
  select count(*) into n from pg_class c where c.relowner = 'bos_recovery_readonly'::regrole;
  if n <> 0 then
    raise exception 'POSTCHECK_FAILED: role owns % relation(s)', n;
  end if;
  select count(*) into n from pg_auth_members m where m.member = 'bos_recovery_readonly'::regrole;
  if n <> 0 then
    raise exception 'POSTCHECK_FAILED: role is a member of % role(s)', n;
  end if;

  select count(*) into n from pg_roles r
  where r.rolname = 'bos_recovery_readonly'
    and (not r.rolcanlogin or r.rolsuper or r.rolcreaterole or r.rolcreatedb
         or r.rolbypassrls or r.rolreplication or r.rolinherit);
  if n <> 0 then
    raise exception 'POSTCHECK_FAILED: role attributes are not the approved set';
  end if;
end
$$;

commit;

-- After provisioning, set the password only through the approved secure path:
-- alter role bos_recovery_readonly password '<never paste here>';
-- Then run production_readonly_role_audit.sql over a verified TLS session, and
-- logical_recovery_preflight.sh, which asserts these same properties from the
-- role's own connection.
