# BOOKOURSPACE AGENT 2 — Migration readiness

Date: 2026-11-30  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`  
Mode: local inspect only. **No hosted SQL, no `--apply`, no `supabase db push`.**

**Verdict: package is locally ready. Hosted apply is NO-GO until owner gates close.**

Supabase MCP for Mumbai `obkfgxjzlscungkhbyvq` remains `auth_required`. Live ledger was not re-queried in this session.

---

## 1. Reconcile the 81 / 73 / 8 brief against the current tree

The brief describes an earlier GPS + business-ownership snapshot. The current chain is longer.

| Snapshot | Local SQL files | Hosted applied files (ex-baseline) | Ledger rows incl. baseline `00000000000000` | Pending |
|---|---|---|---|---|
| Brief (files 74–81 GPS + ownership) | 81 | 73 | 74 if baseline is counted | 8 |
| 2026-11-08 compare (historical) | 73 | 52 | 53 through `20261105140000` | 21 |
| Last hosted snapshot recorded in-tree (2026-11-30 plan) | 86 | 84 | **85** through `20261127170000` | **2** |
| This worktree | **86** | unverified live | unverified live | treat last snapshot as stale until a read-only compare |

A 73-row hosted model against **this** tree would leave **13** pending files, not 8. Do not apply from the brief counts.

Installer `--plan` (local, no database):

```
PASS manifest verified: baseline + 86 migrations, unique versions, sha256 match
target project : obkfgxjzlscungkhbyvq (verified local Supabase CLI link)
migration files: 86 (manifest order; baseline marker + migration history entries: 87)
```

`node supabase/tests/migration_manifest.mjs` → same PASS.

---

## 2. The historical eight-file pending set (brief files 74–81)

Filename order, 1-based among the current 86 files:

| # | Version | File | `CREATE TABLE` | DML-like `UPDATE … SET` | `BEGIN`/`COMMIT` |
|---|---|---|---|---|---|
| 74 | `20261111190000` | `universal_delivery_tracking.sql` | 4 | 4 | missing |
| 75 | `20261111200000` | `dynamic_service_category_builder.sql` | 6 | 19 | missing |
| 76 | `20261111210000` | `service_document_storage_access.sql` | 0 | 0 | missing |
| 77 | `20261112010000` | `business_ownership_phase1.sql` | 7 | 0 | missing |
| 78 | `20261112020000` | `business_ownership_phase2_backfill.sql` | 0 | 0 | missing |
| 79 | `20261112030000` | `business_ownership_phase3_rls.sql` | 0 | 0 | missing |
| 80 | `20261112040000` | `business_ownership_phase4_rls.sql` | 0 | 0 | missing |
| 81 | `20261112050000` | `business_ownership_phase5_transfer.sql` | 1 | 0 | missing |
| | | **Total** | **18** | **23** | installer `--single-transaction` |

The brief’s **17 CREATE TABLE** is one short of the current files. The brief’s **40 UPDATE** is a naive word count (policy text `on`/`of`/`to` inside function bodies). Real DML in this eight-file set is **23** `UPDATE … SET`.

Files after 81 (not in the brief):

82. `20261112060000_public_read_admin_helper_isolation.sql`  
83. `20261127155114_revoke_api_role_truncate.sql` (`BEGIN`/`COMMIT`)  
84. `20261127170000_business_backfill_review_server_only.sql` (`BEGIN`/`COMMIT`)  
85. `20261129100000_application_session_revocations.sql` (`BEGIN`/`COMMIT`)  
86. `20261130120000_advertisement_campaigns.sql` (`BEGIN`/`COMMIT`)

---

## 3. Current pending vs last hosted snapshot

Last in-tree hosted ledger: **85 rows** (baseline + 84 files) through `20261127170000`. Pending on that snapshot:

| Version | File | sha256 | TX |
|---|---|---|---|
| `20261129100000` | `application_session_revocations.sql` | `67ca8fd20495ed37a7fa6c5b2014676320de8e1d362dee70256eb7ed611ab6dd` | yes |
| `20261130120000` | `advertisement_campaigns.sql` | `7107ba715453fa16c525ef95596a1fa925adb9d74eca91453066310e8d16c42f` | yes |

Both additive. Ads creates NOLOGIN `bookourspace_ads_server`. Session revocation creates `private.application_session_revocations` with RLS forced. Reconfirm live before apply.

---

## 4. Whole-chain SQL audit (86 files)

| Metric | Count | Note |
|---|---|---|
| `CREATE TABLE` | **82** in 30 files | includes `CREATE TABLE IF NOT EXISTS` |
| `UPDATE` word matches | 480 | overcounts function/policy prose |
| DML-like `UPDATE <ident> SET` | 172 | still includes some PL/pgSQL |
| Files missing `BEGIN;`/`COMMIT;` | **34** | do **not** rewrite already-applied files |

Notable missing TX wrappers still in the pending-risk set: GPS/ownership (74–82), `20261107121500_user_favorites_grants.sql`, `20261108140000_distributed_api_rate_limits.sql`. Early marketplace files (1–23, 27) also lack wrappers; they are already in historical hosted ledgers.

Installer apply uses `psql --single-transaction` per file with `lock_timeout=5s`, `statement_timeout=5min`. That is the TX boundary for files without explicit `BEGIN`/`COMMIT`.

---

## 5. Dependencies and ordering risks

- Chain is filename-sorted 14-digit versions. Installer skips versions already in `supabase_migrations.schema_migrations`.
- India locations: `20261108090000` depends on `20261107183158`. The 125k seed is a **separate loopback script**, not a migration.
- Business ownership: phase 2 backfill → phase 3/4 RLS → phase 5 transfer. Do not apply out of order.
- Ads + session revocation depend on prior private-schema and RLS helpers.
- `20261127155114_revoke_api_role_truncate.sql` revokes `TRUNCATE` from API roles. Apply after ownership RLS.
- Movies stay discovery-only (`20261108120000` / `08130000`).
- Fault-injection tests in `run_local_validation.sh` reapply selected later files; they passed on disposable PG 17.11.

Compare selftest (`BOS_HISTORY_SELFTEST=1`): MATCH for 86/86 plus synthetic hosted-only `20990101000000` drift detection **PASS**. No hosted connection.

---

## 6. Execution plan (NOT AUTHORIZED)

Target remains Mumbai **development** `obkfgxjzlscungkhbyvq`. Production is a different, still-unidentified project.

1. Owner confirms the ref in `BOS_MUMBAI_CONFIRM_REF` and `BOS_MUMBAI_APPLY_APPROVED` (must equal the ref, not `1`).
2. Read-only live compare (`compare_migration_history.sh` / `BEGIN READ ONLY`). Stop on extras, renames, or checksum drift.
3. LOGIN incident (`cli_login_postgres`) decided separately. Status: **POSSIBLE WRITE — UNRESOLVED**.
4. Encrypted `--backup-only` to a new `*.gpg` outside the repo. Skip-backup forbidden.
5. Isolated restore of that dump on disposable PostgreSQL 17.11 **PASS**.
6. Dashboard PITR window recorded (a dump is not PITR).
7. Profile backfill skip only if missing profiles still 0.
8. `--apply` via `bash supabase/install_mumbai_migrations.sh --apply` only. Never `supabase db push`.
9. Post-apply read-only: history 87 rows (baseline + 86), ads role NOLOGIN, revocation table present, public RLS all-on.

Production apply is a separate project after identity exists. Do not copy Mumbai as production.

---

## 7. Rollback readiness

| Asset | Status |
|---|---|
| `supabase/rollback/20261104_hardening_down.sql` | exists; not a full-chain down |
| `supabase/rollback/20261112_business_ownership_rollback.sql` | exists; ownership only |
| Down files for ads / session revocation | **none** |
| Practical rollback | restore-forward from pre-apply encrypted dump or PITR |

Do not `DROP TABLE` ads/session objects as an informal down. That is a separate destructive write.

---

## 8. What this session did not do

- No hosted connection, dump, apply, repair, or grant.
- No rewrite of already-applied SQL to add `BEGIN`/`COMMIT`.
- Mumbai is development, not production.
