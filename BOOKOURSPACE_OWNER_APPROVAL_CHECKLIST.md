# BookOurSpace — Owner Approval Checklist (R9)

**Date:** 2026-11-25
**Tree:** `feat/universal-gps-tracking` @ `dcb4c2a` — 2 commits ahead of `origin` (`f6c36ac`), unpushed — plus the uncommitted accessibility, loading-state and static-asset work. Nothing committed, pushed or deployed by the audits.
**Status of every gate below: NOT STARTED.** Each one needs the owner's explicit approval, a guarded read-only credential where possible, and a recorded result. None was attempted in this mission, and none may be inferred from the local green results.
**Local evidence that is already in place (R9, 2026-11-25):** lint/tsc 0, unit 486/468/0/18, build 0, migration manifest PASS (82 migrations, sha256 match), full Chromium 145 passed / 0 failed / 29 skipped (exit 0), loading skeletons 2/2 under `BOS_E2E_NO_DEMO=1`, accessibility tree + media rendering across Chromium/Firefox/WebKit 26 passed / 1 skipped, PostgreSQL 17 rehearsal ALL CHECKS PASSED (§5k 20/20), `npm audit` and `npm audit --omit=dev` 0. See `BOOKOURSPACE_FINAL_REGRESSION_REPORT.md` §R9.

Production stays **NO-GO** until gates 1–4 all pass and are signed off.

---

## Gate 1 — Hosted ledger reconciliation (read-only)

**Why:** the in-tree last reading is 74 hosted history rows against 82 local migration files. An apply is only safe when the hosted history is a clean prefix of the local apply order.

**Approval needed:** permission to connect **read-only** to the approved development project `obkfgxjzlscungkhbyvq` and to read its migration history.

**Credential:** a read-only role for that project, supplied by the owner through the secret store. Do not paste it into chat, a file in this repo, or a shell history that is captured.

1. Compare local files with hosted history (target-guarded, read-only):

   ```bash
   BOS_DEV_DATABASE_URL='postgres://<readonly-role>@<host>:5432/postgres' \
   BOS_DEV_CONFIRM=obkfgxjzlscungkhbyvq \
     bash supabase/tests/compare_migration_history.sh
   ```

2. Export the hosted history as JSON (`supabase migration list`, or the dashboard export) and reconcile it against the pinned local manifest — this tool contacts nothing:

   ```bash
   node supabase/tests/migration_history_reconcile.mjs --remote /secure/path/hosted-history.json
   ```

   Exit 0 = reconcilable; exit 1 = drift, unknown or out-of-order version; exit 2 = bad input. `--self-test` proves the checker itself.

3. Produce the pending set: local versions not present in hosted history, in ascending order, with SHA-256 of each file.

**Evidence to keep:** both command outputs, the JSON used, the pending-version list, and the SHA-256 manifest line for every pending file.
**Stop condition:** drift, an unknown hosted version, or any version whose local file hash differs from the apply manifest. Do not `supabase migration repair`.

---

## Gate 2 — Recovery point verification (restore rehearsed)

**Why:** no restore point may be taken or claimed under the standing restrictions, and an untested backup is not a recovery point.

**Approval needed:** permission to create an encrypted backup of the development project and to restore it into an isolated local cluster.

1. Create the guarded, encrypted backup of the approved target:

   ```bash
   bash supabase/tests/run_dev_backup.sh
   ```

   (The retired `scripts/backup_database.sh` fails loudly on purpose; the production path is `supabase/tests/backup_production_readonly.sh` and must not be used for the development project.)

2. Verify the backup **without touching any hosted database** — checksum, isolated restore, object-count comparison, then automatic cleanup:

   ```bash
   bash scripts/verify_backup_restore.sh <backup-directory>
   ```

3. Record the provider-side recovery window (PITR or snapshot retention) and its timestamp, and state plainly whether a point-in-time restore has ever been rehearsed.

**Evidence to keep:** `SHA256SUMS` verification output, restore object-count comparison, backup directory name and timestamp, PITR window and owner confirmation, and the date of the last successful restore rehearsal.
**Stop condition:** checksum mismatch, restore failure, object-count divergence, or no evidenced recovery window → no production write of any kind.

---

## Gate 3 — Hosted RLS validation (two synthetic accounts, restored copy preferred)

**Why:** every RLS assertion so far ran on a disposable local cluster. Hosted policies, grants and role membership are unverified, and two-account isolation has never been exercised on hosted.

**Approval needed:** permission to run the authenticated security suite against a **restored copy of the development database** (preferred) or the development project itself — never production with real customer data.

**Credential:** a connection string for that disposable/restored target, supplied through the secret store.

1. Run the authenticated cross-business suite, which seeds clearly synthetic providers/admins and asserts that one provider cannot read or mutate another's rows:

   ```bash
   BOS_LISTINGS_DATABASE_URL='postgres://<role>@<restored-host>:5432/postgres' \
     npx tsx --test tests/live-edit-backend-security.integration.test.mjs
   ```

   It writes synthetic fixtures and flips roles, so it must not be pointed at production or at any database holding real accounts.

2. Run the authenticated RPC audit against the same target:

   ```bash
   psql "$BOS_LISTINGS_DATABASE_URL" -v ON_ERROR_STOP=1 \
     -f supabase/tests/authenticated_rpc_security_audit_test.sql
   ```

3. Two-account isolation, recorded explicitly: sign in as synthetic account A, confirm every list/read returns only A's rows; attempt B's identifiers directly (by id) and confirm 0 rows / 403; confirm the same for mutations and for files.

**Evidence to keep:** suite output with pass/fail counts, RPC audit output, the list of policies on each touched table, and the recorded two-account attempts with their responses.
**Stop condition:** any cross-account read, any unauthenticated mutation, or any policy missing on a table the API addresses.

---

## Gate 4 — Deployment (staging/dev first, production only after gates 1–3)

**Approval needed:** separate, explicit approval for the target environment and for the apply. Approval of gates 1–3 is not approval to deploy.

1. **Preconditions signed:** gate 1 reconcilable, gate 2 restore rehearsed, gate 3 RLS verified, credential decision recorded, exact target project confirmed.
2. **Build and offline checks on the exact commit to ship:**

   ```bash
   npm run lint && npm test && npm run build
   node scripts/migration-dry-run.mjs --plan
   ```

3. **Environment variables:** names only, values in the owner's secret store — see `BOOKOURSPACE_PRODUCTION_DEPLOYMENT_GUIDE.md` §2. `SUPABASE_SECRET_KEY` is server-only and must never appear in a `VITE_*` variable.
4. **Apply the pending migrations in ascending order**, with stop-and-verify between files; no `migration repair`, no re-running an applied file, no rewriting an applied migration.
5. **Smoke plan:** `BOOKOURSPACE_PRODUCTION_DEPLOYMENT_GUIDE.md` §5, executed and recorded with status codes and bodies.
6. **Read-only hosted verification** after the apply:

   ```bash
   BOS_HOSTED_READONLY_DSN='postgres://<readonly>@<host>:5432/postgres' \
   BOS_HOSTED_VERIFY_APPROVED=obkfgxjzlscungkhbyvq \
     bash supabase/tests/run_hosted_builder_verification.sh
   ```

7. **Rollback:** `BOOKOURSPACE_PRODUCTION_DEPLOYMENT_GUIDE.md` §6 — decide the trigger and owner before the apply, not after a failure.

**Evidence to keep:** commit SHA shipped, build artefact hash, migration list with per-file result, smoke output, hosted verification output, rollback decision and trigger.
**Stop condition:** any migration failure, any smoke failure, or any ambiguity about the target project → stop and restore from gate 2's verified point.

---

## Signature block

| Gate | Owner approval (name/date) | Result | Evidence location |
| --- | --- | --- | --- |
| 1. Hosted ledger reconciliation | | | |
| 2. Recovery point verified | | | |
| 3. Hosted RLS validation | | | |
| 4. Deployment | | | |

**Current recommendation:** the application code and migration package are locally green. Hosted database state, recovery, RLS and production identity remain unverified, so production is **NO-GO**. Deploy to a staging/dev target first, with the gates above closed and recorded.

---

## R6 note (2026-11-25) — local work is complete; these approvals are unchanged

All locally actionable remediation is finished and green (see `BOOKOURSPACE_FINAL_REGRESSION_REPORT.md` §R6). The four gates above are the complete remaining set; nothing else blocks production release.

| Gate | Exact approval the owner must give | What is needed with it |
| --- | --- | --- |
| 1. Hosted ledger reconciliation | Permission to connect **read-only** to the approved development project `obkfgxjzlscungkhbyvq` and read `supabase_migrations.schema_migrations` | A read-only DB role supplied through the secret store (never pasted in chat), plus `BOS_DEV_CONFIRM=obkfgxjzlscungkhbyvq` for `supabase/tests/compare_migration_history.sh` |
| 2. Recovery point | Approval to verify that a restorable backup exists **and** to rehearse a restore into an isolated copy | Access to the backup/PITR inventory, a target for the rehearsal, and an agreed RPO/RTO to record |
| 3. Hosted RLS validation | Approval to create **two synthetic** auth users (customer + provider) on the restored copy or dev project and run the RLS matrix against them, then delete them | Hosted project access; synthetic emails must not be real customer data |
| 4. Deployment | Explicit go-ahead for a **staging/dev** deploy first, and a separate go-ahead for production only after gates 1–3 pass | Production identity/credentials: Supabase URL + publishable key + service-role key, `BOS_SERVER_HMAC_SECRET` (≥32 chars), `BOS_LISTINGS_DATABASE_URL` (TLS, non-loopback), `APP_URL`, payment-provider live keys, DNS/domain, and confirmation that the production payment project is the intended one (**production project UNCONFIRMED today**) |

Two product decisions were listed in R6; one is now closed and only one is still the owner's:

1. **Real verified-stay feed authorization** — `e2e/stays-real.spec.ts` cannot run on synthetic inventory; it needs an authorised real feed (or an explicit decision to keep it permanently gated).
2. **Venues agenda presentation (D-22) — RESOLVED in R6b.** The venues section now renders `VenueAgendaView` for its locked `'agenda'` style, under the existing “All Venues & Halls” heading and filters and over the same filtered listings; the dead lazy import was removed and the agenda-scoped image assertions were restored. No approval is needed unless the owner wants the card grid back instead, which would mean lifting the venues style lock.

Credential rotation, hosted data access and deployment were not performed, attempted or simulated in R6.

---

## R7 note (2026-11-25) — no gate moved

R7 re-verified the local package on the current tree (`feat/universal-gps-tracking` @ `89204f5` plus uncommitted concurrent work): lint 0, unit 486/468/0/18, build 0, full Chromium 145/0/29 exit 0, manifest PASS (82, sha256), `run_local_validation.sh` ALL CHECKS PASSED, `npm audit` 0 in both modes. It also closed one more application defect (D-23, unmatched `/api/*` now answers JSON 404 instead of the SPA document).

**The four gates above are still `NOT STARTED`, and the approvals they need are unchanged.** R7 made no hosted connection, read no credential, took no backup, restored nothing and deployed nothing. Specifically still outstanding:

1. **Gate 1** — read-only hosted ledger reconciliation against `obkfgxjzlscungkhbyvq` (in-tree last reading 74 rows / 8 pending, stale against 82 files).
2. **Gate 2** — a verified restore point *and* a rehearsed restore; no backup exists in this mission's evidence.
3. **Gate 3** — hosted RLS with two synthetic accounts (customer + provider) and direct-id isolation attempts.
4. **Gate 4** — explicit staging deployment approval, then a separate production approval with a confirmed production Supabase project (**still UNCONFIRMED**), production payment credentials and DNS.

One product decision remains the owner's: the real verified-stay feed for `stays-real.spec.ts` (or a decision to keep it permanently gated).

D-22 is resolved and needs no decision unless the owner wants the showcase card grid back instead of the agenda rows, which would mean lifting the venues style lock. The agenda was then inspected as a rendered surface at 1440×900 and 390×844 (R8, 2026-11-25); four demonstrated defects were fixed (duplicate `h1` outline D-24, detached price unit D-25, phone-width title/header layout D-26, detail-dialog keyboard dismissal D-27) and the final-tree gates are recorded in `BOOKOURSPACE_DEFECT_REGISTER.md` §R8: lint 0, unit **486/468/0/18**, build 0, manifest **82 + sha256**, full Chromium **145/0/29**, PostgreSQL 17 rehearsal **ALL CHECKS PASSED**.

None of gates 1–4 is satisfied by this local round, and none was attempted.
