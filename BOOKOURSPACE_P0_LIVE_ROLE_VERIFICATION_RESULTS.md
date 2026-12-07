# BookOurSpace P0 — Live Role Verification Results

Date: 2026-12-01 (Asia/Kolkata)
Target: Supabase project `obkfgxjzlscungkhbyvq`
Status: **LIVE ROLE EVIDENCE UNAVAILABLE — INCIDENT NOT CLOSED**

## Project identity verified

The authenticated Supabase project inventory safely confirmed:

- Ref / ID: `obkfgxjzlscungkhbyvq`
- Name: `React`
- Region: `ap-south-1`
- Status: `ACTIVE_HEALTHY`
- Database engine: PostgreSQL 17
- Database version: `17.11.0.011`

This verified the target project identity only. It did not query PostgreSQL role state.

## Live findings

The requested SQL was **not executed**. A safe authenticated Dashboard SQL session was not available to this execution environment, and the passwordless Supabase CLI database path was deliberately not used because it can invoke the CLI login-role path. No hosted SQL, role change, grant, revoke, credential rotation, migration, or deployment was performed.

Therefore the following are **UNAVAILABLE / NOT VERIFIED**:

1. Whether `cli_login_postgres` currently exists.
2. Whether LOGIN is enabled.
3. Whether it is a member of `postgres`.
4. Whether it can SET ROLE to `postgres`.
5. Database, schema, table, and routine privileges.
6. Object ownership.
7. Active sessions.

Historical evidence in the P0 runbook must not be treated as current evidence and does not establish incident closure.

## Exact read-only SQL for Supabase Dashboard

Open the verified project in Supabase Dashboard → SQL Editor. Use an owner-approved read-only session and run these statements separately. Save timestamps and redact sensitive metadata before sharing.

### Current role attributes

```sql
SELECT r.rolname,
       r.rolcanlogin,
       r.rolinherit,
       r.rolbypassrls,
       r.rolcreaterole,
       r.rolcreatedb,
       r.rolconnlimit,
       r.rolvaliduntil
FROM pg_roles AS r
WHERE r.rolname IN ('cli_login_postgres', 'postgres');
```

### Membership and SET ROLE capability

```sql
SELECT member.rolname AS member,
       parent.rolname AS parent,
       m.admin_option,
       m.inherit_option,
       m.set_option
FROM pg_auth_members AS m
JOIN pg_roles AS member ON member.oid = m.member
JOIN pg_roles AS parent ON parent.oid = m.roleid
WHERE member.rolname = 'cli_login_postgres'
   OR parent.rolname = 'cli_login_postgres';
```

`set_option = true` shows that the membership permits SET ROLE subject to the session's effective privileges. Do not execute `SET ROLE` as part of this verification.

### Database privileges

```sql
SELECT r.rolname,
       has_database_privilege(r.rolname, current_database(), 'CONNECT') AS can_connect,
       has_database_privilege(r.rolname, current_database(), 'CREATE') AS can_create,
       has_database_privilege(r.rolname, current_database(), 'TEMPORARY') AS can_temporary
FROM pg_roles AS r
WHERE r.rolname IN ('cli_login_postgres', 'postgres');
```

### Schema privileges

```sql
SELECT r.rolname,
       n.nspname AS schema_name,
       has_schema_privilege(r.rolname, n.oid, 'USAGE') AS can_use,
       has_schema_privilege(r.rolname, n.oid, 'CREATE') AS can_create
FROM pg_roles AS r
CROSS JOIN pg_namespace AS n
WHERE r.rolname IN ('cli_login_postgres', 'postgres')
  AND n.nspname NOT LIKE 'pg_%'
ORDER BY r.rolname, n.nspname;
```

### Table privileges

```sql
SELECT grantee,
       table_schema,
       table_name,
       privilege_type
FROM information_schema.role_table_grants
WHERE grantee IN ('cli_login_postgres', 'postgres')
ORDER BY grantee, table_schema, table_name, privilege_type;
```

### Routine privileges

```sql
SELECT grantee,
       routine_schema,
       routine_name,
       privilege_type
FROM information_schema.role_routine_grants
WHERE grantee IN ('cli_login_postgres', 'postgres')
ORDER BY grantee, routine_schema, routine_name, privilege_type;
```

### Owned objects

```sql
SELECT r.rolname,
       n.nspname,
       c.relname,
       c.relkind
FROM pg_class AS c
JOIN pg_roles AS r ON r.oid = c.relowner
LEFT JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE r.rolname = 'cli_login_postgres'
ORDER BY n.nspname, c.relname;
```

### Active sessions

```sql
SELECT a.rolname,
       s.backend_start,
       s.client_addr,
       s.application_name,
       s.state
FROM pg_stat_activity AS s
JOIN pg_roles AS a ON a.oid = s.usesysid
WHERE a.rolname IN ('cli_login_postgres', 'postgres')
ORDER BY s.backend_start;
```

Do not include passwords, connection strings, tokens, query text, customer data, or secret-bearing application names in evidence.

## Evidence interpretation

- A present role proves only that a role row exists at query time.
- `rolcanlogin = true` does not prove that a password is valid or that the role was used.
- An expired `rolvaliduntil` does not prove LOGIN is disabled.
- Membership with `set_option = true` establishes a possible SET ROLE path; it does not prove SET ROLE was executed.
- Empty direct-grant results do not exclude membership-derived or owner-derived privileges.
- No active session is a point-in-time observation, not historical proof of non-use.

## Next evidence required

Before any remediation decision, preserve the redacted SQL outputs above plus:

- Supabase provider audit/request records for the CLI login-role creation near the incident timestamp.
- Current role creation, alteration, expiry and deletion lifecycle events.
- Authentication/connection events, with source and application metadata redacted as needed.
- Any SET ROLE, DDL, DML, GRANT, REVOKE or DROP ROLE event.
- The previous DROP ROLE request's request ID, status, transaction/error result, timestamp and target role.
- Current role state after the request, including whether a later CLI operation recreated it.
- Consumer/dependency inventory and owner-approved recovery/containment plan.

## Safe containment while evidence is pending

- Do not use the passwordless linked CLI database path.
- Do not run `DROP ROLE`, `ALTER ROLE`, `GRANT`, `REVOKE`, `SET ROLE`, migrations, credential rotation, or deployments.
- Treat the role as potentially privileged until membership and effective privileges are verified.
- Obtain provider audit evidence through Dashboard audit/activity logs or an approved Supabase Support request.
- Require separate security/database-owner approval for every hosted write and capture post-change read-only verification if remediation is later authorized.

## Final decision

**Incident closure: NOT CLAIMED.**

- **VERIFIED:** Target project identity and health through authenticated Supabase API inventory.
- **UNAVAILABLE:** All live PostgreSQL role, privilege, ownership, session and historical DROP ROLE findings.
- **HOSTED CHANGES:** None.
