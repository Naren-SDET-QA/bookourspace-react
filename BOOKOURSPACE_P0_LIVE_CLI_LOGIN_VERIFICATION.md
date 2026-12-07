# BookOurSpace P0 — Live CLI LOGIN Role Verification
Date: 2026-12-01
Project: obkfgxjzlscungkhbyvq
Region: ap-south-1
Verdict: BLOCKED

## Project verification

Authenticated read-only Supabase project inventory returned:

- ref/id: obkfgxjzlscungkhbyvq
- name: React
- organization: xmdplhsezwoxmoxkciow / Babu
- region: ap-south-1
- status: ACTIVE_HEALTHY
- database: PostgreSQL 17.11.0.011
- linked: true

The target ref was verified before any database query.

## Safe connection result

No hosted database URL was present in the local environment. The only BOS_LISTINGS_DATABASE_URL was parsed without exposing its value and resolved to:

- host: 127.0.0.1
- port: 55440
- database: bookourspace_dev
- user: postgres

Therefore no hosted SQL query was executed. The passwordless Supabase CLI database path was deliberately not used because CLI 2.117.0 can call v1.createLoginRole with read_only:false.

## Current role status

Current existence, LOGIN, expiry, membership, SET ROLE, inheritance, BYPASSRLS, ownership, grants, sessions and connection evidence: **NOT VERIFIED**.

Historical owner-supplied evidence remains:

- cli_login_postgres had rolcanlogin=true.
- It was a member of postgres with set_option=true.
- Its password validity timestamp was reported expired.
- rolinherit and rolbypassrls were false.
- No active sessions were visible at that earlier query time.
- No direct table/routine grants or owned objects were returned by supplied checks.
- The postgres role was reported with CREATEROLE, CREATEDB and BYPASSRLS.

An expired password does not prove LOGIN is disabled.

## Exact read-only queries required

These queries were not executed because no safe hosted connection was available:

SELECT r.rolname, r.rolcanlogin, r.rolinherit, r.rolbypassrls, r.rolcreaterole, r.rolcreatedb, r.rolconnlimit, r.rolvaliduntil
FROM pg_roles r
WHERE r.rolname IN ('cli_login_postgres','postgres');

SELECT member.rolname AS member, parent.rolname AS parent, m.admin_option, m.inherit_option, m.set_option
FROM pg_auth_members m
JOIN pg_roles member ON member.oid=m.member
JOIN pg_roles parent ON parent.oid=m.roleid
WHERE member.rolname='cli_login_postgres' OR parent.rolname='cli_login_postgres';

SELECT r.rolname, n.nspname, c.relname, c.relkind
FROM pg_class c JOIN pg_roles r ON r.oid=c.relowner
LEFT JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE r.rolname='cli_login_postgres';

SELECT a.rolname, s.backend_start, s.client_addr, s.application_name, s.state
FROM pg_stat_activity s JOIN pg_roles a ON a.oid=s.usesysid
WHERE a.rolname IN ('cli_login_postgres','postgres');

These queries must be run by the owner through the Supabase SQL Editor or an approved read-only database role, with output redacted to non-secret metadata.

## Provider audit status

Supabase CLI inventory does not expose provider audit events. No provider audit evidence was available for role creation, authentication, SET ROLE, DDL, DML, or an earlier DROP ROLE attempt. The outcome of any earlier DROP ROLE attempt and any partial change are therefore NOT VERIFIED.

Required provider evidence:

- v1.createLoginRole request status and request ID near 2026-11-29 15:03 UTC.
- Role creation/alter/drop events and lifecycle.
- Authentication events, source IP and application name.
- SET ROLE or equivalent privileged activity.
- DDL/DML and role/grant audit events.
- DROP ROLE request status, transaction/error result and current role state.
- Automatic expiry/cleanup record.

## Dependency result

Local repository search found documentation and CLI incident references, but no approved application runtime consumer. Cloud Run, CI/CD, provider-managed and external consumer dependencies cannot be excluded without metadata access. No secret values were read or printed.

## Recommended containment

1. Stop passwordless linked database commands using CLI 2.117.0.
2. Obtain provider audit evidence and current catalog output through a safe read-only channel.
3. Do not run ALTER ROLE, DROP ROLE, GRANT, REVOKE or credential rotation.
4. If risk is confirmed, obtain separate owner approval for containment, consumer cutover and recovery.
5. Verify current role state and audit history after any approved remediation.

## Final verdict

**BLOCKED.** The target project is verified, but live role state and provider audit evidence are unavailable through a safe read-only path. Incident remains POSSIBLE WRITE — UNRESOLVED. No hosted changes were made.

