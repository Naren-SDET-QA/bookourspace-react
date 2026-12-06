# Production Credential Remediation Readiness Review

Repository: `/Users/aa/Downloads/bookourspace-react`

Documents reviewed:

1. `docs/security/PRODUCTION_CREDENTIAL_INCIDENT_REASSESSMENT.md`
2. `docs/security/PRODUCTION_CREDENTIAL_ROTATION_RUNBOOK.md`
3. `docs/security/LOCAL_SUPABASE_SECURITY_VERIFICATION_REPORT.md`

Review mode: read-only. No credentials, hosted systems, infrastructure, or
existing reports were accessed or modified.

## Overall verdict

**BLOCKED — REMEDIATION PLAN NEEDS CHANGES**

The incident reassessment and runbook agree that the incident is open and that
execution is not authorized. The local security report correctly limits its
43/43 result to isolated local stacks. However, the runbook has one critical
ordering ambiguity: it permits a provider-side “database password reset” as
the replacement-creation operation before all consumers have migrated. If the
provider reset invalidates the old password immediately, the subsequent
consumer migration cannot be completed using the old path and may cause an
outage.

The runbook must be amended to distinguish a true overlapping replacement
credential from an immediate password reset. If overlap is impossible, the
reset must be an explicit maintenance-window cutover with all consumer
updates prepared and independently recoverable before the reset.

This verdict is not authorization to execute remediation.

## 1. Agreement between incident findings and runbook

**PASS, with a critical correction required.**

The documents consistently state that:

- The shared project is `obkfgxjzlscungkhbyvq` in `ap-south-1`.
- Development and Production share one hosted project.
- The historical PostgreSQL-equivalent credential and
  `cli_login_postgres` role were previously exposed/usable.
- Current rotation and old-credential invalidation are not verified.
- Credential-bearing snapshots remain.
- No hosted verification was performed.
- Execution is not authorized.

The local security report does not contradict the incident documents. It
explicitly limits its evidence to local Auth, Storage, Realtime, and safety
tests and states that Production readiness was not established.

## 2. Consumer coverage

### Confirmed or directly referenced consumers

- Cloud Run runtime: `BOS_LISTINGS_DATABASE_URL` from Secret Manager secret
  `bos-listings-database-url`.
- Local application/server: `BOS_LISTINGS_DATABASE_URL`.
- Historical hosted/dev configuration: `BOS_HOSTED_DATABASE_URL` and
  `BOS_MUMBAI_DATABASE_URL`.
- Development migration tooling: `BOS_DEV_DATABASE_URL`.
- Backup tooling: `BOS_BACKUP_DATABASE_URL` and
  `BOS_PRODUCTION_DATABASE_URL`.
- Supabase CLI linked worktree under `.local/pre-fix-backup`.
- Keychain service `bos-production-backup`.
- Legacy Keychain reference `bookourspace-react-db`.

### Unresolved consumers

- CI/CD secret stores and historical secret versions.
- Cloud Run deployed revisions and their actual secret version.
- External workspaces and running processes.
- Other operator machines.
- Any provider-managed or CLI-minted login role beyond the historical
  `cli_login_postgres` reference.

Consumer accounting is **NOT VERIFIED COMPLETE**. The runbook correctly names
these unresolved categories, but execution must remain blocked until each is
resolved or explicitly accepted by the owner.

## 3. Critical blockers

### P0 — Replacement/reset ordering ambiguity

The runbook’s Step 2.1 permits “provider-side database password reset or
approved credential creation,” while Phase 3 assumes consumers can then be
migrated in sequence. These are not equivalent:

- A replacement credential with overlap allows consumers to migrate before
  old-credential invalidation.
- A password reset may invalidate the old credential immediately and break
  consumers that have not yet been updated.

Required runbook correction:

1. Identify whether the provider supports a second credential or overlap.
2. If yes, create the replacement, verify it, migrate consumers, then revoke
   the old credential.
3. If no, prepare every consumer and rollback path first, schedule a controlled
   cutover, reset the password, update/restart all consumers immediately, and
   verify health before closure.

### P0 — Shared-project impact unresolved

The runbook requires confirmation of Production reuse, but does not define the
minimum evidence needed to prove that the historical credential was not reused
by Cloud Run, CI/CD, backups, or external operators. Owner assumption is not
sufficient.

### P0 — Backup evidence not yet sufficient for a shared live project

The runbook requires an encrypted backup and isolated restore, which is the
correct direction. It should additionally require explicit evidence for:

- Database backup completeness and freshness.
- Storage object and metadata recovery coverage.
- Auth/user recovery implications.
- PITR or equivalent recovery capability, if relied upon.
- Restore isolation from the live shared project.
- Approved RPO/RTO values and a named recovery owner.

### P1 — Cloud Run and CI/CD state unavailable

Secret Manager versions, Cloud Run revisions, CI/CD secret versions, and
deployment history remain **NOT VERIFIED**. Rotation cannot be considered
complete while these consumers are unresolved.

### P1 — Snapshot containment remains open

The reassessment records local/pre-fix artifacts and eight owner backups with
`0600` permissions. The runbook correctly says permissions do not prove
encryption, but closure requires a documented retention and secure-containment
decision.

## 4. Missing evidence

The following evidence is required before owner approval can become execution
approval:

- Exact affected database role and provider credential semantics.
- Whether password reset invalidates pooler and CLI-derived logins immediately.
- Current Cloud Run secret version and deployed revision mapping.
- Current CI/CD secret references and deployment provenance.
- Current backup target, encrypted backup freshness, and restore evidence.
- Current Keychain target metadata without reading payloads.
- Current Supabase CLI linked target and role behavior.
- External consumers and operator-machine inventory.
- Approved maintenance window, monitoring thresholds, and rollback owner.
- Proof that no consumer still requires the old credential before invalidation.

## 5. Replacement and invalidation ordering

### Current runbook ordering

The broad ordering is sensible:

1. Confirm target and role.
2. Establish recovery access.
3. Prepare backup and rollback evidence.
4. Create/store replacement.
5. Migrate consumers.
6. Invalidate old credential.
7. Verify replacement and old-credential rejection.
8. Contain snapshots.
9. Close incident.

### Required amendment

The runbook must make the credential-provider behavior a gating branch before
Step 2.1. It must not describe a password reset as if it were necessarily a
non-disruptive replacement-creation step.

The safest sequence is:

1. Confirm whether overlap is supported.
2. Prepare all consumer updates and rollback artifacts.
3. Create replacement only if it can coexist safely.
4. Verify replacement independently.
5. Migrate Cloud Run/runtime, backup tooling, CI/CD, local tooling, CLI, and
   all other consumers.
6. Confirm all consumers use the replacement.
7. Invalidate the old credential.
8. Verify old-credential rejection and monitor.

If overlap is not supported, insert an explicit controlled cutover branch and
do not promise zero interruption.

## 6. Backup and restore review

**PARTIAL PASS — prerequisites need more specificity.**

Strengths:

- Requires independent recovery access.
- Requires encrypted backup.
- Requires isolated restore verification.
- Requires RPO/RTO and named owner evidence.
- Prohibits using stale snapshots as rollback credentials.

Required additions:

- State whether Storage objects, Storage metadata, Auth state, and database
  state are all covered.
- Identify the approved backup artifact class without exposing credentials.
- Require backup freshness immediately before cutover.
- Require restore testing away from the shared live project.
- Require explicit confirmation that recovery credentials are independent of
  the exposed credential.

## 7. Rollback safety

**PARTIAL PASS.**

The runbook correctly prohibits restoring `.env.save` or stale snapshots and
requires secure rollback storage. It also requires consumer health checks.

Remaining ambiguity:

- The rollback branch is not explicit for a password reset that invalidates
  the old credential before all consumers migrate.
- “Restore the approved secure rollback version” must identify whether this is
  a secret version, application revision, or both.
- Rollback must not imply that the old exposed credential can be safely
  reactivated.

Required rule:

> If the old credential has been invalidated, rollback may use only an
> owner-approved secure replacement/emergency credential. The exposed old
> credential and plaintext snapshots are never rollback options.

## 8. Owner approvals

**PASS — approvals are operation-specific, with one required clarification.**

The runbook explicitly requests approval for:

- Target and role confirmation.
- Backup/recovery preparation.
- Replacement creation.
- Cloud Run and Secret Manager changes.
- CI/CD changes.
- Backup Keychain treatment.
- Local snapshot handling.
- Old-credential invalidation.
- `cli_login_postgres` review.
- Negative verification.
- Incident closure.

Add a separate approval for the provider behavior branch:

- Overlapping replacement credential, or
- Immediate reset/cutover with accepted outage risk.

## 9. Hosted-target safety

The documents do not provide executable shell commands that would directly
target the shared project, which reduces accidental execution risk. They also
require target confirmation before operations and prohibit secret values in
logs.

However, any future implementation must add explicit target guards before
database or provider operations:

- Confirm exact project ref `obkfgxjzlscungkhbyvq`.
- Confirm region `ap-south-1`.
- Confirm the operation is intended for the shared Development/Production
  project.
- Reject stale, historical, or placeholder project references.
- Never accept an unreviewed connection URL from `.env.save` or a pre-fix
  snapshot.

Status: **NOT VERIFIED safe for execution**, because no commands were executed
and no hosted target was authenticated.

## 10. Local versus hosted separation

**PASS.**

The local security report clearly states:

- 43/43 functional assertions passed locally.
- The safety contract passed 6/6.
- Auth, Storage, and Realtime ran on isolated local Docker stacks.
- Hosted Production RLS, Auth, Storage, Realtime, migration parity, backup,
  restore, and deployment readiness were not established.
- `obkfgxjzlscungkhbyvq` was not contacted.

No local test result should be promoted to hosted Production evidence.

## 11. Closure criteria review

**PARTIAL PASS — objectively framed but not yet attainable.**

The runbook requires evidence for:

- Confirmed project and role.
- Exposure scope.
- Independent recovery access.
- Encrypted backup and isolated restore.
- Replacement secret storage.
- Consumer migration.
- Old-credential rejection.
- `cli_login_postgres` review.
- Snapshot containment.
- Monitoring window.
- Owner acceptance.

These are appropriate. To make closure fully objective, add:

- A defined monitoring duration.
- Explicit Cloud Run revision and Secret Manager version identifiers.
- CI/CD secret version and deployment identifiers.
- Backup artifact and restore-test identifiers.
- A complete consumer inventory sign-off, including external consumers.
- An explicit provider result for old-credential rejection.

## 12. Steps that must remain prohibited

Until the blockers and owner approvals are resolved, the following remain
prohibited:

- Hosted database connections or authentication attempts.
- Reading Secret Manager or Keychain payloads.
- Password reset, credential creation, rotation, or revocation.
- Disabling or dropping `cli_login_postgres`.
- Cloud Run rollout or restart.
- CI/CD secret updates or deployments.
- Backup creation or restore against the shared project without approved
  recovery evidence.
- Deletion, movement, encryption, or alteration of snapshots without an
  approved retention/forensic procedure.
- Any test that mutates shared hosted customer data.

## Final assessment

The three documents are substantially consistent and provide a sound
planning foundation. The local evidence is strong for isolated local
behavior, but it does not reduce the hosted credential incident or establish
Production readiness.

**Final verdict: BLOCKED — REMEDIATION PLAN NEEDS CHANGES.**

The primary required change is to make immediate password-reset semantics and
overlapping replacement semantics an explicit decision branch before any
consumer migration or invalidation step. No part of this review authorizes
execution.
