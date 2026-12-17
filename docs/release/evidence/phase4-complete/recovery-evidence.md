# Phase 4 recovery prerequisites — production window evidence

Date: 2026-12-15  
Repository: `bookourspace-react`  
Target (docs only): Mumbai `obkfgxjzlscungkhbyvq` (`ap-south-1`, PostgreSQL 17.11)  
Mode: document and local fail-closed script review. **No hosted restore, no CREATE ROLE, no skip-backup apply, no passwords printed, no commit/push, no `postgres` / `cli_login_postgres` connection.**

**Window verdict: BLOCKED.** Recovery scripts exist and fail closed locally. Current-window backup/restore evidence is not certified. Hosted apply remains NO-GO until the owner actions in §7 are completed.

## 1. Sources reviewed

| Source | Finding used here |
|---|---|
| `docs/release/BOOKOURSPACE_P0_16_PRODUCTION_MIGRATION_READINESS.md` | Production identity `obkfgxjzlscungkhbyvq`; ledger head `20261213090000`; recovery **BLOCKED** — this phase did not independently verify a current backup artifact, PITR/retention, or restore point |
| `docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md` | **APPROVED** `ACCEPT_DAILY_RPO` (24 h); PITR **not** approved; `pitr_enabled=false`; review `2027-03-06` |
| `docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md` | **APPROVED** path **C** (provider physical-only); `bos_recovery_readonly` assessment-only |
| `docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md` | Status **PREPARED — AWAITING OWNER APPROVAL**; owner fields 1–9 blank; 2026-12-13 A2 addendum is evidence only, not `APPROVED`/`VERIFIED` |
| `docs/release/approvals/R6-RECOVERY-EVIDENCE-REQUIREMENTS.md` | Fresh `COMPLETED` WAL-G point required for the actual apply window; PITR off; physical restore unrehearsed/timed |
| `docs/release/approvals/R-6-MIGRATION-EXECUTION-PACKAGE.md` | Same recovery caveats; installer/apply not authorized by this package |
| `docs/release/evidence/r6/R6-HOSTED-PRECONDITIONS.json` | Read-only 2026-12-14: `pitrEnabled=false`, `walgEnabled=true`, latest backup `2026-12-14T02:38:55.021Z` |
| `docs/release/evidence/r6/R6-EXECUTION-PREFLIGHT.json` | Structural PASS; execution BLOCKED — fresh recovery point still required |
| `docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json` | Local six-file apply/rollback on disposable PG 17.11 — **not** a hosted restore |
| `docs/release/evidence/hosted-readonly/20261204T025815Z/access-gate.md` | Intended role exists only as SQL; **never been created** at that capture |
| `docs/release/evidence/hosted-readonly/20261205T123752Z/` | Historical WAL-G `pitr_enabled=false`; role-audit claimed `bos_recovery_readonly` — **not re-verified this session** |
| `supabase/recovery/production_readonly_role_provisioning.sql` | Header **PREPARED, NOT EXECUTED** |

P0-16 recovery paragraph (authoritative for this loop): repository documents record a daily-RPO decision and prior rehearsal evidence, but **current recoverable backup, PITR/retention, and restore point against the production provider were not independently verified**. Recovery readiness therefore remains **BLOCKED**.

## 2. Scripts

Both harnesses are present and executable:

| Script | Path | Mode |
|---|---|---|
| Logical restore rehearsal | `supabase/recovery/logical_restore_rehearsal.sh` | Local disposable PG 17 only; never hosted |
| Logical recovery preflight | `supabase/recovery/logical_recovery_preflight.sh` | Requires owner passfile + pinned `bos_recovery_readonly`; never dump/restore |
| Role provisioning SQL | `supabase/recovery/production_readonly_role_provisioning.sql` | **NOT EXECUTED** |
| Mumbai installer | `supabase/install_mumbai_migrations.sh` | `--apply` refuses skip-backup; requires new `*.gpg` path |

Rehearsal gates (source): `BOS_RESTORE_DISPOSABLE=1`; dump must be a **filesystem** custom-format archive (DSN/URL refused); `BOS_RESTORE_APPROVAL_REF` required (R-3 fields blank); ports `55440`/`55442` refused.

### Local fail-closed runs (no hosted credentials)

This session had **no** `BOS_*`, `PGPASSFILE`, `PGSSLROOTCERT`, or `DATABASE_URL` environment variables. No dump path was supplied. Full disposable restore was **not** run: R-3 approval ref is blank, and no local custom-format dump exists without hosted credentials.

| Command | Result |
|---|---|
| `bash supabase/recovery/logical_restore_rehearsal.sh` | exit **2** — `BLOCKED: BOS_RESTORE_DISPOSABLE=1 is required so this never targets a shared cluster.` |
| `BOS_RESTORE_DISPOSABLE=1 bash supabase/recovery/logical_restore_rehearsal.sh` | exit **2** — dump path required |
| `BOS_RESTORE_DISPOSABLE=1` + `BOS_RESTORE_DUMP=postgresql://…supabase.co…` | exit **2** — `BLOCKED: BOS_RESTORE_DUMP must be a filesystem path, not a URL or DSN.` |
| `bash supabase/recovery/logical_recovery_preflight.sh` | exit **2** — `BLOCKED: BOS_RECOVERY_PROJECT_REF must match the approved production project.` No connection opened |

Hosted preflight was **not** attempted. Hosted DSNs were **not** used.

## 3. PITR addon recorded as off; daily WAL-G RPO accepted (R-5)

| Fact | Recorded value | Independent this session |
|---|---|---|
| Owner decision | `ACCEPT_DAILY_RPO`, 24 hours, Thodeti Narendra Babu, `2026-12-06T22:30:00+05:30` | Decision record only |
| PITR | **not approved**; `pitr_enabled=false` in R-5, R-6 requirements, R6-HOSTED-PRECONDITIONS (2026-12-14), 2026-12-05 WAL-G inventory | **Not re-queried** (P0-16) |
| WAL-G | `walg_enabled=true`; physical daily backups | Last documented inventory 2026-12-14; **stale for a future window** |
| Latest documented recovery point | `2026-12-14T02:38:55.021Z` (`COMPLETED`, physical) | **Not current-window certified** |
| Provider physical restore | Unrehearsed / untimed end-to-end (R-2 C, R-3, R-6) | Unchanged |

R-5 remains **APPROVED and in force** through review date `2027-03-06`. Any recovery **claim** stays conditional on a successful, **approved** R-3 rehearsal. PITR enablement is a separate hosted change and is **not** in scope.

## 4. `bos_recovery_readonly` — unprovisioned for this window (docs; no passwords)

Canonical provisioning file `supabase/recovery/production_readonly_role_provisioning.sql` is still **PREPARED, NOT EXECUTED**. The 2026-12-04 access gate recorded the intended role as SQL-only and **never created**. This session: no passfile, no `BOS_RECOVERY_*` env, preflight fail-closed **before** connect. **No password was read or printed. CREATE ROLE was not attempted.**

Later 2026-12-05 hosted-readonly files claimed a live TLS session as that role. That capture is **not** current-window certification, was **not** reused, and does not execute the provisioning SQL. R-2 keeps the role assessment-only (path C). For this production window the recovery identity is treated as **unprovisioned / uncertified**.

## 5. What prior rehearsals do **not** close

- R-3 2026-12-13 A2 logical dump onto disposable PG 17 (92/92 tables) — owner signature fields still blank; not path C; dump destroyed.
- R-6 disposable six-file apply/rollback (`R6-DISPOSABLE-REHEARSAL.json`) — local SQL rehearsal, not a backup restore.
- Stale GPG archives (docs mention 2026-11 dumps under owner backup dirs) — **not** a pre-change artifact for this window.

## 6. Installer backup gate (skip-backup forbidden)

`supabase/install_mumbai_migrations.sh --apply`:

- fails if `BOS_MUMBAI_SKIP_BACKUP_APPROVED` is set (`Pre-change backup cannot be skipped for a Mumbai apply.`);
- requires `BOS_MUMBAI_BACKUP_PATH` ending in `.gpg`, path **must not already exist**, plus checksum sidecar must not exist;
- encrypts, verifies, and GPG round-trips the dump before any write.

No `--apply` was run.

## 7. Exact owner actions required before hosted apply

1. **Fresh GPG dump for this window.** Owner sets `BOS_MUMBAI_BACKUP_PATH` to a **new** `*.gpg` **outside** the repo (must not exist yet). Owner completes GPG pinentry. Archive must include Auth users/identities per installer contract. Record ciphertext SHA-256. Do **not** reuse 2026-11 archives.
2. **No skip-backup.** Do not set `BOS_MUMBAI_SKIP_BACKUP_APPROVED`. Do not apply without the new `.gpg`.
3. **Fresh WAL-G recovery point.** After the window is fixed, capture Management API backups: `status=COMPLETED`, `is_physical_backup=true`, `inserted_at`, region `ap-south-1`. Age must be within R-5 **24 h** RPO at first migration. Record `recovery_verification` (`VERIFIED` + timestamp + evidence path) in `docs/release/approvals/R-6-migration-approvals.json`.
4. **Recovery role (if assessment/preflight is used).** Owner provisions/confirms `bos_recovery_readonly` through the approved secret path only. Do **not** use `postgres` or `cli_login_postgres`. This workflow will **not** `CREATE ROLE` on Mumbai. Passfile stays owner-only (mode 600/400/200).
5. **R-3 signatures if restorability is claimed.** Complete R-3 fields 1–9 and confirmations 10–14. Path C (provider physical restore into a **disposable non-production** project) is the canonical strategy (R-2) and has **not** been rehearsed/timed. Do not treat the 2026-12-13 A2 addendum as that rehearsal.
6. **Acknowledge PITR is off.** Daily WAL-G RPO ≤ 24 h is the accepted risk. Reverse SQL is primary change rollback; provider physical restore is disaster fallback.

Until 1–3 (and 4–6 as applicable) are recorded for the **same** window, recovery remains **BLOCKED** and hosted apply remains **NO-GO**.

## 8. Operations explicitly not performed

Hosted backups restore; `CREATE ROLE` on Mumbai; skip-backup apply; printing passwords; commit; push; connecting as `postgres` or `cli_login_postgres`; PITR enablement; dump decrypt of owner archives; any production write.
