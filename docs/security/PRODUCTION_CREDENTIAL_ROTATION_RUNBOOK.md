# Production PostgreSQL Credential Rotation Runbook

Status: **PLANNING ONLY — NOT AUTHORIZED FOR EXECUTION**

Repository: `/Users/aa/Downloads/bookourspace-react`

## 2026-11-30 standing correction

This runbook still describes `obkfgxjzlscungkhbyvq` as one hosted project shared by Development and Production. That architecture is **stale**. `src/server/supabaseProductionGuard.ts` treats Mumbai `obkfgxjzlscungkhbyvq` as **development only**. Production requires a dedicated `BOS_PRODUCTION_SUPABASE_PROJECT_ID` that is not in `DEVELOPMENT_SUPABASE_PROJECT_REFS`. Do not execute this runbook against Mumbai as production. Rotation remains **OPEN** and needs a separate owner yes after a dedicated production project exists.

Historical target named below is the **development** project, region `ap-south-1`.

## Finalized local procedure (2026-11-30)

This runbook is **complete as a procedure**. It is **not executed**.

Binding rules:

1. Rotate **development** (`obkfgxjzlscungkhbyvq`) and **production** (unidentified) as separate incidents. Never reuse the development password on production.
2. Owner must choose Strategy A (overlapping replacement LOGIN role) or Strategy B (postgres password reset) **in writing** before Phase 2. No default is selected here.
3. Strategy A invalidates the old password only after every consumer verifies. Strategy B is an outage cutover.
4. `cli_login_postgres` cleanup is **not** part of password rotation; follow `docs/security/LOGIN_INCIDENT_REMEDIATION_PLAN.md`.
5. Record secret version IDs, never secret values.
6. Skip-backup remains forbidden.

Consumer order (each a separate yes): Cloud Run `bos-listings-database-url` → application runtime health → backup Keychain `bos-production-backup` → CI → local hosted DSNs → CLI re-auth.

Closure still requires the checkboxes in “Closure criteria”. Until then rotation stays **OPEN**.

This runbook is derived from
[PRODUCTION_CREDENTIAL_INCIDENT_REASSESSMENT.md](/Users/aa/Downloads/bookourspace-react/docs/security/PRODUCTION_CREDENTIAL_INCIDENT_REASSESSMENT.md).
It does not grant permission to rotate, create, revoke, read, or distribute
credentials.

## Strategy gate — required before Phase 2

Public Supabase documentation supports separate PostgreSQL login roles for
services and recommends service-specific users rather than sharing the project
`postgres` password. See [Supabase Postgres roles](https://supabase.com/docs/guides/database/postgres/roles)
and [Supabase password-authentication guidance](https://supabase.com/kb/troubleshooting/fatal-password-authentication-failed).

This is general provider capability, not proof that this project currently has
the required permissions, grants, pooler behavior, or application compatibility.
Those facts are **NOT VERIFIED** because no hosted catalog or credential was
accessed.

The owner must select one branch before execution:

### Strategy A — overlapping replacement role (preferred, conditional)

Use a separate login role only if an owner-approved read-only review confirms
role creation, required database/schema/object privileges, pooler connectivity,
RLS compatibility, and migration of every consumer. The old credential remains
valid until all required consumers pass verification.

### Strategy B — coordinated immediate password reset (fallback)

Use the provider password reset only if Strategy A is unsupported or not
approved. Supabase documents that changing the project password changes the
`postgres` password and that external hardcoded-credential consumers require
manual updates. This is an explicit cutover with outage risk; rollback must
not assume the old exposed password can be restored.

**No strategy is authorized by this document.**

## Safety rules

- Never place a credential in chat, Git, a report, shell history, a command
  argument, or an unencrypted file.
- Never use `.env.save`, a pre-fix snapshot, or an unknown Keychain value as a
  rollback credential.
- Do not treat a variable name, file timestamp, or Keychain service name as
  proof of current credential validity or target identity.
- Record secret version identifiers and verification timestamps, never secret
  values.
- Stop if the target project, role, consumer, or recovery path is ambiguous.

## Confirmed scope and unresolved identity

Historical evidence identifies a PostgreSQL-equivalent credential associated
with the `postgres` role and a Supabase CLI-related
`cli_login_postgres` role. Historical evidence recorded the role as
`canlogin=true` on 2026-11-24. Current validity is **NOT VERIFIED**.

Confirmed or referenced consumers include:

- Cloud Run `BOS_LISTINGS_DATABASE_URL` from Secret Manager secret
  `bos-listings-database-url`.
- Application/server local configuration using `BOS_LISTINGS_DATABASE_URL`.
- Historical hosted/dev variables `BOS_HOSTED_DATABASE_URL` and
  `BOS_MUMBAI_DATABASE_URL`.
- Development migration tooling using `BOS_DEV_DATABASE_URL`.
- Backup tooling using `BOS_BACKUP_DATABASE_URL` or
  `BOS_PRODUCTION_DATABASE_URL`.
- Supabase CLI linked-worktree metadata under `.local/pre-fix-backup`.
- Keychain service `bos-production-backup`.
- Legacy Keychain reference `bookourspace-react-db`.
- CI/CD and external workspaces/processes, which remain unresolved.

The following are **NOT VERIFIED** and must be resolved before execution:

- Whether the historical credential was reused by the shared Production
  environment.
- Current Cloud Run secret version and deployed revision.
- Current CI/CD secret versions.
- Current Keychain payloads and backup target.
- Current CLI role state and linked target.
- External workspaces, processes, and operator machines.

## Approval matrix

| Operation | Required approval before operation |
|---|---|
| Target and role confirmation | Owner confirms project ref, region, database role, pooler/direct target, and exposure scope |
| Backup/recovery preparation | Owner confirms encrypted backup destination, restore owner, recovery access, and RPO/RTO |
| Replacement credential creation | Owner authorizes provider-side credential creation and approved secret store |
| Cloud Run update/restart | Owner authorizes Secret Manager version update, rollout, maintenance window, and rollback authority |
| CI/CD update | Owner authorizes secret-store update and subsequent deployment/use of the new version |
| Backup/Keychain update | Owner authorizes update of `bos-production-backup` and treatment of `bookourspace-react-db` |
| Local snapshot handling | Owner approves retention, encryption, archival, and later retirement treatment |
| Old credential invalidation | Owner authorizes reset/revocation and separate `cli_login_postgres` role review |
| Negative verification | Owner approves a method that proves old-credential rejection without exposing it |
| Incident closure | Owner accepts evidence package and residual risk |

No approval is currently recorded by this document.

## Phase 0 — Freeze and evidence baseline

### Step 0.1 — Confirm target and affected identity

**Preconditions**

- Owner is available to confirm the shared project and role.
- No secret value is requested or displayed.

**Required approval**

- Written owner confirmation of the **exact project ref** being rotated
  (development Mumbai `obkfgxjzlscungkhbyvq` **or** a dedicated production
  ref — never both implied), region, affected role, and that production is
  not assumed to share the development password.

**Operation category**

- Read-only provider/configuration review by the owner or authorized operator.

**Expected evidence**

- Project reference, region, role, and environment mapping.
- Consumer inventory with target environment and secret-store location.

**Failure/rollback action**

- Stop. Do not create or rotate any credential.
- Escalate unresolved target or role identity to the owner.

### Step 0.2 — Freeze risky use

**Preconditions**

- Consumer inventory is available.

**Required approval**

- Owner approval to pause migrations, backup jobs, deployments, and local
  scripts that could use the exposed credential.

**Operation category**

- Operational change-control hold; no credential operation.

**Expected evidence**

- Maintenance ticket or incident record showing the hold and affected jobs.

**Failure/rollback action**

- If a consumer cannot be paused, record it as a rotation dependency and do
  not proceed to invalidation.

## Phase 1 — Backup and recovery prerequisites

### Step 1.1 — Establish independent recovery access

**Preconditions**

- Target identity and owner are confirmed.

**Required approval**

- Owner confirms an independent administrative/recovery path that does not use
  the exposed credential.

**Operation category**

- Access-readiness review; no credential payload read by this runbook.

**Expected evidence**

- Named recovery owner, approved provider access path, and emergency contact.

**Failure/rollback action**

- Stop. Do not rotate a credential without recovery access.

### Step 1.2 — Create and verify an encrypted backup

**Preconditions**

- Backup target is confirmed to be the shared project.
- A separately approved read-only backup credential exists.
- Encryption key ownership and restore destination are confirmed.

**Required approval**

- Owner approves backup creation, retention, and isolated restore verification.

**Operation category**

- Authorized encrypted database/Storage backup and isolated restore drill.

**Expected evidence**

- Backup timestamp, target reference, encrypted artifact identifier,
  integrity result, restore-test result, and RPO/RTO evidence.

**Failure/rollback action**

- Do not rotate or invalidate the old credential.
- Resolve backup or restore failure first.

### Step 1.3 — Record application rollback state

**Preconditions**

- Deployment artifact and current Cloud Run revision are owner-verified.

**Required approval**

- Owner approves the maintenance window and rollback revision.

**Operation category**

- Deployment metadata capture; no deployment change.

**Expected evidence**

- Current revision/image identifier, health baseline, dependent service list,
  and rollback revision.

**Failure/rollback action**

- Defer rotation until a known-good application rollback state exists.

## Phase 2 — Replacement credential

### Step 2.1 — Create the replacement

**Preconditions**

- Steps 0 and 1 are complete.
- Owner has approved a provider-managed replacement process.

**Required approval**

- Explicit owner approval for replacement creation and its scope.

**Operation category**

- Provider-side database password reset or approved credential creation.

**Expected evidence**

- Secret-store entry/version identifier, creation timestamp, target project,
  role, and rotation incident reference. Never record the value.

**Failure/rollback action**

- Do not distribute a partially recorded credential.
- If creation is ambiguous, stop and obtain provider confirmation.

### Step 2.2 — Securely distribute the replacement

**Preconditions**

- Replacement exists in the approved owner-controlled secret store.
- Consumer order is approved.

**Required approval**

- Owner approves each destination and access scope.

**Operation category**

- Secret-store versioning and controlled consumer update.

**Expected evidence**

- Destination names, secret version IDs, access-policy confirmation, and
  update timestamps. No secret value in logs.

**Failure/rollback action**

- Stop before invalidating the old credential if any required consumer lacks
  the replacement.

## Phase 3 — Ordered consumer migration

Update consumers in the following order. Each step requires a successful
read-only or health verification before the next step.

### Step 3.1 — Cloud Run Secret Manager

**Preconditions**

- Exact secret name and target project are confirmed.
- Replacement version exists.
- Current revision and rollback revision are recorded.

**Required approval**

- Owner authorizes Secret Manager version update and rollout.

**Operation category**

- Secret version update and controlled Cloud Run rollout.

**Expected evidence**

- New secret version reference, revision ID, rollout status, and health-check
  result. Do not read or print the payload.

**Failure/rollback action**

- Halt rollout and use the approved rollback revision/secret version only if
  owner-authorized. Do not use a stale snapshot.

### Step 3.2 — Application runtime

**Preconditions**

- Cloud Run secret update is complete.
- Runtime restart/rollout window is active.

**Required approval**

- Owner approves restart and application smoke checks.

**Operation category**

- Runtime restart/redeploy and non-destructive health verification.

**Expected evidence**

- Healthy revision, successful database-backed read paths, authentication
  health, listing read health, and error-rate monitoring.

**Failure/rollback action**

- Stop rollout; restore the previously approved runtime configuration from the
  secure secret store, not from `.env.save`.

### Step 3.3 — Backup tooling

**Preconditions**

- Backup target is confirmed.
- Encrypted backup and restore prerequisites passed.

**Required approval**

- Owner authorizes updating `bos-production-backup` or another approved
  operator secret store.

**Operation category**

- Keychain/secret-store replacement and backup guard-only verification.

**Expected evidence**

- Secret-store metadata/version timestamp, target reference, and successful
  read-only backup preflight without exposing the value.

**Failure/rollback action**

- Do not invalidate the old credential until backup recovery access is restored
  or an approved independent path exists.
- Do not read or reuse `bookourspace-react-db` as an emergency fallback.

### Step 3.4 — CI/CD

**Preconditions**

- CI/CD secret stores and workflows are identified.
- Deployment provenance is recorded.

**Required approval**

- Owner authorizes secret version update and controlled pipeline verification.

**Operation category**

- CI/CD secret reference update and non-destructive pipeline validation.

**Expected evidence**

- Secret version reference, successful validation/build/deploy stage, and no
  secret values in logs.

**Failure/rollback action**

- Pause affected pipelines and restore only the approved secure rollback
  version if required.

### Step 3.5 — Local development tooling

**Preconditions**

- Local development is confirmed not to require hosted customer data.
- Local Supabase/loopback tests are available.

**Required approval**

- Owner approves updating or retiring local hosted-development references.

**Operation category**

- Local secret-store/configuration cleanup and local-only verification.

**Expected evidence**

- Local tests use loopback targets; no hosted credential remains in active
  local runtime configuration; snapshots are handled under the approved
  retention plan.

**Failure/rollback action**

- Keep local hosted-development tooling disabled rather than restoring a
  plaintext snapshot.

### Step 3.6 — Supabase CLI and other confirmed consumers

**Preconditions**

- Linked worktree target and CLI role behavior are confirmed.
- Provider-managed CLI login behavior is understood.

**Required approval**

- Owner approves CLI reauthentication and role review.

**Operation category**

- CLI credential refresh and read-only migration-history/configuration check.

**Expected evidence**

- Correct project ref, expected role state, read-only command result, and no
  secret values in output.

**Failure/rollback action**

- Stop. Do not drop or disable `cli_login_postgres` blindly; obtain separate
  provider/CLI role approval.

## Phase 4 — Old credential invalidation

### Step 4.1 — Invalidate the old database credential

**Preconditions**

- Every required consumer has passed replacement verification.
- Backup/recovery access works with the replacement or independent credential.
- Maintenance monitoring is active.

**Required approval**

- Explicit owner approval for provider-side password reset/revocation.

**Operation category**

- Provider-side old-credential reset or revocation.

**Expected evidence**

- Provider operation timestamp, target reference, new secret version ID, and
  incident record. Never record the old or new value.

**Failure/rollback action**

- If a critical consumer fails, use only the approved secure rollback path.
- Do not reactivate a stale snapshot or disclose the old credential.

### Step 4.2 — Review `cli_login_postgres`

**Preconditions**

- Database password invalidation is complete.
- Supabase CLI ownership and provider behavior are confirmed.

**Required approval**

- Separate approval for disablement, retirement, or provider-managed retention.

**Operation category**

- Provider role review; any role mutation is a separate approved operation.

**Expected evidence**

- Role status and rationale recorded without credential values.

**Failure/rollback action**

- Do not drop or disable the role during an active CLI operation.

## Phase 5 — Post-rotation verification

### Step 5.1 — Verify replacement connectivity

**Preconditions**

- Replacement is stored in an approved secret store.
- Verification target and read-only method are approved.

**Required approval**

- Owner approves the operator and read-only verification method.

**Operation category**

- Read-only connection and identity check.

**Expected evidence**

- Confirmed project reference, role, TLS/connection mode, and successful
  read-only query result without logging a connection string.

**Failure/rollback action**

- Treat as failed rotation; stop closure and investigate target, encoding, or
  consumer configuration.

### Step 5.2 — Verify old-credential rejection

**Preconditions**

- Owner has approved a negative test that does not expose the old value.
- Replacement consumers are healthy.

**Required approval**

- Explicit owner approval for the negative verification method.

**Operation category**

- Provider-side role state review or controlled negative authentication test.

**Expected evidence**

- Old credential rejected or old role unusable, recorded without the secret.

**Failure/rollback action**

- Incident remains open. Do not claim containment or proceed to snapshot
  closure.

### Step 5.3 — Verify consumers and monitoring

**Preconditions**

- Replacement verification passed.

**Required approval**

- Owner approves the observation window.

**Operation category**

- Application, backup, CI/CD, and deployment health monitoring.

**Expected evidence**

- Healthy Cloud Run revision, database-backed application routes, backup
  preflight, CI/CD validation, error-rate baseline, and no authentication
  failures attributable to the rotation.

**Failure/rollback action**

- Pause closure; use the approved secure rollback procedure and preserve logs.

## Phase 6 — Snapshot containment and closure

### Step 6.1 — Contain snapshots

**Preconditions**

- Old credential invalidation is verified.
- Owner has approved retention and forensic handling.

**Required approval**

- Owner approves encryption, archival, and later retirement of the five local/
  pre-fix snapshot categories, `.local/pre-fix-backup`, eight owner backups,
  and `.env.save`.

**Operation category**

- Secure archival or approved retirement; not part of this planning document.

**Expected evidence**

- Artifact inventory, encrypted archive identifiers or approved disposition,
  access restrictions, timestamps, and retention owner.

**Failure/rollback action**

- Keep the incident open. Do not delete snapshots without approved evidence
  preservation and retention handling.

### Step 6.2 — Close the incident

**Preconditions**

- All previous phases pass.
- No unresolved external consumer remains.

**Required approval**

- Owner accepts the evidence package and residual risk.

**Operation category**

- Incident closure review.

**Expected evidence**

- Confirmed target and role, replacement version IDs, consumer migration
  results, old-credential rejection, role review, snapshot disposition,
  monitoring window, and rollback record.

**Failure/rollback action**

- Status remains **OPEN / REMEDIATION REQUIRED / BLOCKED**.

## Maintenance and monitoring plan

The owner must define before execution:

- Maintenance window and timezone.
- On-call operator and escalation contact.
- Cloud Run rollout observation period.
- Database connection/error-rate thresholds.
- Backup and CI/CD verification window.
- Rollback decision owner and maximum rollback window.
- Incident communications and evidence custodian.

These values are not present in the repository and are therefore
**NOT VERIFIED**.

## Closure criteria

The incident may be marked contained only when all are evidenced:

- [ ] Shared project and affected role confirmed.
- [ ] Exposure scope across Development/Production and all consumers decided.
- [ ] Independent recovery access confirmed.
- [ ] Encrypted backup and isolated restore verified.
- [ ] Replacement credential stored in an approved secret store.
- [ ] Cloud Run, application, backup, CI/CD, local, CLI, and other confirmed
      consumers migrated.
- [ ] Old credential rejected or invalidated.
- [ ] `cli_login_postgres` reviewed and disposition recorded.
- [ ] Snapshots securely contained under an approved retention decision.
- [ ] Monitoring window completed without credential-related failures.
- [ ] Owner accepts closure evidence and residual risk.

Until then: **do not execute remediation and do not claim the incident is
resolved.**

## Corrected execution branch and ordering

The earlier generic “provider-side password reset or approved credential
creation” wording must not be treated as interchangeable. A password reset
may invalidate the existing `postgres` password before consumers migrate.

### Strategy A corrected order

1. Confirm the shared project, affected role, consumer inventory, and owner
   approvals.
2. Establish independent recovery access.
3. Complete encrypted backup and isolated restore evidence, including the
   database, Storage objects/metadata, and Auth recovery scope.
4. Verify that a separate login role can be created with least-privilege
   database/schema/object access and the required pooler behavior.
5. Create the replacement role and store its credential only in approved secret
   stores. Do not record its value.
6. Verify replacement connectivity, target project, role, TLS mode, effective
   privileges, and application/RLS behavior without exposing the credential.
7. Migrate and verify Cloud Run Secret Manager/application runtime.
8. Migrate and verify backup tooling and operator storage.
9. Migrate and verify CI/CD.
10. Migrate and verify local development tooling and Supabase CLI consumers.
11. Resolve or explicitly owner-approve the risk of all external consumers.
12. Obtain migration-complete approval. Only now invalidate the old
    credential.
13. Verify old-credential rejection, role treatment, application health, and
    monitoring results.

If any consumer fails before step 12, keep the old credential unchanged and
stop. Do not use a stale snapshot as rollback.

### Strategy B corrected order

1. Confirm Strategy A is unsupported or not approved.
2. Obtain explicit owner approval for immediate reset and accepted outage risk.
3. Establish independent recovery access and complete encrypted backup/restore
   evidence.
4. Prepare every replacement secret destination, rollout, restart, health
   check, and emergency recovery action before the reset.
5. Freeze migrations, deployments, backups, and local hosted tooling.
6. Start the approved maintenance window and monitoring.
7. Perform the provider password reset. This is the explicit invalidation and
   outage cutover point.
8. Update/restart Cloud Run and application consumers, then backup tooling,
   CI/CD, local tooling, CLI, and all resolved external consumers.
9. Verify replacement connectivity and every consumer’s health.
10. Verify old-credential rejection and the current `cli_login_postgres`
    disposition.

If a consumer fails after step 7, use only the approved replacement/emergency
credential or provider recovery path. Do not assume the old password can be
restored and never reactivate `.env.save` or another exposed snapshot.

### Additional closure evidence required for either branch

- Provider strategy/semantics decision and owner approval.
- Consumer-by-consumer replacement verification.
- Cloud Run revision and Secret Manager version identifiers.
- CI/CD secret/deployment identifiers.
- Backup artifact and isolated restore identifiers.
- Old-credential rejection evidence without secret values.
- Snapshot containment and retention evidence.
- Defined monitoring duration, thresholds, and incident owner.
