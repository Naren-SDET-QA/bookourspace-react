# BookOurSpace Test Execution Report

Date: 2026-12-01  
Repository: `/Users/aa/Downloads/bookourspace-react`  
HEAD: `c2740d4c1f8a05c865973cf846a0020e29801818` on `feat/universal-gps-tracking`

Commands were run from `/Users/aa/Downloads/bookourspace-react`. Unexecuted suites are listed as NOT RUN.

## 1. TypeScript

```bash
npx tsc --noEmit
```

**PASS** — exit 0.

## 2. Production Vite build

```bash
npx vite build
```

**PASS** — exit 0, built in 905ms (vite 8.3.8). Chunk-size warnings only (`index-BCH1u3FU.js` > 500 kB). No build errors.

## 3. Unit / integration / authorization / API (`npm test`)

```bash
npm test
# → node tests/run-unit-suite.mjs
```

Disposable cluster: `/var/folders/.../T/bos-unit-db.Rkk6Re` on `127.0.0.1:60573/bookourspace_test`.  
Baseline + **86** migrations applied. Hosted URLs stripped from child env.

**593 tests: 592 passed, 0 failed, 1 skipped, duration ~43.4s** (plus cluster setup).

The skip is explicit in `tests/payment-settlement-safety.test.mjs` (PostgreSQL admin listing review covered elsewhere). Advertisement persistence and two-instance session revocation ran against the disposable DSN (no longer skipped).

Stay-search `42501` and `53300` log lines are expected fail-closed cases inside passing tests.

## 4. Local database validation (`npm run test:db`)

```bash
npm run test:db
# → bash supabase/tests/run_local_validation.sh
```

Throwaway PostgreSQL 17.11. Migrations through `20261130120000_advertisement_campaigns.sql`. Tables: 94.

**PASS** — `ALL CHECKS PASSED`

Printed suite totals from the harness verdict line:

- functional=64
- contact=25
- app_config=14
- rural=10
- profile_privacy=10
- super_admin=12
- bootstrap=6
- media=20
- concurrency=1 (no double booking)

Additional HTTP children inside the same script:

- venue PostgreSQL HTTP: 1 passed
- Live Edit backend security: 20 passed, 0 failed

## 5. Browser (Playwright)

Isolated `npm run dev:local` with throwaway DB. Synthetic Mumbai public Auth config; tests intercept OAuth URLs.

### Chromium (`LC_ALL=C npm run e2e`)

**First full run (before Super Admin heading locator fix):** 156 passed, 1 failed (`e2e/local-dev-roles.spec.ts` Super Admin console text), 31 skipped.

**Affected spec after heading fix:** 3 passed.

**Second full Chromium run:** **188 tests: 157 passed, 0 failed, 31 skipped** (8.7 minutes).

**Owner/Admin cases added after that full run.** Isolated rerun:

```bash
BOS_PLAYWRIGHT_PORT=47647 BOS_PLAYWRIGHT_DB_PORT=57647 npx playwright test e2e/local-dev-roles.spec.ts --project=chromium
```

**5 passed (22.1s)** — four role buttons; Owner and Customer cannot open Ad Management; Admin opens the console without Super Admin scope; Super Admin can.

A full Chromium matrix was **not** rerun after those two extra cases. Firefox and WebKit matrices **were** run against the five-test spec.

### Firefox (`npx playwright test --project=firefox`, port 48547)

**158 passed, 1 flaky (passed on retry #1), 31 skipped, 0 failed** (10.6 minutes). Exit 0.

Flaky test: `e2e/safe-image-rendering.spec.ts` “Google AI Studio-style preview signs real venue media in the Halls shell”.

### WebKit (`npx playwright test --project=webkit`, port 49547)

**158 passed, 32 skipped, 0 failed** (10.4 minutes). Exit 0.

The extra skip vs Firefox is `e2e/accessibility-tree.spec.ts` (WebKit Tab order).

Skipped by spec design (not failures): Stay 2 cloud smoke, classes-training, loading-states, movies-showtimes, production-hosted, AI Studio storage photo, services-booking without harness env, stays-real, venue-booking-cross-browser, venue-booking.

## 6. Module throwaway API / browser harnesses

All of these create private PostgreSQL clusters and never contact hosted Mumbai.

| Script | Result |
| --- | --- |
| `npm run test:db:stay-payments` | **PASS** — 47/47 then 5/5 after restart. Checkout priced by server; Razorpay sandbox capture; refund; concurrency 3 guests / 2 rooms. |
| `npm run test:services` | **PASS** — 22/22 Node + browser (Super Admin builder, GPS, denied GPS, mobile views). |
| `npm run test:db:pg` | **PASS** — phase1 38/38, phase2 6/6, provider→Admin→customer Playwright PG journey. |
| `npm run test:db:pg-payments` | **PASS** — signed settlement, RLS, restart; Playwright PG style1 Chromium/Firefox/WebKit mobile/tablet/desktop (12 browser checks). |
| `npm run test:db:pg-admin` | **PASS after locator repair** — phase1 42/42, phase2 4/4, Razorpay 21/21; browser 37/37 on Chromium mobile, Chromium desktop, Firefox mobile, WebKit mobile. |
| `npm run test:services:ui` | **PASS** — customer cancel / provider complete / admin refund (5.9s) and restart persistence (3.2s). |
| `npm run test:realtime` | **PASS** — 7/7 on isolated `supabase start --workdir` (GPS WS, RLS, reconnect, OTP, recurrence, private Storage). |
| `npm run test:db:mumbai-oauth` | **NOT RUN** — hosted |

PG admin browser journey initially failed on Style 3 locators (`View details for …` vs `View` / `View & book`) and on mobile Bottom Navigation covered by the PG overlay. Harness updated; suite rerun to PASS. Security assertions were not relaxed.

## 7. Production / test isolation checks that did run

Included in `npm test`: `tests/production-supabase-separation.test.mjs`, `tests/production-fail-closed.test.mjs`, `tests/production-persistence-safety.test.mjs`, `tests/preview-isolation.test.mjs`.

Mumbai `obkfgxjzlscungkhbyvq` is a development ref in this tree. Production without a dedicated `BOS_PRODUCTION_SUPABASE_PROJECT_ID` fails closed. Local listings DSNs used by tests were loopback throwaway clusters.

## 8. Not claimed

- Hosted Google sign-in against live Auth users
- Hosted RLS with real Customer/Owner/Admin/Super Admin JWTs
- Live Razorpay/UPI provider callbacks
- Native Android/iOS device journeys
- Any hosted migration apply
- Full Chromium matrix after the two extra local-dev role cases (those 5 tests passed in isolation; Firefox/WebKit matrices include them)
