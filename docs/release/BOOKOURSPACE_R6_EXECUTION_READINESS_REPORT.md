# BookOurSpace — R-6 Migration Execution Readiness Report

**Date:** 2026-12-14 (Asia/Kolkata)  
**Scope:** R-6 execution-package preparation and new local evidence only; no completed tests/audits repeated.  
**Baseline evidence used:** `docs/release/BOOKOURSPACE_PRODUCTION_API_REALTIME_REMEDIATION_REPORT.md`, `docs/release/BOOKOURSPACE_FINAL_PRODUCTION_ENABLEMENT_REPORT.md`, `docs/ai/PHASE5_PRODUCTION_ROLLOUT_REPORT.md`, `docs/ai/PHASE8_FINAL_READINESS_REPORT.md`, `docs/ai/PHASE4_MIGRATION_PACKAGE_RESULTS.json`, `docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md`, `R-3` restore addendum and prior migration review evidence.  
**Safety:** no deployment, migration, promotion, DNS, Cloudflare, credential, publication or production-config change; no hosted operation; no GCP/Cloud Run or paid AI introduced; no commits or pushes; owner changes preserved.

## Final status

| Layer | State |
|---|---|
| **Locally verified readiness** | **PASS for the R-6 package as prepared:** read-only preflight structural PASS (30 checks); disposable PostgreSQL 17.11 rehearsal PASS (31/31 checks) applying all six in order and rolling them back; package document/rollback/post-validation/approval requirements complete |
| **Hosted production readiness** | **NOT VERIFIED — BLOCKED / NO-GO.** Production target not owner-confirmed; six files not promoted into the reviewed/deployed package; no per-file approval record or register entries; no fresh window recovery point; no hosted preflight; no execution authorization |
| **Overall production readiness** | **NO-GO.** R-6 execution is blocked by owner decisions; non-R-6 production gates (API deployment/hosting approval, DNS/Cloudflare, Realtime publication, hosted load/usage evidence) remain open from prior reports |

## 1. New work completed

1. **Single R-6 execution package** for all six reviewed pending migrations: [R-6-MIGRATION-EXECUTION-PACKAGE.md](</Users/aa/Downloads/bookourspace-react/docs/release/approvals/R-6-MIGRATION-EXECUTION-PACKAGE.md>). Includes exact target/order/hashes, promotion mechanics, target-verification SQL, preflight checklist, backup/recovery evidence requirements, per-file execution and transaction handling, reverse-order rollback SQL, post-migration validation SQL/API checks, and approval matrix.
2. **Read-only package preflight script:** `scripts/r6-migration-execution-preflight.mjs` (never connects to DB; prints no secrets). Output: `docs/release/evidence/r6/R6-EXECUTION-PREFLIGHT.json`.
   - **Structural PASS (30 checks):** six files present and hashes match; versions unique/ascending after applied head `20261213090000`; dependency order holds; no target-file collision; no destructive existing-table DDL; no LOGIN role; extension/Storage/function guards; rollback objects mapped.
   - **Execution status: BLOCKED — OWNER ACTION REQUIRED** (see §4).
3. **New disposable rehearsal:** `scripts/r6-migration-rehearsal.mjs` on isolated loopback PostgreSQL 17.11 (baseline + 97 deployed migrations). Output: `docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json`.
   - **PASS — 31/31 checks:** all six applied in proposed order; 9 new tables with RLS enabled; 3 functions (2 AI SECURITY DEFINER with empty search_path; push SECURITY INVOKER with pinned path); 5 scalability indexes; 6 AI owner SELECT policies + login admin + push-own + storage policy; expected grants (authenticated SELECT only on 6 AI + login + push; no client grants on embeddings; no anon table grants; service_role DML on 6 AI + login; embeddings service_role SELECT only); push unique constraint; login bucket limits/public flags; reverse-order rollback removed all new objects and preserved baseline `listings`/`profiles`; `vector`/`pg_trgm` remain installed.
4. **Approval/evidence requirements mapped** for target confirmation, promotion review, recovery point, per-file approvals/register, certifying preflight, execution authorization, post-validation sign-off, rollback ownership, plus non-R-6 gates (§4).

## 2. Critical findings requiring owner decision

1. **Production target is ambiguous — hard blocker.** The R-6 gate hard-codes `obkfgxjzlscungkhbyvq`; `docs/ai/pending-migrations/MANIFEST.json` has `confirmedByOwner: false`; the R-6 login review notes this ref is the workspace development project and is not owner-confirmed as production. Prior read-only hosted facts (21 MB DB, 0 listings, 8 profiles, 8 backups) are recorded only as preconditions to re-verify, not as proof of production identity. Owner must confirm the project/org/region and provide dashboard/API identity evidence. If production is a different ref, gate constant/pending set/manifest/deployment configs need a reviewed change.
2. **Six files are not in the gate/deployed package.** They remain under `docs/ai/pending-migrations/`; latest deployed manifest is 97 files (`20261213090000`), and the gate pending set contains 13 legacy entries, none of the six. Promotion is an owner/reviewer-reviewed step: re-timestamp AI files to `20261216000000/000100/000200` (content/hash unchanged), add login `000300`, push `000400`, scalability `000600`; update `supabase/MIGRATION_MANIFEST.json` (103), pending validator/hashes, and package manifest; decide legacy pending handling; review diff.
3. **Push migration has no transaction wrapper.** `20261216000400_push_device_tokens.sql` contains no `BEGIN/COMMIT`; execution must use `psql --single-transaction` or an explicit transaction wrapper, or the owner may amend the file at promotion (which changes SHA and requires re-review). Files 1–4 and 6 contain explicit transactions and must not be wrapped with `--single-transaction`.
4. **`vector` extension absent in last hosted evidence.** Hosted extensions previously observed: `btree_gist`, `pg_stat_statements`, `pg_trgm`, `pgcrypto`, `plpgsql`, `supabase_vault`, `uuid-ossp` (no `vector`). Migration 1 runs `create extension if not exists vector`; owner must confirm pgvector availability/creation and that the migration session resolves `vector(768)`. `pg_trgm` already present (scalability no-op).
5. **Recovery evidence is conditional.** R-5 accepts daily WAL-G RPO 24h, PITR not approved; prior backup inventory: 8 physical backups, latest `2026-12-14T02:38:55.021Z`; R-3 evidence is a logical restore rehearsal (92/92 tables etc.), while provider physical restore duration is unproven and R-3 signature fields remain blank. Owner/DBA must capture a fresh `COMPLETED` backup for the actual window and record `recovery_verification: VERIFIED` before apply.
6. **No per-file approvals exist:** `docs/release/approvals/R-6-migration-approvals.json` and matching owner-register entries are absent; the certifying preflight PASS must be captured for the approved window after promotion/target confirmation.

## 3. Package order and execution summary

| Order | Target file | Source | SHA-256 | Transaction / notes |
|---:|---|---|---|---|
| 1 | `20261216000000_ai_listing_embeddings.sql` | `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql` | `0133c8ef…` | explicit; creates `vector` extension + embeddings table/function |
| 2 | `20261216000100_ai_memory_escalation_ingestion.sql` | `docs/ai/pending-migrations/20261214000000_…sql` | `179e1cfa…` | explicit; memory/escalation/ingestion tables |
| 3 | `20261216000200_ai_knowledge_documents.sql` | `docs/ai/pending-migrations/20261215000000_…sql` | `2575c89f…` | explicit; knowledge documents/chunks + search function |
| 4 | `20261216000300_login_branding_config.sql` | `docs/ai/pending-migrations/20261216000300_…sql` | `5f592420…` | explicit; table/RLS + Storage bucket/policy |
| 5 | `20261216000400_push_device_tokens.sql` | `docs/ai/pending-migrations/20261216000400_…sql` | `57458bfa…` | **no internal transaction — wrap at execution** |
| 6 | `20261216000600_scalability_indexes.sql` | `docs/ai/pending-migrations/20261216000600_…sql` | `9f569f57…` | explicit; 5 listing indexes (0 rows currently; trivial build) |

Rollback is reverse-order (6→1): drop 5 indexes; drop push function/table; drop login storage policy/table (bucket deletion only if empty/approved); drop AI search functions and 7 tables. Rehearsal proved complete removal and baseline preservation. Full SQL and post-validation queries are in the package (§7–§8).

## 4. Outstanding approvals and evidence requirement

| # | Approval / reviewer | Evidence required to unblock |
|---|---|---|
| 1 | **Production target confirmation** — owner | Written confirmation of ref/org/region (resolve `obkfgxjzlscungkhbyvq` production vs development), dashboard/API identity, DB ledger head `20261213090000`/count 97, no pending versions present |
| 2 | **Promotion review** — reviewer + DB owner | Reviewed promotion diff (target names, retimestamp, manifest 103, pending set/hashes, package manifest), `migration_manifest.mjs` PASS, preflight structural PASS |
| 3 | **Backup/recovery acceptance** — DB owner/Infra | Fresh `COMPLETED` backup/recovery point within R-5 24h RPO; restore rehearsal evidence (R-3 addendum/provider if required); `recovery_verification: VERIFIED` recorded |
| 4 | **Per-file R-6 approvals** — owner/DBA | `R-6-migration-approvals.json` with 6 single-file APPROVED entries (exact SHA, change refs, two-part approver, ISO window, scope), matching register entries, preflight PASS + recovery VERIFIED |
| 5 | **Certifying preflight** — DBA/operator | Target/precondition SQL output (`vector` availability/session resolution, `pg_trgm`, storage/auth dependencies, lock/headroom), lock_timeout/statement_timeout agreement, recorded in approval record |
| 6 | **Execution authorization** — change owner | Explicit approval naming gate, target, six-file scope, window and rollback authority (no inferred/chat approval) |
| 7 | **Post-migration validation sign-off** — DB owner + QA | Package §8 SQL/API/RLS evidence, baseline sanity, no errors, before enabling traffic |
| 8 | **Rollback ownership** — owner/DBA | Named executor + rollback authority; rollback SQL/rehearsal evidence; provider restore fallback acknowledged |
| 9 | **Non-R-6 production gates** — various owners | API deployment/hosting (existing Cloud Run path requires explicit owner approval; **no GCP/Cloud Run without approval**), DNS/Cloudflare/cache rules, Realtime publication trimming, hosted load test, Supabase pool/egress/MAU evidence, AI model/re-index/scheduler/paid-provider approvals (**no paid AI services without approval**) |

## 5. Next owner decision

**Decide production target identity and authorize the reviewed promotion + R-6 window** (fresh recovery point, six per-file approvals/register entries, push transaction mode, rollback authority), or keep hosted execution blocked. The package is **locally verified and ready for that decision**, but **hosted production is not ready and no migration is authorized**.

## 6. Files added/changed (uncommitted, per safety)

- `docs/release/approvals/R-6-MIGRATION-EXECUTION-PACKAGE.md` (new)
- `docs/release/BOOKOURSPACE_R6_EXECUTION_READINESS_REPORT.md` (new)
- `scripts/r6-migration-execution-preflight.mjs` (new, read-only)
- `scripts/r6-migration-rehearsal.mjs` (new, disposable loopback only)
- `docs/release/evidence/r6/R6-EXECUTION-PREFLIGHT.json` (new)
- `docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json` (new)

No commits or pushes were made; pre-existing owner changes and uncommitted work remain untouched.

---

# R-6 Closure Update — Identity, Promotion Proposal, Preconditions, Wrapper/Rollback Validation (2026-12-14)

This section records **new work only**; the completed 30-check preflight and 31/31 disposable rehearsal were not rerun. No hosted writes, backup creation, promotion, migration, deployment, credential change or commit/push occurred. The earlier “target ambiguous / vector absent” notes above are superseded by the authoritative read-only evidence below.

## A. Production identity resolved from authoritative read-only evidence

| Evidence | Finding |
|---|---|
| `src/server/supabaseProductionGuard.ts` | Owner decision **2026-12-03** (superseding earlier separation assumptions): `obkfgxjzlscungkhbyvq` is the **production** project; local Mac/Ollama is separate development; no hosted development/staging project. Guard's deny-list contains only retired refs (`ezrxy…`, `sfoizx…`). |
| `deploy/env.production.example` | Owner **2026-12-04, corrected 2026-12-06**: `obkfgxjzlscungkhbyvq` is the **PRODUCTION** Supabase project; `BOS_PRODUCTION_SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq`. |
| Supabase Management API (read-only) | **Only one accessible project**: `React` / `obkfgxjzlscungkhbyvq`, org `xmdplhsezwoxmoxkciow` (Babu), `ap-south-1`, `ACTIVE_HEALTHY`, PG 17.11, created 2026-11-04. Second org `qecpaywxwprftaaminzf` exposes no accessible project. |
| Owner keychain DB URLs | Both `bos-bookourspace-mumbai-db-url` and `bos-bookourspace-hosted-db-url` resolve to project ref `obkfgxjzlscungkhbyvq` (Supavisor port 5432). |
| Conflicting records (unreconciled) | Local `.env`/`.env.local` set `VITE_SUPABASE_DEVELOPMENT_PROJECT_ID=obkfgxjzlscungkhbyvq`; R-6 login draft and `EVIDENCE_CONSISTENCY_REVIEW_20261206.md` call it development; an older security report describes stricter separation. |

**Resolution:** candidate production target is **`obkfgxjzlscungkhbyvq`** (org Babu, ap-south-1), supported by the latest owner-controlled guard/deployment template, sole accessible project, matching DB refs and active status. **Owner must still explicitly record `target_ref` and reconcile the conflicting env/draft notes**; `docs/ai/pending-migrations/MANIFEST.json` remains `confirmedByOwner:false`, so the gate is still blocked. Full evidence: `docs/release/evidence/r6/R6-HOSTED-PRECONDITIONS.json`.

## B. Hosted read-only preconditions (new authoritative check; no write)

- **Migration ledger:** 98 rows in `supabase_migrations.schema_migrations` = baseline `00000000000000` (`bookourspace_baseline`) + **97 migration files**; head `20261213090000`; all six target versions absent. Previous “97” count did not mention the baseline sentinel; preflight now expects 98 ledger rows / 97 migrations.
- **pgvector:** `vector` **0.8.2 available, not installed** (versions 0.8.2/0.8.1/0.8.0/0.7.4); `pg_trgm` 1.6 installed in `public`; `pgcrypto` 1.3; `search_path = "$user", public, extensions`; current migration user has DB CREATE and `extensions` USAGE. **Owner approval still required** to create `vector`; local PG17 rehearsal proved the SQL works when available.
- **Dependencies:** `public.listings` (0 rows), `public.profiles` (8), `auth.users`, `storage.buckets`, `storage.objects`, `venue_is_active_admin`, `gen_random_uuid` present; DB 21 MB; 0 bookings; max connections 60.
- **Backups (read-only):** 8 `COMPLETED` physical backups; latest **`2026-12-14T02:38:55.021Z`** (previous: 12-13/12-12; `completed_at` null, use `status=COMPLETED` + `inserted_at`); WAL-G enabled, **PITR disabled**, region ap-south-1. At check time ~14h old (within R-5 24h RPO), but **not** acceptable as the future window recovery point: fresh `COMPLETED` backup/evidence required. R-5 accepts daily RPO 24h; R-3 logical restore exists but provider physical restore remains unrehearsed/timed.

## C. Promotion/retimestamp proposal prepared for reviewer (not promoted)

Artifacts under `docs/release/approvals/r6-promotion/` (reviewer inspection only):
- `target-files/` — six files with target names (`20261216000000/000100/000200` AI retimestamp content/SHA unchanged; `000300` login; `000400` push; `000600` scalability).
- `supabase/MIGRATION_MANIFEST.json` (103 migrations; orders 99–104), `supabase/migrations.sha256`, `supabase/tests/validate_pending_production_migrations.sh` (`PENDING_FILES` = six; five explicit-transaction files; push pinned with wrapper guard), `R6-PROMOTION.patch`, `README.md`.
- **Validation:** protected real files unchanged (guard verified); `git apply --check` **PASS**; temp mirror `migration_manifest.mjs --write`/verify **PASS**; proposed validator **PASS** for all six (`PASS: pending migrations — all 6 files …; Hosted apply remains unauthorized`); six target SHA-256 values match proposal. Evidence: `docs/release/evidence/r6/R6-PROMOTION-VALIDATION.json`.
- **Reviewer caveats:** the authoritative ledger shows the legacy 13 `PENDING_FILES` entries are already applied; proposal replaces them with the six new files while retaining their pins/checks. `tests/pending-package-consistency.test.mjs` reads the newest `docs/release/evidence/hosted-readonly/*/hosted-migration-ledger.json` (currently 2026-12-05, 85 rows) and asserts pending >0; reviewer must decide how to refresh that evidence/test when promoting (do not blindly update the old path). AI source files remain in `docs/ai/pending-migrations/` until owner decides archive/removal.

## D. Push transaction-wrapper validation (new disposable evidence)

`scripts/r6-push-wrapper-validate.mjs` → `docs/release/evidence/r6/R6-PUSH-WRAPPER-VALIDATION.json`: **PASS (7/7)**:
- push file has no transaction boundary; pre-apply absent;
- wrapped failure aborts and rolls back all objects;
- explicit `BEGIN…COMMIT` and `psql --single-transaction` both succeed and create table/function/policy;
- **unwrapped `psql -f` failure leaves partially applied objects** — confirms mandatory wrapper. Execution plan: `psql --single-transaction -f` for file 5; do not wrap files 1–4/6 that contain transactions.

## E. Rollback procedure validation and new finding

`docs/release/approvals/R6-ROLLBACK-VALIDATION.md` maps every created object to drop SQL and cites rehearsal evidence. **New finding:** if execution records the six versions in `supabase_migrations.schema_migrations`, rollback must also delete only those versions (owner-approved) or restore the ledger from the recovery point; the disposable rehearsal did not exercise ledger deletion. Bucket deletion remains conditional (empty/owner approval); `vector` stays installed unless owner approves dropping extension; `pg_trgm` pre-existed and stays. No hosted rollback executed.

## F. Approval and recovery templates prepared (no approval created)

- `docs/release/approvals/R6-APPROVAL-RECORD-TEMPLATE.json` — six entries with proposed versions/files/SHA, `decision: PENDING_OWNER_APPROVAL`, placeholder change/approver/window and `PENDING` preflight/recovery; **not** the canonical approval record.
- `docs/release/approvals/R6-APPROVAL-REGISTER-ENTRIES-TEMPLATE.md` — exact register-entry format and evidence required before owner writes any `APPROVED` lines.
- `docs/release/approvals/R6-RECOVERY-EVIDENCE-REQUIREMENTS.md` — current backup snapshot, R-5/R-3 constraints, fresh-window requirements, what does not count as evidence.
- Canonical `docs/release/approvals/R-6-migration-approvals.json` remains **absent**; owner approval register unchanged.

## G. Updated status and exact remaining owner decisions

**Local:** package + promotion proposal validated; push wrapper and rollback verified (new evidence). **Hosted:** **NO-GO** — no promotion, no migration, no approval record; all hosted operations remain blocked.

Owner decisions required (all open):
1. **Confirm production target:** record `target_ref: obkfgxjzlscungkhbyvq` and reconcile conflicting `.env`/draft/old-review statements in writing; owner flips `confirmedByOwner`/approval-record target.
2. **Approve promotion:** review `docs/release/approvals/r6-promotion/` and authorize copying target files + manifest 103 + checksums + proposed validator; decide legacy pending-set/stale hosted-ledger fixture handling; run promotion verification after approval.
3. **Approve push wrapper mode & pgvector creation:** `psql --single-transaction` for file 5 (or approve amending file/re-hash); approve `create extension vector` in the approved session (0.8.2 available, not installed, search_path includes extensions).
4. **Recovery evidence:** capture a fresh `COMPLETED` backup/recovery point for the fixed window, accept R-5 24h RPO / PITR-off / untimed physical-restore caveat, and record `recovery_verification: VERIFIED` + certifying preflight PASS.
5. **Per-file approvals/register:** create `R-6-migration-approvals.json` from the template with six real APPROVED single-file entries and matching owner-register entries (no placeholders; current windows).
6. **Execution authorization & rollback ownership:** explicit approval naming target, six-file window, executor, rollback authority and ledger-cleanup procedure. Non-R-6 gates (API deployment/hosting without unapproved GCP/Cloud Run, DNS/Cloudflare, Realtime, hosted load/usage, paid AI) remain separately blocked.

**No files under `supabase/migrations`, `supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256`, `supabase/tests/validate_pending_production_migrations.sh`, `docs/release/approvals/R-6-migration-approvals.json` or the owner register were changed; no commits/pushes.**
