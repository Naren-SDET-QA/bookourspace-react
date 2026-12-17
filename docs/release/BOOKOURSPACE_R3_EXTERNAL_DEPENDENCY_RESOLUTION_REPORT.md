# BookOurSpace — R-3 External Dependency Resolution Report

Date: 2026-12-17  
Decision: **NO-GO — provider artifact and owner authorization remain open**

## Dependency status

| Dependency | Status | Evidence / resolution |
|---|---|---|
| Eight physical backup candidates | **VERIFIED METADATA ONLY** | Existing read-only inventory reports 8/8 `COMPLETED`, `physical=true`, project `obkfgxjzlscungkhbyvq`, timestamps 2026-12-10 through 2026-12-17. |
| Physical artifact location | **BLOCKED** | No artifact path or download URL is returned by the available list operation. No endpoint was invented or called. |
| Artifact checksum/integrity | **BLOCKED** | No provider checksum, manifest or archive was available locally. `COMPLETED` is not integrity proof. |
| WAL completeness/dependencies | **BLOCKED** | No WAL segment manifest or dependency list is exposed by current inventory evidence. PITR remains excluded. |
| Supabase Pro restore mechanism | **AVAILABLE, CHARGE GATE REQUIRED** | Official docs describe restoring a physical backup to a new project, but a new project incurs compute/disk costs; this workflow did not initiate it. |
| Artifact download mechanism | **NOT AVAILABLE FOR THIS SCOPE** | Official Management API download-project-backup requires `database:write` / `backups_write`; it was not used. |
| Local PostgreSQL 17.11 restore | **PREPARED** | Existing loopback harness and validation harness remain fail-closed and ready after approval. |
| R-3 approval | **OWNER ACTION REQUIRED** | Backup selection, artifact evidence, DBA, verifier, cleanup owner, target, window and approval reference remain blank. |
| Hosted ledger | **BLOCKED** | Requires authorized read-only database authentication; no credential bypass or exposure occurred. |
| Hosted migration | **BLOCKED** | Separate 15-file approval absent; Services remains excluded. |

## Supported mechanism findings

The documented Management API list operation requires a read scope and returns
backup metadata including `id`, `is_physical_backup`, `status`, `inserted_at` and
physical-backup date bounds; it does not return an artifact URL or checksum.
[Supabase Management API: List all backups](https://supabase.com/docs/reference/api/v1-list-all-backups)

Supabase documents physical-backup restore to a new project for paid plans, but
the new project has compute/disk cost implications. No new project was created.
[Supabase Database Backups](https://supabase.com/docs/guides/platform/backups)

The documented project-backup download endpoint requires `database:write` and
`backups_write`; it is outside the approved read-only path and was not invoked.
[Supabase Management API: Download project backup](https://supabase.com/docs/reference/api/v2-download-project-backup)

The PITR restore endpoint also requires write scope and is explicitly excluded by
BookOurSpace policy. No PITR operation was attempted.

## Exact Supabase support request

If the owner wants physical artifact evidence without enabling PITR or purchasing
anything, submit this request through the approved Supabase support channel:

> Project ref: `obkfgxjzlscungkhbyvq` (ap-south-1, PostgreSQL 17.11). Please
> confirm, using existing Pro entitlements only, whether the completed physical
> backup at `[OWNER-SELECTED inserted_at]` can be made available for an isolated
> PostgreSQL 17.11 restore. Provide the provider backup identifier, artifact
> retrieval method/location, integrity checksum or equivalent provider integrity
> evidence, physical-backup completeness metadata, required WAL dependencies or a
> statement that no WAL replay is required, database version compatibility, and
> the supported restore/clone procedure. Do not enable PITR, create a paid
> project, change production, or expose credentials. If the artifact cannot be
> downloaded or restored outside Supabase, state that explicitly.

## Exact owner actions

1. Select one timestamp and identifier from the inventory; do not rely on newest
   status alone.
2. Obtain provider artifact/integrity/WAL evidence or a support response stating
   it is unavailable under the current entitlement.
3. Complete the expanded R-3 package fields and approval reference.
4. DBA executes the existing restore harness only after `APPROVED` is recorded.
5. Independent verifier signs validation; cleanup owner records deletion.
6. Authorize the hosted read-only ledger path and separately approve migrations.

Baseline remains **104 / 98 / 5 / 7 / 15**. Services checksum and exclusion are
unchanged. No restore, production write, hosted migration, deployment, credential
change, commit or push occurred. Production remains **NO-GO**.
