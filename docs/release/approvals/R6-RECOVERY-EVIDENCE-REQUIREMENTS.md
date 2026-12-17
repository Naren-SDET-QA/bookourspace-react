# R-6 Recovery Evidence Requirements — Validated (2026-12-14)

**Status:** requirements documented; current pre-window evidence recorded; **no backup created and no recovery verification claimed for an execution window**.

## Current authoritative read-only snapshot

Read-only Management API `GET /v1/projects/obkfgxjzlscungkhbyvq/database/backups` (2026-12-14; no write):

| Fact | Value |
|---|---|
| WAL-G enabled / PITR enabled | `true` / **`false`** |
| Region | `ap-south-1` |
| Backups listed | **8**, all physical |
| Latest three (`COMPLETED`) | `2026-12-12T02:38:54.596Z`, `2026-12-13T02:38:55.223Z`, **`2026-12-14T02:38:55.021Z`** |
| `completed_at` field | `null` for the listed rows; use `status=COMPLETED` + `inserted_at` as the recovery point reference |
| R-5 decision | APPROVED 2026-12-06: accept daily WAL-G RPO **24h**; PITR **not approved**; review 2027-03-06 |
| R-3 evidence | Logical restore rehearsal addendum 2026-12-13 (92/92 tables, RLS, policies, row counts); owner signature fields blank; **provider physical restore not rehearsed/timed** |
| R-2 decision | APPROVED: provider physical-only recovery strategy C |

At this read-only check the latest backup was within the 24h RPO window, but that does **not** satisfy a future execution window. A fresh recovery point must be captured and recorded for the actual approved window.

## Required before each apply window

1. Owner/DBA captures the latest backup after the window is fixed and confirms `status=COMPLETED`, `is_physical_backup=true`, `inserted_at` timestamp, and region. Recommended evidence path/id recorded in the approval record.
2. Confirm age is within the R-5 accepted 24h RPO at the start of the first migration; if not, obtain a fresh provider backup or an explicit owner exception, and record it before apply. Do not claim PITR protection (disabled) or timed physical restore.
3. Record in `docs/release/approvals/R-6-migration-approvals.json`:
   ```json
   "recovery_verification": {
     "status": "VERIFIED",
     "recovery_point": "<WAL-G inserted_at timestamp, status=COMPLETED>",
     "evidence": "<owner evidence path/id>"
   }
   ```
   and set `certifying_preflight.status: "PASS"` with `captured_at` + evidence for the same window.
4. Owner acknowledges: PITR is off; daily RPO up to 24h; the provider physical restore path has not been rehearsed/timed end-to-end; logical restore rehearsal evidence exists but is not a physical restore; rollback by reverse SQL is the primary change rollback.
5. If stronger recovery is required, schedule an approved R-3 provider physical-restore rehearsal before migration; do not treat the existing R-3 addendum as that rehearsal.
6. Stop if backup evidence is missing/stale, target identity is unconfirmed, or any approval window/certifying preflight is not current.

## What does **not** satisfy this gate

- The read-only inventory alone (it predates the execution window);
- logical restore evidence without the required physical/restore caveat;
- a claim that PITR is available (it is disabled);
- a pass recorded in chat without the approval-record fields and evidence path;
- a backup created by the agent (none was created; owner authorization required for backup operations).
