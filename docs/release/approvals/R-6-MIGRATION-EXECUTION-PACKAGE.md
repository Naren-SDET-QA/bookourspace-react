# R-6 Migration Execution Package — Six Reviewed Pending Migrations

**Status:** PREPARED — **NOT APPROVED, NOT PROMOTED, NOT APPLIED**. Hosted execution is BLOCKED pending explicit owner/reviewer decisions.  
**Closure update (2026-12-14):** authoritative read-only evidence resolves the candidate production target to `obkfgxjzlscungkhbyvq` (owner guard/deployment template + only accessible project); reviewer-only promotion artifacts are prepared in `docs/release/approvals/r6-promotion/`; pgvector 0.8.2 availability, push transaction wrapper, recovery snapshot and rollback/ledger requirements were validated. The gate confirmation flag and all approvals remain outstanding — see §9–§10 and the closure update in `docs/release/BOOKOURSPACE_R6_EXECUTION_READINESS_REPORT.md`.
**Date:** 2026-12-14 (Asia/Kolkata)  
**Baseline evidence:** latest closure reports (`BOOKOURSPACE_FINAL_PRODUCTION_ENABLEMENT_REPORT.md`, `docs/ai/PHASE5_PRODUCTION_ROLLOUT_REPORT.md`, `docs/ai/PHASE8_FINAL_READINESS_REPORT.md`, `docs/ai/PHASE4_MIGRATION_PACKAGE_RESULTS.json`, `BOOKOURSPACE_PRODUCTION_API_REALTIME_REMEDIATION_REPORT.md`) and new package checks below.  
**Safety:** no hosted connection, deployment, migration, DNS, Cloudflare, credential, publication or production configuration change was made by this package. No GCP/Cloud Run or paid AI service is introduced.

## 1. Package inventory and exact order

Latest applied migration in the deployed manifest: **`20261213090000_bind_stay_property_listing_ownership.sql`** (97 files; hosted ledger has 98 rows including baseline `00000000000000`). Six reviewed pending files are in scope; all are additive and must be applied in this order:

| Order | Proposed target version / file | Source file | SHA-256 (content) | Depends on | Execution transaction mode |
|---:|---|---|---|---|---|
| 1 | `20261216000000_ai_listing_embeddings.sql` | `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql` | `0133c8efe9556fb8aaaee797425e1bb88ebad605203d93e8d65881385c9f9d3d` | — | Explicit `BEGIN…COMMIT` in file |
| 2 | `20261216000100_ai_memory_escalation_ingestion.sql` | `docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql` | `179e1cfae161f4a63491aa9bd0b93db0dadaaf91714be01a4c9fa863f209b40e` | 1 | Explicit |
| 3 | `20261216000200_ai_knowledge_documents.sql` | `docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql` | `2575c89f06e650d6b47785db94d9c357d6a97e5360385933c3ef055a9844ab69` | 1, 2 | Explicit |
| 4 | `20261216000300_login_branding_config.sql` | `docs/ai/pending-migrations/20261216000300_login_branding_config.sql` | `5f592420a1c862320de9dc31d89c1bb688ae7ff02f4747a8cc41ebc329b95cfe` | — | Explicit |
| 5 | `20261216000400_push_device_tokens.sql` | `docs/ai/pending-migrations/20261216000400_push_device_tokens.sql` | `57458bfa5a99035a967c244e864718a6ac30d2df27dea1de101ebf232d8a143e` | — | **No `BEGIN/COMMIT` in file — execution MUST wrap in one transaction (`psql --single-transaction` or explicit `BEGIN; \i …; COMMIT;`)** |
| 6 | `20261216000600_scalability_indexes.sql` | `docs/ai/pending-migrations/20261216000600_scalability_indexes.sql` | `9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78` | — | Explicit |

Retimestamp note: AI files 1–3 are re-timestamped at promotion (content unchanged, so SHA-256 unchanged) because their original `20261211/14/15` timestamps precede the applied head `20261213090000`. Login/push/scalability are already in target order (`000300` → `000400` → `000600`). No version collision exists.

## 2. Current promotion state (why execution is blocked)

- All six files are under `docs/ai/pending-migrations/`, **not** `supabase/migrations/`; the deployed manifest has 97 files and none of the six. Reviewer-inspection promotion artifacts (six target files, proposed manifest 103, checksums, proposed validator, unified patch) are ready in `docs/release/approvals/r6-promotion/`; they are **not applied** (`git apply --check` passes; temp-mirror manifest/validator PASS).
- The R-6 approval gate (`scripts/validate-migration-approval.mjs`) accepts only files in `supabase/tests/validate_pending_production_migrations.sh`'s `PENDING_FILES`; that set currently contains 13 legacy entries and none of the six. The authoritative hosted ledger has **98 rows = baseline `00000000000000` + 97 migrations** (head `20261213090000`; six target versions absent); the 13 legacy pending entries are already applied, so the proposal replaces `PENDING_FILES` with the six new files while retaining legacy pins/checks. The gate also compares working-tree SHA to `supabase/MIGRATION_MANIFEST.json`.
- `docs/ai/pending-migrations/MANIFEST.json` still has `target.confirmedByOwner: false`. Authoritative read-only evidence (owner-controlled `supabaseProductionGuard.ts` decision 2026-12-03; `deploy/env.production.example` owner correction 2026-12-06; only accessible Management API project; both keychain DB refs) resolves the candidate production target to **`obkfgxjzlscungkhbyvq`**, while conflicting local `.env` (`VITE_SUPABASE_DEVELOPMENT_PROJECT_ID`), the R-6 login draft and older consistency review must be reconciled by the owner in writing. The gate still requires owner-recorded `target_ref` confirmation; no host state or confirmation was changed.
- `docs/release/approvals/R-6-migration-approvals.json` is absent; no per-file approval or owner-register entries exist.
- `docs/ai/PHASE5_PRODUCTION_ROLLOUT_REPORT.md` records NO-GO at the safety gate for the same reasons.

**Promotion is an owner/reviewer-controlled reviewed change, not performed here.** Required sequence:
1. Owner confirms the production target (see §3).
2. Reviewer promotes the six files into `supabase/migrations/` with the target filenames; update `supabase/MIGRATION_MANIFEST.json` (count 103, hashes/applyOrder), update the reviewed pending set/hashes in `supabase/tests/validate_pending_production_migrations.sh` (decide explicitly how legacy 13 entries are handled; do not silently drop them), and update/retire `docs/ai/pending-migrations/MANIFEST.json` as appropriate. Capture the reviewed diff.
3. Run `node supabase/tests/migration_manifest.mjs`, the pending validator, `node scripts/r6-migration-execution-preflight.mjs`, and the per-file approval gate; all must pass structurally.
4. If the owner elects to add a `BEGIN/COMMIT` wrapper to the push file at promotion instead of using execution wrapping, that changes its SHA and requires re-review/updated hashes. The package's default is to leave content unchanged and use `psql --single-transaction`.

## 3. Exact target verification (owner/DBA, read-only, before approval)

**Read-only identity resolution (new, 2026-12-14):** authoritative evidence points to **`obkfgxjzlscungkhbyvq`** (org `xmdplhsezwoxmoxkciow` / Babu, `ap-south-1`, `ACTIVE_HEALTHY`, PostgreSQL 17.11, created 2026-11-04): (a) `src/server/supabaseProductionGuard.ts` states the owner decision (2026-12-03, superseding earlier assumptions) that this ref is the production project and there is no hosted dev/staging project; (b) `deploy/env.production.example` (owner 2026-12-04, corrected 2026-12-06) names it production; (c) it is the only project returned by the Management API for the owner account; (d) both owner keychain DB URLs and workspace configs reference it; (e) production API is not deployed, so no live runtime contradicts it. **Conflicts requiring written owner reconciliation:** local `.env`/`.env.local` set `VITE_SUPABASE_DEVELOPMENT_PROJECT_ID=obkfgxjzlscungkhbyvq`; the R-6 login draft calls it development; `EVIDENCE_CONSISTENCY_REVIEW_20261206.md` calls it development; an older security report describes a stricter separation. Evidence record: `docs/release/evidence/r6/R6-HOSTED-PRECONDITIONS.json`.

**Owner-confirmation evidence required:** owner must explicitly record `target_ref: obkfgxjzlscungkhbyvq` in `R-6-migration-approvals.json`, reconcile the conflicting local env/docs in writing, and confirm org/region/production status. `docs/ai/pending-migrations/MANIFEST.json` remains `confirmedByOwner: false` until then. If the owner selects a different project, the gate constant, pending set, manifest and deployment configs require a separate reviewed change.

**Read-only target identity checks (approved owner/DBA session; do not record credentials):**

```sql
select current_database(), current_user, version();
select system_identifier from pg_control_system();
select current_setting('server_version') as server_version;
select pg_postmaster_start_time() as server_started_at;
select version, name from supabase_migrations.schema_migrations order by version desc limit 8;
select count(*) as ledger_rows, count(*) filter (where version <> '00000000000000') as migration_rows, max(version) as ledger_head from supabase_migrations.schema_migrations;
select version from supabase_migrations.schema_migrations
 where version in ('20261216000000','20261216000100','20261216000200','20261216000300','20261216000400','20261216000600');
-- Expected before apply: none of the six versions present; ledger head 20261213090000; 98 ledger rows = baseline 00000000000000 + 97 migration files (do not confuse baseline with a pending migration).
```

Also verify via Management API/read-only dashboard: project ref, org, region, status `ACTIVE_HEALTHY`, backups list; record exact timestamps/paths. **No hosted check was executed by this preparation.**

**Precondition SQL (read-only):**

```sql
select extname, extnamespace::regnamespace from pg_extension order by extname;
-- Hosted read-only check (2026-12-14): pg_trgm 1.6 installed in public; pgcrypto 1.3; vector 0.8.2 AVAILABLE but NOT installed.
-- search_path = "$user", public, extensions; current user has CREATE on DB and USAGE on extensions.
-- Owner approval is still required before creating the vector extension on production; confirm the migration session resolves
-- `vector(768)` (search_path includes extensions/public). Local PG17 rehearsal proved the SQL works when pgvector is available.
select to_regclass('public.listings') as listings, to_regclass('public.profiles') as profiles,
       to_regclass('auth.users') as auth_users, to_regclass('storage.buckets') as storage_buckets,
       to_regclass('storage.objects') as storage_objects;
select proname from pg_proc where proname in ('venue_is_active_admin','auth.uid','gen_random_uuid') order by 1;
select count(*) as listings_rows from public.listings;
select pg_size_pretty(pg_database_size(current_database())) as db_size;
select count(*) as active_sessions from pg_stat_activity where datname = current_database();
```

**Re-verified read-only 2026-12-14:** target `React`/`obkfgxjzlscungkhbyvq` (org `xmdplhsezwoxmoxkciow`), `ap-south-1`, PostgreSQL 17.11, 21 MB DB, `listings` 0, `profiles` 8, `bookings` 0, `search_path="$user", public, extensions`, extensions installed (`pg_trgm` 1.6 in public, `pgcrypto` 1.3, `btree_gist`, `pg_stat_statements`, `plpgsql`, `supabase_vault`, `uuid-ossp`; **`vector` 0.8.2 available, not installed**), `create_db_priv=true`, `ext_usage=true`, ledger **98 rows incl baseline / 97 migrations**, head `20261213090000`, six proposed versions absent. Re-run §4.2 checks for the actual window.

## 4. Preflight checks and local evidence

### 4.1 New local package evidence

| Evidence | Result |
|---|---|
| `node scripts/r6-migration-execution-preflight.mjs --out docs/release/evidence/r6/R6-EXECUTION-PREFLIGHT.json` | **Structural PASS (30 checks)**; execution **BLOCKED — owner action required** (target unconfirmed, six files not promoted, approval/register absent, recovery/preflight evidence pending) |
| `node scripts/r6-migration-rehearsal.mjs` on disposable loopback PostgreSQL 17.11 | **PASS — 31/31 checks**: six files applied in proposed order on baseline + 97 deployed migrations; 9 tables, RLS enabled, 3 functions, 5 indexes, login bucket, policies/grants verified; reverse-order rollback removed all new objects and preserved baseline tables; `vector`/`pg_trgm` remain installed |
| Existing evidence (not repeated) | `docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json` (AI review/rollback PASS), `PHASE4_MIGRATION_PACKAGE_RESULTS.json` (BLOCKED target/promotion/approval), R-3 restore rehearsal addendum, R-5 RPO decision |

### 4.2 Preflight checklist for the approved window

- [ ] Production target explicitly confirmed; ledger head = `20261213090000`; 98 ledger rows (baseline + 97 migrations); none of six versions present.
- [ ] Six files promoted with reviewed hashes; manifest/pending validator updated; `migration_manifest.mjs` PASS; local preflight structural PASS.
- [ ] Extensions: `pg_trgm` present; `vector` extension availability/creation path confirmed and approved; migration session resolves `vector(768)`; `pgcrypto`/`gen_random_uuid` available.
- [ ] Dependencies present: `auth.users`, `public.profiles`, `public.listings`, `storage.buckets`, `storage.objects`, `public.venue_is_active_admin()`, roles `anon`/`authenticated`/`service_role`.
- [ ] No lock/blocking sessions; approved maintenance window; `lock_timeout`/`statement_timeout` values agreed; DB size/disk/connection headroom checked (current 21 MB of 8 GB; listings 0 rows so index build is millisecond-scale).
- [ ] Fresh backup/recovery evidence recorded for the window (see §5).
- [ ] Per-file R-6 approval records + register entries exist, windows are current, certifying preflight PASS and recovery VERIFIED recorded; per-file gate exits authorized immediately before each apply.
- [ ] Rollback SQL and owner/DBA rollback authority documented; post-validation checklist and sign-off owner named.

## 5. Backup / recovery evidence

**Existing approved decisions/evidence (reference; not a substitute for a fresh window recovery point):**
- **R-5 (APPROVED 2026-12-06):** accept WAL-G daily RPO **24 hours**; PITR is **not approved**; review 2027-03-06.
- **R-2 (APPROVED):** provider physical-only recovery strategy C; `bos_recovery_readonly` assessment-only.
- **R-3 addendum (evidence, 2026-12-13):** logical restore rehearsal verified 92/92 tables, 92/92 RLS, 175 policies, identical row counts on 92 tables; **provider physical restore has not been rehearsed/timed end-to-end**; owner signature fields remain blank (R-3 not granted by that evidence).
- **Re-verified read-only 2026-12-14:** 8 physical backups, latest **`2026-12-14T02:38:55.021Z`** (`status=COMPLETED`, `is_physical_backup=true`, `completed_at=null`), `walg_enabled=true`, `pitr_enabled=false`, region `ap-south-1`. At check time ~14h old (within 24h RPO), but a fresh recovery point is required for the actual window. Detail: `docs/release/evidence/r6/R6-HOSTED-PRECONDITIONS.json` and `R6-RECOVERY-EVIDENCE-REQUIREMENTS.md`.

**Required before apply:** owner/DBA captures the actual latest `COMPLETED` WAL-G/backup after the window is fixed, checks it is within the accepted 24h RPO, records `recovery_verification: {status:"VERIFIED", recovery_point:"<timestamp>", evidence:"<path/id>"}` in `R-6-migration-approvals.json`, and accepts that PITR is unavailable and physical restore duration is unproven. If the owner requires stronger recovery, schedule an approved R-3 provider restore rehearsal before the migration; do not claim recovery verification without evidence. Because all six migrations are additive, restore is the disaster fallback; reverse SQL rollback (§6) is the primary change rollback.

## 6. Execution procedure (only after approvals; no command executed here)

For each file in order, **stop on any failure** and do not proceed to the next file:

1. Re-run `node scripts/validate-migration-approval.mjs --migration supabase/migrations/<target-file>`; it must authorize this exact file/SHA/window.
2. Apply in the approved database-owner session (owner/DBA controls `APPROVED_DB_URL`; never commit/echo it). Use a short `lock_timeout` and owner-approved `statement_timeout` via session `PGOPTIONS` or `psql` meta-command:
   - Files 1–4, 6 (explicit transaction): `psql "$APPROVED_DB_URL" -X -v ON_ERROR_STOP=1 -f supabase/migrations/<file>`.
   - File 5 (push; no internal transaction): `psql "$APPROVED_DB_URL" -X -v ON_ERROR_STOP=1 --single-transaction -f supabase/migrations/20261216000400_push_device_tokens.sql`. Do **not** use `--single-transaction` for files that already contain `BEGIN/COMMIT`.
3. On success, record the migration version in the owner's approved migration ledger per process (only after successful commit), capture the SQL output, and run the relevant §7 checks before the next file.
4. On failure: the current file's transaction (or the explicit single transaction for file 5) rolls back; completed earlier files remain. Stop, capture error, and either roll back completed files in reverse order (§7) or obtain owner decision to continue; never edit applied files or rerun without checking objects/ledger.
5. Do not use `supabase db push`; no automated installer is authorized by this package.

## 7. Rollback procedure

**Primary rollback = reverse-order SQL.** Take a fresh backup/confirm recovery point before rollback; execute only the statements for files actually applied, in this order (combined form if all six were applied), inside one transaction where supported:

```sql
begin;
-- 6) scalability indexes (no data loss; pg_trgm pre-existed on hosted, keep extension)
drop index if exists public.idx_listings_public_title_trgm;
drop index if exists public.idx_listings_public_subcategory_trgm;
drop index if exists public.idx_listings_public_subcategory_keyset;
drop index if exists public.idx_listings_public_category_keyset;
drop index if exists public.idx_listings_public_keyset;
-- 5) push device tokens
drop function if exists public.touch_push_device_token(uuid);
drop table if exists public.push_device_tokens;
-- 4) login branding (bucket removal only after confirming it is empty / owner approves losing artwork)
drop policy if exists "Public reads login branding artwork" on storage.objects;
drop policy if exists "Active admins read login branding" on public.login_branding_config;
drop table if exists public.login_branding_config;
-- delete from storage.buckets where id = 'bos-login-branding';  -- owner-approved only; retain if objects exist
-- 3) knowledge documents
drop function if exists public.search_ai_knowledge_chunks;
drop table if exists public.ai_knowledge_document_chunks;
drop table if exists public.ai_knowledge_documents;
-- 2) memory / escalations / ingestion
drop function if exists public.search_ai_listing_embeddings;
drop table if exists public.ai_knowledge_ingestion_jobs;
drop table if exists public.ai_support_escalations;
drop table if exists public.ai_conversation_messages;
drop table if exists public.ai_conversations;
-- 1) listing embeddings
drop table if exists public.ai_listing_embeddings;
commit;
```

- The disposable rehearsal executed this exact rollback (including bucket row deletion on an empty bucket) and verified all 9 tables, 3 functions, 5 indexes, storage policy and bucket removed, with baseline `listings`/`profiles` preserved (`docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json`). **New rollback-validation finding:** if the execution records the six versions in `supabase_migrations.schema_migrations`, rollback must also remove only those versions (owner-approved SQL, after confirming they were inserted for this window) or the restored ledger must reflect the recovery point. Exact SQL and caveats: `docs/release/approvals/R6-ROLLBACK-VALIDATION.md`. The rehearsal did not exercise ledger deletion; this is owner/DBA validation before rollback. Push wrapper behavior was separately validated (`docs/release/evidence/r6/R6-PUSH-WRAPPER-VALIDATION.json`): wrapped failure rolls back atomically; unwrapped `psql -f` failure leaves partial objects; `--single-transaction` succeeds.
- **Data loss on rollback:** AI memory/escalations/jobs/documents/chunks, push tokens, login branding config and any uploaded branding objects if the bucket is deleted; no booking, payment, listing row, inventory or auth table is altered. Index rollback loses no data.
- **Extensions:** `vector` is newly created by file 1 on hosted (absent in last evidence); `pg_trgm` pre-existed. Leave both installed on rollback unless the owner explicitly approves removing `vector` after verifying no other dependents (`drop extension vector` is optional, not in the tested rollback).
- **Provider restore fallback:** if rollback is unsafe/incomplete, use R-2 physical-only provider restore into a disposable project (PITR not approved; daily RPO 24h; restore duration unproven). Record incident, recovery point and verification.

## 8. Post-migration validation

Run read-only SQL plus approved smoke checks; capture output and owner/DBA sign-off before enabling any new user traffic:

```sql
-- Ledger/order
select version from supabase_migrations.schema_migrations
 where version in ('20261216000000','20261216000100','20261216000200','20261216000300','20261216000400','20261216000600') order by version;
-- Tables + RLS (expected 9 rows, all relrowsecurity = true)
select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in ('ai_listing_embeddings','ai_conversations','ai_conversation_messages','ai_support_escalations','ai_knowledge_ingestion_jobs','ai_knowledge_documents','ai_knowledge_document_chunks','login_branding_config','push_device_tokens') order by 1;
-- Policies: 6 AI owner SELECT + login admin SELECT + push own SELECT; storage login-branding policy
select tablename, policyname, cmd from pg_policies
 where schemaname='public' and tablename in ('ai_conversations','ai_conversation_messages','ai_support_escalations','ai_knowledge_ingestion_jobs','ai_knowledge_documents','ai_knowledge_document_chunks','login_branding_config','push_device_tokens') order by 1,2;
select policyname from pg_policies where schemaname='storage' and tablename='objects' and policyname='Public reads login branding artwork';
-- Grants: authenticated SELECT on 6 AI + login + push (not ai_listing_embeddings); no anon table grants;
-- service_role DML on 6 AI + login; ai_listing_embeddings service_role SELECT only
select table_name, grantee, string_agg(privilege_type, ',' order by privilege_type) privileges
 from information_schema.role_table_grants
 where table_schema='public' and table_name in ('ai_listing_embeddings','ai_conversations','ai_conversation_messages','ai_support_escalations','ai_knowledge_ingestion_jobs','ai_knowledge_documents','ai_knowledge_document_chunks','login_branding_config','push_device_tokens')
   and grantee in ('anon','authenticated','service_role') group by 1,2 order by 1,2;
-- Functions: 2 AI SECURITY DEFINER with empty search_path; touch_push_device_token SECURITY INVOKER with pinned path
select proname, prosecdef, proconfig from pg_proc where proname in ('search_ai_listing_embeddings','search_ai_knowledge_chunks','touch_push_device_token') order by 1;
-- Indexes: 5 valid/ready; push unique + login checks
select indexname, indisvalid, indisready from pg_index i join pg_class c on c.oid=i.indexrelid where c.relname in ('idx_listings_public_keyset','idx_listings_public_category_keyset','idx_listings_public_subcategory_keyset','idx_listings_public_title_trgm','idx_listings_public_subcategory_trgm') order by 1;
select conname, pg_get_constraintdef(oid) from pg_constraint where conrelid='public.push_device_tokens'::regclass and contype in ('u','c');
-- Extensions + bucket
select extname, extnamespace::regnamespace from pg_extension where extname in ('vector','pg_trgm');
select id, public, file_size_limit, allowed_mime_types from storage.buckets where id='bos-login-branding';
-- Baseline sanity (read-only)
select (select count(*) from public.listings) listings, (select count(*) from public.profiles) profiles, (select count(*) from public.bookings) bookings;
```

Also verify: AI anonymous request remains 401; owner-scoped AI memory/knowledge reads reject cross-user rows (use approved RLS verification procedure/test evidence; do not create production user data without approval); login branding API returns default/public config and admin publish remains service-role-only; push-token function/API enforces own-user scope; public catalogue/listing and auth/login unaffected; no errors in logs; no unexpected locks/bloat. Do **not** run production load tests or destructive tests.

## 9. Outstanding approvals and evidence requirements

| # | Approval / decision | Owner/reviewer | Required evidence to unblock |
|---|---|---|---|
| 1 | **Production target confirmation** (evidence resolves to `obkfgxjzlscungkhbyvq`; owner must reconcile conflicting env/draft notes and record `target_ref`) | Product/Infra owner | Written confirmation in approval record + reconciliation of `.env` dev var / R-6 draft / old consistency review; target identity evidence recorded (`R6-HOSTED-PRECONDITIONS.json`) |
| 2 | **Promotion review** (AI retimestamp, six files into `supabase/migrations`, manifest/pending-set/hash updates; push wrapper choice) | Reviewer + DB owner | Review `docs/release/approvals/r6-promotion/` (`README.md`, `R6-PROMOTION.patch`, target files, manifest 103, validator, `R6-PROMOTION-VALIDATION.json`); approve promotion; decide stale hosted-ledger fixture/pending-consistency test update; apply only after approval |
| 3 | **Backup/recovery acceptance for window** | DB owner / Infra | Fresh completed WAL-G backup reference within R-5 24h RPO, restore rehearsal evidence (R-3 addendum / approved provider rehearsal), `recovery_verification: VERIFIED` |
| 4 | **Per-file R-6 approvals** | DB owner + accountable owner | `docs/release/approvals/R-6-migration-approvals.json` with six single-file APPROVED entries (exact SHA, change refs, two-part approver, ISO window, scope), matching register entries, certifying preflight PASS, recovery VERIFIED |
| 5 | **Certifying preflight** | DBA/operator | Target/precondition SQL output (ledger 98 incl baseline, `vector` 0.8.2 available/uninstalled + session search_path, `pg_trgm`, storage/auth deps, locks/headroom), lock/statement timeout agreement, promotion preflight PASS; recorded in approval record |
| 6 | **Execution authorization** | Owner / change authority | Explicit window authorization naming gate, target, migration set and rollback authority; no blanket/chat-only approval |
| 7 | **Post-migration validation sign-off** | DB owner + QA | §8 SQL/API/RLS evidence, baseline sanity, no errors; sign-off before traffic |
| 8 | **Migration promotion/apply & rollback ownership** | Owner/DBA | Named executor and rollback authority; rollback SQL rehearsed (§7 evidence) |
| 9 | **Non-R-6 production gates (still blocking full readiness)** | Owners | Deployment/API hosting (explicit approval required for Cloud Run/GCP or any alternative; **no GCP/Cloud Run without approval**), DNS/Cloudflare cutover/cache rules, Realtime publication trim + client deploy, hosted load test, Supabase pool/egress/MAU dashboard evidence, AI model/scheduler/paid-provider approvals (**no paid AI services without approval**; local Ollama only) |

## 10. Next owner decision

**Next owner decisions (all remain open):** (1) record explicit production target confirmation for `obkfgxjzlscungkhbyvq` and reconcile conflicting local env/draft notes; (2) approve the reviewer promotion proposal (`docs/release/approvals/r6-promotion/`, including legacy pending-set/stale-ledger fixture handling); (3) approve push wrapper mode (`psql --single-transaction`) and vector extension creation; (4) capture a fresh recovery point (`R6-RECOVERY-EVIDENCE-REQUIREMENTS.md`) and per-file approval record/register entries (`R6-APPROVAL-RECORD-TEMPLATE.json`, `R6-APPROVAL-REGISTER-ENTRIES-TEMPLATE.md`); (5) authorize the execution window and rollback authority. Until then the package is **locally validated, promotion-ready for review, and hosted-blocked (NO-GO)**. Do not apply, promote, or change production state without that explicit authorization.
