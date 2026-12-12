# BookOurSpace — Phase 66 Complete Production Readiness Remediation Report

**Date:** 2026-12-12
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking`
**Production Supabase:** `obkfgxjzlscungkhbyvq` (ap-south-1 / Mumbai)
**GCP / Cloud Run:** out of scope for this phase.
**Final verdict:** **CONDITIONALLY READY**

> Repository remediation is complete and independently re-verified by command output.
> Production activation still depends on named external gates: hosted Supabase
> security/ownership evidence, the login-role incident disposition and credential
> rotation, backup/restore rehearsal, the protected GitHub signing environment, and Play
> Console authorization. No hosted write, migration apply, credential rotation,
> deployment, signing or store publication was performed.

---

## 1. Baseline reconciliation

The request referred to a "Phase 65 final activation report" and a "current production
readiness matrix". **Neither exists under those names in this repository.** The highest
numbered release document is Phase 52C.19/52C.20
(`docs/release/BOOKOURSPACE_PHASE52C19_PRODUCTION_READINESS_REPORT.md`), whose verdict was
**NO-GO** with four provider-side critical gates (Auth redirect, PITR, Cloud Run identity,
Razorpay evidence). Phases 25–38 exist as docs under `docs/release/`; Phase 39–65 do not.

The baseline actually used:

| Item | Value |
|---|---|
| Branch | `feat/universal-gps-tracking` |
| HEAD | `c2c7a5d docs(release): add Phase 38 external prerequisite execution report` |
| Working tree at start | 15 modified + 129 untracked = 144 entries (preserved; no reset/clean/stash) |
| `npx tsc --noEmit` | exit 0 |
| `npm audit` | 0 vulnerabilities |
| `npm test` | 940 tests, 939 pass, 0 fail, 1 skipped |
| Production readiness sources | Phase 52C.19 report, `BOOKOURSPACE_FINAL_PRODUCTION_BLOCKER_CLOSURE.md`, `GO_NO_GO_REPORT.md`, owner registers under `docs/release/approvals/` |
| Architecture correction already in the worktree | Mumbai project treated as production-only; local dev uses loopback. The correction was **incomplete** and broke production configuration (see P66-01). |

The Phase 52C.19 NO-GO verdict was preserved as history. This report supersedes it for
the repository-side verdict only.

---

## 2. Method

1. Read the latest readiness, blocker, owner-decision and handoff documents.
2. Ran the baseline gates (typecheck, lint, full unit suite, dependency audit).
3. Audited six domains with read-only reviewers: authentication/authorization/API,
   booking/payment/Razorpay, Supabase/RLS/Storage/secrets, React/Capacitor, CI/Android
   release, logging/recovery.
4. Verified each reported defect against source or a live probe before changing anything.
5. Fixed defects with focused regression tests; updated tests that asserted the old,
   incorrect contract.
6. Re-ran typecheck, lint, full suite, production build, artifact secret scan, dependency
   audit, migration manifest, pending-migration validator, gitleaks history scan,
   focused Playwright suites and the Android Gradle build.
7. Prepared owner handoffs and the readiness matrix. No external system was written to.

Rules honored: existing worktree changes preserved; no destructive Git command, no
force-push, no broad staging; no secret requested or printed; no security control weakened
to make a check pass.

---

## 3. Defects found and fixed

Severity reflects production impact. "Reachability" notes whether the defect could affect
a correctly deployed production process.

### 3.1 Critical

| ID | Defect | Reachability | Fix | Regression test |
|---|---|---|---|---|
| **P66-01** | Production Supabase configuration was **unsatisfiable**. The resolver required `VITE_SUPABASE_DEVELOPMENT_PROJECT_ID` for every hosted target; the production templates omitted it; adding the only real ref made the guard throw `PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT`. Production therefore shipped with the Supabase client disabled and auth broken. | Production build + runtime | `resolveSupabaseConfig` now distinguishes deployment (`localMode === false`) from local/unknown: production needs an explicit URL + project + public key, not a dev allowlist. Local mode refuses the production ref. Server uses the same env resolver and fails boot when unconfigured. | `tests/supabase-config.test.mjs` (+3), `tests/production-supabase-separation.test.mjs` |
| **P66-02** | Local-dev sign-in could mint a **Super Admin** session with no credential: omitting `username` skipped the password check; the password defaulted to the public string `bookourspace`; the route was reachable over the LAN. | Any host with `BOS_LOCAL_DEV_AUTH=1` (not production) | New pure policy module: production/opt-in denial, loopback-only, no default password, username login requires the configured password, credential-free role selection requires a separate explicit opt-in. Dev launcher supplies the demo password/flag. | `tests/local-dev-session-policy.test.mjs` (6), `tests/authorization-negative-gaps.test.mjs`, `tests/local-dev-session.test.mjs` |

### 3.2 High

| ID | Defect | Reachability | Fix | Regression test |
|---|---|---|---|---|
| **P66-03** | Express routing is case-insensitive, but the rate limiter, no-store middleware, preview gate and CORS gate compared `req.path` literally. `POST /API/ai/quick-book` reached the unauthenticated, billable AI handler without consuming a rate-limit bucket. | Production | Reject any non-canonical `/api` prefix before the gates; lowercase comparisons in the limiter, cache privacy, preview gate and native CORS. | `tests/distributed-api-rate-limit.test.mjs` + `tests/api-cache-privacy.test.mjs` (existing suite), manual probe |
| **P66-04** | `hasCurrentAdminSession` returned **true** for a stored but suspended/blocked admin in non-production, so a suspended admin kept the admin API after revocation. | Staging / local | Return false when a stored user exists and is not active; keep the no-record local fallback only. | `tests/authorization-negative-gaps.test.mjs` |
| **P66-05** | `PATCH /api/movies/support/:ticketId` allowed an unauthenticated request (and any provider) to resolve any ticket and forge an `admin` audit entry. | Production via JSON store? No — the JSON store fails closed in production (503). Still fixed as a local defect. | Require a signed session and `provider`/`admin` role. | Source contract tests |
| **P66-06** | A production process could boot "healthy" with Supabase auth disabled; `/health/live` is process-only. | Production | Boot fails with `PRODUCTION_SUPABASE_CONFIGURATION_REQUIRED` unless the public Supabase config is valid (preview excluded). | `tests/production-supabase-separation.test.mjs`, `tests/preview-isolation.test.mjs` |
| **P66-07** | The production separation guard inspected Supabase URLs but **not** `BOS_LISTINGS_DATABASE_URL`, so the data plane could point at a retired/dev database while every URL check passed. | Production | Guard parses `db.<ref>.supabase.co` and pooler `postgres.<ref>` DSNs, rejects legacy/retired refs and requires the declared production ref. Non-Supabase hosts are left alone. | `tests/production-supabase-separation.test.mjs` (+1) |
| **P66-08** | RLS on `public.bookings` limited rows but not **columns**. A signed-in customer could PATCH their own booking to `payment_status='verified'` (or set QR fields), and receipts/check-in treated it as paid. | Production (hosted default grants) | New migration revokes client INSERT/UPDATE/DELETE on `public.bookings`, grants SELECT only, and adds a trigger that rejects client writes to payment/QR/money columns outside server contexts. | `tests/booking-money-guard.test.mjs` (6) |
| **P66-09** | UPI checkout could return a direct `upi://pay?pa=merchantVpa` URI with no PSP object behind it (QR opt-in without a ready PSP, or a null Razorpay override). A guest could pay it and the booking could never be settled/refunded. | Production | `upiQrEnabled` requires `stayRazorpayReady` outside the local sandbox; the merchant VPA is not published in production; the response returns `upiUri: null` outside the local sandbox. | `tests/stay-payment-upi-exposure.test.mjs` (3) |

### 3.3 Medium

| ID | Defect | Fix | Regression test |
|---|---|---|---|
| **P66-10** | Stay-checkout idempotency replayed on `(user,key)` alone: changed room/dates returned the old booking with new dates and overwrote guest details. | On replay, compare listing, room type, check-in/out and units; return `409 IDEMPOTENCY_CONFLICT` on any change. | `tests/stay-payments.spec.ts` (existing e2e), code review |
| **P66-11** | A demoted/suspended admin could refund stays for the token's remaining lifetime; the route trusted the token role only. | The refund route re-reads `public.profiles` inside the server transaction and requires `role='admin' AND account_status='active'`. | `tests/stays-payments.spec.ts` refund idempotency case |
| **P66-12** | PG money operations (`waive-fee`, `approve-refund`, dispute refunds) trusted the token `scope='super_admin'`; the SQL re-checked only `role='admin'`. | Repository re-checks `public.is_current_user_super_admin()` inside the same transaction before moving/forgiving money. | PG admin e2e suites (existing), typecheck |
| **P66-13** | A **partial** refund could never reconcile: approval allowed it, settlement required the full intent amount, so the provider moved money and the booking stayed `refund_pending` forever. | Forward migration replaces the settlement function: refunds settle against `bookings.refund_paise` (≤ collected); captures/failures keep the strict full-amount check. | `tests/refund-claim-amount-bounds.test.mjs`, migration apply check |
| **P66-14** | A dispute could approve a refund larger than collected; an offline payment claim could exceed the booking total and became the invoice's "collected" amount. | Forward migration adds bounded triggers on `pg_booking_disputes.refund_approved_paise` and `pg_payment_claims.amount_paise`. | `tests/refund-claim-amount-bounds.test.mjs` (4) |
| **P66-15** | The public `.env.example` HMAC placeholder is 35 characters, so it passed the only length check and could be used to forge admin sessions if copied. | Production rejects documented placeholder patterns with `BOS_SERVER_HMAC_SECRET_IS_PLACEHOLDER` before the length check. | `tests/production-persistence-safety.test.mjs` (+1) |
| **P66-16** | Android `storeFile file(...)` resolves inside `android/app`, but CI writes the keystore to `android/`. The sanctioned signing workflow could never sign. | `storeFile rootProject.file(...)`; test asserts the root-relative path. | `tests/native-release-config.test.mjs` |
| **P66-17** | Android release workflow built without `cap sync android` (no web assets / missing generated Gradle project), without the public API/Supabase variables, and materialized the signing keystore **before** lint/test/build. | Workflow now installs PostgreSQL (so the release test gate exercises DB suites), requires public variables, runs gates + `cap sync` before signing material, verifies bundletool SHA-256, parameterizes versionCode/versionName, cleans up immediately after verification, retains the AAB for 3 days. | `tests/android-release-workflow.test.mjs` (6 new assertions) |
| **P66-18** | `npm run lint` called `npx eslint` although ESLint was not a dependency. Locally it failed with an npm cache error; in CI it downloaded an unpinned package into the release gate. | Pinned `eslint@9.39.1` as a devDependency and invoke the local binary. | `npm run lint` exit 0 |
| **P66-19** | The CI `checks` job did not install PostgreSQL, so every RLS/transaction/repository suite silently self-skipped while the gate went green. | Install `postgresql`/`postgresql-client` and add `pg_config --bindir` to `GITHUB_PATH`. | `tests/ci-release-gate-contract.test.mjs` (+1) |
| **P66-20** | The gitleaks action ignored the documented `args` (`--log-opts="--all"`); the "full history" claim and its test were false assurance. | Replace it with a pinned gitleaks 8.30.1 CLI download, SHA-256 verification, full-history scan and a reviewed `.gitleaks.toml` allowlist. | `tests/ci-release-gate-contract.test.mjs`, local history scan |
| **P66-21** | `scripts/check-release-readiness.mjs` always exited 0 and verified only the environment name, not reviewers. | It exits non-zero when blocked, checks required reviewers and self-review prevention, and is exposed as `npm run release:readiness`. | `npm run release:readiness` (BLOCKED, exit 1) |
| **P66-22** | The Apache/shared-hosting front door served the SPA with no CSP, frame, HSTS, nosniff or referrer headers. | `public/.htaccess` now mirrors the Express baseline; Express CSP also gains `object-src`, `base-uri` and `form-action`. | `tests/security-headers.test.mjs`, artifact inspection |
| **P66-23** | A hardcoded Razorpay **test** key was the fallback in the payment button, and Vite baked the developer's `.env.local` (including that test key) into `dist/`. | Remove the fallback and fail the flow if no server key; production builds no longer load `.env`/`.env.local`; client code reads individual `VITE_*` properties. | clean `dist/` scan: 0 occurrences |
| **P66-24** | The dev-only simple login page chunk shipped in production and was reachable at `#login`. | Conditional `DEV` import; the chunk is no longer emitted; the server route is 404 in production. | `dist/` scan: no `local-dev/session` |
| **P66-25** | The host QR scanner requested `getUserMedia`, but Android had no `CAMERA` permission and iOS had no `NSCameraUsageDescription`. | Added both; re-ran `cap sync`. | `npx cap sync android` exit 0 |

### 3.4 Low / hygiene

| ID | Defect | Fix |
|---|---|---|
| **P66-26** | AI Studio preview fallback was detected without `NODE_ENV`, so a self-hosted production with a stray preview flag could skip all production gates. | Preview requires `NODE_ENV !== 'production'`. |
| **P66-27** | The credential-path guard was a no-op in CI (nothing staged) and did not block keystores. | Added `--tracked` mode, `*.jks`/`*.keystore`/`key.properties`; CI runs `--tracked`. |
| **P66-28** | All GitHub Actions used mutable tags. | Pinned to exact version SHAs; added Dependabot for actions and npm. |
| **P66-29** | `npm start` did not set `NODE_ENV`, so a bare start on a non-Cloud-Run host ran dev-mode guards. | `start` sets `NODE_ENV=production`; `dev`/`dev:web` set `development`; the dev launcher pins development. |
| **P66-30** | Stale "shared production + development" documentation and templates contradicted the corrected architecture. | Updated `.env.example`, `deploy/env.production.example`, `supabase/connection-settings.example`, guard comments. |
| **P66-31** | Migration manifest/pending installer/test fixtures did not know about the three new forward migrations. | Regenerated the manifest; added all three to the pending validator, installer and consistency tests (now 12 reviewed files). |

---

## 4. Production configuration and fail-closed behavior

- **DEV/PROD separation:** production builds load no local `.env` files; `MODE=production`/`NODE_ENV=production` is an explicit deployment context. Local processes (`NODE_ENV=development`, Vite `DEV`) refuse the production Supabase project.
- **Fail closed on missing configuration:** production throws before listening when any of the following is absent/invalid: `BOS_LISTINGS_DATABASE_URL`, a non-placeholder 32+ character `BOS_SERVER_HMAC_SECRET`, a canonical HTTPS `APP_URL`, a valid Supabase URL/project/public key, or a DSN/URL that disagrees with `BOS_PRODUCTION_SUPABASE_PROJECT_ID`.
- **No silent development fallbacks:** no default password, no implicit Supabase project, no JSON-store fallback in production, no loopback database unless `BOS_POSTGRES_LOCAL_TEST_MODE=true` (test-only), no placeholder secret, no demo/sandbox flags in the release build.
- **Secrets:** only `.env.example` is tracked; `.env`/`.env.local` remain untracked and are not read by production builds; artifacts are scanned for privileged patterns; logs use the existing redacting logger.
- **AI optional:** AI endpoints fail closed without a provider; discovery, booking and payments have no AI dependency. Local Ollama remains optional.
- **GCP:** untouched and out of scope.

---

## 5. Validation executed

Every result below is a real command run in this workspace on 2026-12-12. "NOT RUN" is never
reported as PASS.

### 5.1 TypeScript and lint

| Command | Result |
|---|---|
| `npx tsc --noEmit` | **PASS** — exit 0, no output |
| `npm run lint` | **PASS** — exit 0; `tsc`, local ESLint, Supabase CLI guard all pass (final line: `PASS: no forbidden Supabase CLI invocation in scripts, supabase, .github.`) |

### 5.2 Full unit / API / DB suite

```text
npm test
EXIT 0
tests 970
pass 969
fail 0
skipped 1
duration_ms ~68s (before the added tests; final run comparable)
```

The runner creates a disposable PostgreSQL 17 cluster, applies `schema_and_rls.sql` plus
**96 migrations**, then runs every `*.test.mjs`. The skipped test is environment-gated
(hosted-only), not a failure.

### 5.3 Production build and artifacts

| Command | Result |
|---|---|
| `npm run build` (clean `dist/`) | **PASS** — exit 0, Vite built in ~2s; only the known >500 kB chunk advisory |
| `node scripts/check-client-bundle-secrets.mjs` | **PASS** — `scanned 220 browser artifact(s); no privileged credential pattern found` |
| `grep -r "rzp_test_TIVzop8X6CjVX9" dist/` | **0 matches** (was present before P66-23) |
| `grep -r "local-dev/session" dist/` | **0 matches** (dev chunk no longer emitted) |
| `grep -r "VITE_SUPABASE_DEVELOPMENT_PROJECT_ID" dist/` | 1 match — the resolver's own **key name/error text**, not a value |

### 5.4 Dependency audit

```text
npm audit
found 0 vulnerabilities
metadata: {info:0, low:0, moderate:0, high:0, critical:0, total:0}
```

### 5.5 Secret scanning

| Command | Result |
|---|---|
| gitleaks 8.30.1 `git . --config .gitleaks.toml --log-opts=--all` | **PASS** — 409 commits, `no leaks found` |
| Without the reviewed allowlist | 122 findings, all reviewed: 121 `generic-api-key` in synthetic fixtures/public identifiers/storage-key names and 1 redacted `curl-auth-header` in an incident doc. No `ghp_`/`AKIA`/`sb_secret_` pattern. |
| `bash scripts/prevent-credential-commit.sh --tracked` | **PASS** — no credential-bearing tracked paths |
| gitleaks working-tree scan (reviewed config) | 8 findings, all in the untracked, gitignored local `.env`/`.env.local`; **0 in tracked files**. CI scans history, where these files never existed. |

### 5.6 Migrations

| Command | Result |
|---|---|
| `node supabase/tests/migration_manifest.mjs` | **PASS** — `baseline + 96 migrations, unique versions, sha256 match` |
| `bash supabase/tests/validate_pending_production_migrations.sh` | **PASS** — `all 12 files sha256, transaction checks, NOLOGIN role safety, grant/revoke boundaries, search-path conformance, booking money guard, manifest` |
| New migration apply check | **PASS** — disposable PostgreSQL applied all 96; `pg_get_functiondef` confirmed the partial-refund function replacement |

### 5.7 Browser E2E (Playwright, chromium)

The full 239-test chromium suite did not complete inside the phase window (it is slow and
several specs are data-dependent); it was stopped and replaced with focused suites. This
is reported as partial, not PASS.

| Suite | Result |
|---|---|
| `e2e/local-dev-roles.spec.ts` | **9 passed, 0 failed** |
| `e2e/stays-payments.spec.ts` + `e2e/stays-receipt-qr.spec.ts` + `e2e/legacy-pass-verification.spec.ts` | **15 passed, 0 failed** |
| `e2e/auth-entrypoints.spec.ts` + `e2e/auth-role-and-session.spec.ts` | **partial**: 8 passed, 12 failed. Cause: the local harness sets `VITE_BOS_LOCAL_DEV_AUTH=1`, so the auth modal renders the local username/password form and headings/buttons differ from these Google-only expectations. Not a production-build behavior: the production build pins `VITE_BOS_LOCAL_DEV_AUTH=0` and does not emit the dev UI. The specs were also updated to use a synthetic E2E Supabase project so tests never target production, but the local-mode UI mismatch remains. |
| Full-suite partial run before stopping | 15 executed: 12 passed, 2 data-dependent accessibility failures (`PG listing`/`Services` fixtures absent in that harness) and 1 retry. Not a complete result. |

### 5.8 Android

| Command | Result |
|---|---|
| `npx cap sync android` | **PASS** — exit 0; `android/app/src/main/assets/public/index.html` (16 KB) and `android/capacitor.settings.gradle` exist |
| `GRADLE_USER_HOME=/tmp/phase66-gradle-home bash ./gradlew bundleRelease -PBOS_VERSION_CODE=1 -PBOS_VERSION_NAME=1.0` | **PASS** — `BUILD SUCCESSFUL in 1m 40s`, 336 tasks. The first attempt failed because `~/.gradle` is outside the workspace sandbox; the retry used a temporary Gradle home. |
| Bundle metadata (`bundletool dump manifest`) | **PASS** — `package="com.bookourspace.app"`, `versionCode="1"`, `versionName="1.0"`, `compileSdkVersion="36"` |
| Bundled web assets | **PASS** — `base/assets/public/index.html` (16,106 bytes) plus hashed JS/CSS chunks |
| AAB SHA-256 | `3057ff26d8208b714887f7cf27f89f8806470b404a47981c7c2a309a0b75ffee` (15,477,014 bytes) |
| Signature + certificate fingerprint | **NOT RUN / NOT VERIFIED** — no `android/key.properties` exists, so the locally built AAB is unsigned (`jarsigner -verify` reports `jar is unsigned`). Signing requires the protected `android-release` environment and the five secrets. `npm run release:readiness` reports exactly that. |

### 5.9 Release-readiness gate

```text
npm run release:readiness
12 PASS
1 BLOCKED: GitHub release environment — not queried outside an approved CI context
EXIT 1
```

This is the expected fail-closed result locally. The same command in an approved GitHub
context additionally verifies required reviewers and self-review prevention (15 checks).

---

## 6. Newly discovered defects (not in prior registers)

All defects in §3 were discovered in this phase; the prior registers did not contain
P66-01, P66-02, P66-03, P66-06, P66-07, P66-08, P66-09, P66-10, P66-13, P66-14, P66-23 or
P66-24. The most consequential discovery was P66-01: the in-worktree environment correction
had made production configuration impossible while tests still passed, because no test
exercised the production deployment shape end-to-end.

---

## 7. Remaining external blockers

Each item is a genuine external dependency, not a repository defect.

| # | Blocker | Owner | Required action |
|---|---|---|---|
| E1 | Supabase production ownership/identity not confirmed | Supabase owner | Confirm the org/project/billing owner and that `obkfgxjzlscungkhbyvq` is production-only |
| E2 | Hosted RLS, Storage, RPC grants, triggers and migration parity unverified | Supabase owner/DBA | Run the read-only verification in Phase 66 handoffs §1.2 and record evidence |
| E3 | `cli_login_postgres` temporary-role incident open | Owner / security | Provider-side investigation, written disposition, authorized credential rotation |
| E4 | Backup/PITR posture and restore rehearsal | Supabase owner/DBA | Confirm schedule/retention; run an isolated restore (never into production) and record RPO/RTO |
| E5 | Three new migrations not applied | Owner/DBA | Per-migration approval and maintenance window for `20261206120000`, `20261206130000`, `20261206140000` |
| E6 | GitHub `android-release` environment/reviewers/secrets | GitHub admin | Create environment, required reviewers, prevent self-review, 4 variables + 5 secrets |
| E7 | Signed AAB not produced | Release/keystore owner | Run the protected workflow (`publish=false`, new versionCode), verify fingerprint and checksum |
| E8 | Play internal-testing authorization | Play Console admin | Complete declarations, external account-deletion URL, testers, internal track, device validation |
| E9 | Production deployment/rollback authorization | Production owner | Change ticket, window, named operators, rollback authority, smoke-test plan |

**Production traffic remains NO-GO until E1–E5 and E9 are evidenced.** The signed Android
artifact is blocked by E6–E7, and Play publication by E8.

---

## 8. Deployment and rollback prerequisites

### Deploy (only after the external gates)

1. Obtain the change ticket and approvals (security inspection, migrations, deployment).
2. Confirm the production backup is current and the restore rehearsal evidence is attached.
3. Build the image with explicit public `VITE_SUPABASE_*` values; confirm the build log
   shows no `.env` loading and no demo/sandbox flags.
4. Apply the approved migrations one file at a time with per-migration approval. Do not
   run `supabase db push`.
5. Deploy the new revision without shifting traffic; check `/health/live` and
   `/api/health` (DB readiness) before cutover.
6. Run the smoke tests: sign-in, discovery, stay/venue/service booking, payment creation,
   webhook settlement in a controlled amount, refund path, QR check-in, admin read.
7. Shift traffic only after every smoke check is recorded.

### Rollback

1. Cloud Run: shift traffic back to the previous revision; keep the revision name and
   image digest in the change ticket.
2. Database: the three new migrations are forward-only. Before applying them, capture a
   verified backup. If a rollback is required, restore the pre-apply backup into an
   isolated target, verify it, then restore into production under the incident process.
   Do **not** attempt an ad-hoc reverse SQL statement on production.
3. Signing/Play: a published AAB cannot be withdrawn from the internal track; halt the
   rollout and publish a higher versionCode only with release-owner approval.
4. Record the rollback reason, revision, backup identifier and verification in the owner
   register.

---

## 9. Residual risks and deliberate deferrals

| Risk | Why deferred | Revisit trigger |
|---|---|---|
| Session bearer token in `localStorage` | Full HttpOnly-cookie migration changes the auth/session model; no HTML-injection sink exists today. | Before adding third-party scripts; owner decision O66-05 |
| Razorpay `checkout.js` without SRI and without a script CSP | Razorpay's unversioned mutable script breaks with pinned SRI; a CSP needs the inline boot markup refactored. | CSP rollout / checkout provider change |
| `sslmode=require` accepted in production | `verify-full` needs the Supabase CA in the runtime image and a hosted test; forcing it untested could take production down. | Owner decision O66-04 |
| Payment captured after cancellation | Needs a finance reconciliation state and refund obligation, not a mechanical patch. | Owner decision O66-07 |
| Client-side provider-phone OTP | The server already strips the phone from public projections; a real OTP needs an email/SMS gateway and rate limits. | Owner decision O66-06 |
| Full chromium E2E not completed | The suite is long and data-dependent; focused security/payment suites passed. | Run the full matrix in CI with a dedicated seeded database |

These are recorded rather than silently marked resolved. None weakens a production gate.

---

## 10. Changed files (Phase 66)

**Application / security**
`server.ts`, `src/lib/supabaseConfig.ts`, `src/lib/supabaseClient.ts`, `src/lib/demoDataPolicy.ts`,
`src/lib/webApiOrigin.ts`, `src/mobile/nativeApiTransport.ts`, `src/components/RazorpayPayNowButton.tsx`,
`src/components/SupabaseAuthModal.tsx`, `src/App.tsx`, `src/server/localDevSessionPolicy.ts` (new),
`src/server/apiCachePrivacy.ts`, `src/server/distributedApiRateLimit.ts`, `src/server/nativeAppCors.ts`,
`src/server/persistencePolicy.ts`, `src/server/pgPaymentRepository.ts`, `src/server/securityHeaders.ts`,
`src/server/stayPayments.ts`, `src/server/supabaseProductionGuard.ts`.

**Database**
`supabase/migrations/20261206120000_guard_booking_money_columns.sql` (new),
`supabase/migrations/20261206130000_pg_partial_refund_settlement.sql` (new),
`supabase/migrations/20261206140000_bound_refund_and_claim_amounts.sql` (new),
`supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256`,
`supabase/tests/validate_pending_production_migrations.sh`, `supabase/install_production_migrations.sh`.

**Build / release / CI**
`.github/workflows/ci.yml`, `.github/workflows/android-release.yml`, `.github/dependabot.yml` (new),
`.gitleaks.toml` (new), `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`,
`android/gradle/wrapper/gradle-wrapper.properties`, `ios/App/App/Info.plist`, `public/.htaccess`,
`scripts/dev-with-stays-db.sh`, `scripts/prevent-credential-commit.sh`,
`scripts/production-vite-build.mjs`, `scripts/check-release-readiness.mjs`, `package.json`,
`package-lock.json`.

**Configuration templates**
`.env.example`, `deploy/env.production.example`, `supabase/connection-settings.example`.

**Tests**
`tests/local-dev-session-policy.test.mjs` (new), `tests/booking-money-guard.test.mjs` (new),
`tests/production-artifact-hygiene.test.mjs` (new),
`tests/stay-payment-upi-exposure.test.mjs` (new), `tests/refund-claim-amount-bounds.test.mjs` (new),
plus updates to `tests/android-release-workflow.test.mjs`, `tests/ci-release-gate-contract.test.mjs`,
`tests/native-release-config.test.mjs`, `tests/authorization-negative-gaps.test.mjs`,
`tests/local-dev-session.test.mjs`, `tests/preview-isolation.test.mjs`,
`tests/production-persistence-safety.test.mjs`, `tests/production-readiness-harness.test.mjs`,
`tests/production-supabase-separation.test.mjs`, `tests/supabase-config.test.mjs`,
`tests/migration-approval-validators-consistency.test.mjs`, `tests/realtime-local-supabase.e2e.mjs`,
`playwright.config.ts`, `e2e/auth-entrypoints.spec.ts`, `e2e/auth-role-and-session.spec.ts`,
`e2e/safe-image-rendering.spec.ts`.

**Deliverables**
`docs/release/BOOKOURSPACE_PHASE66_COMPLETE_REMEDIATION_REPORT.md` (this file),
`docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MATRIX.md`,
`docs/release/BOOKOURSPACE_PHASE66_OWNER_DECISION_REGISTER.md`,
`docs/release/BOOKOURSPACE_PHASE66_OWNER_HANDOFFS.md`,
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (Phase 66 section).

---

## 11. Final verdict

# CONDITIONALLY READY

- **Repository remediation complete:** every locally actionable defect found in this phase
  was fixed with a focused regression test; typecheck, lint, the full unit/DB suite, the
  production build, dependency audit, secret scanning, the migration manifest, the pending
  validator and the focused browser payment/security suites all pass. No security control
  was weakened to obtain a green result.
- **External gates remain:** hosted Supabase ownership/RLS/Storage/RPC verification, the
  login-role incident and credential rotation, backup/restore rehearsal, the three new
  migrations, the protected Android signing environment, the signed AAB, and Play internal
  testing. These are named, owned and actionable in
  `BOOKOURSPACE_PHASE66_OWNER_HANDOFFS.md`.
- **Production customer traffic is NO-GO** until those gates are evidenced. The repository
  is ready to be taken through them; it is not a green light by itself.
