# BookOurSpace — Owner Backup Selection and R-3 Authorization Package

Status: **PREPARED — OWNER COMPLETION REQUIRED**  
Target project: `obkfgxjzlscungkhbyvq`  
Disposable target: PostgreSQL 17.11, loopback-only or separately approved non-production target  
PITR: **NOT REQUIRED**

## Owner decision fields

| Field | Owner entry |
|---|---|
| R-3 approval reference | ______________________________ |
| Selected backup timestamp | ______________________________ |
| Provider backup identifier (`id`) | ______________________________ |
| Backup status / physical flag | ______________________________ |
| Artifact location / download reference | ______________________________ |
| Artifact checksum and verification method | ______________________________ |
| WAL dependency/completeness evidence | ______________________________ |
| DBA | ______________________________ |
| Independent verifier | ______________________________ |
| Cleanup owner | ______________________________ |
| Disposable target | ______________________________ |
| Execution window + timezone | ______________________________ |
| Data handling and retention | ______________________________ |
| Approval date/signature | ______________________________ |

## Backup candidates from read-only inventory

Refreshed `2026-12-17T07:32:19Z` with `bash supabase/recovery/list_physical_backups.sh`
(Management API list only; `supabase backups restore` was not invoked). Same eight
rows as 07:27:54Z; ages recomputed. No candidate was selected.

Project `obkfgxjzlscungkhbyvq`, region `ap-south-1`, WAL-G enabled, PITR
**disabled and excluded**. All eight rows are `COMPLETED` and `physical=true`.
Inventory status does **not** approve a recovery point. R-5 accepts a ≤24 h
RPO; only candidate 1 is inside that window at this capture.

| # | `inserted_at` | Age at capture | Within R-5 24 h | Owner comparison note |
|---:|---|---:|:---:|---|
| 1 | 2026-12-17T02:38:54.683Z | 4.9 h | yes | Newest current-project physical backup; still **unselected** |
| 2 | 2026-12-16T02:38:56.663Z | 28.9 h | no | Stale for a window starting at capture |
| 3 | 2026-12-15T02:38:55.095Z | 52.9 h | no | Stale |
| 4 | 2026-12-14T02:38:55.021Z | 76.9 h | no | Stale |
| 5 | 2026-12-13T02:38:55.223Z | 100.9 h | no | Stale |
| 6 | 2026-12-12T02:38:54.596Z | 124.9 h | no | Stale |
| 7 | 2026-12-11T02:38:59.330Z | 148.9 h | no | Stale |
| 8 | 2026-12-10T02:38:55.466Z | 172.9 h | no | Oldest listed; stale |

No candidate is restore-verified. Provider physical restore (R-2 path C) remains
unrehearsed. This table is comparison input only; the owner must copy one
timestamp into the selected-backup field above and into R-3 field 4.

## Required owner confirmations

- Restore never targets or writes to `obkfgxjzlscungkhbyvq`.
- No hosted migration, PITR change, deployment, credential change or provider
  mutation is part of the rehearsal.
- Validation covers PostgreSQL 17.11, schema, ledger, RLS, grants, functions,
  extensions, constraints, indexes, row-count spot checks and storage metadata.
- Temporary artifacts are handled off-repository under the stated retention plan.
- Restore success proves only restorability of the selected recovery point; it does
  not authorize hosted migration or production release.
- Provider evidence must identify whether a downloadable artifact exists. The
  inventory endpoint exposes backup metadata, not an artifact URL; do not infer
  location or integrity from `COMPLETED` alone.

Blank fields mean **not approved**. Complete this package with the R-3 approval
record.
