# BookOurSpace — Zero Additional Backup Cost Recovery Report

Date: 2026-12-17  
Decision: **RECOVERY NOT CLOSED — NO-GO**

## Existing no-additional-cost options

| Option | Status | Evidence / limitation |
|---|---|---|
| Existing Supabase Pro physical-backup inventory | **AVAILABLE** | Read-only `supabase backups list --project-ref obkfgxjzlscungkhbyvq`; eight completed physical WAL-G candidates. |
| Existing project Management API access | **AVAILABLE** | `supabase projects list` identifies `obkfgxjzlscungkhbyvq`, `ap-south-1`, PostgreSQL 17.11. |
| Existing local PostgreSQL 17.11 | **AVAILABLE** | Homebrew `initdb`, `pg_ctl`, `pg_restore`, `psql` 17.11 installed. |
| Existing disposable loopback restore harness | **PREPARED** | `logical_restore_rehearsal.sh` plus read-only validation harness; no paid infrastructure. |
| PITR | **EXCLUDED** | Not required and not enabled. |
| Additional backup, storage, cloud infrastructure or third-party service | **NOT USED** | No purchase, upgrade or charge-generating action performed. |

The installed CLI exposes a read-only physical-backup listing operation. It does
not provide a restore command in the available command surface; actual restore
execution therefore remains dependent on an approved disposable target and the
approved recovery path.

## Backup candidates

The existing read-only inventory reported 8/8 candidates as `COMPLETED` and
`physical=true`, spanning:

`2026-12-10T02:38:55.466Z` through `2026-12-17T02:38:54.683Z`.

The inventory exposes status and timestamps, but no per-backup cryptographic
checksum or independent archive-integrity proof. No candidate was selected or
approved automatically. The owner must complete the selection field in
`BOOKOURSPACE_OWNER_R3_BACKUP_SELECTION_PACKAGE.md` and the recovery point field
in the R-3 approval record.

## Restore status

No physical backup restore was executed. Therefore there is no new restore
integrity, schema, data, role, grant, RLS, extension or cleanup evidence to claim.
The existing loopback PostgreSQL 17.11 harness is ready and fails closed without
`BOS_RESTORE_DISPOSABLE=1` plus an owner approval reference. It must run only
after R-3 approval and backup selection.

## Hosted database and migrations

Project identity is verified through the read-only Management API. Hosted ledger
reconciliation remains blocked because the CLI migration command requires an
authorized database authentication path. No credential was exposed, rotated or
bypassed. The 15-file package and its SHA-256 manifest remain unchanged; the
Services migration remains excluded with SHA-256
`056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`.

## Remaining blockers and owners

1. Production owner/DBA selects one existing backup and approves R-3.
2. DBA, independent verifier, cleanup owner, disposable target and execution
   window are recorded.
3. Authorized read-only database authentication is provided through the secure
   channel for hosted ledger reconciliation.
4. Restore executes locally and independently verified evidence is archived.
5. Separate approval is obtained for the 15-file hosted migration package.

No additional cost is required by the prepared local path. A current technical
limitation is that backup inventory metadata alone cannot prove restoreability;
only an actual approved isolated restore can close that gate.

Baseline preserved: **104 local / 98 hosted / 5 local-only / 7 pending / 15
hosted-package files**. No production writes, hosted migrations, deployments,
credential changes, commits or pushes occurred.
