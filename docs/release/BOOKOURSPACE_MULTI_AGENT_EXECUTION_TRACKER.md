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
| 3 | **DevOps Engineer** | `functions/api/[[path]].ts`, `public/_redirects`, `public/_headers`, `wrangler.toml`, `.github/workflows/ci.yml`, `android-release.yml`, `deploy/env.production.example`, `docs/release/evidence/no-gcp/edge-rpc-coverage.json` | Cloudflare Pages contract, edge boundary contract, no-GCP gateway contract, CI release-gate contract, Android release workflow, native release config tests; tool inventory | **PASS locally.** Coverage artifact: 219 implemented / 62 pending / 6 disabled / 0 hosted. Pages proxy returns 503 until `BOOKOURSPACE_API_ORIGIN` is a valid HTTPS origin; Edge mode is restricted to `*.supabase.co` and requires a proxy secret of at least 16 characters; `set-cookie` is stripped. No `wrangler` executable locally; no deploy attempted. | No verified HTTPS API origin. No hosted Edge Function deployment (hosted inventory recorded empty; 0 deployed). Public `/api/health` and `/health/live` return 404 on the current public host. `BOOKOURSPACE_API_ORIGIN`, optional `BOOKOURSPACE_EDGE_FUNCTION_PATH`, and `BOOKOURSPACE_EDGE_PROXY_SECRET` must be set as Pages secrets after approval. Cloudflare DNS/Pages cutover and deployment approval are not authorized. Vendor check: Pages Functions handle `/api/*` themselves (`_redirects` does not proxy them); Supabase deploy is `supabase functions deploy`; there is no official one-command Edge rollback — keep the known-good source and redeploy it. |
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

**Delivered this wave: 40 routes implemented, integrated and locally verified** (179 → 219 of 287). Pending count dropped to **62**. No new SQL migrations, no hosted changes, no GCP dependency. No route was marked verified without a route handler and a passing gateway test.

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
