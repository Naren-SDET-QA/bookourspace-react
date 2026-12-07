# BookOurSpace CLI LOGIN Owner Runbook

Date: 2026-12-01
Target: Supabase project obkfgxjzlscungkhbyvq, ap-south-1
Purpose: Read-only verification of cli_login_postgres
Status: No hosted changes authorized

## Before starting

1. Open the Supabase Dashboard and select project obkfgxjzlscungkhbyvq.
2. Confirm the project ref, organization, region and project name on the project’s General/Infrastructure page.
3. Use Database → SQL Editor with an owner-approved read-only session. Do not paste passwords, tokens or connection strings into the editor.
4. Save query output with timestamps, but redact secrets, hashes and sensitive customer data.

## 1. Read-only SQL

Run each query separately.

### Role attributes

    SELECT rolname, rolcanlogin, rolinherit, rolbypassrls,
           rolcreaterole, rolcreatedb, rolconnlimit, rolvaliduntil
    FROM pg_roles
    WHERE rolname IN ('cli_login_postgres', 'postgres');

### Membership and SET ROLE capability

    SELECT member.rolname AS member,
           parent.rolname AS parent,
           m.admin_option, m.inherit_option, m.set_option
    FROM pg_auth_members m
    JOIN pg_roles member ON member.oid = m.member
    JOIN pg_roles parent ON parent.oid = m.roleid
    WHERE member.rolname = 'cli_login_postgres'
       OR parent.rolname = 'cli_login_postgres';

### Owned objects

    SELECT r.rolname, n.nspname, c.relname, c.relkind
    FROM pg_class c
    JOIN pg_roles r ON r.oid = c.relowner
    LEFT JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE r.rolname = 'cli_login_postgres';

### Current sessions

    SELECT a.rolname, s.backend_start, s.client_addr,
           s.application_name, s.state
    FROM pg_stat_activity s
    JOIN pg_roles a ON a.oid = s.usesysid
    WHERE a.rolname IN ('cli_login_postgres', 'postgres');

### Explicit grants

    SELECT grantee, table_schema, table_name, privilege_type
    FROM information_schema.role_table_grants
    WHERE grantee IN ('cli_login_postgres', 'postgres')
    ORDER BY grantee, table_schema, table_name, privilege_type;

### Database, schema and routine privileges

    SELECT r.rolname,
           has_database_privilege(r.rolname, current_database(), 'CONNECT') AS can_connect,
           has_database_privilege(r.rolname, current_database(), 'CREATE') AS can_create,
           has_database_privilege(r.rolname, current_database(), 'TEMPORARY') AS can_temporary
    FROM pg_roles r
    WHERE r.rolname IN ('cli_login_postgres', 'postgres');

    SELECT r.rolname,
           n.nspname AS schema_name,
           has_schema_privilege(r.rolname, n.oid, 'USAGE') AS can_use,
           has_schema_privilege(r.rolname, n.oid, 'CREATE') AS can_create
    FROM pg_roles AS r
    CROSS JOIN pg_namespace AS n
    WHERE r.rolname IN ('cli_login_postgres', 'postgres')
      AND n.nspname NOT LIKE 'pg_%'
    ORDER BY r.rolname, n.nspname;

    SELECT grantee, routine_schema, routine_name, privilege_type
    FROM information_schema.role_routine_grants
    WHERE grantee IN ('cli_login_postgres', 'postgres')
    ORDER BY grantee, routine_schema, routine_name, privilege_type;

Do not interpret an expired rolvaliduntil value as proof that rolcanlogin is false. Do not interpret empty direct-grant results as proof that membership-derived privileges were absent.

## 2. Provider audit logs

In the Dashboard, inspect the project’s Logs/Logs Explorer area and, where available, the organization/project Audit Logs or Activity/Platform Logs area. Search the UTC window around 2026-11-29 15:03 for:

- v1.createLoginRole
- cli_login_postgres
- role creation, alteration or deletion
- authentication/connection events
- SET ROLE or privileged database activity
- DDL, DML, GRANT, REVOKE and policy changes

Record event timestamp, request ID, actor, operation, status and target only. Do not export credentials or customer data. If the Dashboard does not retain these events, request the same evidence from Supabase Support with the project ref, CLI version 2.117.0 and approximate timestamp.

## 3. Verify the previous DROP ROLE attempt

Do not retry DROP ROLE.

Use the SQL Editor results plus audit logs to determine:

- Whether cli_login_postgres exists now.
- Whether a DROP ROLE request appears in the audit trail.
- Whether the request succeeded, failed, was rolled back, or returned a dependency error.
- Whether membership, ownership, sessions or grants changed afterward.
- Whether the role was recreated by a later CLI operation.

A present role does not by itself prove a DROP failed; a missing role does not by itself prove the earlier request caused the change. Provider request status and timestamps are required.

## 4. Evidence required before remediation

Obtain and preserve:

- Current role attributes and membership output.
- Current sessions and ownership/grant output.
- Provider audit records for creation, authentication, SET ROLE, DDL/DML and DROP ROLE.
- Cleanup or expiry evidence.
- Application, CI/CD, Cloud Run and provider dependency inventory.
- Recovery point and rollback plan.
- Security/database owner approval for each proposed write.

The incident remains OPEN until these are reconciled.

## 5. Safe containment recommendations

Until evidence is complete:

- Stop passwordless linked database commands with CLI 2.117.0.
- Do not run ALTER ROLE, DROP ROLE, GRANT, REVOKE or migrations.
- Do not rotate credentials until every consumer is inventoried and a cutover plan is approved.
- Treat the role as potentially privileged because it historically could SET ROLE postgres.
- After separate approval, evaluate containment actions in this order: provider-confirmed dependency check, NOLOGIN or membership revocation, credential rotation, then removal if justified.
- Capture post-change read-only verification and retain an audit trail.

## 6. Supplied evidence update — 2026-12-04

The owner supplied the following evidence for reconciliation:

- `rolcanlogin=false` and the listed non-privileged role flags were verified at the time of the supplied SQL Editor query.
- Later CLI output included `Initialising login role...`, `DRY RUN`, and `Dumping schemas from remote database...`; therefore current hosted role state cannot be assumed from the earlier query.
- The `DRY RUN` label alone does not prove the run was harmless or read-only.
- The owner cancelled `supabase logout`; `context canceled` means local logout was not completed.
- Token revocation was not performed by owner decision.
- Password rotation/removal and Supabase Support confirmation are not supplied.
- No unauthorized access has been established. Do not describe the password as confirmed compromised or exposed to an unauthorized party.

The incident remains **OPEN / UNVERIFIED**. Backup creation and restore rehearsal remain **NO-GO** pending separate approval and evidence.

## Closure decision

The incident can be closed only when provider evidence establishes request outcome, role lifecycle, privilege use, cleanup and impact, followed by security-owner sign-off.

Current status: POSSIBLE WRITE — UNRESOLVED.
Hosted changes: ZERO.

