# BookOurSpace — CLI Login Role Root Cause and Remediation Plan

Date: 2026-12-01 (Asia/Kolkata)
Target: Supabase project `obkfgxjzlscungkhbyvq`, `ap-south-1`
Status: **INVESTIGATION COMPLETE — OWNER REVIEW REQUIRED — NO REMEDIATION EXECUTED**

## Executive summary

The most likely origin of `cli_login_postgres` is the Supabase CLI v2.117.0 linked-database flow used without an explicit database password. Local forensic evidence shows that this path prints `Initialising login role...` and calls the hosted `v1.createLoginRole` operation with `read_only:false`. Supabase documents this endpoint as an experimental CLI login-role endpoint requiring database-write scope and returning a temporary password and TTL. Supabase's knowledge base describes `cli_login_postgres` as a temporary role created when the CLI is used without a database password.

The role's known membership in `postgres` with `set_option = true` creates a potential privilege-assumption path. Historical verification reported no active sessions, no ownership, no direct table/routine grants, and an expired password. Those findings reduce observed current activity but do not prove historical non-use, provider cleanup, or absence of external dependencies.

No SQL changes, role changes, credential rotations, migrations, deployments, or hosted remediation were performed.

## Confirmed facts and evidence

### Repository and local tooling

- Canonical repository: `/Users/aa/Downloads/bookourspace-react`.
- The repository's migration and deployment scripts do not use `cli_login_postgres` as an application credential.
- CI only invokes local Supabase safety checks; no workflow reference to this role was found.
- The guarded migration installer requires an explicit database URL and validates the target; it does not use the passwordless linked CLI path for its apply connection.
- The PATH-selected CLI at the time of the incident was `/Users/aa/.local/bin/supabase`, version `2.117.0`.
- A separate Homebrew CLI `3.4.0` exists at `/opt/homebrew/bin/supabase`; no hosted command was run with it during this investigation.

### CLI origin evidence

The installed v2.117.0 native executable contains the following local strings and code-equivalent sequence:

1. Emit `Initialising login role...`.
2. Call `v1.createLoginRole({ ref: projectRef, read_only: false })`.
3. Use the returned temporary role/password to build the database connection.
4. Retry connection attempts as that temporary role when needed.

The local incident report records that the prior `supabase migration list --linked --output json` command emitted that message and then returned remote migration metadata. This proves the unsafe code path was reached locally; it does not independently prove provider acceptance or the exact hosted lifecycle.

### Historical hosted role evidence

The owner-supplied/read-only evidence recorded in the existing incident reports says:

- `cli_login_postgres` existed.
- `rolcanlogin = true`.
- It was a member of `postgres` with `set_option = true`.
- No active session was visible at the verification time.
- No object ownership was found.
- No direct table or routine grants were returned.
- The password validity timestamp was expired, while LOGIN remained enabled.
- The role was not dropped.

These are historical findings supplied by prior verification. This task did not reconnect to PostgreSQL or use the role.

## Probable origin

**High-confidence local attribution, provider acceptance still not independently re-established:** the role was created by the Supabase CLI's passwordless linked database initialization flow, likely during the 2026-11-29 migration-list invocation around 15:03 UTC.

This attribution is supported by:

- The exact CLI progress message in the v2.117.0 binary.
- The adjacent `createLoginRole` operation and `read_only:false` argument in that binary.
- The prior command's matching stderr and successful remote migration metadata response.
- Supabase documentation describing the endpoint as a temporary CLI login-role mechanism.

It remains an assumption that the specific hosted role row was created by that specific request until provider audit records connect the request to the role name, creation timestamp, TTL, and project.

## Dependency analysis

### Local repository

Read-only searches found no operational application, CI, deployment, backup, migration, or test code that names `cli_login_postgres`. References are limited to incident reports, remediation plans, verification runbooks, and safety documentation. The application uses its own configured database/application connection paths; the CLI login role is not an application contract.

### External and provider-managed dependencies

Not established locally:

- Supabase provider internals that may create, renew, expire, or clean up the role.
- Supabase Support or provider audit workflows associated with the role.
- Cloud Run revisions, Secret Manager versions, CI secrets, backup jobs, or operators outside this repository.
- Any human operator or external automation that may have retained or replayed the temporary credential.
- Whether the role can be re-created by a future CLI invocation or is already provider-managed for cleanup.

The available repository evidence therefore supports “no local application dependency found,” not “no dependency exists anywhere.”

## Security impact

The `postgres` membership and `set_option = true` are material because PostgreSQL permits a member with the SET option to assume the granted role, subject to the role-membership chain. PostgreSQL also documents that role attributes such as `CREATEROLE`, `CREATEDB`, and `BYPASSRLS` become usable after assuming a role that owns them.

The observed expired password and absence of active sessions are useful containment indicators, but they do not establish historical non-use or eliminate the possibility of re-provisioning. The role should remain treated as potentially privileged until provider lifecycle and audit evidence are reconciled.

## Recommended remediation sequence

The following is a plan only. Nothing below was executed.

### Phase 0 — preserve evidence and freeze unsafe paths

1. Preserve the prior command timestamp, CLI path/version, stderr phrase, migration output, owner SQL output, and report hashes.
2. Stop using passwordless linked database commands with CLI v2.117.0, including migration listing, database dump, pull, diff, and similar commands.
3. Do not use `cli_login_postgres` for testing or connection attempts.
4. Do not alter the hosted migration ledger or run any migration while the incident is open.

### Phase 1 — establish provider truth

1. Obtain provider audit/request evidence for `v1.createLoginRole` near 2026-11-29 15:03 UTC.
2. Record only non-secret metadata: request ID, status, project, role identifier, creation time, TTL/expiry, grant scope, cleanup status, and related connection events.
3. Obtain the previous DROP ROLE request's status, transaction/error result, timestamp, target, and whether it was rolled back or never executed.
4. Confirm whether the role is provider-managed and whether automatic cleanup is expected.
5. Confirm the exact current catalog state through an approved read-only Dashboard SQL session.

### Phase 2 — dependency and recovery gate

1. Inventory application, CI/CD, Cloud Run, backup, support, and external consumers by metadata only.
2. Confirm no active session, ownership, required grant, scheduled job, or provider workflow depends on the role.
3. Confirm a current encrypted recovery point and a tested restore path before any hosted write.
4. Obtain security owner and database owner approval naming the exact project, role, operation, window, and rollback authority.

### Phase 3 — least-impact containment, if approved

The preferred first write should be the smallest reversible containment that removes the privilege-assumption path while preserving recovery options. Candidate actions require separate explicit approval and provider confirmation:

1. Revoke the `postgres` membership or otherwise remove the SET ROLE path.
2. Disable the login (`NOLOGIN`) if the role is confirmed unnecessary and provider-managed workflows are not dependent on it.
3. Observe post-change sessions, role state, audit events, and required application/CI/database operations.
4. Only after a stable observation window, consider role removal.

Do not blindly issue `DROP ROLE`. PostgreSQL documents that dropping a role can require ownership and privilege checks and that memberships are revoked as part of the operation; provider-managed roles may also be recreated by the CLI.

### Phase 4 — removal, only if approved and justified

After Phase 3 evidence is clean and the owner approves:

1. Confirm zero sessions immediately before the change.
2. Confirm zero owned objects and no dependent grants or memberships.
3. Capture a final encrypted recovery point.
4. Remove the role through the approved channel, or obtain Supabase Support's provider-managed cleanup procedure.
5. Verify the role's absence, audit result, application health, CI/CD health, backup health, and migration tooling behavior using a safe explicit-credential path.

## Verification after any approved remediation

Use a safe, non-role connection to verify:

- The role's existence and `rolcanlogin` state.
- Membership and `set_option` state.
- Database, schema, table, routine, and default privileges.
- Ownership and active sessions.
- Provider audit event and cleanup status.
- Application health and representative read/write paths.
- CI/CD and backup job health.
- Supabase migration history remains unchanged unless a separately approved migration was applied.

Never validate by replaying the old role credential.

## Rollback and recovery plan

Rollback must be chosen before execution and approved by the owner.

- If only membership/SET capability is changed, restore the prior membership only through an explicitly approved SQL change after confirming the original grantor, options, and incident risk. Do not assume the old membership should be restored.
- If LOGIN is disabled, re-enabling it is a separate privileged write and must not be used as an automatic rollback.
- If the role is dropped, do not recreate it manually from memory. Restore forward using the provider-approved CLI/support process, or restore the required database state from the verified encrypted backup if a database object or ownership dependency is discovered.
- If application or CI operations fail, stop further writes, preserve logs and timestamps, and use the recovery point plus provider support rather than replaying the retired credential.
- A database restore is a recovery operation with customer-data impact; it requires separate approval and must target an isolated or explicitly approved environment.

## Owner approvals required

The owner must explicitly decide:

1. Whether this project is development/shared or production-critical for the proposed window.
2. Whether to request Supabase provider audit/support evidence.
3. Whether the role is permitted to remain temporarily while evidence is collected.
4. Whether to revoke membership/SET capability, disable LOGIN, or remove the role, and in what order.
5. Whether credential rotation is required, which consumers are included, and who owns the cutover.
6. The observation window and application/CI/backup verification checklist.
7. The recovery point, rollback authority, and escalation contact.
8. Whether future Supabase CLI use is allowed, and the approved explicit-credential/version path.

## Official guidance consulted

- Supabase [Create login role API](https://supabase.com/docs/reference/api/v1-create-login-role): experimental CLI endpoint, `database:write` scope, `read_only` parameter, temporary password and TTL response.
- Supabase [Permission denied when deleting the `cli_login_postgres` role](https://supabase.com/kb/troubleshooting/permission-denied-when-deleting-the-cli_login_postgres-role-808bae): describes this as a temporary CLI-created role for migrations or queries when no database password is provided.
- PostgreSQL [`pg_auth_members`](https://www.postgresql.org/docs/current/catalog-pg-auth-members.html): defines `set_option` as whether a member can `SET ROLE` to the granted role.
- PostgreSQL [Role Membership](https://www.postgresql.org/docs/18/role-membership.html) and [`SET ROLE`](https://www.postgresql.org/docs/17/sql-set-role.html): explain direct/indirect SET capability and the effective privilege change.
- PostgreSQL [`DROP ROLE`](https://www.postgresql.org/docs/16/sql-droprole.html): documents privilege requirements and why ownership/dependency checks are required before removal.

## Final recommendation

**NO-GO for remediation execution at this time.** Investigation supports a probable Supabase CLI origin and found no local repository dependency, but provider audit, external dependency, current lifecycle, and recovery approvals remain incomplete. Stop for owner review; perform no `ALTER ROLE`, `REVOKE`, `DROP ROLE`, `GRANT`, credential rotation, migration, deployment, or other hosted write until the owner approves a specific next step.
