# CLI-001 — Supabase Support Request

**Draft only — do not submit automatically**

Suggested subject: P0 advisory investigation — `cli_login_postgres` lifecycle and supported cleanup

Hello Supabase Support,

We request a read-only provider-side investigation for project `obkfgxjzlscungkhbyvq`, region `ap-south-1`, PostgreSQL 17.11. Please do not change the project, role, membership, credentials, migrations or infrastructure.

## Current non-secret evidence

- `cli_login_postgres` exists.
- Current read-only verification recorded `rolcanlogin = false` after immediate containment on 2026-12-01.
- The role remains a member of `postgres` with `admin_option = false`, `inherit_option = false`, and `set_option = true`.
- Database `CONNECT` is true; `CREATE` is false; `TEMPORARY` is true.
- No active session for `cli_login_postgres` was visible at verification time.
- No local application, CI/CD workflow, migration installer, backup script or test uses this role as a configured dependency.
- Prior provider-log queries did not expose role-specific creation, authentication, SET ROLE or DROP ROLE events in the queried windows. This absence is not treated as proof that the events did not occur.

## Probable origin

Local inspection identified Supabase CLI v2.117.0's passwordless linked-database path, which emits `Initialising login role...` and calls `v1.createLoginRole` with `read_only:false`. This is a high-confidence hypothesis, not provider-confirmed attribution.

## Requested non-secret answers

1. Was this role created by the CLI login-role flow? Please provide request ID, status, timestamp, role identifier, `read_only` value, TTL and cleanup status.
2. Does any Supabase-managed service or provider workflow depend on it or recreate it?
3. If retained, do audit records show authentication, connections, `SET ROLE postgres`, DDL/DML, GRANT, REVOKE or deletion activity? Provide timestamps, categories and redacted request/session IDs only.
4. When was membership in `postgres` created or changed, and who/what granted `set_option`?
5. Is there a record of a previous DROP ROLE attempt? Did it succeed, fail, roll back or partially change state?
6. Is the documented experimental/Beta endpoint `DELETE /v1/projects/{ref}/cli/login-role` the supported cleanup path for this project? Must Support perform it, or may an owner-authorized operator do so?
7. What operational impact, recreation behavior and post-cleanup observation window should we expect?

Please state explicitly if records are unavailable due to retention or permissions. Do not send passwords, tokens, JWTs, connection strings, query text, customer data or other secrets.

**Requested handling:** investigation/advisory only. No remediation is authorized by this request.

Owner case approval: `APPROVE / REJECT` — Owner: __________ Date: __________ Case ID after submission: __________

## Current evidence addendum — 2026-12-04

Fresh read-only evidence shows both memberships are granted by `supabase_admin`:

- `cli_login_postgres` -> `postgres`: `ADMIN=false`, `INHERIT=false`, `SET=true`.
- `postgres` -> `bos_recovery_readonly`: `ADMIN=true`, `INHERIT=false`, `SET=false`.

Two PostgreSQL log events containing `cli_login_postgres` were classified without exposing payloads:

- `2026-12-04 16:55:39 UTC`: user `postgres`, failed `SELECT`, SQLSTATE `42703`.
- `2026-12-04 17:17:39 UTC`: user `postgres`, failed `DO`, SQLSTATE `42501`.

Please confirm whether these memberships are provider-managed role metadata, identify the supported owner/API control for each, and provide redacted lifecycle/access-history disposition for the two events. Confirm whether the CLI role may be recreated after supported cleanup and what observation window closes the incident. This request authorizes investigation only; no role, credential, migration, data, or infrastructure change is authorized.

