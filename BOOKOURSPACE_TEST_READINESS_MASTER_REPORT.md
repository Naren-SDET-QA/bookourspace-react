# BookOurSpace Test Readiness Master Report

Date: 2026-12-01  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `c2740d4c1f8a05c865973cf846a0020e29801818`  
Working tree: preserved (dirty + untracked; no reset, stash, commit, or push)

## Verdict

**READY FOR LOCAL TESTING**

Every local quality, authorization, disposable-database, Chromium / Firefox / WebKit, PG / stays / services, Realtime, and production-build gate that was executed in this Fast Track passed. The application is ready for comprehensive **local** testing on this Mac with `npm run dev:local` and the isolated Playwright harness.

This is not production readiness and is not authorization for hosted writes, hosted migrations, credential rotation, or deployment.

## What this Fast Track changed

Safe local-only work:

- Local-dev authentication now issues Customer, Owner (provider), Admin, and Super Admin sessions from seeded PostgreSQL profiles. Super Admin HMAC tokens carry `scope: 'super_admin'` and re-check `profiles.is_super_admin` locally. Production still returns 404 for `/api/auth/local-dev/session`.
- The auth modal exposes all four local test roles.
- `npm test` starts a throwaway loopback PostgreSQL cluster, applies baseline + migrations, and runs the Node suite against that cluster. It never uses hosted Supabase or the shared `55440` / `bookourspace_dev` database.
- Regression coverage added for local-dev role binding, Super Admin overview authorization, and Chromium Customer / Owner / Admin / Super Admin console access.
- PG administrator browser journey locators follow Style 3 (`View` / `View & book`, `#pg-search`, Escape then Bottom Navigation **My Bookings**).

## Executed evidence (do not treat unrun suites as passing)

| Gate | Result | Counts |
| --- | --- | --- |
| `npx tsc --noEmit` | PASS | exit 0 |
| `npx vite build` | PASS | exit 0 (chunk-size warnings only) |
| `npm test` (disposable PostgreSQL unit/integration/auth/API) | PASS | **593 tests: 592 passed, 0 failed, 1 skipped** |
| `npm run test:db` | PASS | `ALL CHECKS PASSED` (functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1; Live Edit HTTP 20/20; venue HTTP 1/1) |
| `LC_ALL=C npm run e2e` (Chromium, before extra Owner/Admin cases) | PASS | **188 tests: 157 passed, 0 failed, 31 skipped** |
| `e2e/local-dev-roles.spec.ts` Chromium (after Owner/Admin cases) | PASS | **5 passed, 0 failed** |
| Playwright Firefox (`--project=firefox`) | PASS | **158 passed, 1 flaky (passed on retry), 31 skipped, 0 failed** |
| Playwright WebKit (`--project=webkit`) | PASS | **158 passed, 32 skipped, 0 failed** |
| `npm run test:db:stay-payments` | PASS | 47 + 5 restart checks |
| `npm run test:services` | PASS | **22 passed, 0 failed** |
| `npm run test:db:pg` | PASS | phase1 38/38, phase2 6/6, browser journeys PASS |
| `npm run test:db:pg-payments` | PASS | HTTP + Chromium/Firefox/WebKit PG style1 |
| `npm run test:db:pg-admin` | PASS | phase1 42/42, phase2 4/4, Razorpay 21/21; browser 37/37 × Chromium mobile/desktop, Firefox mobile, WebKit mobile |
| `npm run test:services:ui` | PASS | `ALL HOME SERVICES UI CHECKS PASSED` |
| `npm run test:realtime` | PASS | **7 passed, 0 failed** (isolated local Supabase stack, API `http://127.0.0.1:60400`) |
| Hosted Google OAuth live sign-in | NOT RUN | local-only safety rule |
| `npm run test:db:mumbai-oauth` | NOT RUN | hosted |

The single Node skip is intentional: `tests/payment-settlement-safety.test.mjs` documents that admin listing review is PostgreSQL-only and is covered by disposable PostgreSQL suites.

Chromium / Firefox skips are existing opt-in journeys (Stay 2 cloud smoke, classes-training, loading skeletons, movies-showtimes, production-hosted GET, AI Studio storage photo, services-booking without harness fixtures, stays-real, venue authenticated browser). WebKit has one extra skip in `e2e/accessibility-tree.spec.ts` (Tab order). They were skipped by the specs, not hidden.

Firefox flake: `e2e/safe-image-rendering.spec.ts` “Google AI Studio-style preview signs real venue media in the Halls shell” failed once then passed on retry #1. Final Firefox result is 0 failed.

## Environment separation (this tree)

This repository’s production guard still classifies Mumbai `obkfgxjzlscungkhbyvq` as a **development** Supabase ref (`DEVELOPMENT_SUPABASE_PROJECT_REFS`). Production Node still refuses that ref unless a dedicated `BOS_PRODUCTION_SUPABASE_PROJECT_ID` is set. `tests/production-supabase-separation.test.mjs` passed.

Local listings and bookings use loopback PostgreSQL (throwaway clusters for tests, `55440` / `bookourspace_dev` for `dev:local`). Vite `.env.local` still points the **browser Auth client** at hosted Mumbai. Local testing therefore exercises HMAC sessions and local listings; a real Google login still talks to hosted Auth.

`cli_login_postgres` was not connected to and was not altered. It must remain NOLOGIN.

## How to test locally

```bash
cd /Users/aa/Downloads/bookourspace-react
LC_ALL=C npm run dev:local          # http://127.0.0.1:3000 (or PORT)
# Sign-in modal → Continue as Customer | Owner | Admin | Super Admin
# Requires BOS_LOCAL_DEV_AUTH=1 (already in .env.local)
```

Isolated browser suite:

```bash
LC_ALL=C npm run e2e                          # Chromium
LC_ALL=C npx playwright test --project=firefox
LC_ALL=C npx playwright test --project=webkit
```

## Remaining limits

See `BOOKOURSPACE_REMAINING_BLOCKERS.md`. Hosted Google identity, hosted schema alignment, live Razorpay, and native devices were not executed here.
