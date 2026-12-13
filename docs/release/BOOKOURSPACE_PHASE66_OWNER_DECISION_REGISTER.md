# BookOurSpace — Phase 66 Owner Decision Register

**Date:** 2026-12-12 · **Repository verdict:** CONDITIONALLY READY
**Canonical approval record:** `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`
(plus the matching record under `docs/release/approvals/`).

This register records the decisions Phase 66 made **inside the repository** and the
decisions that still require the owner. A repository decision does not authorize a
hosted write.

## A. Repository decisions implemented (no hosted write)

| ID | Decision | Rationale | Where implemented |
|---|---|---|---|
| D66-01 | The Mumbai project `obkfgxjzlscungkhbyvq` is **production-only**; local development uses the loopback stack. Production no longer needs a "development" allowlist, and a local process refuses the production project. | The previous shared-project model made production configuration unsatisfiable: the only hosted project could not be allowlisted as development without the guard throwing. | `src/lib/supabaseConfig.ts`, `src/server/supabaseProductionGuard.ts`, `deploy/env.production.example`, `supabase/connection-settings.example` |
| D66-02 | Local dev sign-in is loopback-only, requires an explicit opt-in, has **no server default password**, and credential-free role selection needs a separate `BOS_LOCAL_DEV_ALLOW_ROLE_LOGIN=1`. The dev launcher supplies the demo password and role opt-in locally. | An omitted `username` skipped the password check and could mint a Super Admin session; a public default password and LAN binding compounded it. | `src/server/localDevSessionPolicy.ts`, `server.ts`, `scripts/dev-with-stays-db.sh` |
| D66-03 | `public.bookings` client INSERT/UPDATE/DELETE is revoked; a trigger rejects client writes to payment status, QR material and money columns. | RLS limited rows but not columns, so a customer could mark their own booking paid and receive a valid QR/receipt. | `supabase/migrations/20261206120000_guard_booking_money_columns.sql` |
| D66-04 | A direct merchant-VPA `upi://` link is never returned outside the local sandbox; production uses Razorpay QR/Checkout only, and the merchant VPA is not published. | A direct VPA transfer has no PSP object, so it can never be settled or refunded by the platform. | `src/server/stayPayments.ts` |
| D66-05 | Partial refunds settle against the approved `bookings.refund_paise`, not the full intent amount; capture/failure keep the strict full-amount check. | The approval path allowed a partial refund while settlement required the full amount, leaving the booking permanently `refund_pending` after real money moved. | `supabase/migrations/20261206130000_pg_partial_refund_settlement.sql` |
| D66-06 | Dispute-approved refunds cannot exceed the collected amount; offline payment claims cannot exceed the booking total. | Both were server-only writes with only a generic upper limit. | `supabase/migrations/20261206140000_bound_refund_and_claim_amounts.sql` |
| D66-07 | Production fails closed at boot when the Supabase public configuration is missing or invalid, and the production DSN must name the declared project. | A revision could report healthy while every login failed, or write to a different database. | `server.ts`, `src/server/supabaseProductionGuard.ts` |
| D66-08 | A documented placeholder HMAC secret is refused in production. | The `.env.example` placeholder is longer than 32 characters and passed the length-only check, allowing session forgery if copied. | `src/server/persistencePolicy.ts` |
| D66-09 | Production builds do not load local `.env`/`.env.local`; client code accesses individual `VITE_*` properties only. | A local Razorpay test key and other local values were baked into `dist/`. | `scripts/production-vite-build.mjs`, `src/lib/*`, `src/mobile/*`, `src/components/*` |
| D66-10 | The dev-only simple login page is not emitted into production bundles. | It exposed an admin-provisioning surface in `dist/`. | `src/App.tsx` |
| D66-11 | Release signing material is created only after untrusted build/test work; the keystore path is root-relative; Capacitor assets are synced and required before bundling; bundletool and Gradle distributions are checksum-verified. | The signed-AAB workflow could not sign (wrong path), could bundle no web assets, and exposed the keystore to test code. | `.github/workflows/android-release.yml`, `android/app/build.gradle`, `android/gradle/wrapper/gradle-wrapper.properties` |
| D66-12 | CI installs PostgreSQL for the unit suite; lint uses a pinned local ESLint; secret scanning uses a pinned, checksum-verified gitleaks CLI with a reviewed allowlist; actions are pinned to commit SHAs and Dependabot is enabled. | DB suites silently skipped, lint required an unpinned `npx` download, the gitleaks action ignored `args`, and mutable action tags executed in CI. | `.github/workflows/ci.yml`, `package.json`, `.gitleaks.toml`, `.github/dependabot.yml` |
| D66-13 | The static hosting front door sets the browser security headers the Express middleware already set. | The Apache-shared-hosting path served the SPA with no CSP/frame/HSTS/nosniff headers. | `public/.htaccess` |
| D66-14 | Android manifest and iOS Info.plist declare camera access for the host QR scanner. | The scanner could never work on a store build, and iOS could terminate the app. | `android/app/src/main/AndroidManifest.xml`, `ios/App/App/Info.plist` |

## B. Decisions still required from the owner

| ID | Decision | Owner | Blocking? | Notes |
|---|---|---|---|---|
| O66-01 | Confirm that `obkfgxjzlscungkhbyvq` is production-only and that local development uses loopback. | Supabase owner | Yes | D66-01 is the repository interpretation; confirm it in the canonical register. |
| O66-02 | Confirm the legacy browser booking sync may stop writing `public.bookings` directly (server/RPC writes only). | Product / Backend | No (hosted apply) | `insertRlsBooking` now fails closed; legacy local bookings will no longer cloud-sync. |
| O66-03 | Approve the three new migrations (`20261206120000`, `20261206130000`, `20261206140000`) individually and schedule their apply. | Owner / DBA | Yes (production) | Pending set is now 12 files; per-migration approval required. |
| O66-04 | Decide whether PostgreSQL TLS must be `verify-full` in production (and pin the Supabase CA into the runtime image). | Owner / DBA | No | Currently `require`/`verify-ca`/`verify-full` are accepted; `require` encrypts without certificate verification. A `verify-full`-only deployment needs the CA copied into the image (it is currently excluded by `.dockerignore`). |
| O66-05 | Decide whether to migrate the session token from `localStorage` to an HttpOnly cookie. | Security / Product | No | No HTML-injection sink exists today, but any script compromise yields the bearer token. This is a design change, not a repository bug fix. |
| O66-06 | Decide whether to implement server-side provider-phone OTP verification. | Product / Backend | No | The current reveal gate is a UI gate, not an authorization boundary; the public API already strips `providerPhone`. |
| O66-07 | Define the reconciliation policy for a payment capture that arrives after cancellation. | Finance / Backend | No | Current behavior rejects the event with `PAYMENT_INTENT_NOT_SETTLEABLE`; money held by the PSP needs a recorded refund obligation. |
| O66-08 | Choose the external account-deletion URL and publish the privacy/terms pages for Play. | Legal / Product | Yes (Play) | In-app path exists; Play requires a web URL. |
| O66-09 | Provide the GitHub `android-release` environment, reviewers and five signing secrets. | GitHub admin / keystore owner | Yes (AAB) | See Phase 66 handoffs §2. |
| O66-10 | Complete Play internal-testing declarations and tester validation. | Play Console admin | Yes (Play) | See Phase 66 handoffs §4. |
| O66-11 | Provide hosted RLS/Storage/RPC/migration evidence, the incident disposition and restore-rehearsal evidence. | Supabase owner / DBA | Yes (production) | See Phase 66 handoffs §1. |
| O66-12 | Approve the production deployment window, rollback authority and smoke-test plan. | Production owner | Yes (deploy) | See Phase 66 handoffs §5. |

## C. Accepted residual risks (not silently fixed)

| Risk | Why accepted for now | Revisit |
|---|---|---|
| Session bearer token in `localStorage` | Full HttpOnly-cookie migration changes the auth flow and needs a server-side cookie/session design; no XSS sink was found. | Before any third-party script expansion; owner decision O66-05. |
| Razorpay `checkout.js` loaded from a third-party CDN without SRI | Razorpay publishes an unversioned, mutable script; pinning an SRI hash breaks when they update it. Mitigation is a strict CSP once inline boot markup is removed. | With a CSP `script-src` rollout. |
| `sslmode=require` accepted in production | Certificate verification requires the Supabase CA in the runtime image and a provider-supported `verify-full` path; forcing it without a hosted test could take production down. | Owner decision O66-04. |
| Capture-after-cancellation | Requires a finance reconciliation state, not a mechanical fix. | Owner decision O66-07. |
| Client-side provider-phone OTP | The real boundary is the server projection (already strips the phone); a server OTP needs an email/SMS gateway and rate limits. | Owner decision O66-06. |
| Historical secret-scanner findings | 122 gitleaks findings are reviewed synthetic fixtures/public identifiers in exact files; `.gitleaks.toml` allowlists only those paths. No real key pattern (`ghp_`, `AKIA`, `sb_secret_`) was found. | Re-review if an allowlisted file starts handling real credentials. |

---

## D. Phase 67 — final hardening and commit record

| ID | Decision / action | Status | Where |
|---|---|---|---|
| D67-01 | Local-dev sign-in must reject any request carrying proxy-forwarding headers, even when the socket address is loopback. A same-host reverse proxy must never turn a remote request into a developer request. | **Implemented** | `src/server/localDevSessionPolicy.ts`, `server.ts`, `tests/local-dev-session-policy.test.mjs` |
| D67-02 | `/api/dev/demo-session` is enabled only when `NODE_ENV` is exactly `development` or `test`, and only for loopback requests without proxy-forwarding headers. | **Implemented** | `src/server/devDemoSessionApi.ts`, `tests/dev-demo-session-policy.test.mjs` |
| D67-03 | Phase 66 remediation is committed locally in focused commits; unrelated pre-existing work is left uncommitted. | **Done** | commits `c4f8c70`, `78c96cb`, `aeafe45` + documentation commit |
| D67-04 | No push, merge, force-push, amend, reset or clean is performed in Phase 67. | **Done** | Git state is local only |
| D67-05 | Hosted gates (RLS/Storage/RPC/migrations/backup/signing/Play/deployment) remain external and are not claimed as verified. | **Open** | `BOOKOURSPACE_PHASE67_FINAL_PRODUCTION_READINESS_REPORT.md` |

### Phase 67 verdict

**CONDITIONALLY READY** — the repository is committed, reviewed and locally verified;
production activation still depends on the external gates listed in the Phase 67 report
and handoffs. Production traffic remains **NO-GO** until those gates are evidenced.

---

## E. Phase 68 — zero-blocker closure (2026-12-13)

Phase 68 closed the remaining repository-side Chromium failures and two additional
application defects, and re-verified the pending migration package. No hosted connection,
migration apply, credential rotation, deployment, signing or Play publication was
performed. Full evidence: `docs/release/BOOKOURSPACE_PHASE68_ZERO_BLOCKER_CLOSURE_REPORT.md`.

### E.1 Repository decisions implemented (no hosted write)

| ID | Decision | Rationale | Where implemented |
|---|---|---|---|
| D68-01 | Demo fixtures merge with the live feed instead of being skipped when the feed has more than 20 rows. | The loopback database can contain stays only; the old shortcut left whole modules empty in the local/E2E harness. Production never loads demo fixtures. | `src/lib/demoListingMerge.ts`, `src/context/MarketplaceContext.tsx`, `tests/demo-listing-merge.test.mjs` |
| D68-02 | A hard refresh of a module URL returns the hub; browser tests must re-enter the module through the hash after reload. | This is the existing production routing contract; several specs assumed the module persisted across a reload. | `e2e/builder-region.spec.ts`, `e2e/safe-image-rendering.spec.ts` |
| D68-03 | Dedicated module pages own the document `h1`/main landmark; the app shell `h1` exists only on the hub. | The old accessibility spec assumed a hub-shaped outline and a style-1 venue agenda that is no longer the default surface. | `src/components/HallsMandapExperience.tsx`, `src/components/HomeServicesSection.tsx`, `e2e/accessibility-tree.spec.ts` |
| D68-04 | Local development sign-in and the demo-session route are enabled only for `NODE_ENV=development|test`, in addition to the existing loopback/proxy-header/password/opt-in gates. | Staging, a typo or an unset `NODE_ENV` must fail closed. | `src/server/localDevSessionPolicy.ts`, `tests/local-dev-session-policy.test.mjs` |
| D68-05 | The pre-OAuth destination is restored through a pure allowlist that only accepts an in-app hash; external/scheme/protocol-relative values are discarded. | The restore was previously lost and the stored value is attacker-controlled if script execution occurs. | `src/lib/oauthReturnDestination.ts`, `src/App.tsx`, `tests/oauth-return-destination.test.mjs` |
| D68-06 | `20261206120000_guard_booking_money_columns.sql` also revokes INSERT/UPDATE/DELETE on `public.bookings` from `PUBLIC` (not only anon/authenticated). | A role inherits a PUBLIC grant, so the anon/authenticated revoke alone is insufficient on a host with PUBLIC grants. The file is still unapplied; its pinned hash and validator were re-reviewed. | migration, `supabase/MIGRATION_MANIFEST.json`, `supabase/tests/validate_pending_production_migrations.sh` |
| D68-07 | Function Hall prefers a real owner photo even when demo mode is on; the curated gallery is only a fallback for sample rows without media. | Demo mode previously hid live PostgreSQL media in the local preview. | `src/components/HallsMandapExperience.tsx` |
| D68-08 | The site scroll progress/Back-to-top control follows the element that actually owns the scroll range (hub window, module shell or module section). | The control was bound to the shell that existed at mount, so module-section scrolling never revealed it. | `src/components/SiteChrome.tsx`, `e2e/site-chrome.spec.ts` |
| D68-09 | CI runs the dedicated local sign-in UI suite in addition to the production-like serial Chromium suite, and allows 45 minutes for the serial suite. | The two local-UI contracts were skipped in the default production-like suite, and the old 20-minute budget could not fit a one-worker/no-retry run. | `.github/workflows/ci.yml`, `package.json` |
| D68-10 | The release range is not published or merged. A security-only cherry-pick was probed and rejected because it conflicts with prerequisite feature code. | The 85-commit range needs an explicit owner decision. | `docs/release/BOOKOURSPACE_PHASE68_RELEASE_RANGE_REVIEW.md` |

### E.2 Decisions still required from the owner

| ID | Decision | Owner | Blocking? | Notes |
|---|---|---|---|---|
| O68-01 | Re-approve the updated `20261206120000_guard_booking_money_columns.sql` hash (`1ff90edf…5994`) before it is applied. | Owner/DBA | Yes (production) | The file is still unapplied; the change is the PUBLIC revoke. |
| O68-02 | Designate the approved release commit range/publication target (85-commit feature branch vs a re-implemented remediation-only branch). | Owner/Tech lead | Yes (publication) | See the release range review. |
| O68-03 | Provide the GitHub `android-release` environment, required reviewers and five signing secrets. | GitHub admin/keystore owner | Yes (AAB) | Verified absent on 2026-12-13 (`total_count: 0`, no environment/repo secrets). |
| O68-04 | Complete Play Console internal testing and declarations. | Play Console admin | Yes (Play) | Requires the signed AAB first. |
| O68-05 | Provide hosted Supabase RLS/Storage/RPC/migration evidence, the login-role incident disposition, and a restore rehearsal. | Supabase owner/DBA | Yes (production) | No authorized hosted access was available. |
| O68-06 | Approve the production change ticket, window, smoke tests and rollback authority. | Production owner | Yes (deploy) | No deployment is authorized. |

### E.3 Phase 68 verdict

**CONDITIONALLY READY** — repository remediation and the full applicable Chromium suite are
complete; production activation still depends on O68-01…O68-06. Production customer
traffic remains **NO-GO** until those gates are evidenced.

---

## F. Phase 68 — zero-blocker closure, second pass (2026-12-13)

A second Phase 68 pass re-verified the repository instead of trusting the earlier report. It
reproduced the Chromium failures serially, found two contract defects, and closed the remaining
actionable application-security findings. No hosted connection, migration apply, credential
rotation, deployment, signing or Play publication was performed. Evidence:
`docs/release/BOOKOURSPACE_PHASE68_ZERO_BLOCKER_CLOSURE_REPORT.md`.

### F.1 Repository decisions implemented (no hosted write)

| ID | Decision | Rationale | Where implemented |
|---|---|---|---|
| D68-11 | A hard refresh returns the marketplace hub and clears transient stay filters; the browser test asserts that contract instead of "filters survive a reload". | The routing reset is deliberate (`consumeReloadToMarketplaceHub`); the spec contradicted it and failed after the feature landed. | `e2e/stays-filters.spec.ts` |
| D68-12 | The Classes header keeps the desktop My Classes shortcut only; phone users open My Classes from the Profile pane of the `Classes sections` bottom navigation. | At 390px the header row overflows the `overflow-hidden` module section, so an unhidden button is clipped and unreachable. The previous pass had unhidden it to satisfy a test. | `src/components/ClassesTimingsExperience.tsx`, `e2e/classes-journey.spec.ts` |
| D68-13 | A deployed or database-backed process must carry exactly `production`, `development` or `test`; anything else fails startup with `BOS_NODE_ENV_INVALID`. A local database-free preview without an explicit mode still starts. | Every production control keyed to `NODE_ENV==='production'`; a typo/unset value booted with JSON stores, no revocation, no HTTPS redirect/HSTS and no Supabase separation. | `server.ts`, `tests/runtime-mode-fail-closed.test.mjs` |
| D68-14 | Proxy identity is declared, never inferred: `BOS_TRUST_PROXY_HOPS` (0-10) is validated at boot and passed to Express `trust proxy`; an invalid value fails startup. | Without it `req.ip` is the proxy address and every anonymous rate-limit bucket collapses into one shared budget. | `server.ts`, `deploy/env.production.example`, `tests/distributed-api-rate-limit.test.mjs` |
| D68-15 | `stay_properties` writes must point at a listing the actor owns/manages (`owner_user_id`/`business_id` must match the listing); the public room-type/availability projections require `p.owner_user_id = l.owner_id`. Implemented as pending migration #13. | The Phase 3 policy authorized by row ownership only, allowing inventory squatting on another owner's listing and attacker-controlled room data. | `supabase/migrations/20261213090000_bind_stay_property_listing_ownership.sql`, `src/server/stayApi.ts`, `tests/stay-property-listing-binding.test.mjs` |
| D68-16 | 5xx payloads never echo a database/provider message; only a fixed text is returned and a bounded code logged. | Raw PostgreSQL messages leak relation/constraint names and duplicated key values. | `src/server/safeLogging.ts`, `src/server/stayApi.ts`, `src/server/platformApi.ts`, `tests/error-message-leak.test.mjs` |
| D68-17 | Movies showtime hidden-screen access, edit and sync authority re-read the current `profiles` row (active role) instead of the 12h signed role claim. | A demoted/suspended admin kept showtime authority until token expiry. | `src/server/moviesShowtimesApi.ts`, `tests/movies-showtimes-authorization.test.mjs` |
| D68-18 | `/api/ai/quick-book` bounds message/history/candidate input before the server-funded model call. | An unauthenticated caller could send unbounded input to a paid model. Requiring a session/quota remains an owner product decision (O68-08). | `server.ts` |
| D68-19 | The Android FileProvider exposes only the app cache, and a release bundle without `-PBOS_VERSION_CODE`/`-PBOS_VERSION_NAME` fails the Gradle build. | No app feature shares files outside the cache; the broad external root was unnecessary exposure. A bundle without flags shipped `versionCode=1`, which Play rejects. | `android/app/src/main/res/xml/file_paths.xml`, `android/app/build.gradle`, `tests/android-manifest-hardening.test.mjs` |
| D68-20 | The pending migration set is now 13 files; manifest/checksum inventory, installer and every consistency test were updated atomically. | The new RLS migration must not drift from the reviewed package. | `supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256`, `supabase/install_production_migrations.sh`, `supabase/tests/validate_pending_production_migrations.sh` |

### F.2 Decisions still required from the owner

| ID | Decision | Owner | Blocking? | Notes |
|---|---|---|---|---|
| O68-07 | Approve the new pending migration `20261213090000_bind_stay_property_listing_ownership.sql` (SHA-256 `cd9654ab…72f0`) individually, alongside the existing 12. | Owner/DBA | Yes (production) | It replaces two RLS policies; rollback re-opens the authorization gap, so recovery is a pre-apply backup or a replacement control. |
| O68-08 | Decide whether `/api/ai/quick-book` requires a session and/or a per-subject daily quota. | Product/Security | No | Input bounds are in place; the endpoint is still anonymous. |
| O68-09 | Approve a CSP `script-src` rollout (nonce/hash) so session tokens in `localStorage` are not one XSS away from exfiltration. | Security/Web | No | Blocked by inline boot markup and the OAuth callback page; needs a design change. |
| O68-10 | Set `NODE_ENV=production` and the real `BOS_TRUST_PROXY_HOPS` in the deployment environment. | DevOps owner | Yes (deploy) | Both are now validated at boot and documented in `deploy/env.production.example`. |

### F.3 Phase 68 (second pass) verdict

**CONDITIONALLY READY** — the complete applicable Chromium suite passes with zero failures and
every repository-side defect found is fixed. Production activation still depends on
O68-01…O68-10. Production customer traffic remains **NO-GO** until those gates are evidenced.

---

## G. Phase 68 — authorized hosted window and release preparation (2026-12-13)

On 2026-12-13 the owner gave an in-session instruction to complete the remaining gates. The scope
actually executed was limited to: **apply the 13 reviewed migrations**, **configure the protected
GitHub signing environment**, **generate a new upload key and sign the AAB**, and **skip Play and
deployment**. Login-role removal and PITR were not authorized. Full evidence:
`docs/release/BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md`.

### G.1 Decisions/actions implemented

| ID | Action | Evidence |
|---|---|---|
| D68-21 | Hosted identity and read access verified with owner keychain credentials under forced read-only transactions; a write probe was rejected. | `BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md` §1–2 |
| D68-22 | The 13 pending migrations were rehearsed on a logical production replica, then applied to hosted in a controlled window (one transaction per file, lock/statement timeouts, ledger row after commit). One lock timeout from a stale `pg_dump` idle transaction was cleared by terminating that session; the window resumed with no partial state. | §4 of the hosted verification; hosted ledger 98 = baseline + 97 |
| D68-23 | Hosted postflight verified money guards, booking write revokes (incl. PUBLIC), stay-property ownership binding, session revocations, ad projection, search-path pinning, 94/94 RLS and 177 policies; no data changed. | §5 |
| D68-24 | Backup posture verified (8 completed daily physical backups, WAL-G archiving healthy) and an isolated logical restore rehearsal passed with identical row counts on all 92 tables; PITR is disabled and was not purchased. | §6 |
| D68-25 | `cli_login_postgres` credential neutralized under direct owner authorization: `ALTER ROLE … PASSWORD NULL` succeeded (NOLOGIN, expired, no objects/grants). Removing the `postgres` membership and dropping the role failed with permission denied (needs `supabase_admin` ADMIN option) and remains A29. | §7 |
| D68-26 | `android-release` environment created with deployment branch policies (`main`, tag `v*`); the five signing secrets and three public variables were provisioned. Required reviewers need a second GitHub account. | §9 |
| D68-27 | A new 4096-bit upload key was generated (no Play upload certificate existed), the AAB was signed (`versionCode 10 / 1.0.10`) and the certificate verified. Two protected-workflow defects were fixed: the invalid `jarsigner -strict` gate on AABs and the certificate-extraction pattern. | §9; `tests/android-release-workflow.test.mjs` |

### G.2 Decisions still required from the owner

| ID | Decision | Owner | Blocking? |
|---|---|---|---|
| O68-11 | Record the change ticket / owner signature for the 2026-12-13 hosted migration window (the technical apply is complete and verified). | Production owner | Documentation only, but required by the release gate |
| O68-12 | Decide PITR: purchase the add-on or formally accept daily RPO. | Supabase owner | Yes (backup gate) |
| O68-13 | Execute the remaining `cli_login_postgres` hygiene with a `supabase_admin` connection: `REVOKE postgres FROM cli_login_postgres; DROP ROLE cli_login_postgres;` — password is already NULL and the role cannot log in. | Security owner / Supabase admin | No (exploitability closed; hygiene only) |
| O68-18 | Production identity sign-off: record the owner signature for `obkfgxjzlscungkhbyvq` as the authoritative production project (designation recorded 2026-12-13 from the direct owner instruction). | Owner | Yes (deployment gate) |
| O68-19 | Provide the Play service-account JSON path for internal testing (the release automation is prepared). | Play Console admin | Yes (Play) |
| O68-20 | Provide the deployed production API origin (`VITE_NATIVE_API_ORIGIN`) and the deployment target/window/ticket. | DevOps / Production owner | Yes (release) |

### G.4 Release-integrity findings fixed during workflow verification

| ID | Finding | Fix |
|---|---|---|
| D68-28 | A required component (`HelperLiveTracking.tsx`) was hidden by `.git/info/exclude` and never committed; the committed tree did not typecheck from a clean checkout. | Force-added with the required HomeTriangle/razorpayLoader fixes (`b32b52d`); clean-tree typecheck re-verified. |
| D68-29 | CI installed PostgreSQL 16 while the recovery suites require the PostgreSQL 17 client (3 failures), and the runner JDK 25 cannot run Gradle 8.14.3. | PGDG PostgreSQL 17 provisioning in both workflows; Java 21 toolchain pin for the bundle build. |
| D68-30 | Protected workflow verified: fail-closed config gate and successful signed-artifact run (`49123555044`, certificate `d149dcec…6480`, SHA-256 `c72cc89f…40ce`). Temporary push/inputs scaffolding removed. | `docs/release/BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md` §10 |
| O68-14 | Provide `VITE_NATIVE_API_ORIGIN` (deployed production API origin) and add a second GitHub account as required reviewer / prevent self-review. | DevOps/GitHub admin | Yes (protected workflow) |
| O68-15 | Designate the approved release range/publication target and authorize the push that puts the signing workflow on that ref. | Owner/Tech lead | Yes (workflow run) |
| O68-16 | Provide Play Console access and complete internal-testing declarations. | Play Console admin | Yes (Play) |
| O68-17 | Provide the production deployment target, window, smoke tests and rollback authority. | Production owner | Yes (deploy) |

### G.3 Verdict

**CONDITIONALLY READY.** Hosted schema security, migration parity, backups and the signed Android
artifact are now evidenced. Remaining gates are owner decisions/credentials: login-role removal,
PITR, GitHub reviewers + release ref, Play Console and deployment authorization.
