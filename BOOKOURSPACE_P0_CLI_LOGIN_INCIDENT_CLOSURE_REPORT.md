# BookOurSpace P0 — CLI LOGIN Role Incident Closure Report

Date: 2026-12-01
Project: obkfgxjzlscungkhbyvq
Region: ap-south-1
Repository: /Users/aa/Downloads/bookourspace-react

## Verdict

**BLOCKED.**

The incident cannot be closed because current provider-side role state, audit history, historical use, and any DROP ROLE outcome are not independently available through a safe read-only channel. No hosted change was performed.

## Current verified role status

| Item | Status | Evidence |
|---|---|---|
| Role name cli_login_postgres | Historically confirmed | Owner-supplied SQL and prior incident records |
| Current existence | NOT VERIFIED | No safe current catalog query was executed |
| Historical LOGIN enabled | CONFIRMED | Owner-supplied SQL: rolcanlogin=true |
| Historical membership in postgres | CONFIRMED | Owner-supplied SQL |
| SET ROLE capability | CONFIRMED historically | membership set_option=true |
| Password validity timestamp | CONFIRMED historically | Owner-supplied SQL; expiry does not equal NOLOGIN |
| Current password usability | NOT VERIFIED | Requires current provider catalog/auth evidence |
| Current sessions | No sessions at earlier query time | Not proof of present or historical absence |
| Current grants/ownership | No direct grants/objects in supplied checks | Does not rule out inherited or assumable privilege |
| Current cleanup | NOT VERIFIED | No provider lifecycle evidence |

The installed Supabase CLI 2.117.0 contains a passwordless linked-database path that calls v1.createLoginRole with read_only:false. The prior command therefore cannot be classified as read-only, but local evidence does not prove provider acceptance.

## Privilege and access risk

The role was historically not superuser, did not have BYPASSRLS directly, and had no direct table/routine grants in the supplied results. However, membership in postgres with set_option=true created an explicit SET ROLE path. The supplied postgres attributes included CREATEROLE, CREATEDB and BYPASSRLS. This is a material privilege-escalation risk even though direct information-schema grants were empty.

Password expiry is not equivalent to disabling LOGIN. A role may retain rolcanlogin=true while an expired password prevents normal password authentication; the distinction must be verified in the current provider catalog and authentication logs.

## Historical use

No authoritative provider audit evidence was available to establish:

- Role creation or alteration timestamp.
- Successful authentication or source IP.
- Application name or connection path.
- SET ROLE postgres execution.
- DDL, DML, role, grant, policy, schema or data changes.
- Automatic expiry or cleanup.
- Unauthorized access or data modification.

Absence of local logs is not evidence that use did not occur.

## Dependencies

Repository search found the role in incident/recovery documentation and CLI-related evidence, but no approved application runtime consumer. Potential dependencies remain:

- Supabase CLI temporary connection flow.
- Local developer tooling or linked database commands.
- Undisclosed CI/CD, backup, support or external integrations.

Production Cloud Run secret metadata and provider audit data were not available, so dependency absence is NOT VERIFIED.

## DROP ROLE assessment

No safe evidence establishes that an earlier DROP ROLE operation executed, succeeded, partially applied, or failed. The current investigation did not execute DROP ROLE or any other hosted SQL. A prior attempted operation must be reconciled from provider audit/request records before drawing a conclusion.

## Recommended containment

1. Stop passwordless linked database commands using CLI 2.117.0.
2. Preserve the exact command, CLI path/version, timestamp, project ref, stderr and provider request identifiers.
3. Obtain provider audit evidence for v1.createLoginRole and any DROP ROLE request.
4. Confirm current role attributes, memberships, sessions, grants, ownership and cleanup state through an approved read-only channel.
5. Inventory consumers without retrieving or exposing secrets.
6. After owner approval and dependency review, evaluate NOLOGIN and membership revocation as separate changes.
7. Rotate affected credentials only after consumer cutover planning.
8. Consider role removal only after identity, ownership, sessions, dependencies, recovery and rollback are verified.
9. Run post-change read-only verification and retain evidence.

No containment action was executed.

## Exact owner approvals required

- Security/incident owner approval to obtain provider audit evidence.
- Database owner approval for any NOLOGIN, REVOKE, DROP ROLE or other SQL.
- Security and consumer-owner approval for credential rotation.
- Recovery approval before any data- or role-changing remediation.
- Release owner approval before production deployment or customer traffic.

## Closure evidence required

Incident closure requires all of the following:

- Provider confirms request outcome and any request IDs.
- Current role existence, LOGIN state, password validity, memberships, grants, ownership and sessions.
- Historical authentication and audit evidence, including SET ROLE and DDL/DML where retained.
- DROP ROLE outcome, if any, with no unsupported inference.
- Cleanup/expiry confirmation.
- Consumer inventory and credential-impact decision.
- Owner sign-off on residual risk and production readiness.

## Final status

**BLOCKED.** Incident status remains **POSSIBLE WRITE — UNRESOLVED**. Hosted changes: **ZERO**. Production remains **NO-GO**.

