# R-5 approval record — WAL-G RPO acceptance or PITR decision

| | |
|---|---|
| **Record status** | **APPROVED — owner-completed (decision only; authorizes no restore, migration, credential, role or deployment change).** |
| Purpose | Record the accepted recovery window for `obkfgxjzlscungkhbyvq` |
| Evidence | WAL-G inventory: `docs/release/evidence/hosted-readonly/20261205T123752Z/walg-backup-inventory.txt` |

**Status ladder:** `PREPARED` → (owner records the decision below) → `APPROVED`. This
record is at **APPROVED** (decision only). `ACCEPT_DAILY_RPO` ends at `APPROVED`/`VERIFIED`
as a decision; `APPROVE_PITR` opens no execution by itself — PITR enablement is its own change
record with its own `PREPARED` → `APPROVED` → `EXECUTED` → `VERIFIED` ladder.

**Execution dependency:** an accepted RPO is conditional on R-3 producing a successful,
approved rehearsal before recovery is claimed. PITR enablement depends on the separate change
record required by field 6 (retention/window, verification plan, cost/billing approval) and
never follows from this record alone.

## Verified facts to decide on

- `walg_enabled=true`, `pitr_enabled=false`.
- 8/8 listed physical backups `COMPLETED`; newest `2026-12-05T02:38:54.272Z`,
  oldest `2026-11-28T02:38:55.457Z` (≈8-day retention observed).
- Daily backup window → potential data loss of up to ~24 hours (RPO ≤ 24 h).
- No restore has been rehearsed; this record is a decision, not restore evidence.

## Owner completion fields (all required)

| # | Field | Owner entry |
|---|---|---|
| 1 | Decision (`ACCEPT_DAILY_RPO` / `APPROVE_PITR` / `DENY`) | **`ACCEPT_DAILY_RPO`** |
| 2 | Approver name and role | Thodeti Narendra Babu — Owner |
| 3 | Decision date/time (ISO 8601 + timezone) | `2026-12-06T22:30:00+05:30` |
| 4 | Accepted RPO (if accepting): maximum tolerable data loss in hours | **24 hours** |
| 5 | Conditions / compensating controls (if accepting) | Daily WAL-G physical backups (8/8 `COMPLETED`; newest `2026-12-05T02:38:54.272Z`); `pitr_enabled=false` and PITR is **not** approved; any claim of recovery remains conditional on a successful, approved R-3 rehearsal; review date 2027-03-06. |
| 6 | If `APPROVE_PITR`: separate change reference, retention/window, verification plan, cost/billing approval | n/a — PITR not approved |
| 7 | Review or expiry date | `2027-03-06` |

## Confirmations (owner ticks each)

| # | Confirmation | Owner |
|---|---|---|
| 8 | I understand the daily backup window implies up to ~24 h of potential data loss and no PITR today | ☑ |
| 9 | PITR enablement is a **separate hosted change** requiring its own explicit approval (items 6 and a change record) | ☑ |
| 10 | This record does **not** authorize a restore, migration, credential change, role change or deployment | ☑ |
| 11 | Any accepted RPO is conditional on a successful, approved restore rehearsal (R-3) before recovery is claimed | ☑ |

## Recording

Complete this file and add the matching entry to
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`. Blank/partial means **not approved**.

---

## Phase 69 verification addendum (2026-12-13) — decision unchanged, NOT reopened

Read-only hosted verification performed for Phase 69:

| Check | 2026-12-13 value |
|---|---|
| `pitr_enabled` | **false** (unchanged; not purchased/enabled) |
| `walg_enabled` / region | `true` / `ap-south-1` |
| Physical backups | **8/8 `COMPLETED`**; newest `2026-12-13T02:38:55.223Z`, oldest `2026-12-06T02:38:54.998Z` (≈8-day retention) |
| WAL archiving | `archive_mode=on`, `wal_level=logical`, `pg_stat_archiver` = **7,970 archived / 0 failed**, last archived `2026-12-13T13:32:19Z` |
| Restore evidence | logical restore rehearsal executed 2026-12-13 (see R-3 addendum): 92/92 tables, 92/92 RLS, 175 policies, row counts identical on all 92 tables |
| Database size | 21 MB |

**Decision status:** `ACCEPT_DAILY_RPO` remains **APPROVED and in force** (owner: Thodeti Narendra
Babu, 2026-12-06T22:30:00+05:30; review 2027-03-06). PITR remains **not approved**; this addendum
does not reopen the decision.

**Accepted limitations restated:** RPO ≤ 24 hours; no PITR recovery between daily backups; RTO is
provider-assisted and not yet timed end-to-end — the provider must restore a physical backup into an
isolated instance and the application must be re-pointed and re-verified. The logical rehearsal
proves data recoverability, not provider restore duration.
