# BookOurSpace — Defect Register

**Date:** 2026-11-25
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking` · HEAD when this round began `d3f1a52`; the earlier fixes were committed concurrently as `cd5a498` during the round
**Rule applied:** during remediation only focused tests for the changed module were run; the full suite was run once after remediation.

Status legend: **FIXED** = code changed *and* focused verification passed. **STALE-TEST** = product behaviour verified as intended; the test expectation was corrected. **OPEN** = unresolved.

---

## 1. Defects found and fixed in this mission

| ID | Area | Severity | Defect | Root cause | Fix | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| **D-1** | Classes / accessibility | High | Every Style-3 course card was unreachable by name: the card's open button had no accessible name, so assistive tech announced only the image and the journey could not open a course. | `ClassesStyleThreeCards` image button had no `aria-label`; only the retired Style-1/2 card carried `View <title>`. With `activeStyle` pinned to `style3`, that contract never existed at runtime. | Added `aria-label={`View ${course.title}`}` to the Style-3 card's open button. | `e2e/classes-journey.spec.ts` progressed past the click and completed: **3 passed, 0 failed** (`e2e-classes-rebuild3.log`) |
| **D-2** | Classes / filters | Medium | Filter `<select>` controls had no usable accessible name — the name concatenated every option (`ModeAllOnlineOfflineHybridRecorded`), and `getByLabel('Mode')` collided with the header's "Switch to Dark Mode" button. | `FilterSelect` rendered `<label>text<select/></label>` with no `aria-label` on the select. | Added `aria-label={label}` to the select in `ClassesTimingsExperience.tsx`; journey now uses `getByRole('combobox', { name: 'Mode', exact: true })`. | Same run: strict-mode violation resolved; journey passes |
| **D-3** | Classes / detail contract | Low | The shipped Style-3 course detail was missing the app's own `class-detail-modal` test/contract that the Style-1/2 detail has, so tooling and tests could not address it. | `ClassesStyleThreeDetail` root had `role="dialog"` but no `data-testid`. | Added `data-testid="class-detail-modal"` (role/aria attributes already correct). | Journey's detail assertions pass |
| **D-4** | Dev/E2E infrastructure | High (blocker) | `npm run dev:local` / `npm run e2e` could not start at all from a shell without a locale: PostgreSQL 17 aborts with `FATAL: postmaster became multithreaded during startup / HINT: Set the LC_ALL environment variable to a valid locale.` | `scripts/dev-with-stays-db.sh` invoked `initdb`/`pg_ctl` with the caller's empty `LC_ALL`/`LANG`; only the SQL validation scripts pinned a locale. | Exported `LC_ALL=${LC_ALL:-C}` and `LANG=${LANG:-C}` in the script. | `env -u LC_ALL -u LANG … dev-with-stays-db.sh ensure` → **exit 0**, cluster created, India locations (125,428 rows) and stay demo catalog seeded |
| **D-5** | E2E test (stale) | Medium | `site-chrome` asserted "Back to top" after scrolling the home page, but the bento home is deliberately viewport-fit: measured `documentElement.scrollHeight == clientHeight == 900`, `maxScrollTop = 0`, i.e. the page cannot scroll. | Test assumed a scrollable home from an earlier layout. | Test now opens the PG module (which genuinely overflows), then scrolls whichever container owns the scroll. `SiteChrome.getScrollMetrics` behaviour unchanged. | `site-chrome.spec.ts` **2 passed** (`e2e-fix1.log`) |
| **D-6** | E2E test (stale) | Medium | Classes journey asserted the retired Style-1/2 detail copy (`Batches & timings`, `Evening · Mon-Fri`, `Seats left: 2`, `Select batch & enroll`, `Close`). The app ships only the Style-3 detail (`Batches & Timings`, `Regular Batch · Mon-Fri`, `Course fee`/`4,000`, `Enroll Now`, `Back to all classes`). | Product intentionally reduced to the Style-3 experience (`activeStyle` pinned, documented by `tests/classes-style3.test.mjs`). | Updated the journey's detail assertions to the verified Style-3 UI; all functional assertions (enrollment, seat count, duplicate rejection, cancellation) retained. | `classes-journey.spec.ts` **3 passed** |
| **D-7** | Classes card copy (known issue #1 from the brief) | Medium | Style-3 cards did not render the live-batch count or the starting fee, although the card contract requires `1 live batch` and `From ₹4,000/month`. | Card markup only rendered seats/rating. | Working-tree change (already present, preserved and verified): live batch line + `From <fee><suffix>`. | Journey lines asserting `1 live batch`, `From ₹4,000/month` now pass |
| **D-8** | PG demo fixture (known issue #2) | Medium | No Mumbai PG listing existed, so the shared selected-city journey had no PG inventory for Mumbai. | Demo catalogue was Hyderabad-only. | Working-tree change (preserved and verified): `pg-demo-mumbai-1` in `src/data/demoPgListings.ts`. | `e2e/shared-location-pg.spec.ts` **4 passed** |
| **D-9** | Stay host onboarding (known issue #4) | High | `POST /api/stays/host/onboard` returned `403 BUSINESS_CONTEXT_REQUIRED` for customers, so a guest could never onboard as a stay host. | Business-context middleware rejected customers on provider-only prefixes, including `/api/stays/host`. | Fixed in HEAD `d3f1a52` (narrow exemption for `/api/stays/host` only; providers with a business still must send `x-business-id`). | `e2e/stays-onboarding.spec.ts` **4 passed** |

### 1.1 Continued defect discovery (second round)

| ID | Area | Severity | Defect | Root cause | Fix | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| **D-10** | Accessibility (all modules) | Medium | Twelve icon-only controls were unnamed: the close buttons of listing details, notifications, the categories sheet, the payment dialog, the post-listing wizard, the universal object editor and voice search; the Settings back arrow; the voice-search mic toggle; the home search-box clear and voice buttons; and the chat send button. Assistive tech announced only "button". The chat send control additionally had **no name at phone widths**, because its only text was `className="hidden sm:inline"`. | Each control rendered a bare icon. The visual label lives in the surrounding heading, and an element's accessible name is not inherited from its container. | Added explicit `aria-label` in `ListingDetailModal`, `NotificationsCenter`, `MoreCategoriesSheet`, `PaymentModal`, `PostListingWizard`, `SettingsScreen`, `UniversalObjectEditorModal`, `VoiceSearchModal` (2 controls), `SuperAppBentoHomeHub` (2 controls) and `QuickBookChatAssistant`; the voice toggle also exposes `aria-pressed`. | `tests/interactive-accessible-names.test.mjs` — **2/2 pass** (label placement proved on the `<button>` tag; removing a label makes it fail); `npx tsc --noEmit` exit 0; `npx vite build` exit 0; full Chromium suite re-run after the labels were added (before the later toggle-name simplification, which the focused test and build cover) |
| **D-11** | Migration provenance | Low | `supabase/MIGRATION_MANIFEST.json` still attested the 2026-11-07 review of **73** migrations while the pinned set is **82** (audit finding R3-F1/R3-D5). Hashes and order were correct; only the review attestation was stale. | The manifest was re-pinned without `--review-note`, so the previous record was carried forward. | `node supabase/tests/migration_manifest.mjs --write --review-note "…"` re-pinned all 82 files with a review record covering the released set. | Verifier: `PASS manifest verified: baseline + 82 migrations, unique versions, sha256 match`; manifest `review.migrationCount = 82` |

### 1.2 Third round — rendered accessibility (2026-11-25, later)

The earlier accessibility pass used a source scan and a source-string test. A rendered pass in Chromium then exercised the same controls through the browser's accessibility tree and found four further defects, all fixed:

| ID | Area | Severity | Defect | Root cause | Fix | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| **D-12** | Accessibility (dialogs) | High | The overlays given accessible names were still plain divs: no `role="dialog"`, no initial focus, no Tab containment, no focus restore. A keyboard user stayed behind the overlay and, once inside, tabbed out of it. | The components rendered fixed-position panels without dialog semantics or focus management; only `SupabaseAuthModal` had a hand-rolled trap. | Added `src/hooks/useDialogFocus.ts` (initial focus, Tab/Shift+Tab cycling, Escape, opener focus restore) and applied it with `role="dialog"`, `aria-modal` and `aria-labelledby` to listing details, payment, post-listing, universal object editor, voice search, categories, notifications centre, PG detail and the live-notifications overlay. | `e2e/accessibility-controls.spec.ts` — dialog role, labelled heading, initial focus, Tab containment, Escape close, focus return to the opener (Chromium). |
| **D-13** | Accessibility (site header) | Medium | Three icon-only controls in the live site header were unnamed: the search clear button, the voice-search button (name came only from `title`), and the quick-menu close button. The empty search box rendered a nameless button. | Bare icons; `title` was treated as a label although it is only a fallback. | Added `aria-label` to all three (`Clear search`, `Search by voice`, `Close menu`); the profile-edit back arrow (`Back to profile`) was also unnamed. | Rendered scan: `no visible control on the home surface is left without a name` plus `searching and opening the quick menu adds no unnamed controls` — both pass on the fixed tree and fail on the unfixed one. |
| **D-14** | Accessibility / navigation | High | Pressing Escape in the PG detail closed the detail **and** the PG section behind it, dropping the user back to the home hub and losing the scroll position and listing context. | `PGSectionExperience` already closes its own detail on Escape; the new dialog hook called `onClose` a second time in the same key event, and React flushed the first close synchronously so the section's listener then saw `selected === null` and closed the section. | `useDialogFocus` now takes `{ closeOnEscape: false }` for overlays whose owner already handles Escape; PG detail uses it. | Probe after fix: 10 cards before and after Escape, PG section still mounted; `e2e/accessibility-controls.spec.ts` asserts Escape leaves the dialog and returns focus to the card's View button. |

Working tree after the first round: the concurrent session committed those fixes as `cd5a498` (*fix(classes,pg,chrome): close R3-D2 to R3-D4 UI, fixture and selector drift*). The second round left 11 modified tracked files (10 components + manifest) and one new test, plus the mission reports; nothing was committed by this session.

---

## 2. Investigated and deliberately not changed

| ID | Observation | Why not changed |
| --- | --- | --- |
| O-1 | `activeStyle` in `ClassesTimingsExperience` is pinned to `style3` with no setter; Style-1/2 detail code remains as dead UI. | Removing it is a product decision outside "fix defects"; the shipped experience is Style-3 and is now fully covered. |
| O-2 | `SiteChrome` reveals "Back to top" after `min(420, max(120, 50% of max scroll))` (working-tree change by a concurrent editor). | Reasonable for short pages; behaviour verified by the passing site-chrome suite. Not reverted (it is pre-existing user work). |
| O-3 | 18 unit tests skip without `BOS_LISTINGS_DATABASE_URL`. | They are PostgreSQL-only API suites; equivalent coverage runs in `run_local_validation.sh` and the booking/browser harnesses. Skips are reported, not hidden. |
| O-4 | Classes E2E is flaky once per run under load: a retry failed inside `context.close()` with `ENOENT … .trace`. | Trace-artifact teardown race, not product behaviour; passed on retry. Documented in the regression report. |
| O-5 | Home page renders no vertical overflow at 1440×900 (`main` ≈ 358 px). | By design for the bento landing hub; not treated as a layout bug. |

## 3. Open defects affecting release

None identified in application code by this mission. Release blockers that remain are **non-code gates** (hosted database state, production identity, restore point, credentials) — see `BOOKOURSPACE_FINAL_GO_NO_GO.md`.

## 4. Second-round discovery method and limits

The continued pass used three targeted lenses rather than a repeat of earlier work:

1. **Static accessible-name scan** over all 161 `src/**/*.tsx` files: every `<button>` whose content is only an icon and that has no `aria-label`/`aria-labelledby`/`title`. 106 raw hits were reduced by reading each flagged control: most were false positives (the name arrives as `{children}`, `{actionLabel}`, `{loc(...)}` or a literal text node next to the icon). Twelve were real (D-10).
2. **Duplicate-route audit** (`node scripts/audit-duplicate-routes.mjs`): no route is shadowed by another registration; the RPC re-definitions it lists are the expected forward-only migration chain.
3. **Mutating-route authorization scan**: all 147 `post/put/patch/delete` registrations in `src/server/*.ts` were inspected by module. Every module resolves identity through its injected `verifySession` and then applies `requireSuperAdmin`/`requireAdmin`/`requireHost`/`requireOwnedStayListing`/`handleCommitted` or an equivalent wrapper; the 71 routes that carry no guard token inside the first 2.5 kB of handler body are those whose guard sits in the wrapper (`handleCommitted`, `withActor`, `validateAndFinalize`, module-level `app.use`). No unauthenticated mutation was found, consistent with the 35-check negative suite.

The scan is heuristic: it proves the absence of the specific defects it looks for, not the absence of every possible one. Behavioural coverage remains the Playwright and SQL suites.

---

## R4 findings (2026-11-25)

### D-12 — Nested dialogs closed together and lost focus restoration (fixed, verified)

**Symptom.** The new `e2e/accessibility-controls.spec.ts` failed 2 of 6: Escape inside voice search and inside the PG listing detail did not leave focus on the control that opened the overlay; the PG case also closed the whole PG module because `PGSectionExperience` listens for Escape on `window` as well as the dialog hook listening on `document`.

**Fix (concurrent session, verified here).** `useDialogFocus` now remembers the pointer-down opener (`lastPointerOpener`, because Chromium does not focus every button on click), restores focus again on a `setTimeout(0)` after the closing render, and accepts `{ closeOnEscape: false }` so an overlay whose owner already closes it — `PgStyleThreeDetail` — does not also call `onClose` and close the screen behind it. The category/section Escape handler then closes only the detail.

**Evidence.** `e2e/accessibility-controls.spec.ts` 6/6 PASS (was 4/6); full Chromium run 135 passed / 0 failed.

### D-13 — No application↔schema contract check (fixed)

**Symptom.** The server addresses PostgreSQL directly (`from|into|update|join public.<name>`); a renamed or dropped relation would only surface as a runtime 500, and nothing compared the two sides offline.

**Fix.** `tests/schema-application-contract.test.mjs` extracts every relation the runtime code addresses and requires it to exist as a table **or** function in `supabase/schema_and_rls.sql` plus the 82 pinned migrations, with a second test that fails if the schema scan becomes vacuous. All 74 referenced names resolve; the 7 names that are not tables (`search_india_locations`, `service_listing_slots`, `stay_availability`, `stay_hold_units`, `stay_night_calendar`, `stay_price_quote`, `venue_public_calendar`) are set-returning functions defined in the chain.

### D-14 — Direct-API security suite was never part of the standing harness (fixed)

`tests/live-edit-backend-security.integration.test.mjs` existed but only ran when a database URL was supplied by hand. It is now §5k of `run_local_validation.sh` and passes on every rehearsal. It must run after the SQL fixtures — running it earlier makes the Super Admin role-management suite fail because the security suite flips roles and seeds businesses.


---

## R5 findings (2026-11-25)

### D-15 — Loading skeletons were unreachable; production flashed an empty state (fixed, verified)

**Symptom.** Both section components rendered `SkeletonGrid` while `isLoading` was true, but no caller ever set it. In a demo build local inventory hides this; in a production build the catalog is empty until `/api/marketplace/listings` answers, so the first paint claimed “No PGs match these filters” / “No services” instead of loading.

**Fix.** `MarketplaceContext` exposes `isCatalogLoading` (first hydration pending **and** no listings yet), set from a `finally` so a failed request also resolves it; `App.tsx` passes it to `PGSectionExperience` and `HomeServicesSection`. Demo builds are unaffected because their listings are present immediately.

**Evidence.** `e2e/loading-states.spec.ts` holds the catalog request open and asserts the rendered `[aria-busy="true"][aria-label="Loading results"]` skeleton with its pulse children is visible, then disappears after release and is replaced by listings or the explicit empty state: **2/2 PASS** with `BOS_E2E_NO_DEMO=1`. Full Chromium run 144 passed / 0 failed / 29 skipped; unit 483/465/0/18; lint 0; build 0.

### D-16 — The browser harness could not exercise a production-like empty catalog (fixed)

**Symptom.** `playwright.config.ts` only disabled demo inventory for the AI Studio path, which requires hosted Storage signing. There was therefore no way to test first-load behaviour of a build that starts with an empty catalog.

**Fix.** `BOS_E2E_NO_DEMO=1` maps to `VITE_ENABLE_DEMO_DATA=false`, leaving the ordinary run untouched. `tests/preview-isolation.test.mjs` pins the new expression instead of being relaxed.

**Evidence.** Same 2/2 loading run above; the full demo-mode suite skips those two tests with an explicit reason.

---

## R6 findings (2026-11-25)

### D-17 — Production served every asset and the document uncompressed (fixed, verified)

**Symptom.** No response in the production static path was compressed: `server.ts` mounted `express.static(dist)` with cache headers but no `Content-Encoding`, and the SPA fallback used `res.sendFile`. Measured on the built bundle, the entry chunk crossed the network at **513,541 bytes** and the stylesheet at **458,830 bytes**.

**Fix.** `src/server/staticAssets.ts` adds a bounded gzip middleware (in-memory cache, 24 MB / 200 entries, 1 KB threshold, text types only, `/api/` excluded, `Vary: Accept-Encoding`) plus `cacheControlFor()` and a traversal-safe resolver. `acceptsGzip()` + `compressedIndexHtml()` compress the SPA document, and `express.static` now runs with `index: false` so `/` reaches that fallback instead of being served raw.

**Evidence (built bundle served with production headers, `curl`).**

| Resource | Before | After (gzip) | Cache-Control |
| --- | --- | --- | --- |
| `/` document | 15,716 B | **4,559 B** | `no-cache` |
| `assets/index-*.js` (entry) | 513,541 B | **147,563 B** (−71 %) | `public, max-age=31536000, immutable` |
| `assets/index-*.css` | 458,830 B | **55,903 B** (−88 %) | `public, max-age=31536000, immutable` |
| `assets/fallbacks/pg.webp` | not gzipped (already compressed) | unchanged, `image/webp` | `public, max-age=86400, stale-while-revalidate=604800` |

`tests/static-compression.test.mjs` covers gzip vs identity, the 1 KB floor, already-compressed images, HEAD, traversal refusal and cache policy parity — **6/6 pass**. A real browser load of the built bundle reached the app shell in **1.6 s** with **4 KB document + 395 KB script + 55 KB CSS + 25 KB image** on the wire, no failed static responses and no console errors.

### D-18 — A missing hashed asset answered 200 with the SPA document (fixed, verified)

**Symptom.** `GET /assets/nope-12345678.js` returned **200** and `text/html`: the fallback served `index.html` for any unknown path. A stale or misspelled asset reference would therefore surface as a MIME-type error in the browser while monitoring saw a healthy 200.

**Fix.** The production fallback returns `404 text/plain` with `Cache-Control: no-store` for any path that ends in a file extension (real files are served by `express.static` first), and only then falls back to the document.

**Evidence.** `404` with `text/plain; charset=utf-8` for the missing asset; a real hashed asset still `200`; `/classes` still `200` with the gzipped document.

### D-19 — Home and two inline modules exposed no h1 or main landmark (fixed, verified)

**Symptom.** Rendered accessibility-tree checks found three structural gaps: the bento home had no `<h1>` (its first heading was a card `h3`), the inline Classes and Stays modules rendered inside a plain `<div>` so assistive technology had **no `main` landmark** to jump to, and the heading outline jumped `h1 → h3` on home, PG, services and stays because listing/empty-state headings are `h3`.

**Fix.** `App.tsx` renders a visually hidden `h1` plus an `h2` rung on home surfaces only; `ClassesTimingsExperience` and `HotelsStayExperience` expose `role="main"` when rendered inline (they keep `role="dialog"` standalone); PG, services and stays each gain a visually hidden `h2` above their listing area.

**Evidence.** `e2e/accessibility-tree.spec.ts` asserts one `main` landmark, a visible `h1` inside it, no heading-level jumps, `alt` on every image, an accessible name on every visible form control, a live region for listing state, the `ariaSnapshot()` of the voice dialog (name, modal state, `button "Voice search"`, `button "Close voice search"`) and that Tab lands on the skip link: **8/8 pass**. Existing `e2e/accessibility-controls.spec.ts` still **6/6**.

### D-20 — `_stay2_cloud_smoke` asserted a default that the product no longer ships (modernized, passing)

**Symptom.** The spec was permanently skipped and, when forced, failed on `Available stays in India` because it assumed the Airbnb-style Stay 2 surface is the default at `#stays`; the shipped default stay style is style 1. Its dialog assertions (`Sign in to book`, `Sample listing — not bookable`) also referred to copy the current dialog replaced with `Reserve` / `Check availability`.

**Fix.** The spec now selects the Stay 2 surface through the same persisted style preference the switcher writes, then asserts what the surface guarantees: fixture inventory labelled `Sample data`, the booking dialog opening with dates, an enabled server-confirmed CTA (`Reserve` / `Check availability`) and the disclosure that a reservation is only created after the server confirms a room, with **no card fields** in the dialog. The `#stays/old` fallback assertion is unchanged.

**Evidence.** `E2E_BASE_URL=http://127.0.0.1:5173 E2E_STAY2_SMOKE=1 … _stay2_cloud_smoke.spec.ts` — **1/1 pass** against the local stays catalog (52 properties in the dev database).

### D-21 — The AI Studio Storage test raced the hash router and used a removed selector (fixed, passing)

**Symptom.** `AI Studio preview decodes a re-signed Storage photo at natural size` timed out waiting for `section[aria-label="Venues agenda"] img[data-safe-image]`. Two causes: `#venues` was present at first paint, before the section router subscribed, so the home screen stayed up; and the selector targeted the agenda presentation, which the venues section does not render (see D-22). Its listings mock also missed requests carrying a query string.

**Fix.** The spec waits for the live shell, then sets the hash (deterministic, as the other section specs do), matches `**/api/marketplace/listings**`, waits for the `All Venues & Halls` heading and reads the listing `SafeImage` the venues surface actually renders. Once D-22 rendered the agenda (R6b), the photo is scoped to `section[aria-label="Venues agenda"]` again, as the spec originally intended.

**Evidence.** `BOS_E2E_AI_STUDIO=1 … safe-image-rendering.spec.ts -g "re-signed Storage photo"` — **1/1 pass**: the mock signed URL is requested, the image loads at natural size and the fallback path still applies.

### D-22 — `VenueAgendaView` was imported but never rendered (fixed, verified)

**Symptom.** `src/lib/sectionStyleSettings.ts` locked the venues preference to `'agenda'`, and `App.tsx` lazily imported `VenueAgendaView`, but nothing rendered it: the venues section always showed the card grid, so the locked style had no visible effect and the component was dead code.

**Fix (R6b).** The agenda presentation is now the live venues surface. `HallsMandapExperience` takes a required `style` prop (`'agenda' | 'showcase'`) and `App.tsx` passes `sectionStyles.venues`; the agenda style renders `VenueAgendaView` over the same filtered listings, keeping the “All Venues & Halls” heading, the venue filters and the empty state. The now-unused lazy import was removed, and the halls component imports the view directly. Activating the component exposed field reads that never matched `MarketplaceListing` (`priceFromPaise`, `area`, `city`, `verified`, `categoryLabel`), so rows now read `price`/`currency`/`priceUnit`, `location.area`/`location.city`, `subcategory`, `isVerified`, `providerRating`/`reviewCount` and the submitted `capacity`/`seatingCapacity` fields, with `SafeImage` retained. Each row is an `<article>` whose action carries `aria-label="View and book <title>"`, and its title is an `h2`, so the session-gated venue journey still resolves its card locators and the venues page keeps a valid heading order.

**Evidence.** `e2e/safe-image-rendering.spec.ts` scopes the signed-photo assertions to `section[aria-label="Venues agenda"]` again — with `e2e/accessibility-tree.spec.ts` that run is **12 passed / 1 skipped** (the skip is the AI Studio-only variant), and that variant passes **1/1** under `BOS_E2E_AI_STUDIO=1`. `BOS_RUN_VENUE_ONLY=1 bash supabase/tests/run_classes_ui_e2e.sh` — **exit 0**: venue journey **9/9**, cross-engine mobile/tablet surface **1/1 on chromium, firefox and webkit**, restart persistence **1/1**, with the persisted-state assertions unchanged. Lint 0, unit **483 tests · 465 pass · 0 fail · 18 skipped**, build 0.


### D-17 — Heading order skipped a level in module content and empty states (fixed, verified)

**Symptom.** The new `e2e/accessibility-tree.spec.ts` failed 3 of 8 on its first full run: `heading level jumps h1 → h3` for the PG listing cards, the Stay “No exact matches” empty state and the marketplace “No Matching Professionals Found” empty state. Card and empty-state titles were `h3` although the module exposes an `h1` and no `h2` sits between them.

**Fix (concurrent session’s design, verified here).** The section headers now carry a visually hidden level-2 anchor (`<h2 className="sr-only">PG and hostel listings</h2>`, `…Service listings`, `…Stay listings`, `…Marketplace sections`), so the existing `h3` cards and empty states sit correctly beneath it. An interim change of mine that retagged those `h3` titles as `h2` was reverted to keep that design; `HotelsStayExperience` also now exposes `role="main"` in its inline layout.

**Evidence.** Focused `accessibility-tree` + `accessibility-controls` run after the revert: **14/14 PASS** with `--retries=0`; lint 0. The full-suite numbers in the regression report are the run recorded there.

---

## R7 finding (2026-11-25)

### D-23 — An unmatched `/api/*` request returned the SPA document with `200 text/html` (fixed, verified)

**Area:** API contract / observability / error handling. **Severity:** Medium.

**Symptom.** In a process with PostgreSQL attached, a request to a misspelled or retired endpoint (for example `GET /api/marketplace/listings-typo`) matched no route and fell through to the SPA fallback, which answered **200 `text/html`** with the app document. Monitoring recorded a healthy request, and the client failed later with a JSON parse error instead of a clear route error. The R6 asset fix (D-18) covered paths with a file extension only; `/api/...` has none.

**Root cause.** No terminal handler existed for the `/api` namespace. Ordering was: API registrations → (database-free preview middleware, which answers only in preview mode) → Vite/static → SPA `app.get('*')`.

**Fix.** New `src/server/apiRouteNotFound.ts` (`apiRouteNotFound`) mounted in `server.ts` as `app.use('/api', apiRouteNotFound)` after every API registration and before the Vite/static/SPA handlers. It answers `404` `application/json` `{ ok:false, error:'API_ROUTE_NOT_FOUND' }` with `Cache-Control: no-store` for every method. Registered routes keep priority; non-API paths still receive the SPA document; the database-free preview middleware still answers `503 DATABASE_REQUIRED_FOR_SERVER_ROUTE` first.

**Files changed.** `server.ts` (2 lines: import + mount), `src/server/apiRouteNotFound.ts` (new), `tests/api-route-not-found.test.mjs` (new, 3 tests).

**Evidence.** `npx tsx --test tests/api-route-not-found.test.mjs` → **3/3 pass** (404 JSON + no-store, every method, no shadowing of a registered route, SPA still served for `/classes`); `tests/database-free-preview-security.test.mjs` → **1/1 pass** (preview semantics unchanged); `npm run lint` exit 0; `npm test` **486/468/0/18**; full Chromium **145/0/29** exit 0.

**Remaining limitation.** None known. The guard only proves route existence, not that every registered route is correctly authorized — that remains covered by the SQL/API negative suites in `run_local_validation.sh`.

## R8 findings (2026-11-25) — venues agenda rendered inspection

The agenda presentation from D-22 was inspected as a rendered surface: Chromium at 1440×900 and 390×844, with screenshots (`screenshots/venues-agenda-1440*.png`, `screenshots/venues-agenda-390*.png`, plus row and detail crops) and DOM measurements for heading order, row alignment, image state, overflow, target size and focus. Four defects were demonstrated and fixed. The showcase card grid, the venue filters, the empty state and the session-gated journey contracts are unchanged.

### D-24 — The venues page exposed two h1s and an out-of-order outline (fixed, verified)

**Symptom.** Rendered outline: `h1 BookOurSpace — find and book…`, `h2 Marketplace sections`, `h1 All Venues & Halls`, `h2 Venue agenda` — two level-1 headings, with the section title following a level-2 heading.

**Cause.** `HallsMandapExperience` rendered the module title as `h1` while the app shell already renders the document `h1`; the agenda title was `h2` beneath it.

**Fix.** The module title is `h2`, the agenda title is `h3`, and the shell keeps the only `h1`. `e2e/accessibility-tree.spec.ts` now rejects any page with more than one `h1` and pins the venues outline (h2 section title, h3 agenda).

**Evidence.** Rendered outline after the fix: `h1 BookOurSpace… / h2 Marketplace sections / h2 All Venues & Halls / h3 Venue agenda`; the new spec test passed in the full run.

### D-25 — The agenda rendered the price unit detached from its price (fixed, verified)

**Symptom.** Rows printed `₹85,000` in the right column and a stray `/day` chip in the meta line beside the reviews, so the unit read as unrelated text.

**Cause.** `priceUnit` was rendered as a standalone tag; the price itself carried no unit.

**Fix.** Price and unit render together (`₹85,000 /day`) and the tag was removed.

**Evidence.** Row text now reads `… "₹85,000", "/day"` as one right-hand group; `screenshots/venues-agenda-1440-row.png` and `screenshots/venues-agenda-390-row.png`.

### D-26 — At 390 px the venue name collapsed and the agenda header collided (fixed, verified)

**Symptom.** The row title truncated to “Sri Raja …” on a single line, and the section description overlapped the “12 venues” count, which wrapped beside the wrapped description.

**Cause.** The desktop grid and its “View venue” pill were reused unchanged on phones, where the pill occupied the right column; the header placed a long description and the count on one row.

**Fix.** The whole row is already the action, so the pill is `sm:`-only; the title clamps to two lines with the VERIFIED badge stacked beneath it on phones; the count shares the title line with the description underneath.

**Evidence.** Title width 84 → 147 px at 390 px with two readable lines; document and agenda-section `scrollWidth - innerWidth = 0`; no console errors or failed requests; all rows 366 px wide with identical x.

### D-27 — The venue detail dialog could not be dismissed by keyboard (fixed, verified)

**Symptom.** The dialog opened by an agenda row carried `role="dialog"` and `aria-modal="true"` but had no initial focus, no Tab containment, no Escape dismissal and no focus restore: a keyboard user could not leave the view they had opened.

**Cause.** `VenueDetailModal` was the only overlay in the app that never called the shared `useDialogFocus` hook.

**Fix.** Wired `useDialogFocus(true, onClose, panelRef)` and gave the panel a ref plus `tabIndex={-1}`.

**Evidence.** Probe: Escape from a pointer-opened and from a keyboard-opened dialog both close it and return focus to the row button (`aria-label="View and book …"`); no venue spec presses Escape, so the journey contract is unchanged.

### R8 final-tree verification

**Tree:** `feat/universal-gps-tracking` @ `89204f5` plus the uncommitted R6b/R7/R8 work. A concurrent session kept editing during this round; nothing was reverted, stashed or committed here.

| Gate | Command | Result |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | **PASS** (exit 0) |
| Unit suite | `npm test` | **486 tests · 468 pass · 0 fail · 18 skipped** |
| Production build | `npm run build` | **PASS** (exit 0) |
| Migration manifest | `node supabase/tests/migration_manifest.mjs` | **PASS** — baseline + 82 migrations, unique versions, sha256 match |
| Chromium full suite | `BOS_PLAYWRIGHT_PORT=4651 npx playwright test --project=chromium` | **145 passed · 0 failed · 29 skipped** (6.6 m, exit 0) |
| PostgreSQL 17 rehearsal | `npm run test:db` | **PASS** (exit 0) — baseline 14 tables, 82 migrations applied in filename order, §5k 20/20; verdict `functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1` |

---

### R9 independent release-candidate review (2026-11-25)

**Tree at the start:** `feat/universal-gps-tracking` @ `89204f5`, 44 working-tree entries (26 modified + 18 untracked), matching the brief.
**Tree at the end:** HEAD moved to `dcb4c2a` (*fix(server): answer JSON 404 for unmatched API routes*) when the concurrent development session committed three files that were already on disk (`server.ts` +6, `src/server/apiRouteNotFound.ts` +21, `tests/api-route-not-found.test.mjs` +55) — content every gate below already exercised. This review committed, staged, stashed, reset or reverted nothing; at the time of the audit the branch sat **2 commits ahead of `origin` (`f6c36ac`) and unpushed**. Both commits were pushed afterwards (`git push origin feat/universal-gps-tracking` → `f6c36ac..dcb4c2a`), and local HEAD and origin HEAD were both verified as `dcb4c2a` with **0 commits ahead or behind** (R10 reconciliation, below). No deployment occurred, no hosted Supabase resource was accessed or modified, and the working tree stayed dirty.

### D-28 — The keyboard-order assertion cannot pass in WebKit (fixed, verified)

**Symptom.** `e2e/accessibility-tree.spec.ts` › *keyboard order starts at the skip link and never leaves the visible shell* failed under `--project=webkit` (`expected "skip"`, received the language selector's option text) while passing in Chromium and Firefox.

**Cause.** Not the application. WebKit keeps Safari's default *"Tab highlights form controls only"* behaviour, so links are not sequential Tab stops there. Measured against the running app: the first Tab lands on `a[href="#bos-main-content"]` in Chromium and Firefox, and on the language `<select>` in WebKit; a freshly injected, fully visible, `position:fixed` anchor inserted as the first child of `<body>` was skipped as well; `link.focus()` works and the link renders normally when focused. Four hiding techniques were tried in the live page (`translateY(-160%)`, `clip-path: inset(50%)`, classic `clip: rect(0 0 0 0)`, `opacity: 0`) and all behaved identically, which rules out the app's CSS as the cause.

**Fix.** The assertion is skipped for WebKit with that reason inline; Chromium and Firefox still assert that the first Tab stop is the visible skip link. No product CSS, markup or behaviour changed — the experimental CSS change made while diagnosing was reverted after the measurement.

**Evidence.** `npx playwright test e2e/accessibility-tree.spec.ts --project=chromium --project=firefox --project=webkit` → **26 passed · 1 skipped · 0 failed** (the skip is this WebKit test).

### D-29 — "Current state" documents still described the pre-`89204f5` tree (fixed, verified)

**Symptom.** `BOOKOURSPACE_NEW_CHAT_HANDOVER.md` still named `f6c36ac` as HEAD and "in sync" with origin and treated the whole worktree as uncommitted after it; `BOOKOURSPACE_OWNER_APPROVAL_CHECKLIST.md` was headed "R5" with `483/144` evidence. A new session or releaser following those headers would audit the wrong commits and the wrong gate numbers.

**Fix.** Rewrote the handover header and §1/§1.1 state (HEAD `dcb4c2a`, parent `89204f5`, pushed tip `f6c36ac` at the time — both commits were pushed later, see above — and which files those commits took over), re-headed the owner checklist to R9 with the current evidence line, and added an R9 pointer above the historical R5 summary in the regression report. Gate procedures, thresholds and stop conditions were untouched.

**Evidence.** Header diffs above; the R9-time reading was `## feat/universal-gps-tracking...origin/feat/universal-gps-tracking [ahead 2]`, and after the push the same command shows `## feat/universal-gps-tracking...origin/feat/universal-gps-tracking` with no ahead/behind marker.

### R10 — post-push documentation reconciliation (2026-11-25)

`89204f5` and `dcb4c2a` were pushed to `origin/feat/universal-gps-tracking` (`f6c36ac..dcb4c2a`, exit 0, no force). Local HEAD and origin HEAD both verified as `dcb4c2a`, the branch synchronised with **zero commits ahead or behind**, and the working tree still dirty with concurrent uncommitted work. Nothing was staged, committed, deployed, reset, stashed, checked out or cleaned; no hosted Supabase resource was accessed. Statements above that described the branch as "ahead 2 / unpushed" were corrected in place; the R9 findings, defect narratives, D-28/D-29 evidence and gate results are unchanged, and remain **local validation evidence, not production deployment evidence**.

### L-1..L-5 — verified by execution (R16, 2026-11-25)

Earlier rounds listed these as fixed on the strength of source inspection or helper probes. Those statements were not evidence; the rows below record only checks that were actually executed over HTTP, in a browser, or through the real React/DOM runtime in R16. Each row names the command result that backs it.

| ID | Defect found in R16 | Fix in this tree | Executed evidence |
| --- | --- | --- | --- |
| L-1 | `ETag` was `W/"<path>-<mtime>"`, so content changes that preserved the mtime kept the old validator; 304 responses also omitted `Cache-Control` and `Vary`. R18 found identity requests still fell through to `express.static`\'s weak size+mtime ETag, so a same-size preserved-mtime rewrite could return a stale 304 with an empty body. | `src/server/staticAssets.ts` now serves compressible text assets (>= 1 KB) for both gzip and identity with a strong SHA-1 content validator per representation (`"<digest>"` for identity, `"<digest>-gzip"` for gzip), matches `If-None-Match` per RFC 7232 (`*`, comma lists, `W/` weak comparison), and repeats `ETag`/`Vary`/`Cache-Control`/`Last-Modified` on 304. Gzip bodies are cached by content tag, not mtime; identity is no longer delegated to `express.static` for these assets. | `npx tsx --test tests/static-compression.test.mjs` → **23/23 pass** after this fix. L-1 HTTP cases: 200 carries a strong gzip-tagged ETag; matching gzip tag ⇒ **304 with empty body and preserved `ETag`, `Vary: Accept-Encoding`, `Cache-Control: public, max-age=31536000, immutable`**; non-matching tag ⇒ 200 + body; `*` ⇒ 304; `W/<etag>` and a matching member of `"other-tag", W/"stale", <etag>` ⇒ 304. Rewriting a gzip-served file to the same byte length and restoring its mtime produces a different ETag, serves the new bytes, the old tag does not revalidate, and the new tag returns 304. The same same-size preserved-mtime rewrite over an **identity** request (`Accept-Encoding: identity`) now produces a different strong identity ETag, serves the new bytes, the stale identity tag returns **200 with the new bytes** (not 304), and the new identity tag returns 304. |
| L-2 | The wildcard was mis-parsed when written with a quality value (`*;q=0` was treated as `q=1`), and no 406 path existed for a request that accepts no representation. | `negotiateStaticEncoding()` implements RFC 7231 §5.3.4 (explicit `gzip` beats `*`; identity acceptable unless `identity;q=0` or `*;q=0`; gzip preferred when both are acceptable) and the middleware answers **406** with `Vary: Accept-Encoding` when the asset's available encodings are all excluded. | Same HTTP suite: `gzip`, `GZIP`, `Gzip;q=0.5`, `gzip, identity;q=0` ⇒ 200 gzip; `*` ⇒ gzip; **`gzip;q=0, *;q=1` ⇒ identity, never gzip**; `identity`, `identity;q=1`, `gzip;q=0`, `deflate`, empty header ⇒ identity; **`gzip;q=0, identity;q=0`, `identity;q=0`, `*;q=0` ⇒ 406** with no `Content-Encoding`; a conditional request from an identity-only client receives 200 identity, never the excluded gzip variant. |
| L-3 | The production SPA fallback in `server.ts` still used dot-rejection (`/\.[a-z0-9]{1,8}$/i`), not the `assetHasExtension` policy: `/venues/example.test` returned the 404 text and a missing `.png` could receive the SPA document with 200. | `assetHasExtension()` is exported from `src/server/staticAssets.ts` with a real static-asset extension set (compressible types plus images, fonts, media, pdf, wasm, zip) and `server.ts` uses it for the fallback 404. | Same HTTP suite over a chain that mirrors `server.ts` (`staticCompression` → `apiRouteNotFound` → `express.static` → SPA fallback): `/venues/4.5-star`, `/venues/example.test`, `/classes` ⇒ **200 `text/html`** with `Cache-Control: no-cache`; `/assets/missing.js`, `/assets/missing.css`, `/assets/missing.png` ⇒ **404 `text/plain`, `Cache-Control: no-store`**, body is not the SPA document; existing hashed JS ⇒ 200 gzip `application/javascript` immutable; unmatched `/api/marketplace/nope` ⇒ **404 JSON `API_ROUTE_NOT_FOUND` `no-store`** while `/api/known` still returns 200. |
| L-4 | The sample-inventory smoke test had only been inspected in earlier rounds, and the safety behaviour had never been exercised in a browser during this audit. | Guards unchanged and not weakened: `demoBookable` requires `NODE_ENV !== 'production'` **and** `BOS_STAY_ALLOW_DEMO_BOOKING === '1'` (plus the `bos.allow_demo_booking` GUC); `previewOnly` in `StayDetail`/`StayCheckoutPage` blocks demo inventory. | Exact documented command executed twice: `E2E_BASE_URL=http://127.0.0.1:5173 E2E_STAY2_SMOKE=1 npx playwright test e2e/_stay2_cloud_smoke.spec.ts --project=chromium` → **2 passed (6.5s), exit 0**. Assertions observed: the Stay 2 surface renders the local fixture listings and opens the booking dialog while Stay 1 remains at `#stays/old`; a sample stay with `{demo: true, demoBookable: false}` **cannot be reserved or paid for**. Note: a freshly seeded throwaway cluster returned `total: 0` from `/api/stays/search` because the seed does not set `listings.is_verified`/`verified_by` or the provider projection's `verified` flag, so the first attempt failed on the wrong catalog; the documented `.local/stays-db` catalog serves 44 stays and passes. That is a seed/test-infra reproducibility gap, not an L-4 safety regression. |
| L-5 | `useDialogFocus` attached one `document` keydown listener per open overlay with no stack, so when the provider wizard mounted the Universal Object Editor, **a single Escape closed both dialogs** (and Tab trapping was equally shared). | `src/hooks/useDialogFocus.ts` keeps a mount-ordered `openDialogTokens` stack; only the last (topmost) dialog handles Escape and Tab, and leaving the stack restores focus to the opener as before. | New `e2e/nested-dialogs.spec.ts` executed in Chromium: signs in through the local demo-host flow, opens `PostListingWizard` from the footer, opens the editor via **Plug & Play Web Elements**, asserts `getByRole('dialog')` count is **2**, presses Escape once and asserts the editor is gone **while the wizard is still visible and focus is inside the wizard**, presses Escape again and asserts the wizard is gone and the footer **Post Free** button is focused. The test was run **red** with the topmost guard temporarily removed (it failed on `expect(wizard).toBeVisible()`), then **green** after the guard was restored. `npx tsx --test tests/dialog-hook-order.test.mjs` remains **7/7 pass**. |

**Reviewed with no defect found:** API routing after the terminal `/api` 404 (no `register*Api` call follows it), authorization middleware (unchanged), the `isCatalogLoading` hydration flag and its `finally` reset, `resolveSectionState` ordering (loading → error → empty/results), `SkeletonGrid` semantics, the shared dialog hook in every overlay, and the migration/RLS tree (untouched by this round).

### R16 — independent L-1..L-5 runtime verification and closure (2026-11-25)

Independent re-audit on `feat/universal-gps-tracking` @ `2a270ee` (ahead 1 of origin), 2 stashes preserved, 40 changed paths left in place. No commit/push/reset/checkout/stash/clean/deploy; no secrets read; no Supabase CLI/hosted DB/production/migration/credential operation.

**What R16 found beyond R15 claims:**
- **L-1** ETag was mtime+path (`W/"path-mtime"`) and 304 responses omitted `Cache-Control`/`Vary`. A same-size content rewrite with preserved mtime could keep a stale validator. Fixed to content SHA-1 strong validators per encoding and RFC 7232 weak comparison.
- **L-2** `parseAcceptEncoding` did not parse `*;q=...` correctly and there was no 406 path. Fixed with RFC 7231 negotiation (`negotiateStaticEncoding`) and 406 for explicitly unacceptable asset requests.
- **L-3** `server.ts` production SPA fallback still used `/\.[a-z0-9]{1,8}$/i` dot-rejection, so `/venues/example.test` returned 404 and a missing `.png` could fall through as SPA. Fixed by exporting `assetHasExtension` with a real static-asset extension set and using it in `server.ts`.
- **L-4** The documented gated smoke command was not executed in R15. R16 executed it exactly as documented against the documented local dev catalog and it passed 2/2. A first attempt against a freshly seeded throwaway DB failed because the seed left listings unverified / host projection unverified, so search returned `total: 0`; this is a seed/test-infra reproducibility gap, not an L-4 safety regression.
- **L-5** The reported nested-dialog case is real (`PostListingWizard` mounts `UniversalObjectEditorModal`). A shared document keydown listener in `useDialogFocus` caused one Escape to close both dialogs. Fixed with a mount-ordered topmost-dialog stack; Escape/Tab are inert for non-topmost dialogs.

**Executed evidence:**
- `npx tsx --test tests/dialog-hook-order.test.mjs tests/api-route-not-found.test.mjs tests/static-compression.test.mjs` → **32/32 pass** (static-compression alone 22/22, including preserved-mtime content change, wildcard/comma/weak validators, 304 no-body + cache headers, Accept-Encoding matrix + 406, dotted routes, missing asset 404s, unmatched `/api/*` 404 JSON).
- `E2E_BASE_URL=http://127.0.0.1:5173 E2E_STAY2_SMOKE=1 npx playwright test e2e/_stay2_cloud_smoke.spec.ts --project=chromium` → **2 passed (6.5s), exit 0** (documented catalog).
- `e2e/nested-dialogs.spec.ts` (new): **1 passed** on the fixed hook; same test **failed** when the topmost guard was temporarily removed, then passed again after restore.
- Full unit suite `npm test` → **509 tests, 491 pass, 0 fail, 18 skipped, exit 0**.
- `npm run lint` (tsc --noEmit) → exit 0. `npm run build` → exit 0.
- Full Chromium E2E (`BOS_PLAYWRIGHT_PORT=5188`, isolated harness, `--retries=0`) → **176 tests: 146 passed, 30 skipped, 0 failed, exit 0**.

**Decision:** READY FOR STAGING REVIEW (local validation evidence only). Production remains **NO-GO** on the 8 owner gates: production Supabase identity, credential/role rotation, verified backup+restore, migration-ledger reconciliation, hosted RLS validation, staging deploy authorization, production deploy authorization, production smoke+rollback.
