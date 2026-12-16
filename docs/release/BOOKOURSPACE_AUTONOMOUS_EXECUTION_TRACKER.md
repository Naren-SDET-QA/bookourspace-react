# BookOurSpace autonomous execution tracker

Updated: 2026-12-16 (P0.20 production release gate closure; P0.19 HEAD `70aac2e`; hosted still 0)  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `70aac2ec21c81de3b2b44d84dddd0ac7d6ec31b2` (P0.20 local verification commit pending; owner dirty/untracked files preserved; no push)  
Owner dirty/untracked files: **preserved** (no reset, stash, clean, or push)

## Production verdict

**NO-GO** until every mandatory gate below has independently verified evidence.

Local engineering (Phase 4 tests, Phase 5 preparation, bulk Edge route wave) does not close these gates. Hosted-verified routes remain **0**. No approval was invented. No hosted write, role DROP, PITR enablement, live charge, store upload, or DNS cutover was executed.

## Production closure action tracker

These are the remaining release blockers and the exact action that closes each one.

| Workstream | Current status | Required closure action | Maps to | Owner |
|---|---|---|---|---|
| **Hosted database security** | **BLOCKED EXTERNALLY** | Owner-authorized **read-only** Supabase verification of RLS, grants, roles, RPCs and Storage on `obkfgxjzlscungkhbyvq` | EXT-DB / P5-QA-HOSTED | Production owner (Thodeti Narendra Babu) + DBA |
| **LOGIN incident remediation** | **BLOCKED EXTERNALLY** (OPEN) | Live catalog of `cli_login_postgres` plus R-4 field 8; then cleanup, credential rotation and session revocation | A3 / A29 / EXT-SEC-29 / P5-SEC-A29 / R-4 | Security owner / `supabase_admin` |
| **Backup / PITR / restore** | **BLOCKED EXTERNALLY** (R-2/R-5 decisions CLOSED) | Fresh `*.gpg` + WAL-G `COMPLETED` ≤ 24 h + R-3 path C; PITR only if a new A9 is signed (R-5 **ACCEPT_DAILY_RPO**) | EXT-DR-01 / P5-REC-* / R-2 / R-3 / R-5 / A9 | Supabase owner + DBA |
| **Razorpay** | **PREPARED** locally / **BLOCKED EXTERNALLY** for dashboard + live | Sandbox dashboard capture, webhook secret, refund, reconciliation owner; live stays off without a second A5 line | A5 / EXT-PAY-01 / P5-PAY-A5 | Payment owner |
| **External providers** | **PREPARED** fail-closed / **BLOCKED EXTERNALLY** for Resend domain | Verify OAuth, Maps, email, SMS and Firebase/APNs delivery | A4 / A6 / A7 / A8 / EXT-AUTH-01 | Provider owners |
| **Android / iOS** | **PREPARED** signed AAB / **BLOCKED EXTERNALLY** store+device | Production `VITE_NATIVE_API_ORIGIN`, physical-device smoke, Play internal, iOS team | A10 / A11 / A25 / A26 / EXT-NATIVE-01 / P5-QA-NATIVE | Mobile / release owner |
| **Deployment / operations** | **PREPARED** packages / **BLOCKED EXTERNALLY** to execute | A28 window, Edge deploy, Pages secrets, hosted smoke, named rollback | A28 / EXT-EDGE-01 / EXT-PAGES-01 / EXT-DNS-01 / P5-DEV-* / P5-QA-HOSTED | Production owner |

### Execution priority

1. **Database security and LOGIN incident** — highest; authorization and production data protection. Requires the read-only evidence channel first.
2. **Backup and recovery** — prove production data can be recovered before launch.
3. **Razorpay and external providers** — real service integrations, not local mocks.
4. **Android and iOS** — signed distribution builds and device validation.
5. **Deployment** — approve and execute the release only after mandatory gates 1–4 pass.

### Immediate action (gate 0) — read-only Supabase evidence channel

**Status: BLOCKED EXTERNALLY.** P0.20 re-probed the channel; it is still unauthenticated. Independent local work continued.

| Check | Result (2026-12-16T04:27:42Z) |
|---|---|
| `https://mcp.supabase.com/mcp?project_ref=obkfgxjzlscungkhbyvq&read_only=true&features=docs%2Cdatabase` | HTTP **401** body `{"message":"No access token provided"}` |
| Connected MCP tools named `supabase` | **None** (`auth required` / failed server) |
| Grok `~/.grok/config.toml` `mcp_servers.supabase` | URL includes `project_ref=obkfgxjzlscungkhbyvq` and extra features; **`read_only=true` is absent**. **Not edited.** |
| Writes this session | **None** |

**Owner must authorize and connect this exact read-only channel** (copy as the approval line):

```
APPROVE READ-ONLY SUPABASE EVIDENCE CHANNEL
project_ref=obkfgxjzlscungkhbyvq
read_only=true
features=docs,database
MCP URL=https://mcp.supabase.com/mcp?project_ref=obkfgxjzlscungkhbyvq&read_only=true&features=docs%2Cdatabase
Identity=Thodeti Narendra Babu — Owner
Scope=SELECT/catalog/advisors/backups list only. No apply_migration, no execute_sql writes, no functions deploy, no backups restore, no role DROP.
```

After OAuth completes in this agent, the first two workstreams run in this order:

1. **Hosted database security** — confirm project identity `obkfgxjzlscungkhbyvq`; count RLS-on tables and policies; list SECURITY DEFINER RPCs and grants to `anon`/`authenticated`/`service_role`; Storage buckets public=false; no `service_role` in browser.
2. **LOGIN incident** — live catalog of `cli_login_postgres`: `rolcanlogin`, `rolvaliduntil`, `postgres` membership, owned objects, sessions. Incident stays **OPEN** until R-4 field 8 is recorded (role absent or NOLOGIN **and** zero `postgres` memberships **and** zero sessions). Cleanup/DROP still needs a **separate** `supabase_admin` approval (A29).

Until that channel exists, gates 1–2 stay **Blocked**. Gates 3–7 may be prepared in parallel by provider and device owners; they cannot be marked verified from local mocks.

### Closure evidence required (do not mark complete without it)

| Workstream | Verification evidence | Rollback / stop rule |
|---|---|---|
| Hosted database security | Fresh read-only dump of RLS/grants/RPCs/Storage vs repo; target ref in every file | Stop if identity ≠ `obkfgxjzlscungkhbyvq` or tools are not read-only |
| LOGIN incident | Live catalog + R-4 field 8; rotation proof without printing secrets; session revocation check | No DROP until grants/dependencies listed; rollback is leave NOLOGIN |
| Backup / PITR / restore | New `*.gpg` (skip-backup forbidden); WAL-G `COMPLETED` point ≤ 24 h for the window; R-3 disposable path **C** rehearsal. **Do not enable PITR** unless A9 is signed — R-5 already accepted daily RPO through 2027-03-06 | Reverse SQL **or** physical restore of the pre-change point, never both |
| Razorpay | Sandbox: create → signed webhook → `verified` only after provider settlement; duplicate event; refund idempotency (`X-Refund-Idempotency`); reconciliation owner. Live keys only after a **second** A5 live-activation line | Disable keys; process 503 `RAZORPAY_NOT_CONFIGURED`; Finance refund ticket for any live capture |
| External providers | Google OAuth production redirect/origins (A4); Maps key restrictions (A7); transactional email delivery (A6); SMS if in launch scope; FCM/APNs if push is in launch scope (A8). Preflight today: OAuth/Maps **NOT_CONFIGURED**; email local PASS | Leave provider unset; fail closed |
| Android / iOS | Signed AAB/IPA with production `VITE_NATIVE_API_ORIGIN`; physical-device smoke; Play internal testing (A26); App Store signing (A11); A25 reviewers | Do not promote store tracks |
| Deployment / operations | A28 ticket: window, smoke list, monitoring, named rollback owner; then Edge `api-gateway` (no GCP) then Pages origin then **explicit** DNS approval | Pages 503 / previous Edge revision; revert DNS |

Phase 5 detailed rows (A30–A33, GPG, Edge secrets, etc.) remain below and are **not** closed by this table. A30–A33 stay blocked until recovery + checksum-tied signatures exist.

## Completion

| Surface | Status |
|---|---|
| Overall production readiness | **NO-GO** (P0.20 local packages PREPARED; hosted-verified remains **0**) |
| Exclusive route statuses | **IMPLEMENTED 0 · LOCALLY VERIFIED 281 · DEPLOYMENT READY 0 · HOSTED VERIFIED 0** (never combined) |
| Edge route map | **281 / 287** locally verified; **0** pending; **6** Movies V1 disabled; **0** hosted verified |
| Required routes excluding disabled | **281 / 281 (100% local map; exclusive LOCALLY VERIFIED)** |
| Hosted Auth / Storage / Edge Functions | **Not executed** (Supabase MCP `auth required`; Edge Functions deployed: 0) |
| Hosted migrations | **NO-GO** (A30–A33 blocked; skip-backup forbidden; reviewed apply package remains **15**) |
| Backup / PITR | **BLOCKED** (PITR addon off; R-5 daily RPO; recovery role gates) |
| Phase 5 external gates | **PREPARED only** — no signatures; no hosted execution |

## P0.19 final route verification — 2026-12-16

Exclusive classification only. A route is never `locally-implemented-locally-verified` or `implemented-but-unverified`. Earlier combined labels in P0.20/P0.21 notes are superseded for the 281-route map.

| Status | Count | Meaning |
|---|---|---|
| IMPLEMENTED | **0** | Registered with no local verification evidence |
| LOCALLY VERIFIED | **281** | Registered in `IMPLEMENTED_ROUTES` and exercised by Deno/Node/SQL evidence |
| DEPLOYMENT READY | **0** | No Edge deploy, hosted secrets, Pages origin, or A28 |
| HOSTED VERIFIED | **0** | Supabase MCP 401; no production SQL, migration, or function deploy |
| Intentionally disabled | **6** | Movies V1 unregistered; not one of the four statuses |

Movies V1 remain 404 `API_ROUTE_NOT_FOUND`: `POST /api/seats/hold`, `GET /api/seats/locks`, `POST /api/seats/release`, `POST /api/movies/bookings/:id/cancel`, `GET /api/movies/my-bookings`, `GET /api/movies/inventory`.

Coverage: `node scripts/generate-no-gcp-edge-coverage.mjs` → `docs/release/evidence/no-gcp/edge-rpc-coverage.json` (`classificationRule` exclusive; `statusSummary.locally-verified` = 281).

### Local suites this loop

| Suite | Result |
|---|---|
| Deno `remaining-routes` + `gateway` + `bulk-routes` | **95 passed / 0 failed**. Movies V1 stay unregistered. Payments: HMAC `timingSafeEqualHex`, create-order DB `total_paise` + `pg_create_payment_intent` for `pg_booking` only, non-PG 409 `MODULE_PAYMENT_ROUTE_REQUIRED`. Auth/admin/customer negatives and Provider A/B isolation reads included. |
| `deno check handler.ts remainingRoutes.ts` | **PASS** |
| Node Edge contracts `tests/no-gcp-edge-gateway-contract.test.mjs` | **4 passed / 0 failed** (281 implemented subset of 287; 6 disabled) |
| `npm run lint` (`tsc --noEmit`, eslint, supabase CLI guard) | **PASS** |
| `npm run build` (production Vite 8.3.5) | **PASS** |
| `npm test` disposable Docker `pgvector/pgvector:pg17` | **1136 passed / 0 failed / 1 skipped**; baseline + **103** migrations |
| `bash supabase/tests/run_local_validation.sh` Docker PG **17.11** | **ALL CHECKS PASSED**: functional 64, contact 25, app_config 14, rural 10, profile_privacy 10, super_admin 12, bootstrap 6, **media 20/20**, Provider A/B isolation PASS, concurrency no double booking |
| Hosted pending validator | **15** reviewed files; hosted apply remains unauthorized |

### Defects fixed (local only)

- Bento hub mounts `MarketplaceHero` with live listing counts and `onExplore={() => onSelectCategoryAndAdvance('pg_hostels', 'all')}`.
- Unused `src/components/demoBooking/` demo bookable cards removed.
- Restore rehearsal and `run_local_validation.sh` fall back to disposable Docker PostgreSQL 17 when host `initdb` hits SHMMNI.
- Unit disposable cluster uses `pgvector/pgvector:pg17` so AI `vector` migrations apply.
- Four local-only migrations (`20261215100000`, `20261215123000`, `20261215123100`, `20261215124000`) are SHA-pinned as `LOCAL_ONLY_MIGRATIONS` and **excluded** from the reviewed 15-file hosted apply package.

### Still blocked for production

- Hosted verification **0**. MCP `supabase` 401.
- Reviewed hosted apply package stays **15**. Expanding it to 19 requires owner approval.
- LOGIN incident, backup/PITR, Razorpay live, native signing, Edge deploy, Pages, DNS.
- Playwright Firefox/WebKit and wrangler remain absent.

Production **GO is not declared**.

## Services creation RPC gate — 2026-12-16

Migration under review: `supabase/migrations/20261216100000_service_booking_creation_rpc.sql`
SHA-256: `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`

| Gate | Status | Evidence |
|---|---|---|
| Migration | **LOCALLY VALIDATED / HOSTED NOT APPLIED** | SQL reviewed for fixed `search_path`, `SECURITY DEFINER`, `auth.uid()` actor binding, active customer authorization, idempotency conflict rejection, unique-slot enforcement and restricted EXECUTE grants. `npm run lint` passed; transition RPC contract tests passed. Hosted ledger read shows latest `20261213090000`; hosted `pg_proc` has no `create_service_booking_for_actor`. |
| RLS and grants | **HOSTED BLOCKED** | Hosted `service_bookings` policies were read-only inspected. New RPC grants cannot be verified because the function is absent. No hosted negative/positive role tests were run. |
| Edge runtime | **HOSTED BLOCKED** | Source route now calls `public.create_service_booking_for_actor`; no hosted function exists yet, so no real Edge invocation can succeed against this migration. |
| End-to-end booking | **BLOCKED** | No production-safe test account/listing, verified recovery point, or migration approval was available. Local `npm run test:services` stopped at `FAILED: initdb`; direct `services-route` test has an ESM module-resolution failure for `src/lib/marketplaceRoute`. No production data or payment was touched. |

Hosted target identity was read-only confirmed as project `obkfgxjzlscungkhbyvq` (`React`, `ap-south-1`, PostgreSQL 17.11, `ACTIVE_HEALTHY`). Existing recovery evidence records a stale backup inventory and unverified restore; no fresh recoverable backup was established. The migration was not applied, and no deployment, payment activation, credential change, commit or push was performed.

## P0.20 production release gate closure — 2026-12-16

P0.19 local route verification stays closed (`70aac2e`). This wave **did not** repeat P0.19 suites or add routes. P0.20 forbids commits, pushes, hosted writes, migrations, role changes, deployments, DNS, credential rotation, and live payments. Owner dirty trees (android/ios and related) were preserved.

**Production GO is not declared.** Hosted-verified remains **0**. Local Chromium and checksum pins are not hosted evidence.

### Gate classification

| # | Gate | Classification | Exact evidence |
|---|---|---|---|
| 0 | Authenticated read-only Supabase | **BLOCKED EXTERNALLY** | `curl` 2026-12-16T04:27:42Z → HTTP **401** `{"message":"No access token provided"}` on `https://mcp.supabase.com/mcp?project_ref=obkfgxjzlscungkhbyvq&read_only=true&features=docs%2Cdatabase`. MCP server `supabase`: `auth required`. `~/.grok/config.toml` was **not** edited. Independent work continued. |
| 1 | Backup, WAL-G, GPG, disposable restore | **PREPARED** locally / **BLOCKED EXTERNALLY** for the window | R-2 path C **CLOSED as decision** (`docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md` SHA-256 `bb30836d049ce440354a79a924253481e3edb7e4892ce980e755158de15a7be7`). R-5 **CLOSED as decision**: `ACCEPT_DAILY_RPO` through **2027-03-06**; PITR **not** enabled. Skip-backup remains forbidden in `install_mumbai_migrations.sh`. Newest hosted-named GPG on disk: `~/BookOurSpace_Backups/react/obkfgxjzlscungkhbyvq-20261201T044631Z/backup.dump.gpg` (mtime 2026-12-01). WAL-G inventory file `docs/release/evidence/hosted-readonly/20261205T123752Z/walg-backup-inventory.txt` newest `COMPLETED` **2026-12-05T02:38:54.272Z** — **stale vs ≤24 h**. No live Management API list this session. Local throwaway `logical_restore_rehearsal.sh` PASS on Docker `postgres:17` (not R-3 path C). `bos_recovery_readonly` preflight fail-closed without matching ref/passfile. |
| 2 | `cli_login_postgres` | **BLOCKED EXTERNALLY** / **OPEN** | No live catalog. R-4 field **8 is blank** (`docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md`). Last hosted row (2026-12-05 `before-state-for-approval.txt`): `rolcanlogin=false`, `rolvaliduntil=2026-12-05 06:07:49Z`, **member of `postgres`** (`set_option` true, grantor `supabase_admin`). Phase 68/69: password NULL; `REVOKE`/`DROP` SQLSTATE 42501. Incident cannot CLOSE while membership remains and field 8 is empty. |
| 3 | A30–A33 packages | SHA pins **CLOSED**; packages **PREPARED**; apply **BLOCKED EXTERNALLY** | Working-tree SHA-256 2026-12-16: A30 `20261214120000` `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` (PENDING_FILES #14; file `COMMIT` without `BEGIN` — wrap `--single-transaction`). A31 `20261214130000` `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` (PENDING_FILES #15). A32 **no SQL** (backfill decision). A33 **no SQL** (`BOS_LEGACY_PAYMENT_LEDGER=postgres`). Reviewed hosted package remains **15**. Local-only SHA pins (`20261215100000`/`123000`/`123100`/`124000`) stay **out** of that package. `docs/release/approvals/R-6-migration-approvals.json` **ABSENT**. |
| 4 | Edge deploy + Cloudflare Pages | **PREPARED** / **BLOCKED EXTERNALLY** | Source present: `supabase/functions/api-gateway`, `functions/api/[[path]].ts`, `wrangler.toml` `name = "bookourspace-pages"`. `which wrangler` **not found**. `~/.cloudflared/cert.pem` **ABSENT**. Hosted Edge Functions remain **0**. No `functions deploy`, no Pages `secret put`, no DNS. |
| 5 | Razorpay sandbox / webhook / refund / recon | **PREPARED** contracts / **BLOCKED EXTERNALLY** dashboard+live | `.env.local`: `RAZORPAY_KEY_ID` / `VITE_RAZORPAY_KEY_ID` SET prefix **`rzp_test_`**; `RAZORPAY_WEBHOOK_SECRET` **UNSET**; `BOS_PAYMENT_SANDBOX` **UNSET**; no `rzp_live_`. A5 unsigned; **second live-activation line unsigned**. Live settlement **disabled**. Local HMAC/refund/idempotency contracts historically 71/71 this calendar day; **no** `api.razorpay.com` calls. Reconciliation owner **unnamed**. |
| 6 | Resend domain + receipts | **PREPARED** fail-closed / **BLOCKED EXTERNALLY** delivery | `RESEND_API_KEY` **UNSET**; `BOS_TRANSACTIONAL_EMAIL_FROM` **UNSET**. No domain DNS/verify artifact. Booking RPCs do not send PDF receipts. Missing key → `MAIL_UNAVAILABLE`. |
| 7 | Android / iOS | **PREPARED** upload-key AAB / **BLOCKED EXTERNALLY** bake+device+store | Local `app-release.aab` signed, `versionName` 1.0.10, cert SHA-256 `D1:49:DC:EC:…:64:80`. `VITE_NATIVE_API_ORIGIN` **UNSET** (validator exit 2). `adb devices -l` empty. `security find-identity -v -p codesigning` → **0 valid identities**. A11 **BLOCKED EXTERNALLY**. A25 environment **PREPARED** (needs origin + independent second reviewer). A26 Play internal **not run**. |
| 8 | Chromium customer / provider / admin / MarketplaceHero | **CLOSED** locally / **BLOCKED EXTERNALLY** hosted | Re-verified P0.21: Chromium `e2e/p020-release-gate.spec.ts` **4 passed / 0 failed** on `BOS_PLAYWRIGHT_PORT=47625` (2026-12-16). Unit `tests/marketplace-hero.test.mjs` + `tests/dev-with-stays-db-docker-fallback.test.mjs` **5 passed / 0 failed**. Guest bento hub: `data-testid=marketplace-hero`, heading “Find a space that fits your day.”, Explore listings → `#pg`. Customer and provider denied Super Admin console. Admin opens Enterprise Super Admin Console. Firefox/WebKit binaries **absent**. Hosted Pages origin **unset**. |
| 9 | Hosted smoke, monitoring, rollback | **PREPARED** / **BLOCKED EXTERNALLY** to execute | Smoke list (not run): `$PAGES_ORIGIN/api/health/live` 200; `/api/health` 200 or abort on `DATABASE_UNAVAILABLE`; `/api/auth/me` 401; direct Edge `/api/auth/me` 403 `DIRECT_INVOCATION_FORBIDDEN`; Movies V1 404 `API_ROUTE_NOT_FOUND`; unsigned Razorpay webhook 401 or 503 `RAZORPAY_WEBHOOK_NOT_CONFIGURED`. Monitoring: Edge/Pages request logs + `x-request-id`; no paid APM added. Rollback: Pages `/api/*` 503 `API_ORIGIN_NOT_CONFIGURED` by unsetting origin secret; Edge previous git revision redeploy; **never** reverse SQL plus physical restore together. A28 unnamed. |

### Missing approvals (do not invent)

- Gate 0: `APPROVE READ-ONLY SUPABASE EVIDENCE CHANNEL` (exact block above).
- P5-REC-GPG + P5-REC-WALG for **this** apply window (new `*.gpg`; WAL-G `COMPLETED` ≤ 24 h). R-3 path C rehearsal approval.
- R-4 field 8 + A29 (`supabase_admin`) before membership revoke/DROP.
- Checksum-tied A30 then A31 signatures (scope strings name file + SHA). A32 decision. A33 cutover. `R-6-migration-approvals.json` still absent.
- EXT-EDGE-01, EXT-PAGES-01, CLI-guard waiver, A28 window + named rollback owner. EXT-DNS-01 separate.
- A5 sandbox then **second** live-activation line. Named Finance reconciliation owner.
- A6 Resend domain. A11 iOS team. A25 second GitHub reviewer + `VITE_NATIVE_API_ORIGIN`. A26 Play testers.

### Local defects included in the P0.20 verification commit (no push)

- `scripts/dev-with-stays-db.sh`: Docker `pgvector/pgvector:pg17` fallback when host `initdb` **or** `pg_ctl` hits SHMMNI/`shmget`.
- `SuperAppBentoHomeHub.tsx`: `MarketplaceHero` renders above `sharedHeader`; `MarketplaceHero.tsx` has `data-testid="marketplace-hero"`.
- `e2e/p020-release-gate.spec.ts`: seeds `bos_home_screen_style_v2=bento_landing_hub` (product default remains `classic_marketplace`).
- `tests/marketplace-hero.test.mjs` placement assertion; `tests/dev-with-stays-db-docker-fallback.test.mjs` source contract.

### Still not production

Exclusive statuses unchanged: **IMPLEMENTED 0 · LOCALLY VERIFIED 281 · DEPLOYMENT READY 0 · HOSTED VERIFIED 0**. Movies V1 stay disabled (6). Reviewed apply package stays **15**.

Production **GO is not declared**.

## Remaining-route implementation wave — 2026-12-16

The previous 62 unresolved map routes are now registered in `supabase/functions/api-gateway/remainingRoutes.ts` and wired through `bulkRoutes.ts` + `IMPLEMENTED_ROUTES`. Coverage: `node scripts/generate-no-gcp-edge-coverage.mjs` → **287 mapped, 281 locally implemented/in-map, 0 unresolved, 6 intentionally disabled, 0 hosted**.

### Exact acceptance counts (this loop)

| Count | Value | Evidence |
|---|---|---|
| Locally implemented | **281** | Runtime `IMPLEMENTED_ROUTES` (219 prior + 62 remaining). Movies V1 stay unregistered. |
| Locally tested | **90 Deno + 4 Node contract + isolation SQL** | `gateway.test.ts` 52 passed; `bulk-routes.test.ts` 23 passed; `remaining-routes.test.ts` 15 passed; `tests/no-gcp-edge-gateway-contract.test.mjs` 4 passed. `deno check handler.ts remainingRoutes.ts` exit 0. Provider A/B isolation SQL **PASS** on disposable Docker Postgres. |
| Disposable DB / RLS | **PASS (isolation SQL)** | Host `initdb` still fails (`shmget` / SHMMNI exhausted by leftover Playwright clusters). Isolation ran on throwaway `postgres:17` Docker: 103 migrations applied, then `provider_ab_module_isolation_test.sql` → `PASS provider B cannot read provider A stay, PG, service, venue, class or quarantined media rows`. Container removed. Hosted DB untouched. |
| Deployment-ready | **0** | No Edge deploy, no hosted secrets, no Pages origin cutover, no A28. |
| Hosted-verified | **0** | Supabase MCP 401; no production SQL, migration, or function deploy. |
| Blocked by external access or owner approval | **LOGIN, backup/restore, Resend domain, hosted A/B, native signing, Razorpay live, monitoring/deploy/rollback** | Runbooks below. None marked complete. |
| Intentionally disabled | **6** | `POST /api/seats/hold`, `GET /api/seats/locks`, `POST /api/seats/release`, `POST /api/movies/bookings/:id/cancel`, `GET /api/movies/my-bookings`, `GET /api/movies/inventory` — gateway 404 `API_ROUTE_NOT_FOUND`. |

Production **GO is not declared**.

### Code changed (local only)

- `supabase/functions/api-gateway/remainingRoutes.ts` — 62 route-specific handlers (ads ads_server role, login branding, movies showtimes/screens/support, Google URL+JWT profile, fail-closed local-dev/demo/HMAC mint, PG block deactivate, services booking listing price, isolation reads, notifications, media finalize without skipping byte inspect, Maps key gate, Razorpay HMAC then PG/stay settle, create-order DB `total_paise`, verify `PROVIDER_SETTLEMENT_REQUIRED`, UPI pending reconciliation, webhook-settle 410, SMS/AI 503, billing admin, passes 410, super-admin audit local-only, bookings.action note-only, hosted DB ops 403).
- `supabase/functions/api-gateway/bulkRoutes.ts`, `handler.ts`, `bulkShared.ts` — registration, inventory spread, status codes.
- `supabase/functions/api-gateway/remaining-routes.test.ts`, `gateway.test.ts` — remaining coverage and 281-route map.
- `supabase/tests/provider_ab_module_isolation_test.sql` — Provider A/B leak checks for stay, PG, services, venues, classes, quarantined media.
- `supabase/tests/run_local_validation.sh` — runs isolation SQL after media finalization.
- `scripts/generate-no-gcp-edge-coverage.mjs`, `tests/no-gcp-edge-gateway-contract.test.mjs` — parse `REMAINING_ROUTE_INVENTORY`.
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json` — regenerated.

Protected surfaces left in place: Resend/email templates and history, PDF receipts/invoices, existing booking/payment/refund/notification RPCs, Storage objects, Movies V1 disabled.

### Failures this loop

- Host `initdb` still FATAL `shmget` / SHMMNI. Disposable Docker PostgreSQL 17 is the local fallback (`pgvector/pgvector:pg17` for unit + SQL validation; `postgres:17` for restore rehearsal). Hosted DB untouched.
- Hosted MCP `supabase`: 401 / auth required.
- Playwright Firefox/WebKit and wrangler remain absent from this environment (unchanged).

### Authorization model on the 62 routes

Authenticated routes use Supabase JWT + `loadProfile` + `auth.uid()` transaction claims. Ads use `SET LOCAL ROLE bookourspace_ads_server` after admin JWT. Service bookings insert under customer RLS with listing price from PostgreSQL. PG block delete requires listing ownership then deactivates `stay_blocks`. Media finalize is owner-scoped and returns 503 unless already `ready` (byte inspection stays service-role SQL). Payment webhooks verify Razorpay HMAC over the raw body; checkout HMAC is not settlement. Super-admin backup/migration/rollback/retention audit then return `HOSTED_DATABASE_OPERATION_FORBIDDEN`.

### External execution runbooks (prepared, not executed)

Copy the matching approval line before any hosted action. Do not invent evidence.

**1. LOGIN incident remediation and credential rotation**

Input needed: `supabase_admin` session on `obkfgxjzlscungkhbyvq` plus signed A29 if DROP is required.

1. Connect read-only MCP: `read_only=true&features=docs,database` (approval block under gate 0).
2. Catalog `cli_login_postgres`: `rolcanlogin`, `rolvaliduntil`, `postgres` memberships, owned objects, live sessions.
3. Record R-4 field 8 only when the role is absent or NOLOGIN **and** zero `postgres` memberships **and** zero sessions.
4. Rotate leaked credentials (never print secrets). Revoke leftover sessions.
5. DROP remains a separate A29 `supabase_admin` approval after grants/dependencies are listed. Rollback is leave NOLOGIN.

**2. Backup verification and isolated restore**

Input needed: backup download path, WAL-G listing, disposable restore host. Do not enable PITR unless a new A9 is signed (R-5 ACCEPT_DAILY_RPO through 2027-03-06).

1. Confirm a new `*.gpg` exists (skip-backup forbidden).
2. Confirm WAL-G `COMPLETED` point ≤ 24 h for the window.
3. Restore onto path **C** only (disposable). Prove listings/bookings/media rows exist.
4. Stop if restore target is production. Rollback is reverse SQL **or** physical restore of the pre-change point, never both.

**3. Resend domain and delivery confirmation**

Input needed: Resend dashboard on the live domain plus one production-safe recipient.

1. Confirm domain DNS and `verified` status. Do not replace existing templates.
2. Send one transactional booking/receipt email through the existing trigger path.
3. Confirm delivery, open the PDF attachment/receipt link, and record message id in email history.
4. Stop if templates, branding, or receipt calculations would change.

**4. Hosted Provider A/B authorization testing**

Input needed: two hosted provider accounts, one customer, Edge `api-gateway` already deployed with proxy secret.

1. Seed one listing/booking per module (stay, PG, services, classes, venues) as Provider A.
2. Authenticate as Provider B. `GET /api/isolation/bookings` and module owner reads must return zero of A's rows.
3. Repeat media: quarantined A asset must 404 for B; ready public listing images stay public.
4. Record request ids. This is hosted-verified only after those responses exist.

**5. Android/iOS signing and physical-device validation**

Input needed: Play/App Store signing material, production `VITE_NATIVE_API_ORIGIN`, two physical devices.

1. Release-sign AAB and IPA. Do not upload until A10/A11/A25/A26 reviewers are named.
2. Install on device. Smoke: Google login, listing discovery, one sandbox booking, receipt open, push opt-in if in scope.
3. Record build hashes and device OS. Do not promote store tracks without A26/A11.

**6. Payment, monitoring, deployment and rollback approvals**

Input needed: A5 sandbox then live lines, A28 window, named rollback owner, Edge/Pages/DNS tickets.

1. Razorpay sandbox: create-order uses DB `total_paise` → signed webhook → `verified` only after provider settlement; duplicate event is idempotent; refund uses `X-Refund-Idempotency`.
2. Live keys only after a **second** A5 live-activation line. Checkout HMAC must still not settle.
3. A28: deploy Edge `api-gateway` (no GCP), then Pages origin, then **explicit** DNS. Smoke the health and one booking/receipt path.
4. Rollback: previous Edge revision; Pages 503; revert DNS. Finance refund ticket for any accidental live capture.

### Remaining blockers and precise input needed

| Blocker | Input needed |
|---|---|
| Hosted DB security + LOGIN | Gate-0 read-only MCP OAuth for `obkfgxjzlscungkhbyvq` |
| Full `run_local_validation.sh` on the Mac | Kernel SHMMNI / stop leftover Playwright Postgres clusters, or keep using disposable Docker |
| Hosted Provider A/B | Deployed Edge + two hosted provider accounts (local isolation SQL already PASS) |
| Edge deploy | A28 + `BOOKOURSPACE_EDGE_PROXY_SECRET` + function deploy approval |
| Razorpay live | Sandbox evidence pack + second A5 live line |
| Email in production | Resend domain verified + one live receipt send |
| Native stores | Signing certs + physical devices + A25 reviewers |
| GO | Every row in Closure evidence required, with artifacts |

## Bulk route-closure wave — 2026-12-15

**42 additional Edge routes** were implemented, integrated and locally verified in new gateway modules (`bulkRoutes.ts`, `bulkShared.ts`, `businessRoutes.ts`, `platformSettingsRoutes.ts`, `pgAdminRoutes.ts`, `stayAdminRoutes.ts`, `stayGuestRoutes.ts`, `miscRoutes.ts`) and registered in `handler.ts`:

- Businesses / invitations / ownership transfer / admin access — 11.
- Platform live-page config, admin modules, policies and module flags — 10.
- PG disputes, payment claims and invoices — 9.
- Stay admin listings, audit and review — 3.
- Stay requests, hold alias, booking QR, receipt and review — 5.
- Locations nearest, mail status, PSP sandbox webhook, account closure — 4.

Checks actually run: `deno check handler.ts` exit 0; `gateway.test.ts` **52 passed**; `bulk-routes.test.ts` **15 passed**; `no-gcp-edge-gateway-contract.test.mjs` **4 passed**; coverage generator regenerated **219 implemented / 62 pending / 6 disabled / 0 hosted**; pending-migration validator PASS (15 files). All six Movies V1 routes remain disabled and return 404 through the gateway (asserted in `bulk-routes.test.ts`). No hosted action, migration, deploy, credential, commit or push.

Remaining pending routes (62) and precise blockers/remaining local engineering work are tracked in `docs/release/BOOKOURSPACE_MULTI_AGENT_EXECUTION_TRACKER.md` ("Bulk route-closure wave — 2026-12-15"). Historical sections below retain the counts recorded at their own time.

## Completed this loop

### P0.7 (prior batch, verified)

Stay quote/bookings/wishlists, public PG inventory (aggregates only, empty `beds`), PG list/cancel/payment, payment capabilities (fail-closed), owner PG `check_in|check_out` only, provider PG blocks.

Evidence: Deno gateway tests; `tests/no-gcp-edge-gateway-contract.test.mjs`; disposable PG `P0.7` step.

### P0.9 (this batch)

Implemented six stay-host Edge routes on existing RLS and reviewed RPCs:

- `GET /api/stays/host/listings`
- `GET /api/stays/host/listings/:listingId`
- `POST /api/stays/host/listings/:listingId/submit` → `submit_stay_listing_for_review`
- `GET /api/stays/host/bookings` (owner `auth.uid()`; does **not** call service_role `sweep_stay_requests`)
- `POST /api/stays/host/onboard` → `create_stay_owner_draft`
- `GET /api/stays/hosts/:hostId` (anon, verified projection only)
- `PUT /api/stays/host/listings/:listingId/documents` → `save_stay_listing_documents` (persistable HTTPS/`/assets/`/`storage://bos-public-media` images only)

Public ads and login-branding were **not** implemented: `ad_campaigns` / `ad_public_projection` are `bookourspace_ads_server` only; `login_branding_config` is not in `supabase/migrations`. No new SECURITY DEFINER RPCs or pending hosted SQL were added.

## Tests and evidence

| Check | Result |
|---|---|
| `deno check` handler + runtime | **Passed** |
| `deno test` `gateway.test.ts` | **Passed** — 52 tests |
| `node --test tests/no-gcp-edge-gateway-contract.test.mjs` | **Passed** — 4 tests |
| `node scripts/no-gcp-p0-routes-integration.mjs` | **Passed** — 1 test / 12 steps including P0.9 |
| Coverage generator | **219** implemented, **62** unresolved, **0** hosted (after 2026-12-15 bulk wave) |
| Hosted verification | **Not executed** |
| React unit / Playwright / Android / iOS / production Vite build | See **P0.12** below |
| Secret/dependency scan | **Not executed this batch** |

### P0.11 service booking lifecycle batch

The existing service transition RPC and lifecycle coverage were preserved. No
new booking-creation RPC was invented: the Edge gateway still lacks a reviewed
atomic service-booking creation function equivalent to the local repository's
catalog-normalization and scheduling transaction, so `POST /api/services/bookings`
remains pending rather than receiving a direct-query implementation.

The existing provider credential submission boundary was independently wired to
the Edge gateway using authenticated RLS and server-derived identity:

- `POST /api/services/provider/credentials` is now registered and dispatched.
- Provider role and active profile are required.
- Tenant/category, credential type, license number, expiry and document
  reference are validated before the transaction.
- Insert identity comes from `auth.uid()`/the authenticated profile; client
  `role` and `providerId` fields are ignored.
- Existing unique upsert and pending-review invariants are preserved.

Evidence:

- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` —
  **49 passed**.
- `deno check supabase/functions/api-gateway/handler.ts` — **passed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs` — **4 passed**.
- `node scripts/no-gcp-p0-routes-integration.mjs` — **1 test / 12 steps passed**;
  existing lifecycle and RLS baseline remained green.
- `node --test tests/services-booking-e2e.test.mjs` — **6 skipped** because its
  opt-in disposable service database environment was not enabled; no database
  lifecycle promotion was claimed from this run.
- Coverage generator — **134 implemented, 147 unresolved, 0 hosted**.

### P0.13 atomic service booking creation investigation

`POST /api/services/bookings` remains **pending**. The local repository's
`createBooking` path is a multi-stage transaction that performs catalog
normalization, server pricing, field/document normalization, provider/license
checks, schedule and blackout validation, slot-key normalization, idempotency,
booking/event inserts and rollback handling. No reviewed PostgreSQL creation RPC
with an equivalent contract exists in the current migration chain. The existing
`service_booking_transition_for_actor` RPC is lifecycle-only and cannot safely
be repurposed for creation.

The route was therefore not added to Edge and no speculative migration was
created. A local SQL implementation would require reproducing the catalog
normalization contract in PostgreSQL and independently proving pricing,
documents, recurrence, availability, idempotency, concurrency and audit
behavior before gateway integration.

Evidence:

- `node scripts/no-gcp-service-lifecycle-integration.mjs` — disposable
  PostgreSQL 17.11, **1 test / 6 lifecycle groups passed** (authorization,
  transitions, reschedule concurrency, OTP/delivery prerequisites, rollback,
  duplicate/concurrent actions, audit and refund integrity).
- The same existing service lifecycle RPC remains green; no booking-creation
  evidence or route promotion is claimed.
- Route coverage remains **134 implemented, 147 pending, 6 intentionally
  disabled, 0 hosted verified**.

### P0.14 account/profile/authentication expansion

Candidate reconciliation found no additional safe route to promote in this
batch:

- `GET /api/auth/me` is already implemented and uses the authenticated
  transaction context plus an allowlisted current-profile projection.
- `POST /api/account/close` remains pending. Its canonical implementation
  requires recent Google reauthentication and invokes the service-role-only
  `close_account_server(uuid, timestamptz, text)` RPC. The RPC intentionally
  has no `authenticated` grant and accepts an explicit owner identifier for
  the server-side closure workflow. Moving it to Edge would require a reviewed
  authenticated closure boundary, not a direct client-side profile update.
- Remaining auth routes are provider-specific login/session or local-dev
  flows, not Supabase-JWT profile operations suitable for this batch.

No RLS, grants, auth provider flow or account-closure behavior was changed.
Coverage remains **134 implemented, 147 pending, 6 intentionally disabled,
0 hosted verified**.

### P0.15 provider and business management expansion

One independently supported route was implemented and verified:

- `GET /api/provider/registrations/me` — uses the existing authenticated
  `private.provision_google_profile` function, derives the subject from
  `auth.uid()`, reads only the caller's registration through the existing RLS
  policy, and returns an explicit registration allowlist. Non-Google sessions,
  unauthenticated callers and cross-user reads are rejected or impossible by
  the transaction-local subject.

The following groups remain pending because their current Express behavior
requires broader repository/RPC contracts not yet exposed through the Edge
boundary: provider listing create/update/archive, business creation and
ownership transfers, provider registration submission/review, admin listing
review, and business membership/invitation management. No direct service-role
query or lifecycle bypass was introduced.

Evidence:

- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` —
  **50 passed**.
- `deno check supabase/functions/api-gateway/handler.ts` — **passed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs` — **4 passed**.
- `node scripts/no-gcp-p0-routes-integration.mjs` — **1 test / 12 steps passed**.
- Coverage generator — **135 implemented, 146 pending, 6 intentionally
  disabled, 0 hosted verified**.

### P0.16 platform configuration expansion

One safe read-only capability route was implemented:

- `GET /api/platform-settings/access` — returns only `canManage`, derived from
  the authenticated transaction-local subject and an active
  `role = 'admin' AND is_super_admin = true` profile row. Anonymous callers
  receive `canManage: false`; no profile, infrastructure or settings data is
  exposed.

Ads and login branding were deliberately not promoted:

- `/api/ads` and admin ad routes use the dedicated `bookourspace_ads_server`
  NOLOGIN role. `anon`, `authenticated` and `service_role` are explicitly
  revoked from the campaign tables and projection, and no reviewed Edge RPC
  or grant exists for public/admin gateway access.
- `login_branding_config` is referenced by the Express repository but has no
  canonical migration/table in the Supabase migration chain. No schema or
  speculative migration was added.
- Public `/api/modules` and `/api/live-page-config` are already implemented;
  no duplicate configuration route was created.

Evidence:

- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` —
  **51 passed**.
- `deno check supabase/functions/api-gateway/handler.ts` — **passed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs` — **4 passed**.
- `node scripts/no-gcp-p0-routes-integration.mjs` — **1 test / 12 steps passed**.
- Coverage generator — **136 implemented, 145 pending, 6 intentionally
  disabled, 0 hosted verified**.

### P0.17 payment and financial API expansion

One independently safe financial route was promoted:

- `GET /api/payments/intents/:intentId` — authenticated owner/admin read of a
  stay payment intent. The Edge transaction uses the verified JWT subject,
  active-profile validation, and an explicit `user_id = auth.uid() OR
  public.is_admin()` predicate in addition to the existing RLS policy. The
  response allowlist excludes raw provider payloads, secrets, idempotency keys,
  user IDs and internal audit fields.

The remaining payment routes were not promoted. General Razorpay order creation,
verification, webhook and refund operations remain provider/configuration gated;
legacy ledger mutations remain local/disposable-only and require the A31 hosted
approval package. No payment status, amount, currency or refund state is
client-controlled.

Evidence:

- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` —
  **52 passed** (including route-specific owner/admin projection and anonymous/
  missing-intent cases).
- `deno check supabase/functions/api-gateway/handler.ts` — **passed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs` — **4 passed**.
- `node scripts/no-gcp-p0-routes-integration.mjs` — **1 test / 12 steps passed**.
- `node scripts/no-gcp-legacy-payment-ledger-integration.mjs` — **13 steps
  passed** on disposable PostgreSQL; duplicate callbacks, concurrent settlement,
  rollback, bounded refunds, append-only audit and browser-role denial passed.
- Coverage generator — **137 implemented, 144 pending, 6 intentionally
  disabled, 0 hosted verified**.
- Local payment configuration presence check found Razorpay keys, webhook
  secret and merchant VPA **missing**; no secret values were printed.

### P0.10 security hardening follow-up

Two demonstrated Edge-boundary defects were corrected without changing route
coverage or database policy:

- PG inventory now binds the property to the listing owner and requires an
  active verified public-provider projection before returning aggregate beds.
- Stay-host document persistence now forwards only durable
  `storage://bos-public-media/` or `/assets/` references; signed HTTPS document
  URLs and data payloads are discarded. Image handling remains separately
  allowlisted.

Evidence:

- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` —
  **48 passed**.
- `deno check supabase/functions/api-gateway/handler.ts` — **passed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs` — **4 passed**.
- Route map remains **133 implemented / 148 pending / 6 intentionally disabled
  / 0 hosted verified**.

Evidence files:

- `docs/release/evidence/no-gcp/edge-rpc-coverage.json`
- `docs/release/evidence/no-gcp/P0_ROUTE_EVIDENCE_MATRIX_20261215.md`

### P0.12 parallel agent: frontend API integration

Frontend-only workstream. Edge `handler.ts`, migrations, RPCs and backend repositories were **not** modified. Owner dirty/untracked files preserved. No commit or push.

**Verified React consumers vs 134 locally implemented Edge routes**

Customer: marketplace listings, stay search/quote/availability/calendar/reviews/public host, stay checkout (`POST /api/stays/checkout`), stay bookings list/cancel, wishlists, PG inventory (aggregates)/book/cancel/payment, PG capabilities, service catalog read, service bookings list/lifecycle, venues categories/calendar/quote, classes enrollments, notifications, auth/me/logout.

Provider/owner: stay host GET listings/detail/bookings, onboard, documents PUT, submit; PG owner `check_in|check_out` and inventory PUT; PG blocks GET/POST; service credentials GET/POST; service earnings/claims; venue provider settings/blocks.

Admin: users/role/status/verify, PG admin bookings/audit/adjust, service catalog admin, class batch review.

**Frontend fixes**

- Shared `src/lib/apiClient.ts` maps 401/403/404/409/429/5xx and dispatches `bos:session-expired` when a bearer token is rejected.
- Session token fallback: `bos_session_token_v1` or `bos_authoritative_session_token`; `/api/auth/me` 401 clears the stored session.
- Service catalog, services booking, service commerce and delivery tracking now send `buildAuthHeaders()` (Supabase access token) instead of a split HMAC key.
- Stay/PG/service/host workspaces show Edge-friendly copy for missing routes, expired sessions and forbidden roles instead of raw `HTTP_404`.
- Public PG inventory normalizes missing `beds` to `[]` and uses `availableBeds`/`totalBeds`; owner date-block UI explains empty bed identifiers.
- Public ads 404/501/503 degrade to an empty campaign list (homepage stays up).
- Credential validation messages match Edge codes (`SERVICE_CATALOG_INVALID_LICENSE_NUMBER`, `ACTIVE_PROVIDER_REQUIRED`, etc.).

**Files changed (frontend + tracker + tests)**

- `src/lib/apiClient.ts` (new)
- `src/lib/edgeFrontendContracts.ts` (new; backend handoff list)
- `src/lib/supabaseClient.ts`
- `src/lib/stayCheckoutClient.ts`
- `src/lib/staySearchClient.ts`
- `src/lib/pgBookingClient.ts`
- `src/lib/serviceCatalogClient.ts`
- `src/lib/servicesBookingClient.ts`
- `src/lib/serviceCommerceClient.ts`
- `src/lib/deliveryTrackingClient.ts`
- `src/lib/advertisementClient.ts`
- `src/lib/classesApi.ts`
- `src/components/stay/StayHostWorkspace.tsx`
- `src/components/HostStayWorkspace.tsx`
- `src/components/PgBookingPanel.tsx`
- `tests/frontend-edge-api-integration.test.mjs` (new)
- `docs/release/BOOKOURSPACE_AUTONOMOUS_EXECUTION_TRACKER.md`

**Tests executed**

| Check | Result |
|---|---|
| `npx tsx --test tests/frontend-edge-api-integration.test.mjs` + related (`pg-error-message`, `auth-session-race`, `stay-payment-status`, `login-branding`, `advertisement-api`, `stay-checkout-draft`, `auth-frontend-guards`) | **Passed — 47 tests** |
| `npx tsc --noEmit` | **Passed** |
| `npx eslint tests/frontend-edge-api-integration.test.mjs` | **Passed** |
| `npm run build` (production Vite) | **Passed** (4.86s) |
| Playwright Chromium `advertisement-fail-closed` + `app.smoke` 320×740 phone + 1280×800 desktop | **Passed — 3 tests** |
| Playwright Firefox | **BLOCKED** — binary missing (`firefox-1543`) |
| Playwright WebKit | **BLOCKED** — binary missing (`webkit-2359`) |
| Android / iOS device labs | **BLOCKED** — not run |
| Hosted Edge / Mumbai Auth | **BLOCKED** — MCP `auth required`; hosted=0 |

**Remaining frontend integration gaps (handoff to primary / next frontend batch)**

Exact backend dependencies are in `src/lib/edgeFrontendContracts.ts`. Highest impact:

1. Stay-host mutations still 404 on Edge: `PUT /api/stays/host/properties`, `POST /api/stays/host/room-types|units|blocks`, `PUT /api/stays/host/media-order`, `POST /api/stays/host/bookings/:id/action`, `POST /api/stays/host/bookings/scan`. UI still calls them (Express local) and now maps 404 copy.
2. Stay guest extras not on Edge: `POST /api/stays/requests`, self check-in/out, QR, receipt. `GET /api/payments/intents/:intentId` is implemented (P0.17) and is no longer a frontend handoff.
3. `POST /api/services/bookings` still needs a reviewed atomic creation RPC.
4. Public ads / login-branding remain schema/RPC blocked; frontend degrades.
5. Owner PG date blocks need bed ids on an **owner-authenticated** inventory GET; public GET must keep `beds: []`.
6. Movies V1 booking/inventory routes stay disabled.

Production remains **NO-GO** until hosted and recovery gates are independently verified.

## Migrations

Canonical hosted identity: Mumbai `obkfgxjzlscungkhbyvq` (ap-south-1), shared production+development. Do not guess other refs.

Last written local readiness note (`docs/release/BOOKOURSPACE_P0_16_PRODUCTION_MIGRATION_READINESS.md`): hosted ledger latest `20261213090000`; local ahead by:

| Version | File | Gate |
|---|---|---|
| `20261214120000` | `service_booking_transition_rpc.sql` | **A30 BLOCKED** |
| `20261214130000` | `legacy_payment_ledger_rpc.sql` | **A31 BLOCKED** |

A32 JSON ledger backfill and A33 payment cutover remain **BLOCKED**. No hosted SQL was applied. Skip-backup remains forbidden.

## Exact blockers (owner / external)

1. **A30–A33** owner/DBA/Finance approvals with checksum-tied records.
2. Fresh hosted backup + recovery evidence (`bos_recovery_readonly`, GPG pinentry, no skip-backup).
3. Hosted Edge Function deploy + Pages proxy secret/origin (`BOOKOURSPACE_EDGE_FUNCTION_PATH`, `BOOKOURSPACE_EDGE_PROXY_SECRET`).
4. Supabase MCP / read-only hosted re-query (current session: MCP auth required).
5. `cli_login_postgres` incident still not owner-closed.
6. Razorpay live webhook/keys for production settlement.
7. Cloudflare Pages deploy, DNS, SSL cutover — no deploy without specific approval.
8. Ads public read needs a granted RPC or role; current tables revoke anon/authenticated.
9. Login branding schema is not in the canonical `supabase/migrations` chain.
10. Remaining **144** pending Edge routes (auth/admin/payments/stays writes/media/email/account closure, etc.).
11. Native Android/iOS store signing and production Capacitor bake (`VITE_NATIVE_API_ORIGIN`).

## Next automatically selected task

**Immediate:** production owner signs `APPROVE READ-ONLY SUPABASE EVIDENCE CHANNEL` (exact block in **Production closure action tracker**, gate 0) and completes MCP OAuth for `obkfgxjzlscungkhbyvq` with `read_only=true`.

P0.20 local packages are **PREPARED**. Hosted gates remain **BLOCKED EXTERNALLY**. Until the evidence channel exists: do not simulate hosted RLS, LOGIN cleanup, PITR enablement, live Razorpay, store upload, or DNS. Deployment waits for recovery + LOGIN + A30–A33 signatures.

Owner/operator sequence after signed approvals exist (do not start without them):

1. **P5-REC-*** recovery window (GPG + WAL-G) before any apply.
2. **P5-DBA-A30 → A31**, then **A32 decision**, then **A33** only if Finance signs.
3. **P5-SEC-A29** independently, with `supabase_admin` and verified grants.
4. **P5-PAY-A5** independently of schema apply; required before live settlement and before A33 if cutover includes Razorpay.
5. **P5-DEV-EDGE** then **P5-DEV-PAGES**; **P5-DEV-DNS** only with explicit DNS approval.
6. **P5-QA-HOSTED** after Edge + Pages + Auth origin exist.

Keep production **NO-GO**.

---

## Phase 5 — controlled external gate closure (2026-12-15)

**Mode:** preparation and ownership mapping only. Local audits/tests from Phase 4 were **not** repeated. GCP is excluded. Credentials were not printed.

**Canonical identity:** Mumbai Supabase `obkfgxjzlscungkhbyvq` (ap-south-1), shared production+development. Installer apply requires `BOS_MUMBAI_APPLY_APPROVED` **equal to that ref** (value `1` is invalid). Skip-backup is **forbidden**. Recovery connections: `bos_recovery_readonly` over session pooler only — never `postgres` or `cli_login_postgres`.

**Approval sources (existing; none newly signed this phase):**

- Owner register: `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A5, A24–A29, A30–A33)
- External register: `docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md` (EXT-DB-30/31, EXT-FIN-32/33, EXT-SEC-29, EXT-DR-01, EXT-EDGE-01, EXT-PAGES-01, EXT-PAY-01, EXT-DNS-01, EXT-AUTH-01, EXT-NATIVE-01, EXT-SCOPE-01)
- Recovery records: R-2 **APPROVED** (path C, decision only); R-5 **APPROVED** (`ACCEPT_DAILY_RPO` 24 h, PITR not approved); R-3 **PREPARED**; R-4 **PREPARED**; `docs/release/approvals/R-6-migration-approvals.json` **absent**

**Status vocabulary:** `PREPARED` = task defined, no owner signature. `BLOCKED` = cannot execute. `APPROVED` / `VERIFIED` require independent owner evidence. No row below is APPROVED or VERIFIED.

**Named owner on existing signed decisions:** Thodeti Narendra Babu — Owner (R-2, R-5, production identity). Other rows use register roles until a named signer is recorded.

### Dependency graph (do not skip)

```
P5-REC-GPG + P5-REC-WALG  ──►  P5-DBA-A30  ──►  P5-DBA-A31  ──►  P5-DBA-A32  ──►  P5-DBA-A33
P5-REC-R3 (path C, disposable) ──► recovery *claim* / apply-window certification
P5-PAY-A5  ──► live settlement; also a prerequisite of A33 if Razorpay cutover is in scope
P5-DEV-EDGE ──► P5-DEV-PAGES ──► P5-DEV-DNS ──► P5-QA-NATIVE / P5-QA-HOSTED
P5-SEC-A29  (parallel; needs supabase_admin; independent of A30)
```

---

### 1. DBA — migrations A30–A33

#### P5-DBA-A30 — apply service booking transition RPC

| Field | Record |
|---|---|
| **Owner** | Supabase owner + DBA (register A30 / EXT-DB-30) |
| **Exact approval required** | Checksum-tied **APPROVED** line in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` for `20261214120000_service_booking_transition_rpc.sql` SHA-256 `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1`, plus `BOS_MUMBAI_APPLY_APPROVED=obkfgxjzlscungkhbyvq` and `BOS_MUMBAI_CONFIRM_REF=obkfgxjzlscungkhbyvq` for the **same** window. `docs/release/approvals/R-6-migration-approvals.json` must exist with this file’s version and hash (no placeholders). |
| **Technical prerequisites** | P5-REC-GPG and P5-REC-WALG **VERIFIED** for this window. `BOS_MUMBAI_SKIP_BACKUP_APPROVED` unset. `BOS_MUMBAI_BACKUP_PATH` is a **new** `*.gpg` outside the repo. Direct TLS `db.obkfgxjzlscungkhbyvq.supabase.co` or session pooler port 5432 user `postgres.obkfgxjzlscungkhbyvq`. Production installer also requires `BOS_MIGRATION_PREFLIGHT_TARGET` (loopback restore replica) and `BOS_MIGRATION_APPROVALS`. Never `supabase db push`. Local Phase 4: manifest PASS, pending validator PASS, hash match (`docs/release/evidence/phase4-complete/dba-evidence.md`). |
| **Verification evidence** | Hosted `schema_migrations` contains `20261214120000`; RPC `service_booking_transition_for_actor` exists with documented grants/`search_path`; disposable + hosted smoke of authorized transition and denied forged actor; checksum of applied file equals pin. |
| **Rollback requirements** | Reverse SQL for this file only (or provider physical restore of the **pre-apply** WAL-G point). Do not combine reverse SQL with a full restore. Named rollback owner on the change ticket (A28). |
| **Current status** | **PREPARED / BLOCKED** — local/disposable only. No owner signature. `--apply` last ran exit 2 without project id. |

#### P5-DBA-A31 — apply legacy payment ledger RPC

| Field | Record |
|---|---|
| **Owner** | Supabase owner + DBA (A31 / EXT-DB-31) |
| **Exact approval required** | Checksum-tied **APPROVED** register line for `20261214130000_legacy_payment_ledger_rpc.sql` SHA-256 `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb`. Depends on an **executed** A30 decision for the same window. |
| **Technical prerequisites** | A30 applied and verified. Same backup/GPG/WAL-G window as A30. Additive tables/RPCs only; service-role-only ledger RPCs; no JSON backfill in this file. |
| **Verification evidence** | Ledger tables + append-only rules present; grants match migration; RLS/definer checks; local disposable rehearsal already recorded (P0.17 / Phase 4) is **not** hosted evidence. |
| **Rollback requirements** | Reverse SQL for `20261214130000` only, after confirming no production writes landed in the new ledger. Else restore the pre-A31 WAL-G point. |
| **Current status** | **PREPARED / BLOCKED** — depends on A30. Do not infer from A30 hash match. |

#### P5-DBA-A32 — legacy JSON payment-record backfill decision

| Field | Record |
|---|---|
| **Owner** | Owner + Finance (A32 / EXT-FIN-32) |
| **Exact approval required** | Written scope: **backfill** or **do not backfill**. If backfill: mapping, reconciliation owner, abort criteria, row counts, and a separate SQL/change id. A31 decision is a dependency; A30/A31 hashes **do not** authorize backfill. |
| **Technical prerequisites** | A31 schema present if backfill is chosen. Inventory of legacy JSON payment records on the target. No automatic migration exists in `20261214130000`. |
| **Verification evidence** | Signed decision on the register. If executed: before/after counts, unmatched-record list, abort log. If declined: explicit “no backfill” line. |
| **Rollback requirements** | If backfill runs: restore pre-backfill WAL-G point or documented compensating deletes that preserve append-only ledger invariants. If declined: no data change. |
| **Current status** | **PREPARED / BLOCKED** — no Finance signature. |

#### P5-DBA-A33 — payment endpoint cutover to reviewed ledger RPCs

| Field | Record |
|---|---|
| **Owner** | Backend owner + Finance (A33 / EXT-FIN-33) |
| **Exact approval required** | Separate cutover approval (not implied by A30/A31). Names exact routes: `/api/payments/razorpay/webhook`, `/api/payments/webhook*`, `/api/payments/verify-upi`. If live Razorpay is in launch scope, **P5-PAY-A5** must already be VERIFIED. |
| **Technical prerequisites** | A31 applied. A32 decision recorded. Replay/idempotency on `payment_provider_events`. Unsupported live paths stay fail-closed until this cutover. |
| **Verification evidence** | Cutover diff, duplicate-callback replay, bounded refund, browser-role denial, signed webhook 2xx. Hosted smoke against the **deployed** origin. |
| **Rollback requirements** | Revert traffic to the pre-cutover handler revision; keep ledger append-only. Named rollback owner. |
| **Current status** | **PREPARED / BLOCKED**. |

#### P5-DBA-APPLY — installer / window consistency

| Field | Record |
|---|---|
| **Owner** | Production owner (A28) + DBA |
| **Exact approval required** | A28 change ticket: window, smoke list, rollback authority, target `obkfgxjzlscungkhbyvq`. Packet `BOS_MUMBAI_APPLY_APPROVED=1` is invalid. |
| **Technical prerequisites** | P5-REC-GPG + P5-REC-WALG VERIFIED. Profile backfill skip only if missing profiles still 0 (`BOS_MUMBAI_SKIP_PROFILE_BACKFILL_APPROVED`). R-6 six-file AI/login/push package remains a **proposal** under `docs/release/approvals/r6-promotion/`; it is **not** in this A30–A33 window. |
| **Verification evidence** | Ticket id; installer log without secrets; hosted ledger head after apply; `recovery_verification.status=VERIFIED` in owner `R-6-migration-approvals.json`. |
| **Rollback requirements** | Reverse SQL for applied versions **or** provider physical restore of the window’s pre-change point — never both. |
| **Current status** | **PREPARED / BLOCKED** — A28 unsigned; `R-6-migration-approvals.json` absent. |

---

### 2. Recovery — GPG, WAL-G, PITR, restore

#### P5-REC-GPG — pre-change encrypted dump

| Field | Record |
|---|---|
| **Owner** | Supabase owner + DBA (EXT-DR-01); GPG pinentry is owner-only |
| **Exact approval required** | `BOS_BACKUP_AUTHORIZED=backup-only` (or apply-window backup as part of signed A28) with `BOS_PROD_REF_CONFIRM=obkfgxjzlscungkhbyvq`. **Do not set** `BOS_MUMBAI_SKIP_BACKUP_APPROVED`. |
| **Technical prerequisites** | New absolute `BOS_MUMBAI_BACKUP_PATH` ending `.gpg`, path **must not exist**, checksum sidecar must not exist, outside the repo. GPG recipient already documented historically `E18BA34DE55EEEDA266D35B4B151F3EB267A8E5A` — **reconfirm** for this window. Dump must include Auth users/identities per installer contract. **Do not reuse** 2026-11 archives. Never print DSN/passwords. |
| **Verification evidence** | Ciphertext SHA-256; GPG round-trip on a disposable host; Auth user count recorded without identity dumps in git. |
| **Rollback requirements** | Archive is the rollback artifact. Retain until the window is closed and a later COMPLETED WAL-G point exists. |
| **Current status** | **PREPARED / BLOCKED** — no current-window dump (`docs/release/evidence/phase4-complete/recovery-evidence.md`). |

#### P5-REC-WALG — release-window physical recovery point

| Field | Record |
|---|---|
| **Owner** | Supabase owner + DBA (EXT-DR-01, R-5) |
| **Exact approval required** | Owner records `recovery_verification` for **this** window: `status=COMPLETED`, `is_physical_backup=true`, `inserted_at`, region `ap-south-1`, age ≤ 24 h at first migration. R-5 `ACCEPT_DAILY_RPO` is already **APPROVED** (Thodeti Narendra Babu, 2026-12-06T22:30:00+05:30, review 2027-03-06) and **does not** certify a future window. |
| **Technical prerequisites** | Management API backups inventory after the window is fixed. Last documented point `2026-12-14T02:38:55.021Z` is **stale for a future window**. PITR remains **off** (`pitr_enabled=false`) unless a **separate** PITR change is signed (A9 / R-5 field 6). |
| **Verification evidence** | Redacted backups JSON or inventory file under `docs/release/evidence/` with COMPLETED timestamps only (no credentials). |
| **Rollback requirements** | Provider physical restore of this point into a **disposable non-production** project (R-2 path C). `supabase backups restore` is hosted PITR, not a rehearsal, and is unauthorized here. |
| **Current status** | **PREPARED / BLOCKED** — R-5 decision in force; window point not certified. |

#### P5-REC-R3 — restore rehearsal (path C)

| Field | Record |
|---|---|
| **Owner** | Owner + DBA; verifier named in R-3 field 9 |
| **Exact approval required** | Complete `docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md` fields 1–9 and confirmations 10–14 (`APPROVED`). `BOS_RESTORE_APPROVAL_REF` 6–120 chars. Disposable target **must not** be `obkfgxjzlscungkhbyvq`. |
| **Technical prerequisites** | R-2 path **C** already APPROVED (physical-only; `bos_recovery_readonly` assessment-only). Logical 2026-12-13 addendum (92/92 tables) is **not** path C and owner signature fields are blank. `logical_restore_rehearsal.sh` requires `BOS_RESTORE_DISPOSABLE=1` and a filesystem dump, not a DSN. |
| **Verification evidence** | PostgreSQL 17.11, schema/RLS, ledger, row-count spots, storage metadata; cleanup of the disposable target. Timed RTO if recovery is to be *claimed*. |
| **Rollback requirements** | Delete the disposable project/cluster. Production is untouched. |
| **Current status** | **PREPARED — AWAITING OWNER APPROVAL. NOT EXECUTED.** |

#### P5-REC-ROLE — `bos_recovery_readonly`

| Field | Record |
|---|---|
| **Owner** | Supabase owner (Dashboard password only) |
| **Exact approval required** | Separate CREATE ROLE / confirm-live-role approval. SQL `supabase/recovery/production_readonly_role_provisioning.sql` is **PREPARED, NOT EXECUTED**. |
| **Technical prerequisites** | Role: login, nosuperuser, nocreatedb, nocreaterole, noinherit, noreplication, nobypassrls. SELECT on `public` + `storage.buckets/objects` + `supabase_migrations.schema_migrations`; no `auth`. Session pooler user `bos_recovery_readonly.obkfgxjzlscungkhbyvq`. Passfile mode 600/400/200, owner-only. Preflight fails closed if user is `postgres` or `cli_login_postgres`. |
| **Verification evidence** | `logical_recovery_preflight.sh` PASS against the approved ref; catalog proves NOBYPASSRLS and intended grants. 2026-12-05 hosted-readonly capture is **not** current-window certification. |
| **Rollback requirements** | `NOLOGIN` / `CONNECTION LIMIT 0` then DROP only with `supabase_admin` after grant audit. |
| **Current status** | **PREPARED / BLOCKED** — treated as unprovisioned for this window. |

---

### 3. Security — `cli_login_postgres`

#### P5-SEC-A29 — incident containment and approved cleanup

| Field | Record |
|---|---|
| **Owner** | Security owner / Supabase admin (A29 / EXT-SEC-29 / A3). R-4 case filing is owner-only. |
| **Exact approval required** | (1) Fresh **read-only** catalog after MCP/auth works. (2) Provider-supported removal: R-4 fields 1–9 **APPROVED → EXECUTED → VERIFIED**, or a `supabase_admin` change record. Investigation/advisory-only until then. Containment SQL stays inert unless `bos.containment_approved=yes`. |
| **Technical prerequisites** | Last recorded containment (owner instruction 2026-12-13): NOLOGIN, expired, password hash NULL, owns 0 objects, 0 grants; **role row and `postgres` membership remain** (grantor `supabase_admin`, SET=true, ADMIN=false). Available `postgres` session cannot REVOKE (SQLSTATE 42501). Phase 4: **NO_CONNECT** — not re-queried (`docs/release/evidence/phase4-complete/security-evidence.md`). Do not use CLI 2.117.0 `db dump --dry-run`. Prefer `ALTER ROLE NOLOGIN` / `CONNECTION LIMIT 0` before DROP. |
| **Verification evidence** | Live catalog: `NOLOGIN` or role absent; **zero** `postgres` memberships; zero sessions; no owned relations/policies. Record in R-4 field 8. Incident stays **OPEN** until that line exists. |
| **Rollback requirements** | If DROP proceeds: documented recreate is **not** desired; rollback is “leave NOLOGIN”. If a mistaken grant occurs: REVOKE with `supabase_admin` only after listing dependent objects. |
| **Current status** | **PREPARED / BLOCKED_EXTERNAL** — R-4 PREPARED, no case id. No role removal this phase. |

---

### 4. DevOps — Edge and Cloudflare Pages (no GCP)

#### P5-DEV-EDGE — Supabase Edge Function `api-gateway`

| Field | Record |
|---|---|
| **Owner** | Supabase owner / release operator (EXT-EDGE-01) |
| **Exact approval required** | Written deploy approval for function `api-gateway` on `obkfgxjzlscungkhbyvq` only. Example operator command after approval: `supabase functions deploy api-gateway --no-verify-jwt` **plus** Function secrets by **name**. JWT verify policy must match the reviewed gateway (proxy secret / health allowlist). **No GCP / Cloud Run.** |
| **Technical prerequisites** | P5-REC-GPG/WALG if deploy is in the same change ticket as migrations. Secrets (names only): `BOS_EDGE_DATABASE_URL` (transaction pooler 6543, Supabase host), `BOS_SERVER_HMAC_SECRET` (≥32), `BOS_EDGE_PROXY_SECRET` (≥16, shared with Pages), `BOS_EDGE_RUNTIME_ENV=production`, exact `BOS_EDGE_ALLOWED_ORIGINS`. Payment secrets only after P5-PAY-A5. CLI guard currently **forbids** `functions deploy` until that guard is owner-waived for this ticket. Hosted inventory historically **0** functions. |
| **Verification evidence** | Deployment id; `functions list` shows `api-gateway`; health without proxy secret; non-health **403 `DIRECT_INVOCATION_FORBIDDEN`**; CORS allowlist; hosted route smoke for the 137 locally implemented paths (start with `/api/health`, `/api/auth/me`, stay quote). Hosted-verified count remains 0 until this exists. |
| **Rollback requirements** | Redeploy the last known-good function source (no official one-command Edge rollback). Keep the git artifact of the prior handler. |
| **Current status** | **PREPARED / BLOCKED** — 0 deployed; no deploy credentials used. |

#### P5-DEV-PAGES — Cloudflare Pages origin and proxy

| Field | Record |
|---|---|
| **Owner** | Pages owner / release operator (EXT-PAGES-01) |
| **Exact approval required** | Pages project + production environment secrets **after** EXT-EDGE-01. `wrangler pages secret put BOOKOURSPACE_API_ORIGIN` (HTTPS origin only), optional `BOOKOURSPACE_EDGE_FUNCTION_PATH` (`/functions/v1/<name>`, origin `*.supabase.co`), `BOOKOURSPACE_EDGE_PROXY_SECRET` (≥16). Wrangler was **absent** on the Phase 4 workstation. |
| **Technical prerequisites** | Repo files already fail-closed: `wrangler.toml`, `functions/api/[[path]].ts`, `public/_headers`, `public/_redirects`. Unset origin → HTTP 503 `API_ORIGIN_NOT_CONFIGURED`. `set-cookie` stripped. No HMAC/DB/Razorpay secrets in the worker. Canonical HTTPS API URL must exist; do not invent hostnames. |
| **Verification evidence** | Pages deployment id; `/api/health` JSON from the Pages hostname (not static 404); proxy secret required on non-health; SPA `/*` still serves `index.html`. |
| **Rollback requirements** | Unset `BOOKOURSPACE_API_ORIGIN` (returns 503) or redeploy previous Pages deployment. DNS remains on P5-DEV-DNS. |
| **Current status** | **PREPARED / BLOCKED**. |

#### P5-DEV-DNS — DNS / TLS cutover

| Field | Record |
|---|---|
| **Owner** | Domain owner / release manager (EXT-DNS-01) |
| **Exact approval required** | Explicit DNS/SSL cutover approval naming the production hostname, TTL, and rollback nameservers/records. **Separate from Pages secret put.** |
| **Technical prerequisites** | P5-DEV-PAGES verified. Certificate check. Cache policy. A28 window. |
| **Verification evidence** | DNS records, certificate SAN, `/api/health` on the canonical host, rollback drill note. |
| **Rollback requirements** | Revert DNS to the pre-cutover records within the ticket window. |
| **Current status** | **PREPARED / BLOCKED** — no DNS change authorized. |

---

### 5. Payments — Razorpay live

#### P5-PAY-A5 — keys, webhook, dashboard

| Field | Record |
|---|---|
| **Owner** | Payment owner (A5 / EXT-PAY-01) |
| **Exact approval required** | Explicit **live payment** approval: live key id (`rzp_live_…`), secret, webhook secret stored in the **server secret manager / Edge Function secrets** (never `VITE_*` except public key id). Dashboard webhook registration to the **canonical HTTPS** paths: `/api/stays/payments/razorpay/webhook`, `/api/pg/payments/razorpay/webhook`, `/api/payments/razorpay/webhook`. Finance test accounts named. |
| **Technical prerequisites** | Canonical API origin (P5-DEV-PAGES or equivalent). HMAC over **raw body**, constant-time compare (local tests PASS — Phase 4). Production Stays Razorpay offered only with keys **plus** webhook secret; test keys refused in production. Direct UPI, Pay After Service, and Razorpay types remain in the product. Screenshot/UTR **never** paid (`stayPaymentStatus`). A33 if ledger cutover is enabled. |
| **Verification evidence** | Secret-manager **names** only; dashboard webhook id; signed sandbox-or-live test with `verified` only after provider settlement; duplicate event replay; 2xx within 5 s. Preflight today: razorpay **NOT_CONFIGURED** (`docs/release/evidence/phase4-complete/payments-evidence.md`). |
| **Rollback requirements** | Disable live keys / webhook in dashboard; process fail-closes with `RAZORPAY_NOT_CONFIGURED` / 503. No captured live charge may be assumed reversed without a Finance refund ticket. |
| **Current status** | **PREPARED / BLOCKED_EXTERNAL** — no live call made. |

---

### 6. QA — Edge gaps, native, hosted acceptance

#### P5-QA-EDGE-GAPS — remaining frontend/Edge contracts

| Field | Record |
|---|---|
| **Owner** | Backend owner + frontend owner; product owner for EXT-SCOPE-01 |
| **Exact approval required** | EXT-SCOPE-01: which of the pending 144 routes are **in launch scope**. Do not invent RPCs for ads (`bookourspace_ads_server` only) or `login_branding_config` (not in canonical migrations). Stay-host mutations and `POST /api/services/bookings` need reviewed RPCs before Edge promotion. |
| **Technical prerequisites** | Handoff: `src/lib/edgeFrontendContracts.ts`. Highest impact: stay-host writes; stay requests/self-check/QR/receipt; atomic service booking create; owner-auth PG bed ids; `GET /api/provider/listings`. Movies V1 six routes stay **intentionally disabled**. Coverage **137 / 144 pending / 6 disabled / 0 hosted**. |
| **Verification evidence** | Per-route Deno + disposable PG + hosted smoke. Coverage JSON `hostedVerifiedCount` increments only after hosted proof. |
| **Rollback requirements** | Leave route pending (404 mapped in UI) rather than a direct-query Edge insert. |
| **Current status** | **PREPARED** — local mapping exists; hosted unverified. Out of launch scope until EXT-SCOPE-01. |

#### P5-QA-NATIVE — Android / iOS store bake

| Field | Record |
|---|---|
| **Owner** | Mobile/release owner (EXT-NATIVE-01, A10/A11, A25/A26) |
| **Exact approval required** | Production `VITE_NATIVE_API_ORIGIN` = canonical HTTPS API. Play internal testing (A26) and iOS signing (A11) remain separate. A25: required GitHub reviewers still open. |
| **Technical prerequisites** | P5-DEV-DNS or at least a verified HTTPS API. Phase 4: Android static tests PASS; iOS shared scheme **App** exists; no archive/sign this phase. Firefox/WebKit Playwright binaries missing (BLOCKED, not passed). |
| **Verification evidence** | Signed AAB/IPA against the baked origin; device smoke of login + one paid-path fail-closed or live (only if P5-PAY-A5). |
| **Rollback requirements** | Do not promote the store track; keep previous internal artifact. |
| **Current status** | **PREPARED / BLOCKED** — origin unset; Play Console access historically absent. |

#### P5-QA-HOSTED — hosted acceptance

| Field | Record |
|---|---|
| **Owner** | QA + production owner (A28 smoke list) |
| **Exact approval required** | A28 smoke tests against the **deployed** commit. EXT-AUTH-01 for Google OAuth production redirect/origins (canonical HTTPS). MCP read-only re-query of Mumbai. |
| **Technical prerequisites** | P5-DEV-EDGE + P5-DEV-PAGES. Auth callback `https://obkfgxjzlscungkhbyvq.supabase.co/auth/v1/callback` plus production app origin. Hosted MCP currently `auth_required`. |
| **Verification evidence** | Independent hosted: Auth login, RLS read of empty/active inventory, Storage signed URL, `/api/health`, one customer booking quote, one provider 401/403, no client-trusted prices. Chromium against production origin. Firefox/WebKit remain BLOCKED until binaries exist. |
| **Rollback requirements** | Pages 503 / previous Edge revision; do not apply further SQL during rollback. |
| **Current status** | **PREPARED / BLOCKED** — hosted verified **0**. |

---

### Phase 5 execution log

| Action | Result |
|---|---|
| Hosted writes, migrations, role DROP, DNS, live payments | **Not performed** |
| Approvals invented or rows marked complete | **None** |
| Local audits/tests re-run | **None** (Phase 4 evidence reused) |
| Tracker | This section only |
| Release decision | **NO-GO** |

**Mandatory gates still without independently verified hosted evidence:** P5-REC-GPG, P5-REC-WALG, P5-REC-R3, P5-DBA-A30–A33, P5-SEC-A29, P5-DEV-EDGE, P5-DEV-PAGES, P5-PAY-A5, P5-QA-HOSTED. Production remains **NO-GO**.

---

## Phase 4 complete — parallel specialists (2026-12-15)

Six workstreams plus parent frontend/iOS deployability. No hosted writes, no commit/push, no route-count inflation (`handler.ts` and migrations untouched this pass).

| Workstream | Evidence | Local result | Hosted / owner gap |
|---|---|---|---|
| DBA | `docs/release/evidence/phase4-complete/dba-evidence.md` | Manifest PASS (baseline + 99); pending validator 15/15; A30 `be0f4094…59b1`; A31 `029eb083…7bbb`; `--apply` exit 2 without project id | A30–A33 BLOCKED; skip-backup forbidden |
| Security | `docs/release/evidence/phase4-complete/security-evidence.md` | Credential guard PASS; bundle 228 artifacts PASS; 30 security tests PASS; Pages fail-closed | `cli_login_postgres` NO_CONNECT / not closed |
| DevOps | `docs/release/evidence/phase4-complete/devops-evidence.md` | Pages files PASS; Android tests 15+7 PASS; Cloud Run static audit PASS; env comments for `VITE_NATIVE_API_ORIGIN` / `BOOKOURSPACE_API_ORIGIN` | `wrangler` missing; live API origin unset |
| Payments | `docs/release/evidence/phase4-complete/payments-evidence.md` | Preflight razorpay/oauth/maps NOT_CONFIGURED; signature/status/ledger PASS; screenshot never paid; stay intent GET confirmed | Live Razorpay BLOCKED; settlement HTTP tests need disposable PG (fail-closed without DB) |
| QA | `docs/release/evidence/phase4-complete/qa-evidence.md` | tsc 0 errors; Vite build 3.70s; targeted 29/29; full suite **1122 pass / 0 fail / 1 skip**; Chromium 3/3; Deno 52/52 | Firefox/WebKit binaries BLOCKED |
| Recovery | `docs/release/evidence/phase4-complete/recovery-evidence.md` | Scripts fail-closed locally; R-5 daily RPO in force | PITR off; `bos_recovery_readonly` unprovisioned; R-3 signatures blank; no current-window GPG dump |

### Parent local deployability (this pass)

- Venue/PG/business clients now map Edge 401/403/404 via `edgeApiErrorMessage` (`VenueOwnerWorkspace`, `VenueBookingModal`, `VenueAvailabilityCalendar`, `VenueAdminWorkspace`, `PgProviderWorkspace`, `businessClient`).
- `GET /api/payments/intents/:intentId` removed from frontend backend-handoff (P0.17 implemented). `GET /api/provider/listings` added as remaining Edge dependency (not implemented; no route invented).
- Shared iOS `App.xcscheme` added. `xcodebuild -list` now shows scheme **App** (plus AppUITests).
- Post-QA re-check: `npx tsc --noEmit` exit 0; `tests/frontend-edge-api-integration.test.mjs` **7 pass**.

Final report: `docs/release/BOOKOURSPACE_COMPLETE_PRODUCTION_READINESS_REPORT.md` (Phase 4 complete section).

### Phase 6 production closure disposition — 2026-12-15

The existing Phase 4 evidence pack and release documents were reconciled. No
new authorized hosted evidence or operation was available, and no additional
local defect was identified. Completed audits and route work were not repeated.
Production operations remain frozen pending owner decisions, recovery evidence,
deployment/origin authorization, payment provider readiness, DNS/SSL approval
and native release gates. Hosted verified remains **0**.

### Phase 7 external blocker resolution — no authorization change

No new owner authorization, approved hosted connection, credentials, recovery
evidence or provider evidence was supplied in this phase. No safe production
operation is available. Existing blocker classifications remain:

| Workstream | Status | Next actionable step |
|---|---|---|
| DBA A30–A33 | **WAITING_FOR_OWNER** | Obtain checksum-tied A30/A31 approvals and separate A32/A33 decisions. |
| Recovery | **WAITING_FOR_OWNER** | Name recovery authority and provide a fresh GPG/WAL-G release-window evidence set. |
| Security `cli_login_postgres` | **BLOCKED_EXTERNAL** | Provide authorized `supabase_admin` access; then verify dependencies before removal. |
| Supabase Edge | **WAITING_FOR_OWNER** | Authorize deployment and provide out-of-band secret provisioning. |
| Cloudflare Pages/DNS | **WAITING_FOR_OWNER** | Approve canonical origin, proxy secret, SSL and cutover window. |
| Razorpay | **BLOCKED_EXTERNAL** | Provide payment-owner approval, live credentials and webhook registration. |
| Mobile | **WAITING_FOR_OWNER** | Provide native API origin and release/store authorization. |
| Product scope/API gaps | **WAITING_FOR_OWNER** | Confirm launch scope; defer unsupported routes rather than inventing behavior. |

No blocker is `APPROVED_NOT_EXECUTED`, `EXECUTED_PENDING_VERIFICATION` or
`VERIFIED_CLOSED`. Production remains **NO-GO**; hosted verified remains **0**.

### Phase 8.2 approval-request preparation — 2026-12-15

Prepared one unsent, secret-free approval package covering DBA A30–A33,
recovery, `cli_login_postgres`, Supabase Edge, Cloudflare Pages/DNS, Razorpay,
Google OAuth, native release and product scope:

`docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REQUESTS.md`

The package contains the responsible approver, requested decision, exact
prerequisites, risks, rollback and closure evidence for each blocker. It grants
no approval and does not change any register status. Production remains
**NO-GO**; hosted verified remains **0**.

### P0.18.1 Builder Edge API disposition — 2026-12-15

The exact Builder batch is 17 routes:

`GET /api/builder/audit`, `POST /api/builder/entities/:key/draft`,
`POST /api/builder/entities/:key/publish`,
`POST /api/builder/entities/:key/records/:id/archive`,
`GET /api/builder/entities/:key/records`,
`POST /api/builder/entities/:key/records`,
`POST /api/builder/entities/:key/rollback`, `GET /api/builder/entities/:key`,
`GET /api/builder/entities`, `POST /api/builder/pages/:key/draft`,
`POST /api/builder/pages/:key/publish`,
`POST /api/builder/pages/:key/rollback`,
`GET /api/builder/pages/:key/versions`, `GET /api/builder/pages/:key`,
`GET /api/builder/pages`, `GET /api/builder/registry`,
`GET /api/builder/reports/:metric`.

No Builder Edge route was promoted. Current source evidence shows:

- `supabase/functions/api-gateway/handler.ts` has no Builder registration or
  dispatch handler.
- `src/server/platformBuilderRepository.ts` is an Express-only implementation
  using TypeScript normalizers and registry definitions that are not shared by
  the Deno gateway.
- Builder SQL RPCs exist and are actor-bound, but the Edge response contract,
  registry projection and normalizer compatibility are not independently proven.

The batch therefore remains **pending**. A safe implementation requires a
reviewed shared Edge-compatible normalizer/registry contract or route-specific
contract fixtures proving the RPC result shapes. Direct JSON passthrough,
client-controlled actor forwarding or duplicated validation was not introduced.
No source, migration, route manifest or hosted state was changed in this batch.

### P0.18.3 Provider registration review route — 2026-12-15

The proven-ready route `PATCH /api/admin/provider-registrations/:id/review`
was verified through the existing bulk Edge route set. The implementation uses
the authenticated Supabase subject as the transaction-local `auth.uid()`,
requires an active administrator profile, validates the UUID path parameter and
decision (`approved` or `rejected`), locks the registration row before the
reviewed `private.review_provider_registration(uuid, text, text)` RPC, and
preserves its idempotent/rejected-state behavior. No direct table update or
service-role path was added.

Response contract: `200 { ok: true, registration, idempotent, source }` for a
successful review or same-decision replay; `400` for invalid UUID/decision;
`401` for no session; `403` for a non-admin or inactive actor; `404` for a
missing registration; `409` for an opposite already-completed decision or RPC
conflict; mapped database failures remain fail-closed.

Focused evidence: the Provider registration Edge test passed (`1 passed, 0
failed`), including Google/anonymous and non-admin denial, invalid decision,
invalid registration ID, reviewed RPC invocation, actor-bound transaction
context and response mapping. `deno check` passed for `handler.ts` and
`providerRoutes.ts`. The route inventory was regenerated only after these
checks; no migration, grant, hosted operation or unrelated route was changed.

### P0.18.4 Provider listing read contract investigation — 2026-12-15

The two requested read routes remain unpromoted because the current Edge bulk
handlers do not yet satisfy the required canonical read contract:

- `GET /api/provider/listings` — **SHARED_CONTRACT_REQUIRED**
- `GET /api/admin/provider/listings` — **SHARED_CONTRACT_REQUIRED / SECURITY_BLOCKED**

The existing handler in `supabase/functions/api-gateway/providerRoutes.ts`
selects `l.*`, joins `profiles.phone`, returns the broad TypeScript `toRecord`
projection, has no validated pagination/filter schema, and does not use a
reviewed narrow listing-read RPC. The provider query combines owner access with
admin-assignment access; the admin endpoint currently uses a broader `true`
branch and therefore needs an independently proven assignment/tenant contract.
Although RLS and the existing Express repository provide useful ownership
guards, they do not by themselves establish the Edge response allowlist or
privacy policy for owner contact, payload and financial fields.

No source, migration, grant, RLS policy or route inventory was changed in this
phase. No route counts were promoted. The required next dependency is a reviewed
shared typed projection (or narrowly scoped RPC) defining allowed fields,
provider/business ownership scope, admin assignment scope, and bounded
pagination/filter semantics. Production remains **NO-GO** and hosted verified
remains **0**.

### P0.22 Provider Edge/PostgreSQL fixture implementation — 2026-12-15

No new competing fixture was created. The reusable infrastructure is confirmed:
`tests/lib/disposable-postgres.mjs` provisions the isolated PostgreSQL 17.11
Supabase-compatible cluster, and `createRuntimeDeps` plus `createGateway` can
execute the actual Edge handler with transaction-local JWT claims.

The remaining implementation boundary is a Provider-specific seed/test module
that must create, in the disposable database, deterministic `businesses`,
`business_members`, `business_module_access`,
`live_edit_admin_assignments`, provider/admin profiles, listing ownership and
media rows, then invoke both read routes through the real gateway. Existing
tests do not provide this relationship set; Express tests and mocked Edge SQL
remain insufficient evidence.

No partial harness was added and no route was promoted. Both Provider read
routes remain **implemented-but-unverified**. Hosted systems, production
migrations and the developer database were untouched. Production remains
**NO-GO**; hosted verified remains **0**.

### P0.21 Provider Edge/PostgreSQL integration harness — 2026-12-15

The existing disposable utility `tests/lib/disposable-postgres.mjs` can create
the required isolated PostgreSQL 17.11 Supabase-compatible fixture, and the
existing P0 route harness can invoke `createGateway` with a real `Pool`.
However, neither harness currently contains a Provider-read fixture that seeds
two provider tenants, business membership, admin assignment rows, active and
inactive administrators, and listing/media rows for these exact routes.

The available Provider PostgreSQL suite remains Express-repository evidence;
the bulk Edge test remains mocked SQL evidence. Neither is sufficient for
P0.21 acceptance. No new route-specific Edge/PostgreSQL test was added in this
pass because a partial seed would not prove business membership, assignment
scope or RLS isolation. Both routes remain **implemented-but-unverified**.

Current evidence remains: privacy **6/6**, focused Edge handler **1/1**, Deno
type check passed, disposable Provider repository **14/14**, and P0.19 full
fixture validation passed. The precise next implementation boundary is a new
route-specific Deno test using `startDisposablePostgres()`, `createRuntimeDeps`,
real transaction-local claims, and explicit Provider/admin assignment fixtures.
No hosted operation, migration, route promotion or count change occurred.
Production remains **NO-GO**; hosted verified remains **0**.

### P0.20 Provider read-route final verification — 2026-12-15

The two routes remain **implemented-but-unverified** and were not promoted:

- `GET /api/provider/listings`
- `GET /api/admin/provider/listings`

Passing evidence reused:

- Privacy suite: **6 passed, 0 failed, 0 skipped**.
- Focused Edge gateway Provider test: **1 passed, 0 failed**.
- Deno type check for `handler.ts` and `providerRoutes.ts`: **passed**.
- P0.19 disposable full harness: Provider PostgreSQL repository suite
  **14/14 passed** and full local validation passed.

Promotion remains blocked because the available 14-test PostgreSQL suite
exercises the Express Provider repository, not the Edge handlers, and the
direct integration attempt against the existing bare loopback cluster failed
before setup with SQLSTATE **42P01** (`auth.users` does not exist). No route-
specific Edge/PostgreSQL integration harness was available to prove the actual
Edge transaction path for ownership, business membership, assignment scope,
pagination and RLS. Mocked gateway evidence is not being treated as database
verification. No route inventory count changed; hosted verified remains **0**.

### P0.19 SECURITY DEFINER privilege hardening — 2026-12-15

Catalog review found both trigger-only functions from
`20261206140000_bound_refund_and_claim_amounts.sql` were `SECURITY DEFINER`
with `search_path = pg_catalog, public` but inherited PUBLIC EXECUTE because no
ACL correction followed their creation. They have no client/RPC entry point;
they are invoked only by the `pg_booking_disputes` and `pg_payment_claims`
amount-guard triggers. PUBLIC, anon, authenticated and service_role execution
is therefore unnecessary. Trigger execution remains owned by PostgreSQL and
does not require granting client EXECUTE.

Added the local migration
`supabase/migrations/20261215100000_revoke_amount_guard_execute.sql`, which
revokes all EXECUTE privileges from PUBLIC, anon, authenticated and
service_role for both zero-argument trigger functions. No hosted database or
production migration was touched.

Disposable fixture verification:

- PostgreSQL **17.11**, isolated throwaway cluster, canonical chain applied.
- `hosted_security_advisor_test.sql`: **8/8 passed**, including PUBLIC
  non-execution and Super Admin bootstrap protections.
- Public RPC/security assertions: **30/30 passed**.
- Provider PostgreSQL integration: **14/14 passed**.
- Full local validation verdict: **ALL CHECKS PASSED**; functional 64,
  contact 25, app configuration 14, rural 10, profile privacy 10,
  Super Admin 12, bootstrap 6, media 20, concurrency 1/no-double-booking.

The migration remains local-only and requires normal migration manifest/checksum
review before any hosted application. Production remains **NO-GO**; hosted
verified remains **0**.

### P0.18.9 Reproducible Supabase PostgreSQL 17 fixture — 2026-12-15

The existing `supabase/tests/run_local_validation.sh` was reused unchanged. It
creates a uniquely named throwaway cluster in a private temporary directory,
binds only to loopback, verifies PostgreSQL **17.11**, creates a disposable
`bos_dev` database, installs the repository’s Supabase-compatible `auth` and
`storage` stubs, creates `anon`, `authenticated` and `service_role`, applies
the baseline schema and the canonical migration chain, and tears the cluster
down with an ownership marker. The existing bare PostgreSQL cluster was not
modified. No `supabase/config.toml` exists in this checkout; the repository
harness is therefore the authoritative local setup.

Fixture evidence: **99 tables** after migration application; auth schema and
`auth.users`, `auth.uid()`, `auth.role()`, storage stubs, roles, grants and RLS
were created/applied. The Provider PostgreSQL integration suite ran against
the disposable fixture and passed **14/14** tests, including provider
ownership/RLS isolation, registration idempotency, admin review boundaries,
concurrent updates, rollback and deactivation persistence.

The overall harness did not reach a clean terminal result. It stopped at the
existing hosted-security-advisor assertion with:

`PUBLIC still has EXECUTE on SECURITY DEFINER functions: private.guard_dispute_refund_amount, private.guard_payment_claim_amount`

This is an existing migration-chain security assertion unrelated to Provider
listing fixture creation. No revoke, migration, grant or RLS workaround was
added. Provider database evidence is valid for the passing 14-test suite, but
the broader fixture gate remains blocked until that pre-existing security
assertion is resolved in a separately reviewed change. Hosted systems were not
contacted. Production remains **NO-GO**; hosted verified remains **0**.

### P0.18.8 Provider PostgreSQL 17 security verification — 2026-12-15

Environment check found a local loopback PostgreSQL **17.11** server
(`aa@127.0.0.1:5432/postgres`). Docker is unavailable, but Docker is not
required by the repository’s Provider listing harness. The server is not an
initialized Supabase disposable fixture: the established integration command

`BOS_LISTINGS_DATABASE_URL=postgresql://aa@127.0.0.1:5432/postgres?sslmode=disable npx tsx --test --test-concurrency=1 tests/provider-listings-postgres.integration.test.mjs`

failed before fixture setup with SQLSTATE **42P01**, `relation "auth.users"
does not exist`, at `seedProfiles`. No migration was applied and no hosted
connection was attempted.

Therefore the required Provider A/B tenant isolation, business membership,
admin assignment, RLS, permission-revocation, pagination consistency and
cross-tenant database evidence remain **unverified**. The two read routes stay
implemented-but-unverified and are not promoted. The exact infrastructure
prerequisite is an approved disposable Supabase/PostgreSQL 17 fixture with the
`auth` schema, canonical migrations, roles, grants and RLS policies loaded.
Production remains **NO-GO**; hosted verified remains **0**.

### P0.18.7 Provider listing read implementation — 2026-12-15

Implemented the two Edge read handlers in the existing Provider route module:

- `GET /api/provider/listings`
- `GET /api/admin/provider/listings`

The handlers now use explicit listing columns, omit profile phone joins, apply
the approved provider/business or per-listing admin-assignment scope, sanitize
the response DTO, enforce `limit` 1–100, validate category/subcategory/text
filters and opaque cursors, and use stable `(updated_at desc, id)` keyset
ordering. Admin responses may include only the approved `ownerUserId`; provider
responses omit owner/provider identity fields. No service-role path, migration,
RPC or RLS change was introduced.

Verification:

- `npx tsx --test --test-concurrency=1 tests/listing-public-surface.test.mjs` —
  **6 passed, 0 failed, 0 skipped**.
- Focused Deno Provider listing test — **1 passed, 0 failed**; covers provider
  role denial, admin denial, ownership/assignment behavior, private phone and
  provider identity exclusion, invalid limit/cursor/filter handling and
  existing state protections.
- `deno check supabase/functions/api-gateway/handler.ts
  supabase/functions/api-gateway/providerRoutes.ts` — **passed**.
- `npx tsx --test --test-concurrency=1
  tests/provider-listings-postgres.integration.test.mjs` — **0 passed, 0
  failed, 1 skipped** because no disposable PostgreSQL connection is
  configured.

The handlers are implemented but neither route is promoted to independently
verified: tenant isolation, RLS behavior and admin assignment enforcement still
require disposable PostgreSQL 17 evidence. Route inventory and verified counts
remain unchanged. Production remains **NO-GO**; hosted verified remains **0**.

### P0.18.6 Privacy test harness repair and adversarial verification — 2026-12-15

The two P0.18.5 failures were harness invocation issues, not product
behavior:

- Plain `node --test` does not support the repository’s TypeScript parameter
  properties and cannot resolve extensionless TypeScript imports such as
  `src/server/persistencePolicy`.
- The canonical repository runner is `tsx --test`, already used by
  `npm run test:unit`; no production import or compiler configuration was
  changed.

Evidence:

- `npx tsx --test --test-concurrency=1 tests/listing-public-surface.test.mjs` —
  **6 passed, 0 failed, 0 skipped**. This proves the existing active-only,
  contact-free projection and private Storage sanitization checks.
- `npx tsx --test --test-concurrency=1 tests/provider-listings-postgres.integration.test.mjs` —
  **0 passed, 0 failed, 1 skipped** because no disposable PostgreSQL
  connection string is configured. SQL/RLS tenant isolation is therefore not
  claimed as verified.

No Edge handler, migration, grant or RLS policy was changed. No route was
promoted. Provider A/B isolation, admin assignment isolation, pagination
limits/cursors and invalid-filter behavior still require disposable PostgreSQL
and route-specific Edge contract evidence before P0.18.7 implementation.
Production remains **NO-GO**; hosted verified remains **0**.

### P0.18.5 Provider listing data-security contract — 2026-12-15

The reviewed read boundary is defined below, but the two Edge routes remain
pending until it is implemented and proven with adversarial database tests.

#### Canonical field contract

| Class | Fields |
|---|---|
| Provider-owned listing projection | `id`, `title`, `categoryId`, `subcategory`, `entityType`, `price`, `priceUnit`, `status`, `isFeatured`, `isVerified`, `providerAvailabilityStatus`, `createdAt`, `updatedAt`, sanitized `payload` and ready public media references |
| Admin-authorized additions | `ownerUserId` and `providerId` only when required by the admin management UI and only for rows within the administrator’s approved assignment/business scope |
| Never returned by these read routes | `providerPhone`, provider email, credentials, payment/financial fields, booking/tenant data, raw `profiles.*`, raw `listings.*`, media owner/checksum/private metadata, internal audit/security columns |
| Public-only fields | None: these are authenticated management routes, not anonymous discovery endpoints |

`payload` is not a passthrough: reserved identity, contact, moderation,
financial, booking and credential keys must be recursively removed, and only
`storage://bos-public-media/...` references whose media is ready/public may be
retained.

#### Tenant and query contract

- The actor is the verified Supabase session subject; SQL uses `auth.uid()`.
- Provider reads require an active provider/admin profile. Provider rows are
  limited to `owner_id = auth.uid()` or an explicitly approved business/module
  membership; no client owner/provider ID is authoritative.
- Admin reads require an active admin profile and the existing
  `live_edit_admin_can_edit(module, category, listing)` assignment check for
  every row. A broad admin `true` branch is not acceptable.
- The query must select explicit columns, use stable `(updated_at desc, id)`
  ordering, cap `limit` at 100, and use a validated opaque cursor. Supported
  filters are exact `categoryId`, exact `subcategory`, and bounded text search;
  unknown filters are rejected.
- RLS grants (`SELECT` to `anon, authenticated`, mutation grants only to
  `authenticated`) remain subordinate to these Edge checks; no service-role
  shortcut is permitted.

#### Evidence and blocker

Existing migration evidence confirms listing RLS for owner/business/admin
access and public-media policies restrict anonymous metadata. Existing server
projection tests confirm contact-free public projection behavior, but the
current Edge handler still uses `l.*`, joins `profiles.phone`, lacks the
pagination/filter contract, and lacks adversarial cross-tenant tests.

The focused `tests/listing-public-surface.test.mjs` run was **4 passed, 2
failed**: one failure is Node’s unsupported TypeScript parameter-property
syntax and one is the unresolved `src/server/persistencePolicy` import. These
are harness blockers, not proof of the Provider Edge contract. No source,
migration, grant, RLS policy or route inventory was changed. Both Provider read
routes remain pending. Production remains **NO-GO**; hosted verified remains
**0**.

### P0.18.2 Provider API contract investigation — 2026-12-15

The pending Provider batch was reconciled from `src/server/providerListingsApi.ts`,
`src/server/providerListingRepository.ts`, the Edge route inventory and the
current gateway source. `GET /api/provider/registrations/me` is excluded from
this batch because it is already locally implemented and verified. The ten
remaining routes are classified below; none is promoted.

| Route | Classification | Evidence / blocker |
|---|---|---|
| `POST /api/provider/registrations` | `RPC_REQUIRED` | Express performs Google-identity checks, `private.provision_google_profile`, active-profile/customer checks, bounded normalization and idempotent insert into `provider_registration_requests`. No reviewed Edge-callable submission RPC or Deno-compatible shared validator exists. |
| `GET /api/admin/provider-registrations` | `RPC_REQUIRED` | Express requires active admin identity and reads the full registration projection. RLS permits admin reads, but the Edge gateway has no handler or response allowlist for this private projection. |
| `PATCH /api/admin/provider-registrations/:id/review` | `READY_FOR_IMPLEMENTATION`* | Existing `private.review_provider_registration(uuid,text,text)` is actor-bound, `SECURITY DEFINER`, fixed `search_path`, row-locking and explicitly granted to `authenticated`; the Edge response/error contract is still unimplemented and requires route-specific tests before promotion. |
| `GET /api/provider/listings` | `SHARED_CONTRACT_REQUIRED` | The repository joins profiles and ready public media and applies owner/business/admin assignment rules. Its TypeScript projection and business-context injection are not shared with Deno; direct table JSON would expose an unsafe/private shape. |
| `GET /api/admin/provider/listings` | `SHARED_CONTRACT_REQUIRED` | Same projection plus admin assignment scope. No Edge projection/allowlist or route handler exists; admin assignment behavior must be shared or independently re-proven. |
| `GET /api/admin/provider-listing-owners` | `SECURITY_BLOCKED` | Express returns active provider `id`, name and email. A safe Edge admin projection and privacy contract for provider contact data are not established; no handler or reviewed narrow RPC exists. |
| `POST /api/provider/listings` | `RPC_REQUIRED` | Express performs extensive listing validation, media-reference checks, active-profile/provider checks, business ownership, movie display-only enforcement, idempotency and audit-triggered transactional creation. No equivalent reviewed Edge RPC exists. |
| `PATCH /api/provider/listings/:id` | `RPC_REQUIRED` | Express uses validated patch semantics, owner/business/admin assignment checks, lifecycle restrictions, media validation, row locking and audit rollback. No equivalent Edge-callable atomic operation exists. |
| `PATCH /api/admin/provider/listings/:id/review` | `RPC_REQUIRED` | Publication/rejection is guarded by listing triggers, assignment checks and admin/super-admin policy. No reviewed narrow Edge review RPC or response contract exists. |
| `DELETE /api/provider/listings/:id` | `RPC_REQUIRED` | Express deactivation is transactional and owner/business/admin scoped, with lifecycle/audit behavior. No reviewed Edge mutation boundary exists. |

\* The registration-review RPC is database-ready, but the route is not promoted:
the gateway dispatch, input/error mapping, response allowlist and route-specific
Edge plus disposable-PostgreSQL evidence are still absent. The other nine remain
pending under their stated dependency. Existing Edge route inventory entries are
not treated as implementation evidence when executable dispatch is absent.

Verification performed: source-level route reconciliation, Express contract
inspection, Edge registration/dispatch inspection, migration/RLS/grant review
for provider registration and listing ownership, and existing route-test
inventory review. No source, migration, grant, route-count or hosted state was
changed. Production remains **NO-GO** and hosted verified remains **0**.
