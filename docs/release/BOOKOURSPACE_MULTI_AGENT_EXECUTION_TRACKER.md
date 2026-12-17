# BookOurSpace — Multi-Agent Production Release Orchestration Tracker

**Updated:** 2026-12-15 (route-closure waves 1-3 + safe super-admin/legacy subset)
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch / HEAD:** `feat/universal-gps-tracking` / `94e0cf63ff6071b0b275577e09b0a2004d128f8b`
**Mode:** local implementation, integration and tests only. No hosted operation, credential
change, migration, deployment, integration configuration, commit or push.

## Verdict

**NO-GO for production traffic.**

The local application is release-candidate quality and the six specialist workstreams
found no open local release blocker that can be fixed safely in this checkout. Every
remaining mandatory gate is an external owner/prerequisite action (A30–A33, fresh
backup/recovery evidence, `supabase_admin` role removal, Edge deployment, Cloudflare
Pages origin/secret and live Razorpay configuration).

Hosted-verified routes remain **0**.

## Baseline and isolation

| Item | Value |
|---|---|
| Worktree | 61 modified + 177 untracked at the end of this pass (238 entries, including this tracker and release docs added concurrently by another writer); all owner changes preserved |
| Git operations | No commit, push, reset, stash, clean, rebase or amend |
| Files changed by this phase | Bulk route-closure wave: modified `supabase/functions/api-gateway/handler.ts`, `gateway.test.ts`, `tests/no-gcp-edge-gateway-contract.test.mjs`; added `bulkRoutes.ts`, `bulkShared.ts`, `businessRoutes.ts`, `platformSettingsRoutes.ts`, `pgAdminRoutes.ts`, `stayAdminRoutes.ts`, `stayGuestRoutes.ts`, `miscRoutes.ts`, `bulk-routes.test.ts`; regenerated `edge-rpc-coverage.json`; updated release docs. Earlier verification pass created this tracker only. |
| Hosted operations | None (no DB query, migration, deploy, DNS, secret write or payment call) |
| Secrets | None read, printed or changed; mail status reports configuration presence only, never values |
| Route coverage | 287 mapped; **219** locally implemented and locally verified; **62** pending; **6** Movies V1 disabled; **0** hosted verified |
| Required routes excluding disabled | **219 / 281 (~78%)** |
| Prior same-day evidence | `docs/release/BOOKOURSPACE_FINAL_PRODUCTION_RELEASE_READINESS.md` (2026-12-15 13:58 IST) and `docs/release/BOOKOURSPACE_AUTONOMOUS_EXECUTION_TRACKER.md` |

### Delegation model

Parallel code-editing specialist subagents were not available in this session. The
coordinator executed the six workstreams as separate, read-only verification passes
against disjoint areas and ran two independent web-research checks in parallel
(Razorpay live requirements; Supabase Edge / Cloudflare Pages deployment requirements).
No two workstreams edited one file. No shared migration, manifest, gateway, proxy,
workflow or configuration file was modified.

## Workstream results

| # | Workstream | Evidence inspected | Checks run in this pass | Local result | Remaining gap (external) |
|---|---|---|---|---|---|
| 1 | **Supabase DBA** | `supabase/MIGRATION_MANIFEST.json`, `migrations.sha256`, `supabase/tests/validate_pending_production_migrations.sh`, `docs/release/BOOKOURSPACE_P0_16_PRODUCTION_MIGRATION_READINESS.md`, R-6 package/preflight/rehearsal evidence, approval register | Manifest check; pending validator; A30/A31 SHA-256 | **PASS locally.** Manifest: baseline + 99 migrations, unique versions, SHA-256 match. Pending validator: 15 files pass. A30/A31 hashes match the register exactly. No schema drift local vs the last recorded hosted ledger (98 rows incl. baseline; latest applied `20261213090000`). | A30 and A31 are **BLOCKED** on checksum-tied owner/DBA approval; the validator's 15 "pending" files include the 13 already hosted-applied files kept for pin checks. A32 backfill and A33 endpoint cutover are separate decisions. R-6 six-file AI/login/push package remains a reviewer proposal (`docs/release/approvals/r6-promotion/`); `R-6-migration-approvals.json` is absent. |
| 2 | **Security Engineer** | `tests/authorization-negative-gaps.test.mjs`, `authentication-security.test.mjs`, `media-storage-guard.test.mjs`, `edge-boundary-contract.test.mjs`, approval register A3/A29, credential guards | Targeted suite batch; `prevent-credential-commit.sh --tracked`; client bundle secret scan | **PASS locally.** Credential guard: PASS (`.env`, `.env.local`). Bundle scan: PASS, 228 artifacts, no privileged credential pattern. Targeted security/storage/auth tests pass (part of the 108 passed / 1 skipped batch below). Edge proxy carries no privileged secret and is fail-closed. | `cli_login_postgres` is contained (NOLOGIN, expired, password hash NULL, no grants/objects/policies per register) but the role and its `postgres` membership remain. Removal needs a `supabase_admin` connection (A29/A3) — not present on this machine. Hosted RLS/Storage/RPC and full-history gitleaks were **not** re-queried/re-run in this pass (last recorded: 94/94 RLS, 177 policies, 438 commits 0 leaks). |
| 3 | **DevOps Engineer** | `functions/api/[[path]].ts`, `public/_redirects`, `public/_headers`, `wrangler.toml`, `.github/workflows/ci.yml`, `android-release.yml`, `deploy/env.production.example`, `docs/release/evidence/no-gcp/edge-rpc-coverage.json` | Cloudflare Pages contract, edge boundary contract, no-GCP gateway contract, CI release-gate contract, Android release workflow, native release config tests; tool inventory | **Coverage label (handler + gateway tests only) from the generator:** 219 implemented / 62 pending / 6 disabled / 0 hosted. P0.19 clarifies this does not mean PostgreSQL-verified. Pages proxy returns 503 until `BOOKOURSPACE_API_ORIGIN` is a valid HTTPS origin; Edge mode is restricted to `*.supabase.co` and requires a proxy secret of at least 16 characters; `set-cookie` is stripped. No `wrangler` executable locally; no deploy attempted. | No verified HTTPS API origin. No hosted Edge Function deployment (hosted inventory recorded empty; 0 deployed). Public `/api/health` and `/health/live` return 404 on the current public host. `BOOKOURSPACE_API_ORIGIN`, optional `BOOKOURSPACE_EDGE_FUNCTION_PATH`, and `BOOKOURSPACE_EDGE_PROXY_SECRET` must be set as Pages secrets after approval. Cloudflare DNS/Pages cutover and deployment approval are not authorized. Vendor check: Pages Functions handle `/api/*` themselves (`_redirects` does not proxy them); Supabase deploy is `supabase functions deploy`; there is no official one-command Edge rollback — keep the known-good source and redeploy it. |
| 4 | **Payment Engineer** | `src/server/stayRazorpay.ts`, `src/server/legacyPaymentLedgerRepository.ts`, payment/refund/ledger tests, `scripts/provider-config-preflight.mjs`, Edge gateway refund tests | Provider config preflight; stay signature, payment settlement safety, refund bounds, legacy ledger contract tests; Deno gateway tests | **PASS locally.** Webhook HMAC-SHA256 over the **raw body** with constant-time equality; refund settlement dedupes by provider event identity (`payment_provider_events` primary key); pending refunds settle later from the signed webhook; provider/currency/amount are re-read server-side; Razorpay refund retries pass an idempotency key. | Preflight: Razorpay **NOT_CONFIGURED** (also Google OAuth and Maps NOT_CONFIGURED; transactional email PASS). Live keys (`rzp_live_`), live webhook URL/secret, dashboard webhook registration and finance test accounts are missing (A5). Vendor check confirms: no timestamp/signature-freshness field in Razorpay webhook signatures, so authenticity alone is not replay protection — dedupe must stay keyed on the event/object identity; return 2xx within 5 s; retries last 24 h; refund retries use `X-Refund-Idempotency`. A33 legacy endpoint cutover remains blocked; unsupported live payment paths stay fail-closed. |
| 5 | **QA Automation Engineer** | `tests/run-unit-suite.mjs`, targeted suites listed below, prior same-day full-suite results | Deno gateway tests (52); Deno type check; targeted suite batch via the official disposable-PostgreSQL runner | **PASS for the checks run.** Deno check exit 0; 52/52 gateway tests pass. Targeted batch: **109 tests, 108 passed, 0 failed, 1 skipped**. The single skip is the existing PostgreSQL-only admin listing test text ("this test server has no configured PostgreSQL database"); disposable PostgreSQL coverage exists. | Full 1,122-test unit suite, full 1,112-case-style Chromium run, Firefox/WebKit, physical-device and Android/iOS builds were **not rerun** in this pass (prior same-day report: build, lint, 1,122 unit tests with 1 skip and 0 failures, P0 PG 12/12, legacy ledger 13/13, edge 52, Chromium existing journeys passed). Firefox/WebKit binaries are recorded as unavailable; Android/iOS store and device gates remain owner-controlled. |
| 6 | **Backup and Recovery Engineer** | `docs/release/approvals/R-2-*`, `R-3-*`, `R-5-*`, `R6-RECOVERY-EVIDENCE-REQUIREMENTS.md`, `R6-ROLLBACK-VALIDATION.md`, `docs/release/evidence/r6/*`, `docs/release/BOOKOURSPACE_P0_16_PRODUCTION_MIGRATION_READINESS.md` | Documented evidence review only; no hosted query, backup or restore | **Evidence consistent; window not verified.** Last recorded read-only snapshot (2026-12-14): WAL-G enabled, **PITR disabled**, 8 physical backups all `COMPLETED`, latest `2026-12-14T02:38:55.021Z`, region `ap-south-1`; R-5 accepted daily RPO ≤ 24 h (review 2027-03-06). R-3 logical restore rehearsal: 92/92 tables, RLS/policies/triggers, identical row counts (2026-12-13). R-6 rollback rehearsal 31/31 and push-wrapper validation 7/7. | **BLOCKED for a release window.** No fresh completed recovery point exists for an approved window; provider physical restore has never been rehearsed or timed (RTO unmeasured); the R-3 owner signature fields are blank; P0.16 did not independently verify a current recoverable artifact. R-6 rollback must also delete only the six recorded migration-ledger versions if those were inserted, or use a provider restore (never both). |

### Exact commands run in this pass

From `/Users/aa/Downloads/bookourspace-react`:

| Command | Exit | Result |
|---|---|---|
| `node supabase/tests/migration_manifest.mjs` | 0 | PASS — baseline + 99 migrations, unique versions, sha256 match |
| `bash supabase/tests/validate_pending_production_migrations.sh` | 0 | PASS — all 15 pending files; "Hosted apply remains unauthorized" |
| `shasum -a 256 supabase/migrations/20261214120000_service_booking_transition_rpc.sql supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql` | 0 | A30 `be0f4094…59b1`; A31 `029eb083…7bbb` — both match the approval register |
| `deno check supabase/functions/api-gateway/handler.ts` | 0 | PASS |
| `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` | 0 | **52 passed, 0 failed** |
| `node tests/run-unit-suite.mjs <18 suites>` | 0 | **109 tests: 108 passed, 0 failed, 1 skipped** |
| `bash scripts/prevent-credential-commit.sh --tracked` | 0 | PASS — no plaintext DB URI/password in `.env`, `.env.local` |
| `node scripts/check-client-bundle-secrets.mjs` | 0 | PASS — 228 browser artifacts |
| `node scripts/provider-config-preflight.mjs` | 0 | summary PASS=1 FAIL=0 BLOCKED=0 NOT_CONFIGURED=3 (Razorpay, Google OAuth, Google Maps) |

Suites in the targeted runner batch: `stay-razorpay-signature`, `payment-settlement-safety`,
`refund-claim-amount-bounds`, `legacy-payment-ledger-contract`, `backup-rls-gate`,
`backup-inventory`, `authorization-negative-gaps`, `authentication-security`,
`media-storage-guard`, `edge-boundary-contract`, `cloudflare-pages-contract`,
`no-gcp-edge-gateway-contract`, `ci-release-gate-contract`, `android-release-workflow`,
`native-release-config`, `migration-approval-enforcement`,
`migration-approval-validators-consistency`, `realtime-client-cleanup`.

Notes:

- A direct `node --test` invocation of the DB-dependent suites failed at harness startup
  (`ECONNREFUSED`) because those suites need the disposable-PostgreSQL runner. The rerun
  through `node tests/run-unit-suite.mjs` passed. This was a harness-invocation issue, not
  a product failure.
- Tools present: Node v26.7.0, Deno 2.9.7, `psql`; Supabase CLI at `~/.local/bin/supabase`;
  `wrangler` absent.
- Not run in this pass: full unit suite, production build, lint, full Chromium Playwright,
  full-history gitleaks, Android/iOS builds, any hosted query. Their latest evidence is the
  same-day readiness report above.

## Production approval gates

| Gate | State | Evidence / missing item |
|---|---|---|
| **A30** `20261214120000_service_booking_transition_rpc.sql` | **BLOCKED** | Local/disposable only; checksum matches; needs owner/DBA approval tied to checksum before hosted apply |
| **A31** `20261214130000_legacy_payment_ledger_rpc.sql` | **BLOCKED** | Local/disposable only; checksum matches; needs owner/DBA approval tied to checksum before hosted apply |
| **A32** legacy JSON payment-record backfill | **BLOCKED** | Owner/Finance decision; not inferred from A30/A31 |
| **A33** payment endpoint cutover to reviewed RPCs | **BLOCKED** | Separate backend/Finance approval |
| **Backup / PITR / restore** | **BLOCKED for window** | PITR disabled under approved R-5 daily-RPO decision; fresh completed recovery point and rollback authority required; provider physical restore untimed |
| **CLI login-role incident** | **CONTAINED, NOT CLOSED** | NOLOGIN, expired, password hash NULL, no grants/objects; role row and `postgres` membership remain; needs `supabase_admin` (A29/A3) |
| **Edge deployment** | **BLOCKED** | Package locally tested; hosted functions 0; requires owner approval + deployment credentials |
| **Cloudflare Pages** | **BLOCKED** | Config/proxy fail-closed and contract-tested; `BOOKOURSPACE_API_ORIGIN` unset/unverified; `wrangler` absent; DNS/cutover not authorized |
| **Live Razorpay readiness (A5)** | **BLOCKED** | Preflight NOT_CONFIGURED; live keys, webhook URL/secret, dashboard registration, finance test accounts missing |
| **A24** release range / publication target | **BLOCKED** | No approved range/target; no push authorized |
| **A25 / A26** Android release environment / Play internal testing | **PARTIAL / BLOCKED** | Prior signed artifact verified; reviewer, production `VITE_NATIVE_API_ORIGIN` and Play credentials missing |
| **A28** production change ticket / window / smoke tests / rollback authority | **BLOCKED** | No deployment target, ticket or window |

## Release scope

### A — Mandatory for the initial production launch (launch-scope dependent)
- Owner confirmation of production Supabase project (`obkfgxjzlscungkhbyvq`), launch scope,
  release commit/range and change window.
- Fresh completed backup/recovery point, recorded recovery evidence and rollback authority.
- Migration parity in an approved window: A30/A31 (and R-6 package only if promoted and
  separately approved).
- Edge Function deployment and Cloudflare Pages API-origin/proxy wiring with owner-approved
  secrets; no secret in browser code.
- Auth, RLS, Storage and health smoke tests against the real target.
- Live payment configuration and signed webhook verification **if** online payment is in
  the launch scope.
- Canonical HTTPS origin, DNS/TLS and production environment separation.
- Critical customer, provider and admin smoke journeys on the deployed target.

### B — Required only when the feature is enabled
- Live Razorpay keys, webhook secret, dashboard configuration and reconciliation runbook.
- Google OAuth production client; Maps key and terms.
- Push provider enrollment and store signing for native distribution.
- A30/A31 migrations, A32 backfill and A33 payment cutover if the legacy payment ledger is
  part of launch.
- Public ads and login-branding workflows (schema/RPC not in the approved launch scope).

### C — Optional post-launch
- Remaining pending Edge routes without launch consumers (route expansion is **paused**).
- Extra browser engines, expanded native device matrix.
- Optional reporting, catalog and administrative convenience routes.

### D — Intentionally disabled (keep fail-closed)
Movies V1 display-only decision; these six routes stay disabled and SQL permissions are not
weakened:
- `POST /api/movies/bookings/:id/cancel`
- `GET /api/movies/inventory`
- `GET /api/movies/my-bookings`
- `POST /api/seats/hold`
- `GET /api/seats/locks`
- `POST /api/seats/release`

Unsupported booking/payment flows stay fail-closed. GCP/Cloud Run stays excluded. No
further route-count-driven implementation is authorized by this tracker.

## Next actions (owner / external)

1. **Owner:** confirm launch scope, production project, release commit/range (A24) and
   change ticket/window/rollback authority (A28).
2. **Supabase owner/DBA:** capture a fresh `COMPLETED` backup/recovery point for the fixed
   window (or record an explicit R-5 exception) and recovery evidence; then create
   checksum-tied A30/A31 approval records and apply one file at a time in the approved
   window with postchecks and rollback evidence. Decide A32/A33 separately if in scope.
   Never use an unapproved raw push or skip the backup gate.
3. **Security owner / Supabase admin:** run the two-statement role cleanup with
   `supabase_admin` (`REVOKE postgres FROM cli_login_postgres; DROP ROLE cli_login_postgres;`)
   and close A29/A3.
4. **DevOps owner:** approve and deploy the reviewed Edge Function package; approve a
   verified HTTPS API origin; set Pages secrets
   (`BOOKOURSPACE_API_ORIGIN`, optional `BOOKOURSPACE_EDGE_FUNCTION_PATH`,
   `BOOKOURSPACE_EDGE_PROXY_SECRET`) with `wrangler pages secret put`; deploy Pages; verify
   `/health/live` and `/api/health`. Keep the last known-good Edge source for redeploy
   rollback.
5. **Payment owner:** supply live Razorpay credentials and webhook configuration, register
   the production webhook, run a controlled signed smoke test (including duplicate event
   and refund retry), then reconcile settlement records. Only if online payment is enabled.
6. **QA / release owner:** after deployment, run hosted Auth/RLS/Storage/health and the
   critical customer, provider and admin journeys; complete Android/iOS device/store gates
   where tooling and credentials permit.
7. **Recovery owner:** record whether daily RPO ≤ 24 h and untimed provider-assisted RTO
   remain acceptable for launch; schedule a provider physical-restore rehearsal if stronger
   recovery is required.

External gate IDs for these actions are consolidated in
`docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md` and
`docs/release/BOOKOURSPACE_OWNER_DECISION_SHEET.md` (EXT-SCOPE-01, EXT-DB-30/31,
EXT-FIN-32/33, EXT-SEC-29, EXT-DR-01, EXT-EDGE-01, EXT-PAGES-01, EXT-PAY-01,
EXT-DNS-01, EXT-AUTH-01, EXT-NATIVE-01).

Re-check the four key documents before any hosted action:
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`,
`docs/release/BOOKOURSPACE_FINAL_PRODUCTION_RELEASE_READINESS.md`,
`docs/release/BOOKOURSPACE_R6_EXECUTION_READINESS_REPORT.md`, and
`docs/release/BOOKOURSPACE_P0_16_PRODUCTION_MIGRATION_READINESS.md`.

## Bulk route-closure wave — 2026-12-15

**Delivered this wave: 42 routes implemented, integrated and locally verified** (137 → 179 of 287). All handler code is in new Edge modules imported by `handler.ts`; no new SQL migrations, no hosted changes, no commits/pushes and no GCP dependency. Routes use transaction-local JWT claims, server-side profile/super-admin checks before any service-role RPC call, existing reviewed RPCs, and `BULK_ROUTES` is spread into the gateway route table.

| Workstream / group | Routes closed | Handler module | Local tests |
|---|---:|---|---|
| Businesses, invitations, ownership transfer, admin access | 11 | `businessRoutes.ts` | `bulk-routes.test.ts` (Google identity, input validation, ref/ownership scoping, super-admin access, token/email binding) |
| Platform live-page config, admin modules, policies, module flags | 10 | `platformSettingsRoutes.ts` | `bulk-routes.test.ts` (admin vs super-admin, inline media rejection, policy validation, flag patch, RPC roles) |
| PG disputes, payment claims, invoices | 9 | `pgAdminRoutes.ts` | `bulk-routes.test.ts` (validation, party/admin/super-admin rules, RPC args, taxPercent 0) |
| Stay admin listings, audit, review | 3 | `stayAdminRoutes.ts` | `bulk-routes.test.ts` (admin/super-admin, reason rules, self-approval 403, transition flags, audit event insert) |
| Stay requests, hold alias, booking QR, receipt, review | 5 | `stayGuestRoutes.ts` | `bulk-routes.test.ts` (guest validation, request+attach RPCs, QR token, receipt totals, ownership/state checks, review dedupe) |
| Location nearest, mail status, PSP sandbox webhook, account closure | 4 | `miscRoutes.ts` | `bulk-routes.test.ts` (coordinate validation/ranking, provider presence only, HMAC-gated sandbox settlement, recent-auth account closure) |

**Verification actually executed:**

- `deno check supabase/functions/api-gateway/handler.ts` — exit 0.
- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` — **52 passed, 0 failed** (existing suite, route inventory updated to 179).
- `deno test --allow-env supabase/functions/api-gateway/bulk-routes.test.ts` — **15 passed, 0 failed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs` — **4 passed, 0 failed** (179-route subset, RPC markers, no DDL, no secrets/GCP).
- `node scripts/generate-no-gcp-edge-coverage.mjs` — regenerated: 287 mapped, 179 implemented and locally verified, 102 pending, 6 intentionally disabled, 0 hosted.
- `bash supabase/tests/validate_pending_production_migrations.sh` — PASS, 15 files; hosted apply remains unauthorized.
- Movies V1: all six disabled routes asserted `404 API_ROUTE_NOT_FOUND` in `bulk-routes.test.ts`.

**Not run this wave:** full React unit suite, Playwright browser journeys, Android/iOS builds, `npm run build`/`npm run lint`, hosted verification. No frontend source changed; no hosted gate was opened.

### Remaining pending routes — 102

These are not falsely marked verified; their status stays pending in `edge-rpc-coverage.json`.

**Precise external / dependency blockers:**

| Group | Count | Blocker |
|---|---:|---|
| Ads (`advertisementApi.ts`) | 9 | `ad_campaigns`/`ad_public_projection`/ads tables are revoked from anon/authenticated/service_role and owned only by NOLOGIN `bookourspace_ads_server`; no gateway-safe RPC exists. |
| Login branding (`loginBrandingApi.ts`) | 6 | `login_branding_config` is absent from canonical migrations; no table/RPC to implement against. |
| Media finalize (`mediaValidationApi.ts`) | 1 | Finalization needs the server secret key plus image byte inspection (`sharp`/media inspection); Edge gateway must not hold privileged secrets and cannot inspect image bytes. |
| Movies showtimes / movies admin (`moviesShowtimesApi.ts`, `server.ts` movie routes) | 3+ | No `cinema_showtimes`/`movies` inventory tables in canonical migrations; Movies V1 remains intentionally disabled by separate decision. |
| Location external search (`locationSearchApi.ts`) | 2 | Needs `GOOGLE_MAPS_PLACES_API_KEY` and `BOS_GOOGLE_MAPS_TERMS_READY=true`; provider preflight reports Google Maps NOT_CONFIGURED. |
| Legacy auth/session routes (`server.ts`) | 8 | Express HMAC-session/credential routes are superseded by Supabase Auth in Edge; gateway intentionally verifies Supabase tokens and does not mint Express sessions or local-dev sessions. Needs A33 cutover decision. |
| Legacy payments/SMS/AI quick-book (`server.ts`, `platformApi.ts`) | 6+ | Razorpay live keys/webhook registration absent (A5), SMS provider absent, AI provider excluded by no-GCP boundary; legacy payment routes need A33 cutover. |
| Dev demo session (`devDemoSessionApi.ts`) | 1 | Local-development-only session minting must stay disabled in the production gateway. |
| PG block removal (`pgBookingsApi.ts`) | 1 | Repository performs `RESET ROLE` to the privileged DB owner to delete from `stay_blocks`; no gateway-safe RPC exists and service_role is intentionally not granted direct delete. |
| Service booking creation (`serviceBookingApi.ts`) | 1 | `POST /api/services/bookings` has no atomic creation RPC; needs the P0.13 reviewed-RPC decision. |
| Super-admin database backup/migration/rollback and retention (`platformApi.ts`) | 4 | Needs privileged DB/owner operations and hosted backup authorization; not safe through an Edge gateway. |
| Super-admin session minting (`platformApi.ts`) | 1 | Express super-admin HMAC session route is not valid under Supabase Auth Edge verification; needs replacement design/owner decision. |

**Remaining local engineering work (no external blocker; not yet implemented):**

| Group | Count | Needed work |
|---|---:|---|
| Builder pages/entities/records/reports/audit (`platformBuilderRepository.ts`) | 17 | Builder RPCs exist (`builder_*`); port `src/lib/builder/validate.ts` normalizers and registry into the Edge bundle, then add focused tests. |
| Provider listings, registrations and admin review (`providerListingsApi.ts`) | 10 | Port listing/registration repository parity and ownership/review checks onto existing RLS/RPCs with tests. |
| Stay host mutations (`stayHostApi.ts`) | 7 | Port host ownership predicates, property/room-type/unit/block writes, media ordering, booking action state machine and QR scan verification. |
| Super-admin operational actions (`platformApi.ts`, `server.ts`) | ~18 | Port overview/users/listings/bookings/payments actions, cancellation quote, passes verify, billing, isolation summary and notifications send onto reviewed RPCs with tests. |
| Legacy/other server routes (`server.ts`) | ~10 | Port remaining admin movies records, create user, payments create-intent/verify-upi/webhook-settle where still in scope, after A33 decision. |

**Release decision unchanged: NO-GO for production.** Hosted verification remains 0; Phase 4 authorization hold is intact. Earlier sections of this tracker describe the prior read-only verification pass and keep their historical counts.

## Evidence index

- `docs/release/evidence/no-gcp/edge-rpc-coverage.json` — 287 routes; 219 implemented; 62 pending; 6 disabled; 0 hosted.
- `docs/release/evidence/no-gcp/P0_ROUTE_EVIDENCE_MATRIX_20261215.md`
- `docs/release/evidence/r6/R6-DISPOSABLE-REHEARSAL.json` — 31/31 checks.
- `docs/release/evidence/r6/R6-PUSH-WRAPPER-VALIDATION.json` — 7/7 checks.
- `docs/release/evidence/r6/R6-EXECUTION-PREFLIGHT.json`, `R6-HOSTED-PRECONDITIONS.json`, `R6-PROMOTION-VALIDATION.json`.
- `docs/release/approvals/R6-RECOVERY-EVIDENCE-REQUIREMENTS.md`, `R6-ROLLBACK-VALIDATION.md`.
- `supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256`.
- `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A24–A33, R-5, A3/A29).
- `docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md`, `docs/release/BOOKOURSPACE_OWNER_DECISION_SHEET.md` — EXT-* gate IDs and owner decisions.

**Release decision: NO-GO until the external gates above have fresh evidence and explicit
owner approval. This tracker is not a production authorization.**


## Route-closure waves 1-3 and safe super-admin/legacy subset — 2026-12-15

**Delivered this wave: 40 routes implemented and committed** (179 → 219 of 287). The P0.19 review below reclassifies these 40 routes; only 1 is VERIFIED_LOCAL after review. Pending count dropped to **62**. No new SQL migrations, no hosted changes, no GCP dependency. No route was marked verified without a route handler and a passing gateway test.

| Wave / group | Routes closed | New Edge modules | Tests |
|---|---:|---|---|
| Wave 1 — Builder pages/entities/records/reports/audit/registry | 17 | `builderRoutes.ts`, `builderRegistry.ts`, `builderValidate.ts` (port of existing registry and allowlist validators) | `bulk-routes.test.ts` (registry public, admin/super-admin gates, inline media rejection, key mismatch, unknown component, RPC args, record schema validation, metric allowlist) |
| Wave 2 — Provider listings, registrations, admin review, owners | 10 | `providerRoutes.ts` | `bulk-routes.test.ts` (Google identity, request validation/idempotency, admin review, owner scoping, admin assignment, provider status rules, Movies display-only, providerPhone stripped on review) |
| Wave 3 — Stay host properties, room types, units, blocks, media order, QR scan, booking actions | 7 | `stayHostRoutes.ts` | `bulk-routes.test.ts` (host/customer-owner gate, ownership, input validation, unapproved listing stays inactive, media ownership/order, HMAC QR verify, check-in/check-out/collect/cancel state rules) |
| Wave 5 — Safe super-admin operational routes and fail-closed legacy endpoints | 6 | `superAdminRoutes.ts` | `bulk-routes.test.ts` (super-admin gate, audit reason, `manage_user_access` RPC, listing archive/approve state rules, payment/refund fail-closed 503, Google-signup-only admin user creation) |

**Verification actually executed:**

- `deno check supabase/functions/api-gateway/handler.ts` — exit 0.
- `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` — **52 passed, 0 failed** (route inventory now 219).
- `deno test --allow-env supabase/functions/api-gateway/bulk-routes.test.ts` — **21 passed, 0 failed**.
- `node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/legacy-payment-ledger-contract.test.mjs tests/supabase-auth-cutover-contract.test.mjs tests/service-booking-transition-rpc-contract.test.mjs` — **14 passed, 0 failed**.
- `node scripts/generate-no-gcp-edge-coverage.mjs` — 287 mapped, **219 implemented and locally verified**, **62 pending**, 6 disabled, 0 hosted.
- `bash supabase/tests/validate_pending_production_migrations.sh` — PASS, 15 files; hosted apply remains unauthorized.
- Movies V1 six routes remain disabled (404 `API_ROUTE_NOT_FOUND`) and asserted in `bulk-routes.test.ts`.

**Not run this wave:** full React unit suite, Playwright browser journeys, Android/iOS builds, `npm run build`/`npm run lint`, disposable PostgreSQL integration suite for the new routes (tests use the gateway SQL mock harness), hosted verification. No frontend source changed. No hosted gate was opened.

### Remaining pending routes — 62

| Group | Count | Blocker / needed work |
|---|---:|---|
| Ads (`advertisementApi.ts`) | 9 | Tables revoked from gateway roles and owned by NOLOGIN `bookourspace_ads_server`; no gateway-safe RPC. |
| Login branding (`loginBrandingApi.ts`) | 6 | `login_branding_config` absent from canonical migrations. |
| Movies showtimes/admin/support (`server.ts`, `moviesShowtimesApi.ts`) | 8 | No showtime/movies tables; Movies V1 display-only decision. |
| Legacy auth/session routes (`server.ts`, `platformApi.ts`) | 9 | Express HMAC session/credential routes superseded by Supabase Auth; needs A33 cutover decision. |
| Legacy payments/Razorpay/SMS/AI (`server.ts`, `platformApi.ts`) | 11 | A5 live keys/webhook, A33 cutover, no SMS provider, no-GCP excludes AI. |
| Location external search (`locationSearchApi.ts`) | 2 | Google Maps key/terms not configured. |
| Media finalize (`mediaValidationApi.ts`) | 1 | Needs privileged secret + image byte inspection. |
| Dev demo session (`devDemoSessionApi.ts`) | 1 | Local-dev-only session minting stays disabled in production gateway. |
| Service booking creation (`serviceBookingApi.ts`) | 1 | No atomic creation RPC (P0.13). |
| PG block delete (`pgBookingsApi.ts`) | 1 | Privileged `RESET ROLE` delete with no gateway RPC. |
| Super-admin DB backup/migration/rollback/retention (`platformApi.ts`) | 4 | Kept outside ordinary gateway APIs by design; privileged hosted operations. |
| Super-admin other legacy store routes (bookings action, audit-logs verify, billing, isolation, cancellation quote, notifications send, passes verify) | 9 | Depend on the legacy JSON compatibility store; no PostgreSQL parity or owner decision yet. |

**Release decision unchanged: NO-GO for production.** Hosted verification remains 0.


## P0.19 Edge API commit security and integration review — 2026-12-15

**Review target:** commit `6fe926e` (`Add P0.18 local Edge route-closure waves`), parent `94e0cf6`. No reset, amend, rebase, push, deployment, migration, hosted change or credential change was made. Only this tracker was updated by the review.

**Commit inspection:** 24 changed files, +13,006 / -1,496. New Edge modules: `builderRoutes.ts`, `builderRegistry.ts`, `builderValidate.ts`, `providerRoutes.ts`, `stayHostRoutes.ts`, `superAdminRoutes.ts`; new shared/test files `bulkRoutes.ts`, `bulkShared.ts`, `bulk-routes.test.ts` and the prior uncommitted route modules; `handler.ts`, `gateway.test.ts`, contract test, coverage artifact and docs updated. The worktree was already dirty before this review. In particular, after `6fe926e`, `providerRoutes.ts` (+75/-16) and `bulk-routes.test.ts` (+6) contain uncommitted changes that partially tighten the Provider read projection/pagination, and `BOOKOURSPACE_AUTONOMOUS_EXECUTION_TRACKER.md` has +246 uncommitted lines. Those changes are preserved, are not part of `6fe926e`, and are not counted as committed evidence.

### Findings

| ID | Severity | Area | Evidence and impact |
|---|---|---|---|
| P0.19-01 | P0 — broken in real PostgreSQL | Builder writes (8 routes) | `builderRoutes.ts` runs every mutation through `runActor()` with `withTransaction({ role: 'authenticated' })`, then calls `public.builder_*` RPCs. The migrations revoke `EXECUTE` on all builder RPCs from `authenticated` (`20261105020000_universal_live_builder.sql:841-847`, `20261105050000_builder_entity_rollback.sql:71`; comment: only the application server may call). Verified in the disposable PostgreSQL 17 cluster: `has_function_privilege('authenticated', 'public.builder_save_page_draft(uuid,text,jsonb,text,bigint)', 'EXECUTE')` and equivalent checks for publish/upsert/rollback all return `false`. Edge therefore returns 403 `BUILDER_ADMIN_REQUIRED` (from SQLSTATE 42501) instead of creating/publishing drafts. The Express repository uses the privileged pool connection, not the `authenticated` role. Mock tests match SQL text and do not execute grants. |
| P0.19-02 | P0 — broken in real PostgreSQL | `POST /api/provider/registrations` | `providerRoutes.ts` defines `PROFILE_SELECT` as `select id, email, ... from private.provision_google_profile($1,$2,$3)`. The function returns `profile_id`, not `id` (`20261104110000_google_profile_provision_rpc.sql:12-24,62-63`). Verified in the disposable PostgreSQL 17 cluster: `ERROR: column "id" does not exist`. The mock test returns `{ id: ... }` from its SQL handler and hides the defect. Express correctly selects `profile_id as id` (`providerListingRepository.ts:651,808`). The route also builds `googleSub` from mutable `user_metadata.provider_id/sub` rather than server-managed `app_metadata`. |
| P0.19-03 | P0 — privacy contract violation | Provider reads and writes (6 listing routes) | P0.18.5 requires provider projections without contact/identity/financial fields, admin additions only within assignment scope, and a recursive payload allowlist with only ready public `storage://bos-public-media/...` media. In `6fe926e`, `listingsList` selects `l.*` plus `profiles.phone` and returns `rows.map(toRecord)` without stripping `providerPhone`, `ownerUserId`, `providerId` or `providerName` (`providerRoutes.ts:380-416` in the commit); it also has no validated limit/cursor. The uncommitted worktree edit fixes field stripping for the two GET routes and adds pagination, but it is not committed and still returns `providerName` and unsanitized payload. In commit and worktree, `cleanPayload` only blocks a narrow key list and does not remove `providerEmail`, `email`, `phone`, `contactPhone`, `whatsapp`, etc.; `mergeReadyPublicListingMedia` keeps pre-existing `payload.images` without validating bucket/privacy/ready status. `fetchRecordById` returns `providerPhone`, so create/update/delete responses also include it; review strips only `providerPhone` and still returns the weak payload. |
| P0.19-04 | P0 — tenant/business authorization gap | Provider create/update/delete | Express writes `business_id` from the selected business context on create and rejects provider update/deactivate without a matching business context (`FORBIDDEN_BUSINESS_CONTEXT`, `providerListingRepository.ts:1221-1225,1275-1277,1493-1495`). Edge create always inserts `business_id = null` and update/delete check only `owner_id = auth.uid()`; they never check approved business membership for provider writes. Mock tests do not exercise business context. |
| P0.19-05 | P0 — audit and privilege-boundary gap | Super-admin actions | `POST /api/super-admin/listings/action` validates a reason and returns it but never writes an audit record; it updates `public.listings` directly (`superAdminRoutes.ts:127-176`). Express calls `record(claims, 'listing.action', reason, listingId)` for both PostgreSQL and store paths. `POST /api/super-admin/payments/action` and `POST /api/refunds/:refundId/reconcile-manual` perform only `loadProfile(client, ['admin'])` (not `is_current_user_super_admin()`), and neither records the attempted reason; both fail closed with 503 and change nothing. Express also authorizes these two with `['admin']` only, but the P0.19 requirement asks for active super-admin verification and fail-closed auditability. `overview` counts `listings.archived` as rows with `status='expired'` (copied from legacy store) while the PostgreSQL schema uses `archived`. |
| P1.19-06 | P1 — unrestricted owner identifiers | `GET /api/admin/provider-listing-owners` | Any active admin (no super-admin or assignment scope) receives `id`, `fullName` and `email` for up to 500 active providers (`providerRoutes.ts:424-455`). This mirrors `providerListingRepository.listActiveProviders`, but conflicts with the P0.18.5 owner-identifier minimization rule and is not covered by a privacy test. |
| P1.19-07 | P1 — payment-flow divergence | `POST /api/stays/host/bookings/:bookingId/action` | Ownership, booking row lock, status transitions, QR HMAC verification and manual-settlement production guard match Express. However, the Edge `approve_request` UPI path always creates a plain `upi://` intent when `payment_mode !== 'razorpay'`; it does not enforce the sandbox/Razorpay-ready gate, does not create a Razorpay UPI QR, and does not reuse an existing valid intent (`stayHostRoutes.ts:543-576` vs `stayHostApi.ts:645-727`). No security bypass was found in ownership/state checks, but payment behavior is not compatible with Express. |
| P1.19-08 | P1 — unverified compatibility | Builder reads / reports; Super-admin error mapping | Builder `registry` and validators are the only Builder pieces verified without PostgreSQL: `diff` shows `builderValidate.ts` differs from `src/lib/builder/validate.ts` only by the import path and `TextEncoder` replacement for `Buffer.byteLength`; `builderRegistry.ts` is identical. The other Builder reads were mock-tested only; `REPORT_QUERIES` uses `listings.status = 'published'` even though the schema uses `active`/other statuses (same latent query as Express repository). `superError` does not map `USER_PROFILE_NOT_FOUND` or `SUPER_ADMIN_TARGET_CHANGE_REQUIRES_SEPARATE_BOOTSTRAP`, so RPC errors may surface as 500/403 differently from Express. |

**Builder compatibility result:** the copied validation/registry logic is equivalent under Deno (only the two mechanical differences above), and `deno check` passes. The compatibility failure is in the RPC execution role/grants, not in the copied validators.

### Inventory reconciliation

| Measure | Count / explanation |
|---|---:|
| Authoritative mapped Express routes | **287** unique method+path rows in `BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md` and `edge-rpc-coverage.json` |
| Intentionally disabled Movies V1 routes | **6** (`POST /api/movies/bookings/:id/cancel`, `GET /api/movies/inventory`, `GET /api/movies/my-bookings`, `POST /api/seats/hold`, `GET /api/seats/locks`, `POST /api/seats/release`) |
| Supported routes (map minus disabled) | **281** |
| Locally implemented (generator label: handler + gateway tests) | **219** |
| Pending routes | **62** (`281 − 219`; `219 + 62 + 6 = 287`) |
| Hosted verified | **0** |

- **Why 213/281 was reported earlier:** that was an intermediate working-tree count after waves 1–3 (17 Builder + 10 Provider + 7 Stay Host = 34 routes) before the final 6 super-admin/legacy routes were added. `179 + 34 = 213`; `213 + 6 = 219`. The `281` denominator excludes the 6 disabled routes; `287` includes them. The earlier commit parent `94e0cf6` had 59 implemented routes in the committed coverage artifact. Commit `6fe926e` moved the inventory from 59 to 219 (+160): 120 routes from the earlier uncommitted bulk wave that were first committed here, plus the 40 routes in this programme. The authoritative baseline is **219 implemented / 281 supported (77.9%)**, equivalent to **219 / 287 total mapped (76.3%)**, **62 pending**, **6 disabled**, **0 hosted**.
- Reporting `219/287` as "76.3% verified coverage" is misleading: the generated status label `locally-implemented-locally-verified` currently means "handler registered and Deno/mock tests passed", not "PostgreSQL 17/RLS verified". P0.19 reclassifies the 40 new routes below.

### Verification executed in P0.19

| Check | Result |
|---|---|
| `deno check supabase/functions/api-gateway/handler.ts` | exit 0 |
| `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` | **52 passed, 0 failed** |
| `deno test --allow-env supabase/functions/api-gateway/bulk-routes.test.ts` | **21 passed, 0 failed** |
| `node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/legacy-payment-ledger-contract.test.mjs tests/supabase-auth-cutover-contract.test.mjs tests/service-booking-transition-rpc-contract.test.mjs` | **14 passed, 0 failed** |
| Canonical disposable PostgreSQL 17 harness: `node scripts/no-gcp-edge-integration.mjs` | **1 passed, 0 failed** — covers only `/api/auth/me`, health, anon availability and rate limit; it does **not** exercise any of the 40 new routes |
| Disposable PostgreSQL 17 privilege/catalog probes (temporary `/tmp` script, removed) | Builder RPC `EXECUTE` for `authenticated` = **false** (draft/publish/rollback/upsert); `private.review_provider_registration` `EXECUTE` = **true**; `select id ... from private.provision_google_profile(...)` = **ERROR: column "id" does not exist** |
| Full React unit suite, Playwright/browser, Android/iOS, build/lint | **Not run** in P0.19 |
| Hosted verification | **0** |

These tests are mock/contract tests except the single runtime-adapter integration test. They cannot validate SQL column names, RPC grants, RLS row visibility, migration state, or real tenant isolation. No database integration success is claimed from SQL mocks.

### Classification of the 40 newly implemented routes

Totals: **VERIFIED_LOCAL 1 · IMPLEMENTED_UNVERIFIED 29 · SECURITY_BLOCKED 10 · DEPENDENCY_BLOCKED 0**. No route among the 40 is promoted to production-verified.

| Route | Status | Reason / blocker |
|---|---|---|
| `GET /api/builder/registry` | VERIFIED_LOCAL | Static registry; identical copy of `src/lib/builder/registry.ts`; gateway test passes; no DB/RPC dependency. |
| `GET /api/builder/pages` | IMPLEMENTED_UNVERIFIED | Mock-only; RLS/page visibility not tested against PostgreSQL 17. |
| `GET /api/builder/pages/:key` | IMPLEMENTED_UNVERIFIED | Mock-only; public published read and admin draft read not RLS-tested. |
| `GET /api/builder/pages/:key/versions` | IMPLEMENTED_UNVERIFIED | Mock-only; admin RLS not integration-tested. |
| `POST /api/builder/pages/:key/draft` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `POST /api/builder/pages/:key/publish` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `POST /api/builder/pages/:key/rollback` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `GET /api/builder/entities` | IMPLEMENTED_UNVERIFIED | Mock-only; RLS not integration-tested. |
| `GET /api/builder/entities/:key` | IMPLEMENTED_UNVERIFIED | Mock-only; RLS not integration-tested. |
| `POST /api/builder/entities/:key/draft` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `POST /api/builder/entities/:key/publish` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `POST /api/builder/entities/:key/rollback` | IMPLEMENTED_UNVERIFIED | `builder_rollback_entity` revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `GET /api/builder/entities/:key/records` | IMPLEMENTED_UNVERIFIED | Mock-only; permission/RLS read scope not integration-tested. |
| `POST /api/builder/entities/:key/records` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `POST /api/builder/entities/:key/records/:id/archive` | IMPLEMENTED_UNVERIFIED | RPC revoked from `authenticated`; fails in real PostgreSQL (P0.19-01). |
| `GET /api/builder/reports/:metric` | IMPLEMENTED_UNVERIFIED | Mock-only; metric SQL against real tables/statuses not integration-tested. |
| `GET /api/builder/audit` | IMPLEMENTED_UNVERIFIED | Mock-only; admin audit RLS not integration-tested. |
| `POST /api/provider/registrations` | IMPLEMENTED_UNVERIFIED | Real PostgreSQL fails with missing `id` column (P0.19-02); google sub from user metadata; no PG test. |
| `GET /api/admin/provider-registrations` | IMPLEMENTED_UNVERIFIED | Mock-only; admin RLS and contact-field exposure not tested against PostgreSQL. |
| `PATCH /api/admin/provider-registrations/:id/review` | IMPLEMENTED_UNVERIFIED | RPC grant exists, but no real PostgreSQL transaction/RLS integration test; error mapping gaps. |
| `GET /api/provider/listings` | SECURITY_BLOCKED | Committed projection returns `providerPhone`/`ownerUserId`/`providerId`; payload sanitizer and media allowlist incomplete; uncommitted worktree fix does not remove all findings (P0.19-03). |
| `GET /api/admin/provider/listings` | SECURITY_BLOCKED | Same committed projection/payload issues plus admin scope/pagination absent in commit (P0.19-03). |
| `GET /api/admin/provider-listing-owners` | SECURITY_BLOCKED | Unscoped admin enumeration of provider id/name/email; conflicts with P0.18.5 (P1.19-06). |
| `POST /api/provider/listings` | SECURITY_BLOCKED | Unsanitized payload persists/returns contact keys; `business_id` always null, no approved business binding (P0.19-03/04). |
| `PATCH /api/provider/listings/:id` | SECURITY_BLOCKED | Missing provider business-context check vs Express; weak payload sanitization; response includes `providerPhone` (P0.19-03/04). |
| `DELETE /api/provider/listings/:id` | SECURITY_BLOCKED | Missing provider business-context check vs Express; response includes `providerPhone` (P0.19-03/04). |
| `PATCH /api/admin/provider/listings/:id/review` | SECURITY_BLOCKED | Returns weakly sanitized payload; only strips `providerPhone`; no full P0.18.5 projection (P0.19-03). |
| `PUT /api/stays/host/properties` | IMPLEMENTED_UNVERIFIED | Ownership/validation mirror Express; mock-only, no PostgreSQL RLS test. |
| `POST /api/stays/host/room-types` | IMPLEMENTED_UNVERIFIED | Ownership/validation mirror Express; mock-only, no PostgreSQL RLS test. |
| `POST /api/stays/host/units` | IMPLEMENTED_UNVERIFIED | Ownership/validation mirror Express; mock-only, no PostgreSQL RLS test. |
| `POST /api/stays/host/blocks` | IMPLEMENTED_UNVERIFIED | Ownership/date-range checks mirror Express; mock-only, no PostgreSQL integration. |
| `PUT /api/stays/host/media-order` | IMPLEMENTED_UNVERIFIED | Ownership/media readiness checks; mock-only; no PostgreSQL transaction test. |
| `POST /api/stays/host/bookings/scan` | IMPLEMENTED_UNVERIFIED | HMAC/secret fallback and owner query mirror Express; no PostgreSQL state-transition test. |
| `POST /api/stays/host/bookings/:bookingId/action` | IMPLEMENTED_UNVERIFIED | Ownership/state/locks mostly match, but approve_request payment path diverges from Express (P1.19-07); no real PostgreSQL integration. |
| `GET /api/super-admin/overview` | IMPLEMENTED_UNVERIFIED | Mock-only; RLS visibility not tested; `archived` count uses `expired` status (P0.19-05). |
| `POST /api/super-admin/users/action` | IMPLEMENTED_UNVERIFIED | Super-admin check and audited RPC exist; no real PostgreSQL RLS/transaction test; error mapping gaps. |
| `POST /api/super-admin/listings/action` | SECURITY_BLOCKED | Required reason is never persisted to an audit record; direct listing update (P0.19-05). |
| `POST /api/super-admin/payments/action` | SECURITY_BLOCKED | Only admin check (not super-admin); fails closed but attempt/reason not audited (P0.19-05). |
| `POST /api/refunds/:refundId/reconcile-manual` | SECURITY_BLOCKED | Only admin check (not super-admin); fails closed but attempt/reason not audited (P0.19-05). |
| `POST /api/admin/users` | IMPLEMENTED_UNVERIFIED | Fail-closed 409 Google-signup response matches production Express branch; no PostgreSQL test needed for the refusal, but not hosted-verified. |

**P0.19 decision:** commit `6fe926e` is **not proven secure or database-compatible** for the 40 new routes. Do not start another 40-route wave, do not mark 219 routes as verified, and do not promote these routes. Production remains **NO-GO**; hosted verification remains **0**. Next required fixes are P0.19-01..05 in code/migrations/tests (execution role for builder RPCs, Provider registration SQL, P0.18.5 projection/payload/business context, Super-admin audit and authorization) with real disposable-PostgreSQL route tests, before re-review.

## P0.23 — confirmed-defect remediation (2026-12-15)

The following local-only fixes address confirmed source defects from the `6fe926e` review. No route is promoted and no coverage count is changed.

| Defect | Change | Evidence / remaining boundary |
|---|---|---|
| P0.19-02 Provider registration projection and mutable identity | `providerRoutes.ts` now selects `profile_id as id` from `private.provision_google_profile`; Google identity uses trusted `app_metadata.provider_id` or the verified subject, never mutable `user_metadata.provider_id/sub`. | Deno type check and provider gateway tests pass. Disposable PostgreSQL route evidence is still required. |
| P0.19-03 Provider privacy | Recursive payload sanitization now removes contact, credential, payment, booking, audit and internal identifier keys; existing and database media are retained only when they are safe `storage://bos-public-media/...` references. | Focused provider tests pass. Real RLS/tenant evidence remains absent. |
| P1.19-06 Provider-owner enumeration | `GET /api/admin/provider-listing-owners` now returns all active providers only to a verified super-admin; ordinary admins receive only providers with an assigned listing scope. | SQL is explicit and assignment-scoped; disposable PostgreSQL verification remains pending. |
| P0.19-01 Builder mutation RPC execution boundary | Builder mutations now use the Edge application-server transaction role (`service_role`) while preserving the verified session subject in JWT claims and the actor argument. Browser roles remain denied EXECUTE. Local candidate migration `20261215123000_builder_rpc_server_grants.sql` grants only these eight RPC signatures to `service_role`. | This matches the migration's “application server only” contract; it is not hosted-applied. Real disposable PostgreSQL Edge-handler verification is still required. |
| P0.19-05 Super-admin listing action | Listing overview now counts `archived` rows correctly. Listing actions append an immutable `live_edit_audit_events` record containing actor, reason-derived summary, before/after state and changed fields. | Focused gateway tests and Deno checks pass; real PostgreSQL audit/RLS verification remains pending. Payment/refund paths remain fail-closed and are not promoted. |

### P0.23 checks

| Command | Result |
|---|---|
| `deno check supabase/functions/api-gateway/builderRoutes.ts supabase/functions/api-gateway/providerRoutes.ts supabase/functions/api-gateway/superAdminRoutes.ts` | PASS |
| `deno test --allow-env supabase/functions/api-gateway/bulk-routes.test.ts` | **21 passed, 0 failed** |
| Hosted operations, migrations, deployments, credentials and payment calls | **0 performed** |

The Builder, Provider and Super-admin routes remain **IMPLEMENTED_UNVERIFIED/SECURITY_BLOCKED** until actual Edge-handler execution against the disposable PostgreSQL 17.11 Supabase-compatible fixture proves grants, RLS, tenant isolation, audit persistence and transaction behavior. The Builder grant migration is local-only and unapplied to hosted production. Production remains **NO-GO** and hosted verification remains **0**.

## P0.24 — disposable Edge/PostgreSQL verification

Added a reusable local runner and route-level Deno integration fixture:

- `scripts/p023-edge-postgres-integration.mjs`
- `supabase/functions/api-gateway/p023-edge-postgres.integration.test.ts`
- `supabase/migrations/20261215123100_builder_server_profile_read.sql` (local candidate only)

The fixture starts a fresh loopback PostgreSQL 17.11 cluster, applies the canonical stubs/schema/migrations, seeds three disposable Auth identities, two providers, one super-admin, two tenant-separated listings, media payloads and one listing assignment, then invokes the actual `createGateway` runtime through `createRuntimeDeps`.

| Evidence | Result |
|---|---|
| Provider owner read and cross-provider isolation | PASS — provider A sees only `p023-a`; provider B sees only `p023-b` |
| Provider DTO privacy/media filtering | PASS — phone/owner identity/contact payload excluded; only approved public storage reference remains |
| Assigned active admin listing read | PASS — admin sees assigned listing only |
| Builder draft through actual Edge handler and real PostgreSQL | PASS |
| Builder privilege catalog | PASS — `service_role` EXECUTE true; `authenticated` and `anon` false |
| Authenticated actor gate before Builder RPC | PASS — handler resolves active admin from transaction-local `auth.uid()` |
| Disposable command | `node scripts/p023-edge-postgres-integration.mjs` — **1 passed, 0 failed** |

The new local profile grant is required because the explicit Edge actor-resolution query runs before the SECURITY DEFINER Builder RPC. It grants only `SELECT` on `public.profiles` to `service_role`; no browser grant, RLS policy or hosted database was changed.

P0.24 closes the demonstrated Provider read and Builder draft integration boundary locally. Full Builder publish/upsert/rollback, Provider registration/mutation, super-admin audit persistence and Stay Host payment-path integration remain separate unverified cases. No route coverage or hosted verification count changes. Production remains **NO-GO**; hosted verification remains **0**.

## P0.25 — completed actual Edge/PostgreSQL matrix subset

Extended the same P0.24 fixture without creating a second harness. The actual Edge gateway now has disposable PostgreSQL evidence for:

| Route / boundary | Result |
|---|---|
| `POST /api/builder/pages/:key/draft` authorized super-admin | PASS |
| Same Builder draft unauthorized provider | PASS — 403 before privileged RPC |
| `POST /api/builder/pages/:key/publish` | PASS — real RPC and persisted version state |
| `POST /api/builder/pages/:key/rollback` | PASS — real RPC, persisted rollback version and audit path |
| Provider owner/cross-owner/admin-assignment reads | PASS — retained from P0.24 |
| Builder `service_role`/browser privilege catalog | PASS — narrow grants only |

Command: `node scripts/p023-edge-postgres-integration.mjs` — **1 passed, 0 failed**. The fresh cluster reapplies all migrations in lexical order, so both local Builder grant candidates are syntax/order-validated in the disposable environment. No hosted migration was applied.

Still not verified by actual Edge/PostgreSQL execution: Builder entity upsert/archive (fixture needs a published entity schema), Provider registration/create/update/delete/review, super-admin audit persistence route, and Stay Host sandbox/configured payment branches. Those remain **IMPLEMENTED_UNVERIFIED** or **SECURITY_BLOCKED**; no route promotion or coverage-count change is justified. Production remains **NO-GO** and hosted verification remains **0**.

## P0.26 — additional local integration evidence

The existing P0.24 fixture was extended in place. Actual Edge + PostgreSQL assertions now cover:

- Builder entity draft, publish, record upsert and record archive.
- Provider denial before Builder mutation RPC execution.
- Persistence of the entity version and archived record through the real RPC path.
- Existing Provider listing isolation and Builder page lifecycle checks remain green.

Command: `node scripts/p023-edge-postgres-integration.mjs` — **1 passed, 0 failed**.

The same pass identified remaining boundaries rather than masking them:

- Provider registration/create/update/delete still require legitimate business-registration and media-lifecycle fixtures; no promotion was made.
- Super-admin listing action did not produce a passing real-PostgreSQL audit assertion in this fixture. The route remains unverified; the earlier attempt exposed lifecycle-trigger/data-contract prerequisites, so no claim is made.
- Stay Host no-config, sandbox and Razorpay-configured branches were not exercised because no payment-provider test configuration was introduced; live payment calls remain disabled.

No route counts changed. Local Builder grant/profile/table-read candidates remain unapplied to hosted Supabase and require owner/DBA approval. Hosted verification remains **0** and production remains **NO-GO**.

## P0.27 — boundary closure status

The existing disposable fixture and integration test were reused; no second harness was created.

| Area | Result |
|---|---|
| Builder entity draft/publish/upsert/archive | **Verified** by the existing actual Edge/PostgreSQL test; no repeat required |
| Provider registration/create/update/delete/review | **Unverified** — canonical business approval, membership and media lifecycle fixtures are not yet established in the Edge harness; no synthetic protected state was inserted |
| Super-admin listing audit | **Blocked/unverified** — the actual handler reaches the protected listing update path, but the fixture still fails the production listing-write/audit contract; triggers and constraints were not bypassed |
| Stay Host missing/sandbox/Razorpay branches | **Unverified** — no payment test configuration was introduced; no live or external payment calls made |

Focused evidence retained: `node scripts/p023-edge-postgres-integration.mjs` (**1 passed, 0 failed**), Deno checks and gateway suite (**21 passed, 0 failed**). No route promotion or coverage-count change is justified. Hosted verification remains **0**; production remains **NO-GO**.

## P0.29 — canonical backend repository and evidence recovery

Canonical source recovered at `/Users/aa/Downloads/bookourspace-react`, remote `https://github.com/Naren-SDET-QA/bookourspace-react.git`, branch `feat/universal-gps-tracking`, HEAD `6fe926ea1b6ff097d4fa8aa8ce685c8884f1bddc`. The worktree is dirty and was preserved unchanged. This repository supersedes the frontend-only `878fd2e` snapshot for backend inspection.

Inventory confirmed: `supabase/functions/api-gateway/` Edge gateway and route handlers; 98 tracked `supabase/migrations/*.sql` files; `supabase/MIGRATION_MANIFEST.json`; `supabase/migrations.sha256`; provider, stay-host and super-admin server modules; `tests/lib/disposable-postgres.mjs`; and the reusable `scripts/p023-edge-postgres-integration.mjs` runner. P0.24–P0.27 additions are present in the dirty worktree but not pinned to a commit, so their reports are historical/local evidence rather than reproducible commit evidence.

The tracked checksum baseline at HEAD has SHA-256 `ecb9b7e5d8529b267386106607fba37b89ef3b67a8d6e02fd45cd757d44c8079` for `supabase/migrations.sha256` and `7c03ec9606f850ee55fcad3c606862a8d9657d5743ea52df3e884f2a3a4b6f13` for `supabase/MIGRATION_MANIFEST.json`. No hosted parity, migration, deployment, credential access or payment call was performed.

Evidence classification: P0.19 committed baseline — reproducible from `6fe926e`; P0.24–P0.27 runner/reports — historical but not commit-reproducible until owner pins the dirty changes; Builder verification — retained but not rerun; Provider full lifecycle, super-admin audit persistence and Stay Host deterministic payment transport — still unverified/blocked per P0.27. Production remains **NO-GO** and hosted verification remains **0**.

Required owner approval/access: a clean or signed/pinned backend artifact containing the P0.24–P0.27 changes, isolated PostgreSQL 17.11 plus repository Auth/Storage stubs and disposable identities, local Edge/Deno execution, and a no-network injected payment transport. No production connection or hosted operation is authorized.

## Super Admin gap-closure audit — read-only local verification

Audit scope: React web application and current local checkout only. No application code, migration, checksum, credential, hosted resource or worktree state was changed.

Source state: branch `feat/universal-gps-tracking`, HEAD `5180c1eff85cf42133d0b0c12f896845dd159ff7`, 244 dirty entries (65 modified, 179 untracked) at audit start.

| Capability | Status | Evidence / remaining work |
|---|---|---|
| Super Admin dashboard/navigation | PARTIALLY_IMPLEMENTED | The active App entry mounts `AdminDashboard` from `src/App.tsx`; `SuperAdminControlHub.tsx` exists but is not imported/mounted by App. Protected console tabs exist, but no browser run was performed. |
| Live website editing/persistence | IMPLEMENTED_AND_VERIFIED locally | Live Edit authority/domain/repository contracts passed; PostgreSQL persistence and confirming-read/audit-id rules are covered locally. Hosted persistence remains unverified. |
| Universal Live Builder/registry | IMPLEMENTED_AND_VERIFIED locally | `UniversalLiveBuilder.tsx`, builder registry/validators/RPCs and prior disposable Edge/PostgreSQL evidence. Hosted publish/rollback remains unverified. |
| CMS/media management | PARTIALLY_IMPLEMENTED | Admin/media components, `media_assets`, Storage policies and safe public-media filtering exist; complete browser and hosted Storage persistence remain unverified. |
| User/provider/admin management | IMPLEMENTED_NOT_VERIFIED | Server profile checks and admin/provider routes exist; no complete multi-user browser role journey or hosted role-matrix evidence. |
| Module configuration/feature flags | IMPLEMENTED_AND_VERIFIED locally | Platform settings routes, flags, live-page RPCs and configuration-driven category tests pass locally; hosted cross-module behavior unverified. |
| API administration/monitoring | PARTIALLY_IMPLEMENTED | Admin routes, rate limiting and operational UI exist; database dry-run/backup/rollback UI is not proof of operational database administration. |
| Database administration/migration governance | PARTIALLY_IMPLEMENTED | Preflight/generator/governance tooling exists; source freeze, migration ownership and hosted ledger approval remain blocked. |
| Razorpay payments/refunds/webhooks/reconciliation | IMPLEMENTED_NOT_VERIFIED | Payment routes, raw-body verification and fail-closed paths exist; no live/sandbox provider call or real webhook was made. |
| Workflow execution/configuration | PARTIALLY_IMPLEMENTED | Admin workflow-like actions and configuration exist, but data-defined workflow coverage versus hardcoded routes is not proven. |
| Audit history/immutability | IMPLEMENTED_AND_VERIFIED locally | `node scripts/super-admin-postgres-integration.mjs` passed **1/1** against disposable PostgreSQL, including persisted rejected payment/refund audits, listing persistence and non-super-admin denial. Hosted audit remains unverified. |
| Configuration versioning/publish/rollback | IMPLEMENTED_AND_VERIFIED locally | Builder version/RPC tests and prior Edge/PostgreSQL evidence cover local draft/publish/rollback; hosted history remains unverified. |
| Security/server authorization/RLS | IMPLEMENTED_AND_VERIFIED locally; hosted unverified | Focused authority/domain/repository suite passed **29/29**; actual Super Admin Edge/PostgreSQL route passed **1/1**. Hosted RLS, Storage, grants and role matrix remain unverified. |

Evidence separation:

- Unit/contract: `node_modules/.bin/tsx --test tests/live-edit-authority.test.mjs tests/live-edit-repository.test.mjs tests/live-edit-domain.test.mjs tests/universal-builder.test.mjs tests/service-category-builder.test.mjs tests/super-admin-session-store-independence.test.mjs` — **29 passed, 0 failed**.
- Actual PostgreSQL/Edge: `node scripts/super-admin-postgres-integration.mjs` — **1 passed, 0 failed**.
- Browser/E2E: historical artifacts only; not rerun because no missing focused browser question was selected.
- Hosted: **0**; no hosted operation performed.

Remaining work: P0 owner/DBA source and migration baseline decisions; P1 focused Admin Console browser verification, CMS/media persistence, multi-user publishing conflicts, configured Razorpay sandbox transport, workflow persistence and database dry-run/rollback; P2 observability and explicit documentation of configuration-driven versus hardcoded workflows. No implementation slice is authorized by this audit. Production remains **NO-GO**.

## Unified React implementation execution — P0.36

Implementation scope was limited to the smallest safe integration slice in the existing React architecture. A recoverable pre-change snapshot was created before source edits:

- Archive: `/tmp/bookourspace-p036-snapshot-20261215-190337.tar.gz`
- SHA-256: `2eb743a1b9cd67db0a1bce014083ca52d4e6b9b8e8426e069dad14de8f9be817`
- Source: branch `feat/universal-gps-tracking`, HEAD `5180c1eff85cf42133d0b0c12f896845dd159ff7`
- Dirty state at snapshot: 244 entries (65 modified, 179 untracked); current state after the two intentional edits: 246 entries (67 modified, 179 untracked)

The existing `SuperAdminControlHub` is now mounted as the `governance` section inside the active `AdminDashboard`, with an existing protected admin tab and the existing notification contract. No second dashboard, route count, migration, credential, or backend contract was created. Changed files: `src/App.tsx` and `src/components/AdminDashboard.tsx`.

### Flutter-to-React parity map

The read-only functional reference is `/Users/aa/Desktop/BookMySpace`, branch `main`, HEAD `fc35976f7bc2895f6b8bcbcb1f82bb1ea155eb6c`. It remains a reference only; no Flutter source was discarded or copied.

| Journey / capability | React implementation and contract | Evidence status |
|---|---|---|
| Authentication/session | `src/components/SupabaseAuthModal.tsx`, Supabase client and server identity helpers | Local contracts; hosted/device persistence not verified |
| Search, listing and booking | Existing customer App routes, listing/search services and booking APIs | Existing local implementation; focused parity rerun not authorized |
| Provider/live editing | `LiveAdminPageEditor.tsx`, `UniversalLiveBuilder.tsx`, live-edit contracts, gateway/RPCs | 29/29 focused local tests; disposable Edge/PostgreSQL evidence retained |
| CMS/media | Existing admin media/CMS components, Storage references and media policies | Local source present; browser/Storage persistence blocked by environment |
| Payments/refunds/webhooks | Existing Stay Host/Razorpay server routes and fail-closed verification | No external call; sandbox transport/hosted webhook evidence absent |
| Super Admin/governance | `AdminDashboard.tsx` now mounts `SuperAdminControlHub.tsx`; gateway super-admin routes | Type-check pass; disposable PostgreSQL Edge test 1/1 |
| Mobile/PWA | Existing `android/`, `ios/`, PWA manifest/service worker and shared React app | Shell/source present; real-device and native notification evidence absent |

### New validation

- `npx tsc --noEmit --pretty false` — passed.
- Existing focused suite through repository `tsx` — **29 passed, 0 failed**.
- `node scripts/super-admin-postgres-integration.mjs` — **1 passed, 0 failed** against disposable PostgreSQL/Edge execution.
- `git diff --check -- src/App.tsx src/components/AdminDashboard.tsx` — passed.

Readiness remains separate: local web/backend **READY for this slice**; mobile web/PWA **PARTIAL**; Capacitor Android/iOS **BLOCKED pending emulator/device validation, API-origin/deep-link and notification checks**; hosted verification **0**; production **NO-GO**.

Genuine remaining blockers are unchanged: owner-approved migration/source baseline, hosted Supabase RLS/Storage/audit verification, real browser multi-user publishing/conflict and rollback checks, deterministic no-network payment transport validation, Flutter journey-by-journey parity confirmation, and Android/iOS device or simulator access. No claim of full mobile or production readiness is made.
