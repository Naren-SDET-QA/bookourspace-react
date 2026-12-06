# BookOurSpace — Supabase Provider-Side CLI Role History Report

Date: 2026-12-01 (Asia/Kolkata)
Project: `obkfgxjzlscungkhbyvq`
Region: `ap-south-1`
Status: **READ-ONLY INVESTIGATION COMPLETE — REMEDIATION NOT EXECUTED**

## Executive summary

The project identity was verified through authenticated Supabase project metadata. Read-only provider log queries were then run against the Supabase unified logs stream without using `cli_login_postgres`.

The available provider logs did not expose a role-specific creation, authentication, membership-change, `SET ROLE postgres`, or `DROP ROLE` event. This is **absence of matching evidence in the queried log stream and windows**, not proof that those events never occurred. Provider audit/request history for the CLI login-role API, role lifecycle, and administrative actions remains unavailable through the accessible logs.

The strongest origin evidence remains local: Supabase CLI v2.117.0 contains the passwordless linked-database path that emits `Initialising login role...` and calls `v1.createLoginRole` with `read_only:false`. Supabase documentation describes this as an experimental temporary CLI login-role endpoint. The specific linkage between that request and the hosted role still needs provider audit confirmation.

**Recommendation: NO-GO for remediation until provider lifecycle/audit evidence and dependency approval are complete.** No hosted writes, role changes, credential rotations, migrations, deployments, or infrastructure changes were performed.

## Verified project identity

Authenticated Supabase project metadata returned:

| Field | Value |
|---|---|
| Project ref / ID | `obkfgxjzlscungkhbyvq` |
| Name | `React` |
| Organization | `xmdplhsezwoxmoxkciow` |
| Region | `ap-south-1` |
| Status | `ACTIVE_HEALTHY` |
| Database | PostgreSQL `17.11.0.011` |

This verifies the target project only. It is not role-state evidence.

## Provider log investigation

### Incident window: 2026-11-29 14:30–15:30 UTC

The unified logs stream reported these sources and counts:

| Source | Events |
|---|---:|
| `pgbouncer_logs` | 3 |
| `postgres_logs` | 2 |

A read-only filter for `cli_login_postgres`, `createLoginRole`, `DROP ROLE`, `SET ROLE`, or generic role messages returned **zero matching events**.

The five visible messages were routine checkpoint/PgBouncer events: a checkpoint, a PgBouncer server-lifetime close, and a new TLS connection. None identified the target role or a role-management operation.

### Additional read-only windows

The same role/drop/set-role message-count query was run for:

- 2026-11-29 18:30–20:30 UTC
- 2026-11-30 00:00–01:00 UTC
- 2026-12-01 00:00–01:00 UTC

Across those windows, the available event messages contained zero matches for:

- `cli_login_postgres`
- `DROP ROLE`
- `SET ROLE`

The wider 2026-11-29 window contained logs from Edge, PgBouncer, PostgreSQL, Realtime, Storage, and Supavisor, but the role/drop/set-role counters were zero in every returned source.

### What the log query does and does not prove

The provider query inspected the exposed unified `logs` table and filtered `event_message`. It did not access secret values, connect as the suspect role, or execute SQL against the database catalog.

The result does **not** establish:

- whether `v1.createLoginRole` was accepted;
- the request ID, actor, temporary role identifier, TTL, or cleanup result;
- whether authentication occurred through a provider path not represented in `event_message`;
- whether `SET ROLE postgres` was executed and later reverted;
- whether a prior DROP ROLE request was issued outside the queried stream/window;
- whether provider audit logs retain the event or expose it to this account.

## Creation, authentication, membership and deletion evidence

| Question | Provider evidence available in this investigation | Status |
|---|---|---|
| Role creation | No matching event in queried logs; local CLI binary shows a create-login-role code path | **Not independently verified provider-side** |
| Authentication/login | No role-named event in queried logs; prior catalog evidence reported no active session at query time | **Historical use unavailable** |
| Membership change | No matching event in queried logs; prior catalog evidence reported membership in `postgres` with `set_option=true` | **Change history unavailable** |
| `SET ROLE postgres` use | No matching event in queried logs; membership permits the path according to prior catalog evidence | **Execution not verified** |
| Attempted deletion | No matching `DROP ROLE` message in queried logs; prior reports say cleanup was not executed, but no provider request record was available | **Outcome not provider-verified** |
| Current provider dependency | No role-specific dependency record exposed | **Unknown** |

The prior catalog findings—LOGIN enabled, membership in `postgres`, `set_option=true`, no visible sessions, no ownership, no direct table/routine grants, and expired password—remain historical evidence from earlier owner-supplied/read-only verification. This task did not repeat those catalog queries.

## Likely origin and assumptions

### Local evidence

The installed PATH-selected CLI was `/Users/aa/.local/bin/supabase`, version `2.117.0`. Its embedded native executable contains the sequence:

1. `Initialising login role...`
2. `v1.createLoginRole({ ref: projectRef, read_only: false })`
3. Use of the returned temporary role/password for connection setup.

The prior linked migration-list invocation emitted the same message around 2026-11-29 15:03 UTC and returned remote migration metadata.

### Assumption, clearly labeled

It is highly probable that the role originated from that Supabase CLI flow. However, available provider logs do not connect the request to the role name or prove the request's acceptance. Treat the CLI attribution as a high-confidence hypothesis, not a provider-audit fact.

## Supabase-managed service and workflow dependency

No local application, CI/CD workflow, deployment script, backup script, migration installer, or test code uses `cli_login_postgres` as a configured credential. The repository references are incident reports and safety documentation.

Provider-side dependency remains **unknown**. Supavisor and PgBouncer logs were present in the queried windows, but the exposed records did not identify this role. No provider configuration or support audit record was available that states whether the role is still required, automatically managed, or safe to remove.

Do not infer dependency absence from zero current sessions: a provider workflow can create a fresh temporary role later, and an inactive role can still be part of a tool-managed lifecycle.

## Official Supabase guidance

Supabase's current Management API reference documents “Create a login role for CLI with temporary password” as an experimental endpoint. It accepts a `read_only` flag, requires a database-write scope, and returns a role, temporary password, and TTL. See [Create login role API](https://supabase.com/docs/reference/api/v1-create-login-role).

Supabase's troubleshooting guidance describes `cli_login_postgres` as a temporary role automatically created by the CLI for administrative tasks such as migrations or queries when a database password is not explicitly supplied. It also warns about permission errors when deleting the role and describes provider/CLI recreation behavior. See [Permission denied when deleting the `cli_login_postgres` role](https://supabase.com/kb/troubleshooting/permission-denied-when-deleting-the-cli_login_postgres-role-808bae).

Supabase's backup guidance recommends obtaining an explicit database connection string/password from the Dashboard Connect flow for database dumps rather than relying on passwordless linked-role initialization. See [Backup and Restore using the CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).

PostgreSQL documents that `pg_auth_members.set_option` indicates whether a member can `SET ROLE` to the granted role, and that `DROP ROLE` requires ownership/dependency and privilege checks. See [`pg_auth_members`](https://www.postgresql.org/docs/current/catalog-pg-auth-members.html), [Role Membership](https://www.postgresql.org/docs/18/role-membership.html), [`SET ROLE`](https://www.postgresql.org/docs/17/sql-set-role.html), and [`DROP ROLE`](https://www.postgresql.org/docs/16/sql-droprole.html).

## Required next evidence

Request from Supabase Support or an owner-authorized provider audit channel, using only non-secret metadata:

1. `v1.createLoginRole` request ID, status, actor, project, timestamp, `read_only` value, role identifier, TTL, and cleanup result.
2. Role creation, alteration, membership, expiry, and deletion lifecycle events.
3. Authentication and connection records tied to the role, if retained.
4. Any `SET ROLE postgres`, DDL, DML, GRANT, REVOKE, or DROP ROLE activity attributed to the role/session.
5. Whether Supabase-managed tooling currently depends on the role and whether it will recreate it.
6. The exact status and transaction/error result of any previous DROP ROLE request.

Do not rerun passwordless linked database commands to obtain this evidence. Do not connect using the suspect role.

## Remediation gate

Before any remediation write, require:

- current read-only role/catalog evidence;
- provider audit/lifecycle evidence or an explicit provider statement that the evidence is unavailable;
- dependency inventory covering application, CI/CD, Cloud Run, backups, support and provider workflows;
- verified recovery point and rollback plan;
- explicit owner approval naming the exact operation and project.

Possible future sequence, **not executed**: remove the `postgres` membership/SET path or disable LOGIN as the smallest approved containment; observe; then consider removal only after dependency and provider-management confirmation. Do not blindly issue `DROP ROLE`.

## Final recommendation

**NO-GO for remediation.** The provider evidence available here is negative and incomplete: no role-specific events were exposed in the queried log windows, but creation, historical use, provider dependency, and deletion outcome remain unverified. Keep the incident open, preserve evidence, request provider audit confirmation, and stop for owner review.
