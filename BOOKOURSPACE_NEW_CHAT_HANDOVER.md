# BookOurSpace — New Chat Handover

**Written:** 2026-11-25 (IST)
**Purpose:** everything a new conversation needs to continue without guessing paths, branches, project refs or migration state.
**Verified against:** HEAD `2a270eea9db7964c474b60f6169e68422fd8a13e` (*feat: implement universal shared location picker across all 5 modules*) on 2026-11-25, with R16 independent runtime verification completed on the dirty worktree. R16 results are **local validation evidence, not production deployment evidence**. No commit, push, deploy, reset, checkout, stash, clean, or hosted Supabase/production operation was performed by R16.

---

## 1. Repository

| Item | Verified value |
| --- | --- |
| Absolute path | `/Users/aa/Downloads/bookourspace-react` |
| Git branch | `feat/universal-gps-tracking` — tracks `origin/feat/universal-gps-tracking`; **ahead 1, behind 0** (local HEAD `2a270ee`, origin tip `dcb4c2a`) |
| HEAD | `2a270ee` — *feat: implement universal shared location picker across all 5 modules* |
| Pushed tip | `dcb4c2a` — *fix(server): answer JSON 404 for unmatched API routes* (origin) |
| R16 evidence docs | `BOOKOURSPACE_DEFECT_REGISTER.md` §R16, `BOOKOURSPACE_FINAL_REGRESSION_REPORT.md` §R16 |
| Worktree | **dirty by design** — 40 changed paths preserved (23 modified, 17 untracked including R16 fixes/tests/docs); see §1.1 and `git status` for the live split |
| Stashes | 2 pre-existing (`stash@{0}` final-dev merge, `stash@{1}` checkpoint before image-loading fix) — untouched |
| Other checkouts on this machine | `/Users/aa/Projects/bookourspace-aistudio` is a **different checkout** of the same product. Do not confuse it with this one. |

### 1.1 Working-tree changes (all preserved, none committed by the audits)

Two commits were made by the first mission: `cd5a498` (application + E2E fixes, the first round) and `f6c36ac` (migration manifest review record). Two more were made afterwards by the concurrent development session and were **pushed to `origin` after the R9 audit** (`f6c36ac..dcb4c2a`, verified in sync): `89204f5` (catalog skeletons during first hydration — `src/context/MarketplaceContext.tsx`, `src/lib/sectionExperiences.ts`, `src/components/sectionChrome.tsx`, `src/App.tsx`) and `dcb4c2a` (JSON 404 for unmatched `/api` routes — `server.ts`, `src/server/apiRouteNotFound.ts`, `tests/api-route-not-found.test.mjs`). The file lists below were written against `f6c36ac`; treat them as orientation only and read `git status` for the live split — several of the files they call uncommitted were subsequently committed by those two commits.

Modified:

```
REACT_RECOVERY_GATE_R3_INDEPENDENT_RELEASE_AUDIT.md   (R3 audit report)
App.tsx                                               (a11y: live-notifications dialog semantics + focus)
src/hooks/useDialogFocus.ts                           (NEW: modal focus/Escape/restore helper)
src/components/ListingDetailModal.tsx                 (a11y: dialog semantics + close button)
src/components/MoreCategoriesSheet.tsx                (a11y: dialog semantics + close button)
src/components/NotificationsCenter.tsx                (a11y: dialog semantics + close button)
src/components/PaymentModal.tsx                       (a11y: dialog semantics + close button)
src/components/PostListingWizard.tsx                  (a11y: dialog semantics + close button)
src/components/QuickBookChatAssistant.tsx             (a11y: send button on mobile)
src/components/SettingsScreen.tsx                     (a11y: back button)
src/components/SuperAppBentoHomeHub.tsx               (a11y: clear search + voice)
src/components/UniversalObjectEditorModal.tsx         (a11y: dialog semantics + close button)
src/components/VoiceSearchModal.tsx                   (a11y: dialog semantics + close + mic toggle)
src/components/CraftoTopServicesBar.tsx               (a11y: clear-search, voice, close-menu names)
src/components/EditProfileScreen.tsx                  (a11y: back button name)
src/components/pg/PgStyleThreeDetail.tsx              (a11y: focus trap, Escape stays in the PG section)
tests/interactive-accessible-names.test.mjs           (extended static guard)
e2e/accessibility-controls.spec.ts                    (NEW: rendered a11y assertions, 6 tests)
```

Untracked:

```
tests/interactive-accessible-names.test.mjs           (focused regression test)
BOOKOURSPACE_PRODUCTION_MISSION_REPORT.md
BOOKOURSPACE_DEFECT_REGISTER.md
BOOKOURSPACE_SECURITY_TEST_REPORT.md
BOOKOURSPACE_MIGRATION_READINESS.md
BOOKOURSPACE_FINAL_REGRESSION_REPORT.md
BOOKOURSPACE_PRODUCTION_DEPLOYMENT_GUIDE.md
BOOKOURSPACE_FINAL_GO_NO_GO.md
BOOKOURSPACE_NEW_CHAT_HANDOVER.md   (this file)
```

The concurrent session also left two files of its own in this tree — do not revert them:

```
supabase/tests/run_local_validation.sh                   (adds section 5k: Node direct-API negative suite)
tests/schema-application-contract.test.mjs               (new: migration/schema application contract)
e2e/loading-states.spec.ts                              (new; appeared after this round's full browser run, so not in the 136 figure)
```

`supabase/migrations/` itself is **clean**: no migration file has been edited, the manifest and checksum inventory are committed in `f6c36ac`, and all 82 hashes verify. A second agent session works in this same checkout. Re-check `git status` and `git rev-parse HEAD` before starting; if either moved, re-run §5.

## 2. Supabase

| Item | Verified state |
| --- | --- |
| Development project ref | **`obkfgxjzlscungkhbyvq`** (project “React”, org `xmdplhsezwoxmoxkciow`) — read from `supabase/.temp/linked-project.json` |
| CLI link | **linked** in this repository (`supabase/.temp/linked-project.json`, gitignored). No `supabase/config.toml` exists, so `supabase start`/local stack is not configured; the harnesses provision PostgreSQL directly. |
| Supabase CLI | `2.117.0` at `/Users/aa/.local/bin/supabase` (a newer release exists; not upgraded) |
| Local PostgreSQL | **17.11 (Homebrew)**, `psql`/`initdb`/`pg_ctl` at `/opt/homebrew/bin` — same major version as the development project |
| Docker | installed but daemon not running (not needed) |
| Migration directory | `supabase/migrations/` — **82** `.sql` files, all tracked, highest version `20261112060000` |
| Baseline / backfill | `supabase/schema_and_rls.sql`, `supabase/backfill_existing_google_profiles.sql` |
| Manifest | `supabase/MIGRATION_MANIFEST.json` (+ `migrations.sha256`) — **PASS**, committed in `f6c36ac`. 82 entries, unique 14-digit versions, ascending order, every `bytes`/`sha256` matches its file, checksum inventory 82/82 OK, review record `migrationCount: 82` (attestation dated 2026-11-25) |
| Hosted migration ledger | **unknown / stale — not queried.** Last authorized read-only reading (2026-11-24) was 74 ledger rows (1 synthetic baseline + 73 real versions), newest `20261108150000`, **8 pending** against the then-current chain. The tree now has 82 real migrations, so **at least 9 are not evidenced as applied**. The R3 audit did not re-check the ledger; a re-read needs owner approval. |
| Hosted production project identity | **unknown** — never determined, never contacted |
| Hosted writes in this mission | **none** (no `link`, `db push`, `migration up`, dump, restore, or credential use) |

⚠️ The manifest attestation describes a **local** review and a **local** rehearsal. It does not claim, and must not be read as, 82 migrations applied to the hosted database.

## 3. Database connection guidance (safe, no secrets)

**Local test database (recommended):**

```bash
cd /Users/aa/Downloads/bookourspace-react
npm run dev:local          # throwaway loopback cluster + demo catalog, then the app
```

* Prints the connection string in the shape
  `postgres://postgres@127.0.0.1:<port>/bookourspace_dev?sslmode=disable` — loopback, `trust` auth, **no password**, disposable.
* Default port `55440`; override with `BOS_DEV_DB_PORT` and `BOS_DEV_DB_DATA_DIR`.
* The script pins `LC_ALL=C`/`LANG=C`; PostgreSQL 17 otherwise aborts with *postmaster became multithreaded during startup*.
* Read-only inspection:

```bash
psql "postgres://postgres@127.0.0.1:55440/bookourspace_dev?sslmode=disable" -c "\dt"
psql "..." -c "select count(*) from public.venue_bookings;"
```

**Isolated, self-cleaning alternatives:**

* `bash supabase/tests/run_local_validation.sh` — own cluster, baseline + all 82 migrations, security/booking SQL suites, Node HTTP integration.
* `bash supabase/tests/run_classes_ui_e2e.sh` — own cluster + real Express server + opt-in browser journeys.

**Hosted development inspection (read-only, only with owner authorisation):** `SELECT`-only catalog/ledger reads with credentials the owner holds in their own secret store. No `supabase db push`, no `migration up`, no dumps or restores.

**Environment variable NAMES (never paste values into chat or commit them):**

```
APP_URL
BOS_LISTINGS_DATABASE_URL
BOS_SERVER_HMAC_SECRET
BOS_BOOKING_QR_SECRET
BOS_STRICT_PRODUCTION_MODE
SUPABASE_SECRET_KEY
VITE_SUPABASE_URL
VITE_SUPABASE_PROJECT_ID
VITE_SUPABASE_PUBLISHABLE_KEY
VITE_GOOGLE_CLIENT_ID
GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
GOOGLE_MAPS_PLACES_API_KEY
GEMINI_API_KEY
RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET
BOS_UPI_MERCHANT_NAME / BOS_UPI_MERCHANT_VPA
BOS_PAYMENT_SANDBOX / BOS_PAYMENT_SANDBOX_SECRET
EMAIL_PROVIDER / EMAIL_FROM
WHATSAPP_PROVIDER / WHATSAPP_ACCESS_TOKEN
```

Full list with comments: `.env.example`. Secrets live in `.env.local` / the owner’s secret store — do not print, read aloud or commit them.

⚠️ **Never treat `obkfgxjzlscungkhbyvq` as production.** It is the development project. Production identity is unknown; do not point production tooling at any ref until the owner states it explicitly.

## 4. Application

| Item | Value |
| --- | --- |
| Runtime | Node 26.7.0 (Bun 1.4.4 also available), ESM TypeScript |
| Start (dev) | `npm run dev` (Express + Vite middleware, `PORT` default 3000) |
| Start with local DB | `npm run dev:local` (recommended) |
| Preview helper | `npm run dev:3010` / `npm run dev:ensure` (port 3010) |
| Production build | `npm run build` → `dist/` |
| Start built app | `npm start` (`tsx server.ts`) |
| API entry point | `server.ts` (mounts `src/server/*.ts`: `stayHostApi`, `venueBookingsApi`, `platformApi`, `serviceBookingApi`, …) |
| Frontend entry | `src/main.tsx` → `src/App.tsx`; modules under `src/components/`, `src/modules/` |
| Unit tests | `npx tsx --test --test-concurrency=1 tests/*.test.mjs` (= `npm test`) |
| Lint | `npm run lint` (= `tsc --noEmit`) |
| DB/API tests | `npm run test:db` (= `run_local_validation.sh`) |
| Browser tests | `LC_ALL=C BOS_PLAYWRIGHT_PORT=<free port> npx playwright test --project=chromium` (`npm run e2e` also works; the script sets the locale) |
| Session-gated browser tests | `bash supabase/tests/run_classes_ui_e2e.sh` |

Playwright serves the **built `dist/`** bundle: run `npm run build` after any source change before a browser run. Ports 4589/4593/4595/4597 and 4547 have been used by other tools on this machine — pick a free `BOS_PLAYWRIGHT_PORT`.

## 5. Final quality state (re-run these before trusting this document)

| Gate | Result | Command |
| --- | --- | --- |
| TypeScript / lint | PASS | `npm run lint` |
| Unit | 475 tests · 457 pass · 0 fail · 18 skipped | `npm test` |
| API/DB + migration rehearsal | PASS (exit 0) — baseline + **82 migrations applied in filename order**, `ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, no double booking)`; section 5k direct-API suite **20/20** | `npm run test:db` |
| Manifest | PASS (82 migrations, unique versions, sha256 match, review record 82) | `node supabase/tests/migration_manifest.mjs` |
| Build | PASS | `npm run build` |
| Chromium E2E (full) | 136 passed · 0 failed · 27 skipped | `LC_ALL=C BOS_PLAYWRIGHT_PORT=<free> npx playwright test --project=chromium` |
| Rendered accessibility | 6 passed · 0 failed (dialog roles, computed names, focus trap, Escape, focus restore) | `LC_ALL=C E2E_BASE_URL=<own server> npx playwright test e2e/accessibility-controls.spec.ts --project=chromium` |
| Session-gated E2E | 19 passed · 0 failed + Firefox/WebKit surfaces | `bash supabase/tests/run_classes_ui_e2e.sh` |
| Route/authorization audit | PASS, no shadowed or unguarded mutation | `node scripts/audit-duplicate-routes.mjs` |

**Measurement provenance.** Unit (475/457/0/18, grown from 473/455 by the new `tests/interactive-accessible-names.test.mjs`) and Chromium E2E (130/0/27) were measured on **this working tree**, i.e. including the uncommitted accessibility edits listed in §1.1. Commits `cd5a498` and `f6c36ac` changed no code relative to what was tested (the 9 application/spec files were already in that tree, and the manifest commit is documentation only), so the numbers still describe the current tree. They were **not re-run** after the commits. The DB rehearsal was re-run fresh on 2026-11-25 during the manifest review: log `.local/manifest-review-rehearsal.log` (gitignored), exit 0.

Evidence: `BOOKOURSPACE_FINAL_REGRESSION_REPORT.md`, `BOOKOURSPACE_SECURITY_TEST_REPORT.md`, `BOOKOURSPACE_MIGRATION_READINESS.md`, `BOOKOURSPACE_DEFECT_REGISTER.md`.

**Remaining defects:** none open in application code (11 fixed across two rounds, plus one provenance record). **Release blockers:** all non-code — hosted DB state, production identity, restore point, credential decision (see `BOOKOURSPACE_FINAL_GO_NO_GO.md`).

## 6. What is already done — do not repeat

1. Do **not** re-audit the eleven fixed defects; the register holds root cause, fix and evidence.
2. Do **not** rewrite migrations or regenerate the manifest — it is verified and committed for the current 82 files (`f6c36ac`), and the review record covers them.
3. Do **not** re-run the full browser suite “to check”: it passed 130/0/27 on this tree; re-run only if the tree changes or the uncommitted a11y edits are committed.
4. Do **not** revert the Style-3 classes contracts, the Mumbai demo PG listing, the proportional back-to-top threshold, the locale pinning, the new `aria-label` attributes, or the dialog focus helper. `useDialogFocus(..., { closeOnEscape: false })` on the PG detail is deliberate: the PG section already closes it on Escape, and double-handling closed the whole section.
5. Do **not** commit, push or reset on the basis of this document — further Git actions are an owner decision.

## 7. Exact next actions for the new conversation

1. `git status` + `git rev-parse HEAD`; if the tree moved, re-run `npm run lint`, `npm test` and the browser suite.
2. Run the **final clean regression** once the other session’s uncommitted `src/` edits settle (or are committed), so the green result corresponds to a committed state.
3. Read `BOOKOURSPACE_FINAL_GO_NO_GO.md` §2 and get the owner’s answers to the five hosted gates.
4. If hosted work is authorised: reconcile the ledger read-only (expect ≥9 pendings against the 82-file chain), then follow `BOOKOURSPACE_MIGRATION_READINESS.md` §6 (forward-only, stop-and-verify).
5. If a deploy is authorised: follow `BOOKOURSPACE_PRODUCTION_DEPLOYMENT_GUIDE.md` (env names, smoke plan, rollback).
6. Refresh this handover with the new HEAD after any further commit.
7. Optional coverage gaps: venue restart persistence, services-booking fixtures, real-stays feed, AI Studio media variant, screen-reader pass over the newly labelled controls.

## 8. Actions that require the owner’s explicit approval

* Connecting to any hosted Supabase project (even read-only).
* Applying migrations, creating or restoring any backup/archive.
* Rotating, testing or removing any credential or database role.
* Creating a Git commit, merge, push, reset or stash of this work.
* Deploying the build or changing DNS/domains.
* Deleting anything in the hosted environment.

---

## 9. R4 addendum (2026-11-25, supersedes §1.1 and §5 counts)

**Git state is unchanged:** HEAD `f6c36ac`, branch `feat/universal-gps-tracking`, nothing committed, pushed, reset or stashed in R4. The uncommitted work is the concurrent accessibility round plus two files added by R4.

**Working tree (15 modified, 5 untracked):**

```
M  REACT_RECOVERY_GATE_R3_INDEPENDENT_RELEASE_AUDIT.md
M  src/App.tsx                              (live notifications dialog: role/aria + hook)
M  src/components/CraftoTopServicesBar.tsx  (clear search / voice / close menu labels)
M  src/components/EditProfileScreen.tsx     (back label)
M  src/components/ListingDetailModal.tsx    (dialog semantics + hook + close label)
M  src/components/MoreCategoriesSheet.tsx
M  src/components/NotificationsCenter.tsx
M  src/components/PaymentModal.tsx
M  src/components/PostListingWizard.tsx
M  src/components/QuickBookChatAssistant.tsx
M  src/components/SettingsScreen.tsx
M  src/components/SuperAppBentoHomeHub.tsx
M  src/components/UniversalObjectEditorModal.tsx
M  src/components/VoiceSearchModal.tsx
M  src/components/pg/PgStyleThreeDetail.tsx (closeOnEscape:false, back-button initial focus)
M  supabase/tests/run_local_validation.sh   (new §5k direct-API security suite)

?? src/hooks/useDialogFocus.ts                 (maximized dialog focus/Escape hook)
?? e2e/accessibility-controls.spec.ts          (6 rendered a11y tests)
?? tests/interactive-accessible-names.test.mjs (2 source-level name assertions)
?? tests/schema-application-contract.test.mjs  (2 schema↔query contract assertions)
?? BOOKOURSPACE_*.md                           (mission documents)
```

**Measured state (whole working tree, 2026-11-25):**

| Gate | Result |
| --- | --- |
| `npm run lint` | PASS (exit 0) |
| `npm test` | 483 tests · 465 pass · 0 fail · 18 skipped |
| `bash supabase/tests/run_local_validation.sh` | exit 0 — 82 migrations, `ALL CHECKS PASSED`, §5k security suite 0 failures |
| `npm run build` | PASS (1.1 s) |
| `LC_ALL=C BOS_PLAYWRIGHT_PORT=<free> npx playwright test --project=chromium` | 135 passed · 0 failed · 27 skipped · 1 flaky (163 collected; the flaky was a Playwright trace-flush ENOENT at `context.close`, focused rerun 12/12) |
| `node supabase/tests/migration_manifest.mjs` | PASS (82, sha256 match) |

**Committed baseline for comparison:** a pristine `f6c36ac` worktree measured lint 0, unit 473/455/0/18, DB rehearsal 82 migrations exit 0, build 0, Chromium 130/0/27 (157 collected).

**Performance snapshot (local, 2026-11-25):** production build `dist` 17 MB total, JS 7.1 MB raw across lazy chunks (largest `index-*.js` 504 KB raw / 147 KB gzip), CSS 468 KB raw / 56 KB gzip. Express on loopback, no database configured: `/` TTFB median 4.0 ms (14.5 KB), `/api/health` median 0.9 ms, `/health/live` median 0.6 ms (10 samples each). These are localhost numbers and do not include network, CDN or database time.

**Loading states:** every lazy module has a `role="status"` Suspense fallback (`Loading PGs…`, `Loading classes…`, `Loading services…`, `Loading stays…`); PG and Services render `SkeletonGrid` while `state === 'loading'`; stays render `animate-pulse` placeholders. `e2e/app.smoke.spec.ts` asserts the loading status clears for all four. No rendered test asserts the skeleton *appears*, so that remains unverified.

**Next actions:** the uncommitted accessibility round still needs the owner's approval before any commit. After it is committed, refresh this handover with the new HEAD and re-run only the affected gates.


---

## 9. R5 addendum (2026-11-25) — supersedes the R5-relevant counts above

**Tree.** Still `f6c36ac` on `feat/universal-gps-tracking`; nothing committed, pushed or deployed. The uncommitted set is the R4 accessibility work **plus** the R5 loading-state fix: `src/context/MarketplaceContext.tsx`, `src/App.tsx`, `playwright.config.ts`, `tests/preview-isolation.test.mjs` (updated assertion), new `e2e/loading-states.spec.ts`, and the report files. Re-run `git status --porcelain` before trusting any file list here.

**Green gates on this tree.** lint 0; unit 483/465/0/18; build 0; `run_classes_ui_e2e.sh` **ALL CHECKS PASSED** (classes, movies, venue, Firefox/WebKit, restart); `run_services_ui_e2e.sh` **ALL CHECKS PASSED**; Chromium full **144 passed / 0 failed / 29 skipped** (173 collected, exit 0); loading spec 2/2 with `BOS_E2E_NO_DEMO=1`.

**Loading behaviour changed.** `MarketplaceContext.isCatalogLoading` now drives real skeletons in PG and Services for a production build whose catalog has not answered yet. If you touch that context, keep the `finally` that clears hydration on both success and failure, or an offline start leaves a permanent skeleton.

**Accessibility-tree spec.** The concurrent session’s `e2e/accessibility-tree.spec.ts` (8 tests: landmarks, heading order, image alts, named controls, live regions, dialog snapshot, keyboard order) is part of the 173-test run. It exposed and now pins the heading-order fix in D-17; the focused accessibility pair runs 14/14.

**Skips are reconciled** in `BOOKOURSPACE_FINAL_REGRESSION_REPORT.md` §R6: the session suites plus `BOS_E2E_NO_DEMO=1` executed every synthetic-data scenario, and R6 executed the two that used to be blocked — `_stay2_cloud_smoke` (1/1, against the local 5173 stays catalog, after its assertions were modernized to the shipped Stay 2 surface) and the AI Studio Storage-signing variant (1/1, `BOS_E2E_AI_STUDIO=1`). Only `stays-real` (needs an authorised real feed) remains unexecuted, plus the permanently gated Movies cancellation test that has no booking path.

**Performance.** Built-bundle first load measured at 80 ms DCL / 219 ms load / 504 KB (144 KB entry chunk); no demonstrated bottleneck, so no optimisation was applied.

**Owner gates.** Unchanged and untouched — see `BOOKOURSPACE_OWNER_APPROVAL_CHECKLIST.md` for the exact four approvals, commands and evidence to collect.

---

## 10. R7 addendum (2026-11-25) — HEAD moved; one commit exists

**Git reality.** Branch `feat/universal-gps-tracking`, HEAD **`89204f5`** (*fix(marketplace): show catalog skeletons during the first hydration*), parent `f6c36ac`. That loading-state commit is the only commit this session made and it was explicitly requested; it contains `src/context/MarketplaceContext.tsx`, three loading hunks of `src/App.tsx`, `playwright.config.ts`, `tests/preview-isolation.test.mjs` and `e2e/loading-states.spec.ts`. **Nothing was pushed.**

**Still uncommitted** (concurrent-session work + reports + R7): 26 modified tracked files (accessibility anchors/dialog hook, static compression in `server.ts`, safe-image and cloud-smoke specs, `supabase/tests/run_local_validation.sh`, `REACT_RECOVERY_GATE_…md`, …), the new `src/server/staticAssets.ts`, `src/server/apiRouteNotFound.ts`, `tests/static-compression.test.mjs`, `tests/schema-application-contract.test.mjs`, `tests/interactive-accessible-names.test.mjs`, `tests/api-route-not-found.test.mjs`, `e2e/accessibility-*.spec.ts`, and all `BOOKOURSPACE_*.md` reports. Run `git status --porcelain` before trusting any list.

**R7 gates on this exact tree.** lint 0; unit **486/468/0/18**; build 0; full Chromium **145 passed / 0 failed / 29 skipped** (174 collected, exit 0, 6.7 m, port 4993); `run_local_validation.sh` ALL CHECKS PASSED (82 migrations, §5k 20/20); manifest PASS (82, sha256); `run_classes_ui_e2e.sh` and `run_services_ui_e2e.sh` both ALL CHECKS PASSED; `npm audit` 0 both modes.

**New in R7.** D-23 fixed: unmatched `/api/*` now returns JSON 404 `API_ROUTE_NOT_FOUND` (`src/server/apiRouteNotFound.ts`, mounted before static/SPA) instead of the SPA document with 200. Do not remove that mount or move it below the static middleware; `tests/api-route-not-found.test.mjs` pins the behaviour.

**Known environment trap (not a product failure).** A full Playwright run can fail with `browserContext.close: ENOENT … .playwright-artifacts-0/traces/…` when another Playwright process starts in this checkout: each process deletes `test-results/` at startup, and second-session clusters (`/tmp/bookourspace-playwright-db-4647`, `…-4648`) were resident during the R7 run that failed this way. The test body passed; a focused `--retries=0` rerun and the next full run were clean. If you see it, re-run rather than investigating the app — but still report it truthfully.

**Unchanged:** no hosted database connection, no credential use, no migration apply, no deploy, no push. Owner gates 1–4 in `BOOKOURSPACE_OWNER_APPROVAL_CHECKLIST.md` are still `NOT STARTED`.
