# Production Credential Rotation Strategy Decision

Status: **BLOCKED — OWNER DECISION AND TECHNICAL VERIFICATION REQUIRED**

Target: shared Supabase project `obkfgxjzlscungkhbyvq`, region
`ap-south-1`, used by Development and Production.

This is a planning document only. It does not authorize credential creation,
role changes, password reset, consumer updates, deployment, or invalidation.

## Recommended strategy

**Strategy A — overlapping replacement role, conditionally preferred.**

Public Supabase documentation supports separate PostgreSQL login roles for
services and recommends service-specific users instead of sharing the project
`postgres` password. Sources:

- [Supabase Postgres roles](https://supabase.com/docs/guides/database/postgres/roles)
- [Supabase password-authentication guidance](https://supabase.com/kb/troubleshooting/fatal-password-authentication-failed)
- [Supabase database password reset guidance](https://supabase.com/kb/troubleshooting/how-do-i-reset-my-supabase-database-password-oTs5sB)

This establishes general capability, not project-specific readiness. The
repository contains no current hosted catalog, grants, pooler, or role evidence
that proves the replacement can be used safely. Strategy A is therefore a
recommendation for the next approved investigation, not an execution decision.

If Strategy A cannot be verified or is not approved, use Strategy B only as an
explicit coordinated cutover with accepted outage risk.

## Affected credential evidence

Existing evidence identifies a historically exposed PostgreSQL-equivalent
credential associated with the `postgres` database role and a temporary
Supabase CLI-related `cli_login_postgres` role. Historical evidence recorded
`canlogin=true` on 2026-11-24.

The secret value was not read. Current validity, role state, and consumer use
are **NOT VERIFIED**.

## Strategy A — overlapping replacement

### Required verification before approval

- [ ] Separate login-role creation is permitted for this shared project.
- [ ] Replacement role can use the required direct or pooler connection path.
- [ ] Database, schema, table, sequence, function, and transaction privileges
      are known and can be granted least-privilege.
- [ ] No unnecessary ownership, superuser-equivalent, or broad bypass-RLS
      access is required.
- [ ] Application RLS/Auth identity assumptions remain correct.
- [ ] Cloud Run can use the replacement secret.
- [ ] Backup tooling can use the replacement credential.
- [ ] CI/CD, local tooling, CLI, and external consumers can migrate.
- [ ] Old credential can remain valid until all required consumers pass.
- [ ] `cli_login_postgres` treatment has separate approval.

### Required order

1. Confirm target, role, exposure scope, and all consumers.
2. Establish independent recovery access.
3. Complete encrypted backup and isolated restore evidence.
4. Verify role privileges, pooler behavior, and RLS compatibility.
5. Create the replacement role through an approved process.
6. Store its credential only in approved secret stores.
7. Verify replacement connectivity and effective privileges without exposing
   the value.
8. Migrate Cloud Run/application runtime.
9. Migrate backup tooling/operator storage.
10. Migrate CI/CD.
11. Migrate local development and Supabase CLI consumers.
12. Resolve or owner-approve all external consumers.
13. Obtain migration-complete approval.
14. Invalidate the old credential.
15. Verify old-credential rejection and monitor all consumers.

If any consumer fails before step 14, keep the old credential unchanged and
stop. Do not use a stale snapshot for rollback.

## Strategy B — immediate provider password reset

Supabase documentation states that changing the project password changes the
`postgres` role password and that external services using hardcoded credentials
require manual updates. The exact current pooler and CLI-derived-role effect
for this project is **NOT VERIFIED**.

### Required owner approvals

- [ ] Strategy A was rejected or cannot be verified.
- [ ] Immediate reset and outage risk are accepted.
- [ ] Maintenance window, on-call owner, monitoring, and rollback authority
      are assigned.

### Required order

1. Confirm independent recovery access.
2. Complete encrypted backup and isolated restore evidence.
3. Prepare every replacement secret destination and restart/rollout action.
4. Freeze migrations, deployments, backups, and local hosted tooling.
5. Start monitoring and the approved maintenance window.
6. Perform the provider password reset. This is the explicit invalidation and
   outage cutover point.
7. Update/restart Cloud Run/application consumers.
8. Update backup tooling, CI/CD, local tooling, CLI, and resolved external
   consumers.
9. Verify replacement connectivity and every consumer’s health.
10. Verify old-credential rejection and review `cli_login_postgres`.

If a consumer fails after the reset, use only an approved replacement/emergency
credential or provider recovery path. Do not assume the old password can be
restored, and never reactivate `.env.save` or another exposed snapshot.

## Required owner approvals

- [ ] Confirm the affected role and whether the credential was reused by the
      shared Production runtime.
- [ ] Approve the Strategy A feasibility investigation.
- [ ] If needed, approve Strategy B and its outage risk.
- [ ] Approve encrypted backup and isolated restore verification.
- [ ] Approve replacement role/credential creation.
- [ ] Approve Cloud Run, CI/CD, backup, Keychain, local, and CLI updates.
- [ ] Approve old-credential invalidation.
- [ ] Approve `cli_login_postgres` treatment.
- [ ] Approve secret-free old-credential rejection verification.
- [ ] Approve snapshot retention, encryption, archival, and disposal.
- [ ] Approve final closure evidence and residual risk.

## Remaining unverified evidence

- Current role catalog and effective privileges.
- Custom-role pooler behavior.
- Current Cloud Run secret/revision state.
- Current CI/CD secret state.
- Current Keychain target and payload.
- Current CLI role state and linked target.
- External consumers and operator machines.
- Hosted backup, restore, migration, RLS, Auth, Storage, and Realtime state.

## Decision status

**Recommended branch:** Strategy A, conditional on verification.

**Fallback branch:** Strategy B, only with explicit coordinated-cutover
approval.

**Runbook ready for owner approval:** **NO — BLOCKED pending the strategy
capability review and owner decisions above.**

No credentials, hosted resources, infrastructure, or existing reports were
accessed or modified in preparing this decision.
