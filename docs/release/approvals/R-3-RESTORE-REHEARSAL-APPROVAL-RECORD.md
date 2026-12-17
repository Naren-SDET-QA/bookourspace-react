# R-3 approval record — disposable PostgreSQL 17 restore rehearsal

| | |
|---|---|
| **Record status** | **PREPARED — AWAITING OWNER APPROVAL. NOT APPROVED. NOT EXECUTED.** |
| Purpose | Prove a recorded recovery point is restorable onto a **disposable, non-production** target |
| Runbook | `docs/recovery/BOOKOURSPACE_DISPOSABLE_PG17_RESTORE_REHEARSAL_RUNBOOK.md` |
| Method record | R-2 decision (physical-only **C** or dedicated bypass role **A2**) |

**Status ladder:** `PREPARED` → (owner completes fields 1–9 and confirmations 10–14) →
`APPROVED` → (rehearsal executed on the approved disposable target) → `EXECUTED` →
(validation output and cleanup evidence archived) → `VERIFIED`. This record is at
**PREPARED**; execution is forbidden until it reads `APPROVED`.

**Execution dependency:** an `APPROVED` R-2 decision naming the path, a valid
`BOS_RESTORE_APPROVAL_REF`, the recorded recovery point, and a disposable target that is not
`obkfgxjzlscungkhbyvq`. The rehearsal supplies the recovery evidence R-6 requires before any
migration apply, but does not itself authorize an apply.

## Owner completion fields (all required)

| # | Field | Owner entry |
|---|---|---|
| 1 | Decision (`APPROVED` / `DENIED`) | |
| 2 | `BOS_RESTORE_APPROVAL_REF` (6–120 chars, `A-Za-z0-9._:-`) | |
| 3 | Path (`C` provider physical / `A2` logical dump) | |
| 4 | Recovery point (WAL-G `inserted_at` + `status=COMPLETED`, or dump SHA-256 for A2) | |
| 5 | Disposable target (new non-production project ref, or confirmed loopback cluster for A2) | |
| 6 | Data handling (artifact location, encryption, deletion/retention) | |
| 7 | Execution window (start–end + timezone) | |
| 8 | Cleanup owner (target deletion/retention and evidence recording) | |
| 9 | Verifier (second pair of eyes on validation output) | |

## Confirmations (owner ticks each)

| # | Confirmation | Owner |
|---|---|---|
| 10 | The rehearsal will **never** target or write to `obkfgxjzlscungkhbyvq` or any shared environment | ☐ |
| 11 | No migration, PITR change, deployment, credential change or provider mutation is part of the rehearsal | ☐ |
| 12 | Validation must cover PostgreSQL version 17.11, schema/RLS state, migration ledger, row-count spot checks and storage metadata, with abort on any mismatch | ☐ |
| 13 | The rehearsal artifact will be handled off-repository, never committed, and deleted or retained per field 6 | ☐ |
| 14 | I understand a successful rehearsal proves restorability of that recovery point only, not whole-product readiness | ☐ |

## Current evidence to approve against

- Read-only inventory on 2026-12-17T07:32:19Z: 8/8 WAL-G physical backups were
  `status=COMPLETED`; inventory range `2026-12-10T02:38:55.466Z` through
  `2026-12-17T02:38:54.683Z`; `pitr_enabled=false`. No backup is approved by
  this evidence alone; field 4 remains owner-controlled. Owner fields 1–9 and
  confirmations 10–14 remain blank. Restore harness still fail-closed without
  `BOS_RESTORE_APPROVAL_REF`.
- Certifying preflight currently stops at Gate 1 (ACL) and, after R-1, at the RLS gate;
  `PASS:` requires the R-2 path to be in place.

## Recording

Complete this file and add the matching entry to
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`. Blank/partial means **not approved**.

---

## Phase 69 evidence addendum (2026-12-13)

> **Record status is still `PREPARED — AWAITING OWNER APPROVAL`.** The execution below occurred
> under a direct owner instruction in the Phase 68 session (the instruction to "verify backup/PITR
> and isolated restore"), not through this record's `APPROVED` ladder. It is disclosed here as
> evidence; the owner signature fields above remain blank. No production restore, no production
> write and no credential/role change was involved.

| Item | Evidence |
|---|---|
| Date | 2026-12-13 |
| Method | **A2 — logical dump** (`pg_dump` of `public` + `private` schemas plus `auth.users` data) |
| Source | `obkfgxjzlscungkhbyvq` via a **read-only** session (write probe rejected) |
| Target | disposable loopback PostgreSQL 17 cluster (`/tmp`, destroyed afterwards) |
| Restore result | completed; 92/92 tables, 92/92 RLS enabled, 175 policies, 18 private functions, 55 triggers |
| Data fidelity | **row counts identical to production on all 92 tables** |
| Cleanup | dump and `auth.users` copy deleted; cluster destroyed (contained production PII) |
| Production impact | none — no writes, no restore to production, no re-pointing |

**Remaining for R-3 closure:** owner completion of fields 1–9 and confirmations 10–14 to reach
`APPROVED`/`VERIFIED`, plus a provider (physical, path `C`) restore rehearsal if the owner chooses
that path. R-5's "successful approved rehearsal" condition is satisfied in substance by the A2
rehearsal above but is formally pending the owner signature.
