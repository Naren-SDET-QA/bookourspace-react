# BookOurSpace LOGIN Role — Remediation Plan
Date: 2026-12-01
Status: OWNER REVIEW REQUIRED — NO ACTION EXECUTED

## Stage A — Preserve evidence
Retain the CLI path/version, command, UTC timestamp, stderr, provider project ref, owner SQL output, query timestamps, and report hashes. Restrict evidence access and never store passwords, hashes, tokens, or secret payloads.

## Stage B — Containment options
**NOT EXECUTED — OWNER APPROVAL REQUIRED.**
Proposed SQL, only after exact role identity and dependencies are confirmed:
- ALTER ROLE cli_login_postgres NOLOGIN;
- REVOKE postgres FROM cli_login_postgres;
These may interrupt an active provider-managed workflow or invalidate a required support path. Provider confirmation is required before execution. Rollback would require an owner-approved ALTER ROLE LOGIN and membership restoration only after security review.

## Stage C — Dependency verification
Inventory Cloud Run, CI/CD, backup, local tooling, support and external consumers by metadata only. Do not retrieve secret values. Confirm no active sessions and no required provider-managed dependency before removal.

## Stage D — Credential security
Identify affected credential classes and consumers, then approve overlapping rotation. Update and verify every consumer before revoking old credentials. Do not rotate in this phase.

## Stage E — Removal
**NOT EXECUTED — OWNER APPROVAL REQUIRED.**
Possible proposal: DROP ROLE cli_login_postgres; only after NOLOGIN, membership revocation, zero sessions, no ownership, no dependency, provider confirmation, and recovery evidence. Do not delete an unidentified or provider-managed role.

## Stage F — Verification
Run provider-approved read-only checks for rolcanlogin, memberships, grants, ownership, sessions, audit events and absence of unexpected role/data changes. Closure requires provider evidence, owner sign-off, and updated incident status.

## Production impact
Until closure, no hosted migration, deployment, credential invalidation, or customer cutover. Production remains NO-GO.

