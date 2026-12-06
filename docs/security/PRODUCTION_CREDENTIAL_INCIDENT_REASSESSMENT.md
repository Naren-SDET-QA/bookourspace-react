# Production Credential Incident Reassessment

Repository: `/Users/aa/Downloads/bookourspace-react`

Shared hosted Supabase project: `obkfgxjzlscungkhbyvq` in `ap-south-1`
(Mumbai), used for both Development and Production.

## 1. Executive verdict

**OPEN — REMEDIATION REQUIRED — current closure is BLOCKED.**

The historical exposure remains an incident because current rotation,
invalidation, consumer migration, and snapshot containment are not verifiable
under the permitted read-only evidence. The shared project must not be
classified as Development-only.

No conclusion about current credential validity was made because no hosted
connection, authentication attempt, Keychain payload read, or Secret Manager
payload read was permitted.

## 2. Exposure inventory and metadata

Values were not read, copied, printed, decoded, hashed, tested, or otherwise
accessed.

### Repository-local and pre-fix artifacts

| Artifact | Permissions | Size | Timestamp | Variable names observed | Status |
|---|---|---:|---|---|---|
| `.env.save` | `0600` | 472 bytes | 2026-11-04 20:25:54 +0530 | `MUMBAI_DB_PASSWORD` plus Supabase public configuration | **FAIL — credential-bearing snapshot remains** |
| `.env.local.stockholm` | `0600` | 384 bytes | 2026-11-04 17:28:45 +0530 | Supabase project/public configuration | **NOT VERIFIED contained** |
| `.env.local.mumbai` | `0600` | 638 bytes | 2026-11-04 17:42:43 +0530 | Supabase project/public configuration | **NOT VERIFIED contained** |
| `.env.local.mumbai.pre-mumbai-key-20261104T174243` | `0600` | 592 bytes | 2026-11-04 17:42:43 +0530 | Supabase project/public configuration | **NOT VERIFIED contained** |
| `.env.local.pre-mumbai-key-20261104T174243` | `0600` | 592 bytes | 2026-11-04 17:42:43 +0530 | Supabase project/public configuration | **NOT VERIFIED contained** |
| `.local/pre-fix-backup/.env` | `0600` | 1752 bytes | 2026-11-05 16:35:58 +0530 | Supabase and database metadata | **NOT VERIFIED contained** |
| `.local/pre-fix-backup/.env.local` | `0600` | 3088 bytes | 2026-11-07 23:11:00 +0530 | `BOS_HOSTED_DATABASE_URL`, `BOS_MUMBAI_DATABASE_URL`, `BOS_LISTINGS_DATABASE_URL`, and server/provider variables | **FAIL — historical hosted credential snapshot remains** |
| `.local/pre-fix-backup/.env.save` | `0600` | 472 bytes | 2026-11-04 20:25:54 +0530 | `MUMBAI_DB_PASSWORD` | **FAIL — stale credential-bearing snapshot remains** |

### Owner backup snapshots

Eight `.env*.bak` files remain under:

`/Users/aa/BookOurSpace_Backups/env/`

Observed permissions were `0600`; sizes ranged from 871 to 1557 bytes, with
timestamps from 2026-11-04 to 2026-11-05.

`0600` permissions restrict ordinary file access but do not prove encryption,
secure archival, secure deletion, or incident containment.

Status: **FAIL for closure — retention and secure-containment disposition is
not verified.**

## 3. Credential consumer inventory

| Consumer | Evidence | Current status |
|---|---|---|
| Cloud Run runtime | `deploy/cloudrun/service.yaml` injects `BOS_LISTINGS_DATABASE_URL` from Secret Manager secret `bos-listings-database-url` | **NOT VERIFIED** — secret payload, version, and deployed revision were not accessed |
| CI/CD | `.github/workflows/ci.yml` runs builds/tests and secret scanning; deployment secrets are referenced through deployment configuration | **NOT VERIFIED** — no CI secret payload or historical version was read |
| Local application/server | `BOS_LISTINGS_DATABASE_URL` in application and local scripts | **CONFIRMED reference**; target and active credential status vary by environment |
| Historical hosted/dev tooling | `BOS_HOSTED_DATABASE_URL`, `BOS_MUMBAI_DATABASE_URL` | **CONFIRMED references** in pre-fix configuration; current use not verified |
| Development migration tooling | `BOS_DEV_DATABASE_URL` | **CONFIRMED reference**; no credential test performed |
| Backup tooling | `BOS_BACKUP_DATABASE_URL`, `BOS_PRODUCTION_DATABASE_URL` and backup scripts | **CONFIRMED references**; current target and secret version not verified |
| Supabase CLI linked worktree | `.local/pre-fix-backup/supabase` and CLI project metadata | **NOT VERIFIED** — no hosted CLI authentication or linked-target validation performed |
| Keychain `bos-production-backup` | Referenced by backup scripts and documentation | **NOT VERIFIED** — presence/reference evidence only; payload not read |
| Keychain `bookourspace-react-db` | Historical legacy credential reference | **NOT VERIFIED current use**; payload not read |
| External workspaces/processes | Historical incident documentation identifies possible processes outside this repository | **NOT VERIFIED** |

Relevant configuration includes:

- [deploy/cloudrun/service.yaml](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:80)
- [deploy/CHECKLIST.md](/Users/aa/Downloads/bookourspace-react/deploy/CHECKLIST.md:37)
- [supabase/connection-settings.example](/Users/aa/Downloads/bookourspace-react/supabase/connection-settings.example:47)
- [REACT_RECOVERY_GATE_R2_CREDENTIAL_CONTAINMENT.md](/Users/aa/Downloads/bookourspace-react/REACT_RECOVERY_GATE_R2_CREDENTIAL_CONTAINMENT.md:120)

## 4. Rotation and invalidation evidence

| Check | Result | Evidence assessment |
|---|---|---|
| Credential rotation after historical exposure | **NOT VERIFIED** | No authorized current provider or secret-store evidence was available |
| Old credential invalidation | **NOT VERIFIED** | No database connection or authentication attempt was made |
| Replacement credential created | **NOT VERIFIED** | No secret payload or version metadata was accessed |
| Local consumer migration | **FAIL** | Credential-bearing pre-fix files remain; no verified replacement mapping exists |
| Cloud Run secret update | **NOT VERIFIED** | No Cloud Run or Secret Manager access permitted |
| Cloud Run revision update | **NOT VERIFIED** | No deployment or revision inspection permitted |
| CI/CD secret update | **NOT VERIFIED** | No CI secret-store or deployment-history inspection available |
| Backup tooling update | **NOT VERIFIED** | Keychain payload and backup target were not read |
| `cli_login_postgres` invalidation | **NOT VERIFIED currently** | Historical evidence recorded `canlogin=true`; no current role query was permitted |

Historical reports recorded that the postgres-equivalent credential and
`cli_login_postgres` role were usable on 2026-11-24. That is historical
evidence, not proof of current validity or invalidity. Other repository reports
contain conflicting historical descriptions of the canonical backup Keychain
item, so no rotation conclusion can safely be inferred from those reports.

## 5. Snapshot and repository-history assessment

### Snapshot containment

- Credential-bearing local/pre-fix snapshots remain present: **FAIL**.
- Eight owner backup snapshots remain present: **FAIL for closure**.
- Encryption of those snapshots: **NOT VERIFIED**.
- Secure archival or retention decision: **NOT VERIFIED**.
- Snapshot deletion or alteration: **NOT PERFORMED**.

### Git tracking and history

The inspected credential-bearing environment paths are not tracked in the
current Git index; they are ignored or untracked. This is a positive current
working-tree property but does not prove that values never existed in history.

Repository history metadata shows security and deployment commits, but no
credential values were inspected. A value-level historical scan was not
performed because the requested restrictions prohibit exposing or accessing
secret material.

Status: **NOT VERIFIED** that repository history contains no credential
values.

## 6. Unresolved risks and evidence gaps

- Production and Development share one hosted project, so any reused database
  credential has shared-environment impact.
- Current password validity is unknown.
- Current `cli_login_postgres` status is unknown.
- Cloud Run may still reference an old Secret Manager version.
- CI/CD may still retain an old secret version.
- Backup Keychain target and payload are unknown.
- External repositories, processes, and operator machines remain unresolved.
- Snapshot encryption and retention status are unresolved.
- Hosted migration, RLS, Auth, Storage, Realtime, backup, and restore state
  were not verified by this investigation.

## 7. Owner approval checklist

Before remediation, the owner must approve or confirm:

- [ ] Exact affected credential and database role.
- [ ] Whether the credential was reused across the shared hosted project,
      staging, CI/CD, Cloud Run, backups, or other projects.
- [ ] Complete consumer inventory and dependency order.
- [ ] Replacement credential creation in an approved secret store.
- [ ] Rotation and old-credential invalidation.
- [ ] Treatment of `cli_login_postgres`.
- [ ] Cloud Run restart/deployment window.
- [ ] CI/CD secret update window.
- [ ] Backup Keychain update or retirement.
- [ ] Snapshot retention, encryption, archival, and disposal treatment.
- [ ] Safe read-only replacement verification method.
- [ ] Safe old-credential rejection verification method.
- [ ] Rollback authority and independent recovery access.

## 8. Recommended remediation sequence

1. Confirm the shared project, role, credential scope, and all consumers.
2. Establish an independent owner/admin recovery path.
3. Generate and store a unique replacement credential securely.
4. Update approved Cloud Run, CI/CD, backup, CLI, and required local
   consumers in a controlled order.
5. Verify replacement connectivity read-only against the confirmed project and
   role without recording secret values.
6. Deploy/restart dependent services and perform health checks.
7. Reset or revoke the old credential and separately review
   `cli_login_postgres`.
8. Verify old-credential rejection through an owner-approved method.
9. Encrypt or securely archive retained snapshots; retire plaintext copies
   only after retention and forensic approval.
10. Record secret version identifiers, consumer success, old-credential
    rejection, role state, snapshot disposition, and rollback evidence.

## 9. Access and modification statement

This reassessment was strictly read-only. No credentials, secret payloads,
Keychain values, Secret Manager values, hosted database connections, hosted
Supabase resources, migrations, deployments, files, snapshots, or Git state
were modified. No credentials or connection strings were printed.

## Final status

**OPEN / REMEDIATION REQUIRED / BLOCKED.**

The incident cannot be marked contained or resolved without verifiable
rotation, old-credential invalidation, consumer migration, and snapshot
containment evidence.
