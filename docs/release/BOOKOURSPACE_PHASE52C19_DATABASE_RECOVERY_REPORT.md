# BookOurSpace — Phase 52C.19 Database and Recovery Report

**Date:** 2026-12-01
**Project:** `obkfgxjzlscungkhbyvq` (org `xmdplhsezwoxmoxkciow`, name "React", region `ap-south-1` / South Asia Mumbai, created `2026-11-04T16:51:24Z`)
**Method:** live ledger reconciliation (`supabase migration list --linked`), read-only provider API, and full local PG17 application of all 86 migrations in a throwaway cluster.

---

## 1. Headline

| Item | Status |
|---|---|
| Migration ledger reconciled from live state | **DONE** — 84 applied / 86 local |
| Local full-chain PG17 validation | **PASS** — `EXIT=0` |
| Pending migration safety review | **PASS** — idempotent, transactional, no data mutation |
| Hosted pre-flight for pending migrations | **PASS** — clean first-time apply, no conflicts |
| Backup existence and freshness | **PASS** — 8 daily physical backups, all `COMPLETED` |
| **Point-in-time recovery** | **FAIL — `pitr_enabled = false`** |
| Restore drill / verified restore point | **NOT PERFORMED** — destructive, approval required |
| Hosted migration applied | **NO** — gated on recovery decision |

The schema delta is small and safe. The recovery capability is not adequate for a payments platform.

---

## 2. Migration ledger — reconciled from live state

Historical migration counts were explicitly **not** used. Reconciliation was performed against the hosted ledger:

```
supabase migration list --linked
→ PENDING 20261129100000
→ PENDING 20261130120000
→ applied_rows=84
```

**84 applied locally and remotely, exactly 2 pending.** No local-only drift, no remote-only drift, no divergent history.

### 2.1 Pending migration 1 — `20261129100000_application_session_revocations.sql`

| Property | Finding |
|---|---|
| Size | 27 lines |
| Object created | `private.application_session_revocations` |
| RLS | enabled **and forced** |
| Access | `service_role` only |
| Transaction | wrapped `begin;` … `commit;` |
| Idempotent | **yes** — `create table if not exists`, `drop policy if exists` |
| Data mutation | **none** |
| Lock risk | none — creates a new table in a private schema |
| Dependency | none on the second migration; independent |

### 2.2 Pending migration 2 — `20261130120000_advertisement_campaigns.sql`

| Property | Finding |
|---|---|
| Size | 125 lines |
| Objects created | `ad_campaigns`, `ad_campaign_audit`, `ad_public_projection` |
| Role created | `bookourspace_ads_server` with **`NOLOGIN noinherit`** — cannot be used to connect |
| Grants | scoped to `postgres` and the ads server role |
| Transaction | wrapped `begin;` … `commit;` |
| Idempotent | **yes** — `create table if not exists`, `create or replace view`, `drop policy if exists` |
| Data mutation | **none** — no backfill, no `UPDATE`/`DELETE` |
| Lock risk | none — no `ALTER TABLE` on an existing populated table |

**Security-relevant:** the migration does not create a connectable role. `NOINHERIT` means the ads server role cannot accumulate privileges by membership. `src/server/advertisementRepository.ts:109` performs `set local role bookourspace_ads_server`, which is exactly the path the migration's grants enable — application and migration are consistent.

### 2.3 Hosted pre-flight — clean first-time apply

Read-only query against the hosted database confirms **none** of the following already exist:

- `bookourspace_ads_server` (role)
- `private.application_session_revocations` (table)
- `ad_campaigns`
- `ad_campaign_audit`
- `ad_public_projection`

There is no competing object, no partial application, and no name collision. Applying these is a first-time create, not a modification of live customer data.

### 2.4 Local PG17 validation — PASS

`npm run test:db` creates a throwaway PostgreSQL 17 cluster in a temp directory, applies the baseline plus **all 86 migrations in filename order**, then runs the functional, contact, app-config, rural, profile-privacy, super-admin, bootstrap, media and concurrency suites.

```
ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10,
profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1,
no double booking)
EXIT=0
```

Concurrency evidence (two guests, two units, identical dates):

```
session A: exit=0 units_held=2
session B: exit=3 SEAT_TAKEN_BY_ANOTHER_GUEST
units holding two blocking allocations: 0 (must be 0)
blocking allocations for those dates:   2 (must be 2)
```

Node integration suites inside the chain: `1`, `14`, `1`, `20` tests — all pass, 0 fail, 0 skipped.

**Conclusion:** both pending migrations apply cleanly on PG17 alongside every prior migration, and the application behaves correctly on the post-migration schema.

### 2.5 Static manifest validation — PASS

`supabase/tests/validate_pending_production_migrations.sh` verifies sha256 integrity, `begin`/`commit` boundaries, the `NOLOGIN` property of the ads role, the `private.` schema qualification, and manifest consistency. **PASS.** This validator is static by design and never executes SQL — the executable proof is §2.4.

---

## 3. Recovery capability — the critical finding

Provider-side backup API result:

```
region            = ap-south-1
walg_enabled      = true
pitr_enabled      = false
backups           = 8 entries, all status COMPLETED
  2026-12-01T02:38:55Z
  2026-11-30T02:38:55Z
  2026-11-29T02:38:57Z
  … 8 consecutive daily backups back to 2026-11-24
physical_backup_data = {}
```

### 3.1 What is good

- **8 consecutive daily physical backups**, every one `COMPLETED`. Retention covers the full week.
- WAL archiving (`walg_enabled`) is on.
- Backups are in the project's own region.

### 3.2 What is not adequate

**`pitr_enabled = false`.** There is no point-in-time recovery. In a failure at 23:00, the newest restore point is ~02:38 that morning: **worst-case recovery point objective is roughly 21–24 hours.**

For this application that is not a theoretical concern:

- Confirmed bookings and `SEAT_TAKEN_BY_ANOTHER_GUEST` decisions are enforced by blocking allocations. A restore that discards a day of bookings re-opens inventory that customers were told was theirs — double-booking by restore.
- The payment ledger is the money record of truth in this database. Losing up to a day of ledger rows means payments that exist at Razorpay with no matching local row.
- Refund state transitions would regress, potentially causing a second refund to be attempted for an order already refunded.

### 3.3 Why this was not fixed here

Enabling PITR is a **paid capability**. The charter explicitly forbids purchasing infrastructure or upgrading the subscription, so this cannot be resolved by this execution. It is a decision for the owner:

1. Enable PITR (requires spend — outside this phase's authority), **or**
2. Formally accept a ≤24 h RPO as a documented business risk, **and** adopt a compensating control: on restore, reconcile the payment ledger against the Razorpay provider ledger and re-derive booking state from provider evidence rather than trusting the restored snapshot, **or**
3. Reduce blast radius by extracting the payment ledger to an append-only external store that is backed up independently.

Option 2 is the only one available without spend; it is a genuine limitation that must be accepted in writing, not silently.

### 3.4 Restore was not attempted — deliberately

No restore, `pg_restore`, or point-in-time clone was executed. Restoring into the production project is destructive; restoring elsewhere requires a new instance (paid). **No backup or restore evidence is fabricated anywhere in this report** — the claim is limited to what the provider API returned: 8 completed daily backups and PITR disabled.

**Consequence:** "backups exist and are COMPLETED" is verified. "A restore has been proven to work" is **not** verified, and is recorded as a residual risk rather than assumed.

---

## 4. Why the migrations are gated on recovery

The charter's own sequencing is:

> Do not execute hosted migrations until production identity is confirmed, recovery capability is documented and acceptable, required approvals obtained, and local validation passed.

Against that checklist:

| Condition | State |
|---|---|
| Production project identity confirmed | ✅ verified via authenticated CLI — but ⚠️ project is also the shared development target |
| Recovery capability documented | ✅ documented here |
| Recovery capability **acceptable** | ❌ **not acceptable** — 24 h RPO on a payments ledger |
| Migration approval obtained | ❌ not granted |
| Local validation passed | ✅ PG17 `EXIT=0` |

Three of five are satisfied. The blocking one is acceptability, and it is the owner's to resolve. Applying DDL to a database whose restore would silently lose a day of payment rows is exactly the bypass the charter forbids — especially since one of the two pending migrations (`application_session_revocations`) is itself a *security* table whose value depends on not being rolled back.

---

## 5. Schema and data baseline (read-only, not modified)

| Metric | Value |
|---|---|
| Public tables | 92 |
| Tables with RLS enabled | 92 (100%) |
| `auth.users` rows | 8 |
| `profiles` rows | 8 |
| Storage buckets | 3, all private |
| Storage policies | 8 (INSERT 4, SELECT 4) |

No row was inserted, updated or deleted. No table was altered. Nothing was cleaned.

---

## 6. Gate table

| Gate | Status | Evidence | Next action |
|---|---|---|---|
| Ledger reconciled live | **PASS** | 84 applied / 2 pending | repeat after apply |
| Pending SQL reviewed | **PASS** | idempotent, `begin`/`commit`, no data mutation, `NOLOGIN` role | none |
| Hosted pre-flight clean | **PASS** | 0 of 5 objects exist | none |
| PG17 full-chain apply | **PASS** | all 86 migrations, `EXIT=0` | none |
| App compatibility post-migration | **PASS** | 36 node tests + all SQL suites pass | none |
| Manifest integrity | **PASS** | validator PASS | none |
| Backups exist and are fresh | **PASS** | 8 daily `COMPLETED` to 2026-12-01T02:38:55Z | none |
| WAL archiving | **PASS** | `walg_enabled = true` | none |
| **PITR** | **FAIL** | `pitr_enabled = false` | owner: enable (paid) or accept ≤24 h RPO in writing + ledger reconciliation |
| Restore proven | **NOT PERFORMED** | no drill executed; no fabrication | schedule a non-production restore drill |
| **Hosted migration applied** | **BLOCKED** | recovery gate unsatisfied, approval absent | approval A3 then A5 |
| Schema parity with repo | **FAIL** | 2 migrations behind | follow from the two rows above |

**Database verdict: NO-GO.** The migration work is complete, reviewed and locally proven safe. The blockers are a recovery posture that is unacceptable for a payments ledger and an approval gate that depends on it.
