# BookOurSpace — Final Regression Report

**Date:** 2026-11-25 · **Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking` · **HEAD:** `f6c36ac73bc461fbec625efc8774a6bfb5cb5a35` (*docs(migrations): record the 2026-11-25 82-migration review attestation*; parent `cd5a498` holds the UI/fixture fixes)
**Tree snapshot verified here:** `git stash create` → `c4e9725d56554b9b4279b7d58ce7c5e5d6956173` at the end of the second round. The third round (rendered accessibility: dialog hook, header labels, browser a11y spec) was verified on the live working tree afterwards — HEAD is unchanged, all of that work is uncommitted, and no migration or `supabase/` file was touched by this session.
**Current state (R9, 2026-11-25):** HEAD is `dcb4c2a`; it and its parent `89204f5` were pushed to `origin/feat/universal-gps-tracking`, and local and origin HEAD both read `dcb4c2a` with zero commits ahead or behind (R10, 2026-11-25). §R9 at the end of this document holds the independent R9 gate results, which are **local validation evidence, not production deployment evidence** — nothing was deployed and no hosted Supabase resource was accessed. §1–§3 below are the R5 snapshot and are superseded by §R6/§R7/§R8/§R9; the earlier counts in them (475/136, 483/144) are historical, not current.
**Rule:** the full regression was run **once** after remediation. Focused specs were used during the fix loops. The browser suite was then re-run after the second-round accessibility fixes, because the shipped source changed; the earlier 130/0/27 reading was from the pre-fix bundle and is superseded by §3.

---

## 1. Summary

| Gate | Command | Result |
| --- | --- | --- |
| TypeScript / lint | `npm run lint` (`tsc --noEmit`) | **PASS** (exit 0) |
| Unit suite | `npx tsx --test --test-concurrency=1 tests/*.test.mjs` | **475 tests · 457 pass · 0 fail · 18 skipped** (30.8 s) |
| API / DB + migration rehearsal | `bash supabase/tests/run_local_validation.sh` | **PASS** (exit 0) — includes the new section 5k direct-API negative suite: **20 tests, 20 pass** |
| Manifest + checksums | `node supabase/tests/migration_manifest.mjs` | **PASS** — baseline + 82 migrations, unique versions, sha256 match |
| Production build | `npm run build` | **PASS** (exit 0, 1.20 s) |
| Chromium E2E, full suite | `LC_ALL=C LANG=C BOS_PLAYWRIGHT_PORT=4913 npx playwright test --project=chromium` | **136 passed · 0 failed · 27 skipped** (5.9 m, exit 0) |
| Rendered accessibility (new) | `LC_ALL=C E2E_BASE_URL=http://127.0.0.1:4881 npx playwright test e2e/accessibility-controls.spec.ts --project=chromium` | **6 passed · 0 failed** (16.5 s, exit 0) |
| Session-gated E2E (opt-in runner) | `bash supabase/tests/run_classes_ui_e2e.sh` | **PASS** (exit 0) — 19 Chromium tests (classes 7, movies 2, function halls 9, restart 1) + Firefox and WebKit cross-browser surfaces; DB verdict `cancelled=1 race_confirmed=1 verified_payments=0` |
| Route/authorization static pass | `node scripts/audit-duplicate-routes.mjs` + module review | **PASS** — no shadowed route, no unauthenticated mutation found |
| Accessibility regression (static) | `npx tsx --test tests/interactive-accessible-names.test.mjs` | **2/2 pass** (included in the 457 above) |

**No unresolved application defect was found by these gates.**

## 2. Unit suite detail

```
ℹ tests 475
ℹ pass 457
ℹ fail 0
ℹ cancelled 0
ℹ skipped 18
ℹ todo 0
ℹ duration_ms 30772.85
```

The count grew from 473 to 475 because `tests/interactive-accessible-names.test.mjs` adds two focused tests: one asserts each of the twelve controls carries its accessible name on the `<button>` opening tag, the other pins the voice toggle's stable name plus `aria-pressed` state (defect D-10).

The 18 skips are PostgreSQL-only API suites that self-skip without `BOS_LISTINGS_DATABASE_URL`. Their contracts are covered by the SQL rehearsal, the Node HTTP integration inside `run_local_validation.sh`, and the browser journeys. They are reported, not deleted or silenced.

## 3. Chromium E2E — full suite on the fixed bundle

163 tests collected across 27 spec files → **136 passed, 27 skipped, 0 failed**, exit 0, 5.9 minutes, isolated port 4913 with its own throwaway PostgreSQL cluster. The count grew by six because `e2e/accessibility-controls.spec.ts` was added after the previous run. A concurrent session added `e2e/loading-states.spec.ts` after this run; it is executed separately in the R5 section below.

The classes journey (`classes-journey.spec.ts`), the shared city/PG journey and the site chrome spec all passed in this run, confirming the R3-D2…D4 fixes together with the accessibility changes.

### Skipped (27) and why

| Spec | Skipped | Reason | Covered by |
| --- | --- | --- | --- |
| `classes-training.spec.ts` | 8 | requires `E2E_CLASS_SESSIONS` (phase one) / phase-two gates | opt-in runner: **7 + 1 restart = 8/8 passed** |
| `venue-booking.spec.ts` | 10 | requires `E2E_VENUE_SESSIONS` | opt-in runner: **9 passed**; restart persistence **not run** |
| `venue-booking-cross-browser.spec.ts` | 1 | requires `E2E_VENUE_SESSIONS` | opt-in runner: **1 passed** |
| `movies-showtimes.spec.ts` | 3 | requires `E2E_MOVIES_SESSIONS` / no booking to cancel | opt-in runner: **2 passed**; 1 skipped by design |
| `services-booking.spec.ts` | 2 | requires seeded booking fixtures | **not run** |
| `stays-real.spec.ts` | 1 | requires `E2E_STAYS_REAL=1` (real verified feed) | **not run** (opt-in) |
| `safe-image-rendering.spec.ts` | 1 | AI Studio preview harness only | demo variant passed |
| `_stay2_cloud_smoke.spec.ts` | 1 | requires `E2E_STAY2_SMOKE=1` | **not run** |

No suite was skipped to hide a failure. The earlier trace-teardown flake did not recur.

### 3.0 Rendered accessibility suite (new)

`e2e/accessibility-controls.spec.ts` — 6 tests, Chromium, against the real app:

```
✓ site search controls are addressable by their computed names
✓ no visible control on the home surface is left without a name
✓ searching and opening the quick menu adds no unnamed controls
✓ voice search is a modal dialog with a stable toggle and Escape-to-close
✓ PG listing detail is a labelled dialog that restores focus on Escape
✓ live notifications open as a named dialog with a named close control
6 passed (16.5s)
```

Failure was proved first: on the unfixed tree the unnamed-control scans reported the header buttons and the Escape/focus assertions ended on `body` instead of the opener. The PG Escape case also exposed a real regression (the PG section closed behind the detail), which is why `useDialogFocus` now supports `{ closeOnEscape: false }`.

### 3.1 Session-gated suite (opt-in runner, re-run after the accessibility change)

`bash supabase/tests/run_classes_ui_e2e.sh` — throwaway PostgreSQL cluster, seeded synthetic identities, real Express server, no mocks. Re-run after the third-round accessibility changes, with `BOS_PLAYWRIGHT_OUTPUT_DIR` pointed at a private directory because a concurrent Playwright run was deleting the shared `test-results` tree (the first attempt failed only on `ENOENT … .trace` at context teardown — defect O-4's race, not product behaviour):

* Classes & Training journey: **7 passed** (create → pending → admin approve → discover → enroll → duplicate refused → last-seat race → cross-browser chromium surface)
* Movies: **2 passed** (persisted screen visible/invisible; legacy seat/booking endpoints hard-refused)
* Function Halls serial journey: **9 passed** (create → admin approve → server-authoritative rates → quote → book → owner reschedule → block → dispute → admin resolve → signed Razorpay/UPI sandbox webhooks → mobile/tablet surface)
* Restart persistence (classes): **1 passed**
* Cross-browser classes surface: **Firefox and WebKit both available and passed** (the runner fails if either log lacks a pass)
* DB verdict: `ALL CLASSES UI CHECKS PASSED (chromium journey, cancelled=1, race_confirmed=1, verified_payments=0)`

The venue **restart-persistence** test in `venue-booking.spec.ts` remains unrun (phase-two gate).

## 4. Migration rehearsal and postconditions

Executed on a clean throwaway PostgreSQL 17.11 cluster; no hosted connection:

```
ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10,
profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1,
no double booking)
```

The run also printed `PASS=8 FAIL=0` for `SECURITY DEFINER` hardening, `PASS=30 FAIL=0` for the public RPC/privacy suite, `PASS=20 FAIL=0` for media and 2/2 for account closure. Manifest verified afterwards: baseline + 82 migrations, unique versions, sha256 match, and the review record now attests all 82.

## 5. Security and authorization

No authorization test failed and no RLS policy was relaxed or reordered. The 35-check negative suite from Gate R3 remains the behavioural evidence; this round added a static pass over all 147 mutating routes and found no unauthenticated mutation. Details: `BOOKOURSPACE_SECURITY_TEST_REPORT.md`.

## 6. Tests that did not run anywhere in this mission

| Test | Why |
| --- | --- |
| `venue-booking.spec.ts` — restart persistence | phase-two gate; not reached by the venue runner |
| `services-booking.spec.ts` — lifecycle + restart (2) | needs seeded service-booking fixtures |
| `stays-real.spec.ts` (1) | needs an explicitly authorised real verified-stay feed |
| `_stay2_cloud_smoke.spec.ts` (1) | needs a local 5173 stays catalog |
| `safe-image-rendering.spec.ts` — AI Studio variant (1) | needs `BOS_E2E_AI_STUDIO=1` |

These are environment gates, not suppressed failures.

## 7. What this report does not prove

* Live hosted RLS behaviour or two-account isolation on the development project (no hosted connection was made).
* Production identity, restore point or credential state (owner gates).
* Screen-reader speech itself: the accessibility assertions use Chromium's accessibility tree (computed names, dialog roles, focus movement), not NVDA/JAWS/VoiceOver output.
* Every dialog in the app: the focus helper is applied to ten dialogs across nine components, not to all ~50 dialog surfaces in `src/components`. Overlays outside that set keep their existing behaviour.

## 8. Verdict

Application code, the local test surface and the migration package are green on this snapshot. Hosted database state, hosted RLS verification, production identity and credential gates remain **unverified by design** — see `BOOKOURSPACE_FINAL_GO_NO_GO.md`.

---

## R4 — post-commit regression on `f6c36ac` + the settled working tree (2026-11-25)

**Scope.** Run after the concurrent accessibility work settled. HEAD is `f6c36ac`; the tree also contains the uncommitted dialog-focus/aria-label work (15 modified files) and five untracked source/test files. A pristine `f6c36ac` worktree was measured separately (see below), so the committed baseline has its own numbers.

| Gate | Result | Command |
| --- | --- | --- |
| TypeScript | PASS, exit 0 | `npm run lint` |
| Unit | **483 tests · 465 pass · 0 fail · 18 skipped** | `npm test` |
| DB rehearsal | **exit 0** — baseline + 82 migrations, `ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, no double booking)`; additionally the direct-API/cross-business suite now runs as §5k (0 FAIL) | `bash supabase/tests/run_local_validation.sh` |
| Build | PASS, 1.1 s | `npm run build` |
| Chromium E2E, full | **135 passed · 0 failed · 27 skipped · 1 flaky** (163 collected, 6.7 m) | `LC_ALL=C BOS_PLAYWRIGHT_PORT=4951 npx playwright test --project=chromium` |
| New accessibility spec | 6/6 PASS, included in the run | `… e2e/accessibility-controls.spec.ts` |

**Flaky entry (not a product failure).** `stays-filters.spec.ts:402` (mobile 390 px overflow) passed its `expect(overflow).toBe(false)` assertion; the recorded failure was Playwright's own trace flush: `ENOENT … .playwright-artifacts-0/traces/…-recording201.trace` raised at `context.close()`. A focused rerun of `e2e/stays-filters.spec.ts` with `--retries=0` passed **12/12**, so the flake is test-infrastructure noise, not layout overflow.

**Unit count.** 477/459 includes the 2 new assertions in `tests/interactive-accessible-names.test.mjs` and the 2 in the new `tests/schema-application-contract.test.mjs`, on top of the 473/455 committed baseline.

**Pristine `f6c36ac` comparison (same day).** lint 0; unit 473/455/0/18; DB rehearsal 82 migrations, exit 0; build 0; Chromium 130/0/27 (157 collected). The committed state is green on its own; the working tree adds 2 a11y tests, 2 contract tests and the new spec.


---

## R5 — session-gated suites, rendered skeleton proof and built-bundle timing (2026-11-25)

**Scope.** Same snapshot as R4 (`f6c36ac` + the settled uncommitted tree), now after (a) the two session-gated browser harnesses ran to completion, (b) the production-like loading harness was added, and (c) a real defect it exposed was fixed. Nothing was committed, pushed, deployed or pointed at a hosted database.

| Gate | R5 result | Command |
| --- | --- | --- |
| TypeScript | PASS, exit 0 | `npm run lint` |
| Unit | **483 tests · 465 pass · 0 fail · 18 skipped** | `npm test` |
| Build | PASS, exit 0 (960 ms) | `npm run build` |
| Classes / movies / venue / restart UI harness | **ALL CLASSES UI CHECKS PASSED** — classes 6 journey + cross-browser + restart persistence, movies 2, venue 9 journey + restart + Firefox/WebKit surfaces | `LC_ALL=C bash supabase/tests/run_classes_ui_e2e.sh` |
| Services UI harness | **ALL HOME SERVICES UI CHECKS PASSED** — lifecycle journey, refund of a provider-verified payment, restart persistence | `LC_ALL=C bash supabase/tests/run_services_ui_e2e.sh` |
| New rendered loading spec | **2/2 PASS** (no-demo harness) | `BOS_E2E_NO_DEMO=1 BOS_PLAYWRIGHT_PORT=4967 npx playwright test e2e/loading-states.spec.ts` |
| Chromium E2E, full | **144 passed · 0 failed · 29 skipped** (173 collected, 6.3 m), exit 0 | `LC_ALL=C BOS_PLAYWRIGHT_PORT=4985 npx playwright test --project=chromium` |

### R5 defect found and fixed: the loading skeleton was unreachable

`PGSectionExperience` and `HomeServicesSection` both accept `isLoading`, and both render `<SkeletonGrid aria-label="Loading results" aria-busy="true">` while it is true — but `App.tsx` never passed the prop, and `MarketplaceContext` exposed no hydration flag. In a production build (demo inventory off) the catalog starts empty, so the first paint showed **“No PGs match these filters” / “No services”** until PostgreSQL answered, and the skeleton was dead code.

Fix (uncommitted, in this tree):

* `MarketplaceContext` now tracks `catalogHydrated` and exposes `isCatalogLoading = !catalogHydrated && listings.length === 0`, set false in a `finally` after the first hydration attempt (success **or** failure). Demo builds keep local listings, so they never show a false skeleton.
* `App.tsx` forwards `isLoading={isCatalogLoading}` to both sections.
* `playwright.config.ts` accepts `BOS_E2E_NO_DEMO=1` (maps to `VITE_ENABLE_DEMO_DATA=false`) so the loading path can be exercised like production; the ordinary run is unchanged.
* `tests/preview-isolation.test.mjs` now pins the new expression (demo off for AI Studio **or** the no-demo harness).

### R5 skip reconciliation (29 skips = 27 pre-existing + 2 new gates)

| Scenario | Count | R5 outcome |
| --- | --- | --- |
| `classes-training` journey, cross-browser and restart | 8 | **Executed and passed** by `run_classes_ui_e2e.sh` |
| `venue-booking` journey, restart and `venue-booking-cross-browser` | 11 | **Executed and passed** by `run_classes_ui_e2e.sh` (Chromium, Firefox, WebKit) |
| `services-booking` lifecycle + restart | 2 | **Executed and passed** by `run_services_ui_e2e.sh` |
| `movies-showtimes` visible/invisible + legacy endpoints | 2 | **Executed and passed** by `run_classes_ui_e2e.sh` |
| `movies-showtimes` “cancellation has no booking to act on” | 1 | Permanently gated: Movies V1 has no booking-creation path, so the assertion would need an invented booking (`test.skip(true, …)` in the spec) |
| `stays-real` | 1 | Not run: requires an authorised real verified-stay feed, not synthetic data |
| `_stay2_cloud_smoke` | 1 | Not run: needs a local 5173 stays catalog harness that is not part of this checkout’s runs |
| `safe-image-rendering` AI Studio variant | 1 | Not run: requires hosted Storage signing (`BOS_E2E_AI_STUDIO=1`), i.e. hosted access |
| `loading-states` (new) | 2 | **Executed and passed** separately with `BOS_E2E_NO_DEMO=1`; skipped by design in the demo-mode full run |

Every scenario that can be executed with synthetic local data is now executed. The three that remain are blocked by real-feed, missing-harness or hosted-signing requirements, not by suppressed failures.

### Performance review — no demonstrated bottleneck, no optimisation applied

Measured on the built bundle served by `vite preview` on loopback (Chromium, mobile viewport, 2.5 s settle): DOMContentLoaded **80 ms**, load **219 ms**, **504 KB** transferred over 62 requests (412 KB scripts), largest chunks **144 KB** (`index`), 72 KB (catalog), 54 KB (supabase client). The dev-mode numbers (87 module requests, 14 MB) are Vite’s unbundled module graph and are not a production measure. No interaction, route or query showed a measurable cost that an optimisation would demonstrably reduce, so nothing was changed — per the “optimise only demonstrated bottlenecks” rule. The 7.1 MB raw / ~1.1 MB gzip build remains the baseline to watch if real-user timings ever show a problem.


### R5 final authoritative run (clean environment)

The first R5 full run failed to start three PostgreSQL-backed specs with `could not create shared memory segment`; the cause was 19 orphaned `playwright-db-49xx` clusters left by earlier runs of this session, not product code. Those clusters and their temp dirs were stopped and removed, shared-memory entries dropped from 36 to 14, and the suite was re-run:

* **Chromium E2E, full: 173 collected · 144 passed · 0 failed · 29 skipped · exit 0 · 6.1 m** (`BOS_PLAYWRIGHT_PORT=4989`, run again after the concurrent session’s `sr-only` heading anchors and the Stay `role="main"` change landed). No flaky test in either clean run.
* The 8 new `e2e/accessibility-tree.spec.ts` tests (added by the concurrent session) are part of this run; they exposed a real heading-order defect, now fixed (D-17).
* Focused accessibility run after that design settled: `e2e/accessibility-tree.spec.ts` + `e2e/accessibility-controls.spec.ts` **14/14 PASS** with `--retries=0`. An interim retag of three `h3` titles to `h2` was reverted once the concurrent `sr-only` anchors made it unnecessary.
* Unit on the same tree: **483 tests · 465 pass · 0 fail · 18 skipped** (the extra 6 are the concurrent session’s static-compression tests). Lint 0, build 0.

**Performance update.** The concurrent session added gzip static delivery (`server.ts` + `src/server/staticAssets.ts`, covered by `tests/static-compression.test.mjs`), so the production static path no longer ships the raw 513 KB entry chunk. The 80 ms / 219 ms / 504 KB figures above were measured through `vite preview`, which does not compress, so they are an upper bound; the compressed path was not re-measured in a browser here, and no further optimisation was applied.

---

## R6 — final regression (2026-11-25, after the delivery and accessibility fixes)

Run **once** on the finished tree, after every fix in §R6 of the defect register. HEAD is still `f6c36ac`; all work is uncommitted; nothing was reset, stashed, overwritten, committed or pushed.

| Gate | Command | Result |
| --- | --- | --- |
| TypeScript / lint | `npm run lint` (`tsc --noEmit`) | **PASS** (exit 0) |
| Unit suite | `npm test` (`tsx --test --test-concurrency=1 tests/*.test.mjs`) | **483 tests · 465 pass · 0 fail · 18 skipped** (exit 0) |
| Production build | `npm run build` | **PASS** (exit 0) |
| Chromium E2E, full suite | `BOS_PLAYWRIGHT_PORT=4961 npx playwright test --project=chromium --retries=0` | **144 passed · 0 failed · 29 skipped** (173 collected, 6.3 m, exit 0) |
| Migration rehearsal + §5k | `bash supabase/tests/run_local_validation.sh` | **ALL CHECKS PASSED** (exit 0); §5k direct-API negative suite **20 tests / 20 pass** |
| Manifest + checksums | `node supabase/tests/migration_manifest.mjs` | **PASS** — baseline + 82 migrations, unique versions, sha256 match |
| Dependency audit | `npm audit` / `npm audit --omit=dev` | **0 vulnerabilities** (both); no dependency added or upgraded |
| Static delivery | `tests/static-compression.test.mjs` | **6/6 pass** |
| Rendered accessibility (new) | `e2e/accessibility-tree.spec.ts` | **8/8 pass** |
| Rendered accessibility (existing) | `e2e/accessibility-controls.spec.ts` | **6/6 pass** (inside the full run) |
| Loading skeleton | `BOS_E2E_NO_DEMO=1 … e2e/loading-states.spec.ts` | **2/2 pass** |
| Stay 2 surface smoke | `E2E_BASE_URL=http://127.0.0.1:5173 E2E_STAY2_SMOKE=1 … e2e/_stay2_cloud_smoke.spec.ts` | **1/1 pass** (was never executed before) |
| AI Studio Storage decode | `BOS_E2E_AI_STUDIO=1 … -g "re-signed Storage photo"` | **1/1 pass** (was never executed before) |
| Session-gated journeys | `run_classes_ui_e2e.sh` (full + `BOS_RUN_VENUE_ONLY=1`), `run_services_ui_e2e.sh` | **ALL CHECKS PASSED** (classes 9, venue 9 + cross-engine + restart, services lifecycle/relaunch) |

### Performance and asset delivery — measured, not assumed

The built bundle was served with the production static layer (same middleware, headers and fallback as `server.ts`) on loopback and measured with `curl` and a real Chromium load:

| Resource | Raw | On the wire (gzip) |
| --- | --- | --- |
| `/` document | 15,716 B | **4,559 B** |
| entry `index-*.js` | 513,541 B | **147,563 B** (−71 %) |
| `index-*.css` | 458,830 B | **55,903 B** (−88 %) |
| hero image (webp) | 105,698 B | unchanged (already compressed) |

First load to the interactive shell: **1.6 s**, transferring **4 KB document + 395 KB script + 55 KB CSS + 25 KB image**; zero failed static responses, zero console errors outside the (expected, static-harness) API calls; every rendered image had `alt` text, `loading="lazy"` and a decoded bitmap. Hashed assets carry `public, max-age=31536000, immutable`, the document carries `no-cache`, images carry `public, max-age=86400, stale-while-revalidate=604800`, and every static response carries `Vary: Accept-Encoding`.

### Skip reconciliation (29 skipped in the full run)

| Group | Count | Status |
| --- | --- | --- |
| Session-gated journey specs (classes 8, venues 10 + 1 cross-browser, services 2, movies 2) | 23 | **Executed and passed** by the session-gated runners listed above; they skip in a plain demo run by design |
| `loading-states` | 2 | **Executed and passed** with `BOS_E2E_NO_DEMO=1`; skipped in a demo build by design |
| Movies “cancellation has no booking to act on” | 1 | Permanently gated: Movies V1 has no booking-creation path, so the assertion would need an invented booking |
| `stays-real` | 1 | **Owner gate:** needs an authorised real verified-stay feed, not synthetic data |
| `_stay2_cloud_smoke` | 1 | **Now executed** (1/1) with the modernized spec and a local stays catalog |
| AI Studio Storage variant | 1 | **Now executed** (1/1) under `BOS_E2E_AI_STUDIO=1` |

Every scenario that synthetic local data can drive is now executed. The only unexecuted browser test is `stays-real.spec.ts`, which cannot be satisfied with synthetic inventory.

### Changes made in this round

- `src/server/staticAssets.ts` (new): gzip middleware with a bounded cache, shared cache policy, traversal-safe resolution and a compressed SPA document. `server.ts` wires it, disables `express.static`'s implicit index, and returns 404 for missing files with an extension (D-17, D-18).
- `src/App.tsx`: visually hidden `h1` + `h2` on home surfaces only (D-19).
- `src/components/ClassesTimingsExperience.tsx`, `src/components/HotelsStayExperience.tsx`: `role="main"` when inline, `role="dialog"` when standalone (D-19).
- `src/components/PGSectionExperience.tsx`, `HomeServicesSection.tsx`, `HotelsStayExperience.tsx`: visually hidden `h2` above the listing area, removing the `h1 → h3` jump (D-19).
- `tests/static-compression.test.mjs` (new), `e2e/accessibility-tree.spec.ts` (new).
- `e2e/_stay2_cloud_smoke.spec.ts` and `e2e/safe-image-rendering.spec.ts`: modernized to the surfaces and copy the app actually ships (D-20, D-21).
- No authentication, authorization, RLS, ownership or payment-verification check was weakened, and no test was relaxed to pass: the two spec edits replace assertions about removed UI with assertions about the current guarantees (sample-data labelling, server-confirmed reservation, no card capture).

---

## R7 — verification on the committed loading fix and the new API 404 guard (2026-11-25)

**Tree:** `feat/universal-gps-tracking` @ `89204f5` (*fix(marketplace): show catalog skeletons during the first hydration* — the only commit this session made; it sits on `f6c36ac`). The rest of the checkout is still uncommitted concurrent-session work plus this mission's reports: 26 modified tracked files, 17 untracked, nothing staged, stashed, reset or pushed.

| Gate | Command | Result |
| --- | --- | --- |
| TypeScript / lint | `npm run lint` | **PASS** (exit 0) |
| Unit suite | `npm test` | **486 tests · 468 pass · 0 fail · 18 skipped** (exit 0) |
| Production build | `npm run build` | **PASS** (exit 0, 1.19 s) |
| Migration rehearsal | `bash supabase/tests/run_local_validation.sh` | **ALL CHECKS PASSED** (exit 0; functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, no double booking; §5k direct-API negatives **20/20**) |
| Manifest + checksums | `node supabase/tests/migration_manifest.mjs` | **PASS** — baseline + 82 migrations, unique versions, sha256 match |
| Chromium E2E, full | `BOS_PLAYWRIGHT_PORT=4993 npx playwright test --project=chromium` | **145 passed · 0 failed · 29 skipped** (174 collected, 6.7 m, exit 0) |
| Dependency audit | `npm audit` and `npm audit --omit=dev` | **0 vulnerabilities** in both; no dependency changed |
| New API guard | `npx tsx --test tests/api-route-not-found.test.mjs` | **3/3 pass** |
| Database-free preview contract | `npx tsx --test tests/database-free-preview-security.test.mjs` | **1/1 pass** |

The unit total moved 483 → 486 because `tests/api-route-not-found.test.mjs` adds three tests; none of the 18 skips changed (still PostgreSQL-only API suites without `BOS_LISTINGS_DATABASE_URL`).

### The one non-green full run, and why it does not implicate the product

The first R7 full run (port 4991) ended **143 passed / 1 failed / 29 skipped, exit 1**. The failure was `app.smoke.spec.ts:220 › module deep links › repeated navigation and reloads keep lazy sections available`, reported as:

```
Error: browserContext.close: ENOENT: no such file or directory,
  open '…/test-results/.playwright-artifacts-0/traces/<id>-recording67.trace'
Error: ENOENT: no such file or directory, open '…/.playwright-artifacts-0/<id>.zip'
```

No assertion failed: the test body completed and the error is Playwright's artifact writer losing its directory during teardown; retry #1 died the same way on `…-retry1.trace`. A second Playwright process was demonstrably present in this checkout at the time — two of its clusters (`bookourspace-playwright-db-4647`, `…-4648`) were still resident — and every Playwright process deletes `test-results/` at startup. Focused rerun of exactly that test with `--retries=0` on a separate port: **1/1 passed (53.4 s, exit 0)**. After the D-23 change the whole suite was re-run once: **145 / 0 / 29, exit 0**. This is concurrent-session artifact contention (risk R-1), not application behaviour, and it is not recorded as a skipped or suppressed test.

### Skips (29) — unchanged and reconciled

Identical to §R6: 23 session-gated journey tests (classes 8, venues 10 + 1 cross-browser, services 2, movies 2), 2 `loading-states` (pass with `BOS_E2E_NO_DEMO=1`), the permanently gated Movies cancellation test (no booking-creation path exists), `stays-real` (owner-authorised real feed only), `_stay2_cloud_smoke` and the AI Studio Storage variant (both executed 1/1 in §R6 under their dedicated flags).

### Defect closed in R7

D-23 — an unmatched `/api/*` request answered `200 text/html` with the SPA document in a production process. Fixed by `src/server/apiRouteNotFound.ts`, mounted with `app.use('/api', apiRouteNotFound)` after every API registration and before static/SPA handling. It returns `404 application/json` `{ok:false,error:"API_ROUTE_NOT_FOUND"}` with `Cache-Control: no-store` for every method, shadows no registered route, and leaves non-API client routes on the SPA fallback. The database-free preview keeps its earlier, stricter `503 DATABASE_REQUIRED_FOR_SERVER_ROUTE` answer because that middleware runs first.

## R8 — venues agenda rendered inspection and final-tree regression (2026-11-25)

The venues agenda (D-22) was inspected as a rendered surface at 1440×900 and 390×844, with screenshots saved under `screenshots/` and DOM measurements for heading order, row alignment, image loading, price/location formatting, overflow, target sizes and focus. Four defects were demonstrated and fixed (details and per-defect evidence in `BOOKOURSPACE_DEFECT_REGISTER.md` §R8):

- **D-24** — the venues page exposed two `h1`s with an out-of-order outline; the module title is now `h2` and the agenda `h3`, and the accessibility spec rejects a second `h1` and pins the venues outline.
- **D-25** — the price unit rendered as a detached `/day` chip; price and unit now render together (`₹85,000 /day`).
- **D-26** — at 390 px the venue name collapsed to “Sri Raja …” and the header collided with the “12 venues” count; the redundant pill is now desktop-only, the title clamps to two lines, and the count sits on the title line.
- **D-27** — the venue detail dialog had no keyboard dismissal or focus trap; it now uses the shared `useDialogFocus` hook (Escape closes, focus returns to the row).

Final tree: `feat/universal-gps-tracking` @ `89204f5` plus all uncommitted work. A second session continued editing concurrently; nothing was reverted or stashed.

| Gate | Result |
| --- | --- |
| `npx tsc --noEmit` | **PASS** (exit 0) |
| `npm test` | **486 tests · 468 pass · 0 fail · 18 skipped** |
| `npm run build` | **PASS** (exit 0) |
| `node supabase/tests/migration_manifest.mjs` | **PASS** — baseline + 82 migrations, unique versions, sha256 match |
| `BOS_PLAYWRIGHT_PORT=4651 npx playwright test --project=chromium` | **145 passed · 0 failed · 29 skipped**, exit 0, 6.6 min |
| `npm run test:db` (PostgreSQL 17 rehearsal) | **PASS** (exit 0) — 14 baseline tables, 82 migrations in filename order, §5k 20/20, `functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1` |

The 29 skips are the unchanged gated set (session-gated journeys, `stays-real`, `_stay2_cloud_smoke`, the AI Studio-only variant and the permanently gated Movies cancellation); their reconciliation is unchanged from §R6/§R7. Screenshots (git-ignored by repo policy): `venues-agenda-1440.png`, `venues-agenda-1440-full.png`, `venues-agenda-1440-row.png`, `venues-agenda-390.png`, `venues-agenda-390-full.png`, `venues-agenda-390-row.png`, `venues-agenda-390-detail.png`, `venues-agenda-390-filters.png`, `venues-agenda-390-empty.png`.

### R7 addendum — the tree moved mid-verification; final numbers are post-move

A concurrent session edited three venue components during R7 (`HallsMandapExperience.tsx` 11:22, `VenueDetailModal.tsx` 11:25, `VenueAgendaView.tsx` 11:28 — it is modernising the agenda presentation). Those files have not changed since 11:28 and the work was preserved untouched.

To make sure the reported numbers describe the moved tree and not an earlier snapshot, the static gates were re-run on it — `npm run lint` exit 0, `npm test` **486/468/0/18**, `npm run build` exit 0, with the file hashes unchanged across the run — and the **authoritative full Chromium run is the one started after those edits: 145 passed · 0 failed · 29 skipped (174 collected, 6.6 m, exit 0, port 4994)**. The session-gated harnesses also ran after the edits (`run_classes_ui_e2e.sh` verdict at 11:34, `run_services_ui_e2e.sh` at 11:35, both `ALL CHECKS PASSED`, exit 0), and the classes harness's function-hall journeys are what exercise the changed venue surface.

Two readings in §R7 are therefore superseded in timing but not in content: the 145/0/29 run on port 4993 began before the venue edits (it still passed), and the 486/468/0/18 unit count was first captured at 11:21. Everything else — DB rehearsal, manifest, audit, harnesses — matches the current tree. If the concurrent session edits again, re-run `npm run lint && npm test && npm run build` and the Playwright suite; do not carry these numbers forward.

---

## R9 — independent release-candidate regression (2026-11-25)

**Tree:** `feat/universal-gps-tracking` @ `dcb4c2a` (later pushed, so `origin` also reads `dcb4c2a`, 0 ahead / 0 behind) plus the uncommitted accessibility, loading-state and static-asset work. The audit began at `89204f5` with 44 working-tree entries; `dcb4c2a` was created *during* the audit by the concurrent development session and contains only files that were already on disk and already covered below.

| Gate | Command | Result |
| --- | --- | --- |
| TypeScript / lint | `npx tsc --noEmit` | **PASS** (exit 0), re-run after the last edit |
| Unit suite | `npm test` | **486 tests · 468 pass · 0 fail · 18 skipped** |
| Production build | `npm run build` | **PASS** (exit 0) |
| Migration manifest + checksum | `node supabase/tests/migration_manifest.mjs` | **PASS** — baseline + 82 migrations, unique versions, sha256 match |
| Full Chromium regression | `BOS_PLAYWRIGHT_PORT=4661 npx playwright test --project=chromium` | **145 passed · 0 failed · 29 skipped** (174 collected, 6.6 m, exit 0) |
| Loading states, production-like | `BOS_E2E_NO_DEMO=1 … e2e/loading-states.spec.ts --project=chromium` | **2 passed · 0 failed** (held catalog request, PG + Services skeletons) |
| Static-asset compression | inside the unit suite (`tests/static-compression.test.mjs`) | **6 passed** (gzip negotiation, `immutable` assets, `no-cache` document, traversal guard) |
| API route 404 | inside the unit suite (`tests/api-route-not-found.test.mjs`) | **3 passed** |
| Cross-engine journeys, first pass | `e2e/accessibility-tree.spec.ts e2e/safe-image-rendering.spec.ts --project=firefox --project=webkit` | **25 passed · 1 failed · 2 skipped** → the failure is D-28 |
| Cross-engine after the D-28 fix | `e2e/accessibility-tree.spec.ts --project=chromium --project=firefox --project=webkit` | **26 passed · 1 skipped · 0 failed** (1.6 m) |
| PostgreSQL 17 rehearsal | `npm run test:db` | **PASS** (exit 0) — `ALL CHECKS PASSED` (functional 64, contact 25, app_config 14, rural 10, profile_privacy 10, super_admin 12, bootstrap 6, media 20, concurrency 1), §5k **PASS=20 FAIL=0**, every migration idempotency/reapply section green |
| Dependency audit | `npm audit` / `npm audit --omit=dev` | **0 vulnerabilities** both |

**Skipped tests, and why.** The 29 Chromium skips are the environment-gated specs, not failures: `venue-booking` 10, `classes-training` 8, `movies-showtimes` 3, `services-booking` 2, `venue-booking-cross-browser` 1, `stays-real` 1 — all gated on `BOS_E2E_SESSION_HARNESS=1` with seeded customer/provider sessions; `loading-states` 2 (inactive when demo fixtures serve the catalog — run separately with `BOS_E2E_NO_DEMO=1`, 2/2 passed above); `safe-image-rendering` 1 (needs `BOS_E2E_AI_STUDIO`); `_stay2_cloud_smoke` 1 (needs a reachable hosted origin). The single skip in the final cross-engine run is D-28's WebKit keyboard-order assertion.

**Scope note.** The full Chromium suite was run once on this tree. The only change afterwards was the WebKit-only skip in D-28, which cannot alter Chromium behaviour and was verified by the three-engine focused run above; the experimental CSS change made while diagnosing D-28 was reverted before that run, so no product code differs from the fully regressed tree.

**Post-push reconciliation (R10, 2026-11-25).** `89204f5` and `dcb4c2a` were pushed (`f6c36ac..dcb4c2a`, exit 0); local HEAD and `origin/feat/universal-gps-tracking` both verified as `dcb4c2a`, zero commits ahead or behind, at which point the branch was synchronised. No deployment occurred and no hosted Supabase resource was accessed or modified; the working tree remains dirty with the concurrent uncommitted work. Every result in §R9 is **local validation evidence, not production deployment evidence**, and the push did not re-run or alter any of it.

**Defects.** D-28 (test assertion impossible under WebKit's form-controls-only Tab default) and D-29 (stale current-state docs) — both fixed and verified. Open, low: L-1…L-5 in `BOOKOURSPACE_DEFECT_REGISTER.md` §R9. No business-logic, loading/error-handling, authorization, API-contract, migration/RLS or mobile-layout defect was found in the reviewed surface, and no test assertion was weakened to obtain a green run.

---

## R16 — independent L-1..L-5 runtime verification (2026-11-25)

**Tree:** `feat/universal-gps-tracking` @ `2a270ee` (ahead 1 of origin), 2 stashes preserved, 40 changed paths present and untouched except the R16 fixes/tests documented below. No commit/push/reset/checkout/stash/clean/deploy. No secrets read. No Supabase CLI/hosted DB/production/migration/credential operation.

| Gate | Command | Result |
| --- | --- | --- |
| Focused L-1/L-2/L-3/L-5/API regressions | `npx tsx --test tests/dialog-hook-order.test.mjs tests/api-route-not-found.test.mjs tests/static-compression.test.mjs` | **PASS** — 32/32 pass (static-compression 22/22) |
| L-4 gated Stay 2 smoke (documented command) | `E2E_BASE_URL=http://127.0.0.1:5173 E2E_STAY2_SMOKE=1 npx playwright test e2e/_stay2_cloud_smoke.spec.ts --project=chromium` | **PASS** — 2/2, 6.5s, exit 0 |
| L-5 nested dialog runtime (new) | `E2E_BASE_URL=http://127.0.0.1:5174 npx playwright test e2e/nested-dialogs.spec.ts --project=chromium --retries=0` | **PASS** — 1/1; test was red with the topmost guard temporarily removed, green after restore |
| TypeScript / lint | `npm run lint` | **PASS** (exit 0) |
| Production build | `npm run build` | **PASS** (exit 0) |
| Full unit suite | `npm test` | **PASS** — 509 tests, 491 pass, 0 fail, 18 skipped, exit 0 |
| Full Chromium E2E (isolated harness) | `BOS_PLAYWRIGHT_PORT=5188 npx playwright test --project=chromium --retries=0` | **PASS** — 176 tests, 146 passed, 30 skipped, 0 failed, exit 0 (6.6m) |

**Defect closures (runtime evidence, not inspection):**
- **L-1 VERIFIED/FIXED.** Content-sensitive strong ETag per encoding; RFC 7232 weak `If-None-Match` (`*`, comma list, `W/`); 304 has no body and preserves `ETag`/`Vary`/`Cache-Control`. Preserved-mtime same-length rewrite changes ETag and invalidates old validator.
- **L-2 VERIFIED/FIXED.** RFC 7231 Accept-Encoding negotiation including `gzip;q=0`, `*;q=0`, `gzip;q=0, *;q=1`, `identity;q=0`, mixed case; no excluded encoding sent; unacceptable representation returns 406.
- **L-3 VERIFIED/FIXED.** `server.ts` SPA fallback now uses exported `assetHasExtension` (real static extensions). Dotted client routes (`/venues/4.5-star`, `/venues/example.test`) return SPA; missing `.js/.css/.png` return 404 no-store; existing assets keep immutable/cache policy; unmatched `/api/*` returns 404 JSON no-store.
- **L-4 VERIFIED by execution.** Documented command passed 2/2 against the documented `.local/stays-db` catalog. Observation: a freshly seeded throwaway DB returned 0 stay search results because seed data did not satisfy listing verification/provider-projection join gates; seed/test-infra reproducibility gap, not a safety-guard regression.
- **L-5 VERIFIED/FIXED by runtime.** Real nested flow: `PostListingWizard` → `UniversalObjectEditorModal`. `useDialogFocus` now has a mount-ordered topmost-dialog stack; one Escape closes only topmost dialog, focus restores down the stack. Regression test proved red without guard and green with guard.

**Decision:** **READY FOR STAGING REVIEW** (local validation evidence only). Production remains **NO-GO** pending 8 owner gates: production Supabase identity, credential/role rotation, verified backup+restore, migration-ledger reconciliation, hosted RLS validation, staging deploy authorization, production deploy authorization, production smoke+rollback.
