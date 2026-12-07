# BookOurSpace — Migration Readiness

**Date:** 2026-11-25
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch / HEAD:** `feat/universal-gps-tracking` / `cd5a498462e3d4d320d62b9ddeddde86edb76744`
**Scope:** migration package consistency and local rehearsal. **No hosted database was contacted, changed or migrated in this mission.**

---

## 1. Package inventory (verified from files)

| Item | Value |
| --- | --- |
| Baseline schema | `supabase/schema_and_rls.sql` (`39246` bytes) |
| Profile backfill | `supabase/backfill_existing_google_profiles.sql` (`1767` bytes) |
| Migration directory | `supabase/migrations/` |
| Migration files | **82** (`ls supabase/migrations/*.sql \| wc -l`) |
| Highest version | `20261112060000_public_read_admin_helper_isolation.sql` |
| Manifest | `supabase/MIGRATION_MANIFEST.json` (`migrationCount: 82`, review record `migrationCount: 82`) |
| Checksum list | `supabase/migrations.sha256` (82 lines) |
| Apply order | baseline → `backfill_existing_google_profiles.sql` → migrations in ascending 14-digit version order |

## 2. Manifest and checksum verification — PASS

Command:

```
node supabase/tests/migration_manifest.mjs
```

Result:

```
PASS manifest verified: baseline + 82 migrations, unique versions, sha256 match
```

The review record was stale at the start of this mission (it attested the 2026-11-07 review of 73 migrations). It was re-pinned on 2026-11-25 with `--write --review-note`; `review.migrationCount` is now 82 and `review.baselineSha256` matches the pinned baseline. This closes audit finding R3-F1/R3-D5.

The verifier (`supabase/tests/migration_manifest.mjs`) enforces:

* every filename is `<14-digit version>_<snake_case>.sql`,
* no duplicate versions (ambiguous apply order would break `supabase db push`),
* baseline, backfill and every migration byte-for-byte match the pinned SHA-256.

## 3. Local rehearsal on clean PostgreSQL 17.11 — PASS

Command:

```
bash supabase/tests/run_local_validation.sh
```

This script creates a **unique throwaway cluster** in a private temporary directory (loopback only), stubs only what Supabase supplies (`auth` schema, `auth.users`, `auth.uid()`, `auth.role()`, storage tables, `pgcrypto`, `btree_gist`, realtime publication), then applies baseline + every migration in filename order. It never reads credentials and never contacts Supabase.

This rehearsal was re-run on the current working tree on 2026-11-25 after the third-round accessibility work (application-only changes; no migration file was touched). It now also executes section 5k, a Node direct-API authorization/cross-business negative suite that the concurrent session added to the harness (`tests/live-edit-backend-security.integration.test.mjs`: **20 tests, 20 pass**).

Result: **exit 0**, verdict line:

```
ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10,
profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1,
no double booking)
```

Sections exercised by the same run (all passing):

| Section | What it proves |
| --- | --- |
| 4a–4h | Migrations re-apply idempotently; RLS enabled on venue categories, module flags, provider registration, bookings |
| 5a | Stay owner onboarding + Super Admin approval |
| 5b | Provider contact authorization |
| 5c | Farm & Village listing authorization |
| 5c2 | Provider registration profile + RLS |
| 5c3/5c4 | Classes batch/enrollment SQL + re-apply idempotency + RLS on both tables |
| 5d/5e | Node HTTP PostgreSQL integration (provider listings, classes enrollment) |
| 5f/5g0/5g1 | Security-advisor forward fixes; `SECURITY DEFINER` assertions (**8 PASS / 0 FAIL**); public RPC + payment-ledger privacy (**30 PASS / 0 FAIL**) |
| 5g | Super Admin role management authorization and atomic audit |
| 5h | Owner-only Super Admin bootstrap repeatability |
| 5i | Private media finalization and derivative read policy (**20 PASS / 0 FAIL**) |
| 5j | Server-authorized account closure with financial retention (**2 PASS**) |
| 6 | Two guests, two units, identical dates → second session `SEAT_TAKEN_BY_ANOTHER_GUEST`, zero holding allocations, no double booking |

Local server version used: **PostgreSQL 17.11 (Homebrew)** — the same major version as the development project.

## 4. Schema/query consistency spot checks

* Pending-set table/function creation was previously audited statement-by-statement and re-executed here without error on a clean 17.11 cluster.
* Application queries that depend on the ownership module (`business_memberships`, `business_ownership_transfers`) resolve against the migrated schema in the Node HTTP integration sections (5d/5e).
* RLS is enabled on every table the application writes through the server (`listings`, `bookings`, `stay_properties`, `venue_bookings`, `service_bookings`, `payment_intents`, `class_batches`, `class_enrollments`, `provider_registration_requests`, `platform_module_flags`, `business_*`).

## 5. Hosted database status — NOT VERIFIED IN THIS MISSION

| Question | State |
| --- | --- |
| Development project ID | `obkfgxjzlscungkhbyvq` — from repository documentation and `.env.example`/`.env.local` **names**; no live identity query was made in this mission |
| Hosted migration ledger | **unknown** — not queried |
| Pendings applied / not applied | **unknown** from this mission alone; the last owner-facing report in-tree (`REACT_FINAL_GO_NO_GO.md`, 2026-11-24) records **8 pending** versions at that time |
| Production project identity | **unknown** — never determined in this mission |
| Credential rotation / recovery archive | owner-controlled gate, **not** exercised |

No `supabase link`, no `supabase db push`, no `migration up`, no dump, no restore and no credential use occurred.

## 6. Forward-only rules for whoever applies this

1. **Never rewrite an applied migration.** Every fix is a new `<14-digit version>_name.sql` file added after `20261112060000`.
2. After adding any migration, regenerate and re-verify the manifest:
   `node supabase/tests/migration_manifest.mjs --write` then `node supabase/tests/migration_manifest.mjs`.
3. Rehearse on a fresh throwaway 17.11 cluster first: `bash supabase/tests/run_local_validation.sh`.
4. Two migration files in the pending set commit early (file-level `COMMIT`). Apply with stop-and-verify discipline, not `migration repair`.
5. Apply only to a verified restore point and after the owner approves the target project.

## 7. Verdict

| Scope | Verdict |
| --- | --- |
| Migration package internally consistent | **GO** |
| Manifest + checksums | **GO** (verified, 82/82; review record attests the released set) |
| Rehearsal on clean PostgreSQL 17.11 | **GO** (idempotent, all suites pass, including the 20-check direct-API negative suite) |
| Hosted development database migrated | **NOT CLAIMED** (not queried or changed) |
| Production database readiness | **NO-GO** (identity, restore point and credential decisions are owner gates) |

---

## R4 addendum (2026-11-25)

- Migration chain unchanged: **82 files**, manifest PASS (unique versions, ascending, sha256 match, review record 82). No migration, baseline or checksum file was edited.
- `supabase/tests/run_local_validation.sh` gained **§5k**, running `tests/live-edit-backend-security.integration.test.mjs` (direct-API authorization and cross-business negatives) against the same disposable cluster. It runs last so its synthetic businesses/role changes cannot disturb the earlier SQL fixtures; placing it earlier made the Super Admin role-management suite fail.
- Full validation after the change: **exit 0**, 82 migrations applied, `ALL CHECKS PASSED`, §5k 0 failures.
- Hosted ledger remains **unverified**: last authorized read (2026-11-24) was 74 rows (73 real + synthetic baseline), 8 pending at that time; against the 82-file chain at least 9 are not evidenced as applied. No hosted command was run.

---

## R7 addendum (2026-11-25) — package unchanged, re-verified on the current tree

- **No migration, baseline, backfill or checksum file was added or edited** in R7; the chain is still **82** files ending at `20261112060000_public_read_admin_helper_isolation.sql`.
- `node supabase/tests/migration_manifest.mjs` → `PASS manifest verified: baseline + 82 migrations, unique versions, sha256 match` (exit 0).
- `bash supabase/tests/run_local_validation.sh` on a fresh throwaway PostgreSQL 17.11 cluster → **exit 0**, verdict `ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, no double booking)`; §5k direct-API negative suite **20/20**; §6 two-guest last-unit race still `SEAT_TAKEN_BY_ANOTHER_GUEST` with 0 double allocations.
- R7's only server change (`src/server/apiRouteNotFound.ts`, D-23) is HTTP routing, not schema. It does not touch SQL, RLS, grants or RPCs, and the rehearsal/§5k results above are from the same tree.
- **Hosted ledger remains unverified and untouched.** Last authorised reading in-tree is still 74 rows / 8 pending at 2026-11-24, which is stale against 82 local files. Gate 1 of `BOOKOURSPACE_OWNER_APPROVAL_CHECKLIST.md` is the exact read-only procedure.
- **Rehearsal limits, unchanged:** the local cluster is not Supabase, so hosted roles (`authenticated`, `service_role`, `supabase_admin`), hosted grants, Storage policies and the hosted Postgres extension set are replayed, not verified. Hosted RLS needs two synthetic accounts (Gate 3).
