# BookOurSpace — Final Production Enablement Report

**Date:** 2026-12-14 (Asia/Kolkata)  
**Repository:** `/Users/aa/Downloads/bookourspace-react`  
**Mode:** local/read-only enablement. No deploy, push, hosted migration, credential mutation, production data mutation or real payment was performed.

## Final verdict

**NOT READY / NO-GO**

Repository-side work that can be safely verified is complete or fail-closed. Mandatory production gates remain unverified: approved API hosting/origin, server-side Supabase secret and owner identity record, migration approval/application, live notification providers, live payment/webhook evidence, production Admin/Super Admin execution, recovery point verification, and physical/cross-browser coverage.

## Completed and evidenced

| Area | Evidence | Result |
|---|---|---|
| Local application/security baseline | Existing full reports; not repeated in this phase | PASS as previously recorded |
| GitHub release workflow design | `android-release.yml`, `scripts/check-release-readiness.mjs` | Manual workflow, no publish step, signing order and cleanup guards pass |
| GitHub protection configuration | `docs/release/BOOKOURSPACE_PRODUCTION_ENABLEMENT_OWNER_ACTIONS.md` | Owner report records reviewer/self-review protection configured; current local checker cannot query the environment outside approved CI |
| API implementation | `server.ts` | `/api/health` is registered before static fallback; local Express route is not the cause of the public 404 |
| Migration manifest | `node supabase/tests/migration_manifest.mjs` | PASS: baseline + 97 migrations, unique versions, SHA-256 match |
| Pending migration safety | `node scripts/phase4-ai-migration-package-check.mjs` | BLOCKED correctly: package order/approval/owner confirmation |
| Payment sandbox auth | Owner-actions report | Razorpay TEST read-only order-list probe returned 200; no order/payment/refund created |
| Secret scan | Owner-actions report | Gitleaks triage complete; no credential leak claimed |
| Backup/rollback code assets | Infrastructure checker and existing recovery evidence | PASS locally; fresh production recovery point not verified |
| Targeted blocker regression | `tests/p0-blocker-closure.test.mjs` | 3 passed, 0 failed |

## Current verification results

### Release protection

`npm run release:readiness` locally reports 12 PASS and 1 BLOCKED because the GitHub release environment cannot be queried outside an approved CI context. The owner-actions report records the configured `android-release` environment with reviewer, prevent-self-review, no admin bypass and wait timer. A fresh CI/API read is still required for independent release evidence.

### Production API

`https://bookourspace.com/` serves the static SPA and `https://bookourspace.com/api/health` returns HTTP 404. The root cause is hosting/routing: the public domain is not attached to the Express API origin. The repository already defines the correct local route and deployment checklist; no safe repository code fix can create the missing hosting target.

### Supabase and server identity

The Supabase endpoint independently exposes `sb-project-ref: obkfgxjzlscungkhbyvq` for the declared production ref `obkfgxjzlscungkhbyvq`. This proves endpoint/ref consistency, not owner access, server-secret provisioning, Auth provider configuration or live role authorization. `SUPABASE_SECRET_KEY` is not available in this workstation and was not printed or changed.

### Migrations

The repository has 97 applied-baseline migration files and four pending files, including three AI migrations and the login-branding migration. The pending package requires the ordered slots `20261216000000`, `20261216000100`, `20261216000200`, followed by `20261216000300`. The package remains blocked until files are promoted into the reviewed set, hashes/manifests are updated, target/window are owner-confirmed, and one R-6 approval record exists per file. No hosted migration is authorized or performed.

### Providers

`node scripts/provider-config-preflight.mjs` reports transactional email PASS, but Razorpay, Google OAuth and Google Maps are NOT_CONFIGURED in this environment. The owner-actions report additionally records invalid/expired WhatsApp access and absent SMS/push provider configuration. No credentials are invented.

## Owner-only action list

These are the only remaining actions that Codex cannot safely perform from this workstation:

1. Choose and approve the non-GCP API hosting target and canonical HTTPS origin. Deploy the approved revision, then set `VITE_NATIVE_API_ORIGIN` and `VITE_WEB_API_ORIGIN` in the approved secret/configuration path. Verify:

   ```bash
   curl -fsS https://<approved-api-origin>/health/live
   curl -fsS https://<approved-api-origin>/api/health
   ```

2. Provision `SUPABASE_SECRET_KEY`, `BOS_PRODUCTION_SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq`, production database URL and HMAC secret in the approved server secret store. Record owner confirmation of `obkfgxjzlscungkhbyvq`; never place server secrets in `VITE_*` variables.

3. For each pending migration: retimestamp/promote the approved files, update the manifest and SHA-256 record, create `docs/release/approvals/R-6-migration-approvals.json` with target, change ticket, execution window, certifying preflight PASS and recovery VERIFIED, then run the approved migration installer. Do not use `supabase db push`.

4. Add a second authorized GitHub reviewer/team and verify the protected environment through an approved CI/API context. Confirm required reviewers, prevent-self-review and no admin bypass.

5. Configure owner-approved Razorpay webhook URL/secret and finance-approved sandbox test accounts. Execute only approved sandbox success/failure/pending/duplicate/refund/replay cases, then reconcile payment, commission and settlement records.

6. Configure and health-check email, SMS, WhatsApp and push providers using owner-approved test recipients. Rotate the invalid WhatsApp token and verify sender/template access.

7. Execute the production-safe Admin/Super Admin checklist only after API and identity gates pass, using approved accounts and audit evidence.

8. Confirm a fresh backup/recovery point, execute restore rehearsal only against an isolated target, compare rows/RLS/grants, and approve the rollback window. Production recovery remains untouched.

9. Install/approve Firefox and WebKit engines, provide Edge coverage, and provide physical iPhone/iPad/Android devices or an approved device farm. Run the compatibility matrix; unavailable engines/devices remain blockers.

## Exact local validation commands

These commands are safe and do not deploy or mutate production:

```bash
npm run release:readiness
node scripts/provider-config-preflight.mjs
node supabase/tests/migration_manifest.mjs
node scripts/phase4-ai-migration-package-check.mjs
node --test tests/p0-blocker-closure.test.mjs
```

## Files changed in this enablement phase

- `docs/release/BOOKOURSPACE_FINAL_PRODUCTION_ENABLEMENT_REPORT.md` — this report.
- No application code, production configuration, migrations, workflows, credentials or hosted state was changed in this phase.

## Gate decision

Because the mandatory external production gates above remain unverified, the final decision is **NOT READY**. Local passing tests, static configuration checks and sandbox authentication do not authorize deployment or customer traffic.

## Final execution update — 2026-12-14

The remaining technically safe checks were executed without repeating the broad test suites:

| Check | Actual result | Meaning |
|---|---|---|
| `npm run release:readiness` | 12 PASS, 1 BLOCKED | The GitHub environment cannot be queried from the current local context; no protection downgrade was attempted |
| GitHub collaborator permission read | HTTP 403 `Resource not accessible by integration` | Collaborator/reviewer state cannot be independently verified or changed through the connected integration |
| `node scripts/provider-config-preflight.mjs` | transactional email PASS; Razorpay, Google OAuth and Google Maps NOT_CONFIGURED | Provider credentials/configuration remain owner-controlled blockers |
| `node supabase/tests/migration_manifest.mjs` | PASS | Baseline manifest is internally consistent |
| `node scripts/phase4-ai-migration-package-check.mjs` | BLOCKED | Pending package requires ordering correction, owner confirmation and R-6 approval |
| `node --test tests/p0-blocker-closure.test.mjs` | 3 passed, 0 failed | Local API-order, migration fail-closed and secret-boundary regressions remain green |

No application, workflow, migration, provider credential, GitHub protection, production database or hosting change was justified or authorized by these results. The unresolved items are external owner actions, not silently converted into local PASS results.

## Final local closure update — 2026-12-14

The current working tree was preserved. Existing owner changes were not reset or overwritten. Safe validation was run against the current state:

| Check | Result | Interpretation |
|---|---|---|
| `npm run lint` | PASS | TypeScript, ESLint and Supabase CLI safety guard passed |
| `npm run build` | PASS | Production Vite build completed; existing large-chunk warnings remain non-blocking optimization work |
| `node --test tests/p0-blocker-closure.test.mjs tests/ai-supervisor-guardrails.test.mjs tests/ai-multi-agent-search-api.test.mjs tests/realtime-client-cleanup.test.mjs` | **28 passed, 0 failed** | API ordering, AI auth/failure/security, RLS-related contracts and Realtime cleanup remain green |
| `node supabase/tests/migration_manifest.mjs` | PASS | Baseline 97-migration manifest remains internally consistent |
| `node scripts/phase4-ai-migration-package-check.mjs` | BLOCKED by design | No structural failures; R-6 timestamp ordering, owner target confirmation and approval record remain absent |
| `node scripts/provider-config-preflight.mjs` | 1 PASS, 3 NOT_CONFIGURED | Transactional email is configured; Razorpay, Google OAuth and Maps require owner configuration |
| `npm run release:readiness` | 12 PASS, 1 BLOCKED | GitHub protected environment cannot be independently queried from this local context |

### Repository fixes verified

- API/database pooling is env-bounded through `BOS_PG_POOL_MAX`; the approved deployment template defaults to eight connections per instance and does not expose database credentials to the browser.
- Realtime subscriptions use unique channel topics, subscribe only to published/consumed tables, coalesce refresh bursts and clear pending timers on unsubscribe.
- AI remains local Ollama + pgvector with authenticated routing, owner-scoped retrieval, fail-closed provider behavior and bilingual regression evidence in the AI closure report.
- No OpenAI API, paid AI service, GCP dependency, hosted migration, deployment, DNS change or credential mutation was introduced.

### Remaining blockers only

1. **Owner/platform:** attach and verify the approved API origin; public `/api/health` remains unavailable until hosting/routing is configured.
2. **Owner/database:** confirm the production Supabase target and window, retimestamp/promote the pending package after the applied ledger head, create the R-6 approval record with per-file hashes/preflight/recovery evidence, and execute only through the approved migration process.
3. **Owner/providers:** configure and verify payment, OAuth, Maps, SMS/WhatsApp/push providers with approved test accounts; no secrets are present locally.
4. **Owner/release:** independently verify GitHub environment reviewers, prevent-self-review and no-admin-bypass from an approved CI/API context.
5. **Owner/recovery:** provide fresh backup/PITR and isolated restore evidence.
6. **QA/device owner:** complete physical-device and unavailable-browser coverage.

## Final verdict

**NOT READY / NO-GO** — all safely executable repository checks pass, but mandatory hosted identity, API origin, R-6 approval/application, provider, recovery, release-protection and device gates remain unverified.

## Continuation update — 2026-12-14

Only remaining gates were investigated; completed broad audits were not repeated.

### API hosting and origin routing

Repository configuration audit:

```text
python3 deploy/cloudrun/verify-deployment-config.py
PASS: deployment configuration audit complete
python3 deploy/cloudrun/verify-env-names.py
PASS: required deployment environment names and secret references are present; no values displayed
```

The repository has canonical process and database health routes (`/health/live` and `/api/health`), Cloud Run probes, deployment-time `APP_URL`, and native/web API-origin validation. The public static site still cannot expose `/api/health` until the approved API service is deployed and the origin/rewrite or CORS cutover is configured. No deployment, DNS change or public invoker change was made.

### R-6 migration and recovery gate

```text
npm run migration:approval
RESULT: REFUSED — no migration file or version supplied; no migration authorized

node scripts/phase4-ai-migration-package-check.mjs
verdict: BLOCKED
structuralFailures: []
ownerBlockers:
  version-order-compatible-with-applied-package
  target-confirmed-by-owner
  approval-record-present
```

The final package remains embeddings → memory/escalation/ingestion → knowledge documents, with proposed versions `20261216000000`, `20261216000100`, and `20261216000200`. The owner must confirm target/window, create the R-6 per-file approval record, provide fresh backup/PITR and isolated recovery evidence, then execute through the approved migration process. Nothing was applied.

### GitHub environment protection

The local release checker remains **12 PASS, 1 BLOCKED** because the GitHub protected environment cannot be queried from this context. No protection was weakened. Independent verification still requires an authorized CI/API context with repository administration access, confirming required reviewers, prevent-self-review, wait timer and no admin bypass.

### Backup/restore

Repository backup and rollback automation remains locally validated, but no fresh production backup/PITR point or restore rehearsal was executed. This cannot be safely fabricated or performed against hosted data without explicit approval and an isolated recovery target.

### Browser and device inventory

Playwright reports Chromium 153, Firefox 155 and WebKit 26.6 as available through its installation manifest. This is an engine-availability result, not completed compatibility evidence. Physical Android devices: none attached. iOS simulators are available (iPhone/iPad, iOS 26.4/26.5), but simulators do not satisfy physical-device validation. No device or browser gate was marked passed from inventory alone.

### Provider integrations

```text
node scripts/provider-config-preflight.mjs
transactional-email PASS
razorpay NOT_CONFIGURED
google-oauth NOT_CONFIGURED
google-maps NOT_CONFIGURED
```

No credentials were printed or changed. Razorpay, OAuth, Maps, SMS/WhatsApp and push provider setup and live/sandbox evidence remain owner-controlled prerequisites.

### Final gate ownership

Engineering work that can be performed safely in the repository is complete and fail-closed. Remaining blockers require owner/platform action: approved API hosting and routing, R-6 authorization and recovery evidence, GitHub environment access, provider credentials/test accounts, production backup/PITR evidence, and physical-device validation.

**Final verdict remains: NOT READY / NO-GO.**

## Auth cutover and remaining-route prioritization — 2026-12-14

Added the owner-review [Supabase Auth frontend migration plan](BOOKOURSPACE_SUPABASE_AUTH_FRONTEND_MIGRATION_PLAN.md) and a contract test. It preserves existing users and role/profile IDs, introduces no live flag or session mutation, and requires a compatibility period in which Supabase JWTs are preferred while the legacy session path remains available only until route coverage and revocation evidence are complete.

The 274 unresolved routes are prioritized as follows:

| Priority | Route families | Release condition |
|---|---|---|
| P0 | Auth/session, atomic booking, stays checkout/holds, payment intents, Razorpay/provider webhooks, admin/super-admin mutations | Edge/RPC equivalent, RLS negative tests, idempotency/replay tests, hosted sandbox evidence |
| P1 | Provider inventory/listings, services/classes booking, marketplace listing reads, notifications, seats/movies booking | Server-authoritative mutation path and role-scoped tests; public reads may use authenticated Pages-compatible/RPC paths |
| P2 | Builder/live-page configuration, catalog/search, analytics and auxiliary reads | Security-preserving RPC/Edge/read implementation after P0/P1 cutover |

The existing gateway covers 12 routes, all in the P0/P1 boundary, but 275 routes remain unresolved. No additional route was migrated because the remaining Express handlers have provider, filesystem, session or transaction semantics that cannot be safely inferred from route names alone.

### Runtime decision

Supabase Edge Functions/RPC remain the preferred free-first runtime for migrated routes. The existing Express application is not Edge-compatible without further migration because it depends on Node/Express, `pg`, filesystem/build assets, Nodemailer and provider modules. Cloudflare Pages remains frontend/proxy only. No API origin is selected or invented.

### New targeted evidence

```text
deno test --allow-env supabase/functions/api-gateway/gateway.test.ts
16 passed, 0 failed

node --test tests/supabase-auth-cutover-contract.test.mjs
2 passed, 0 failed
```

Remaining owner decisions are unchanged: approve the Auth cutover, confirm the production project, approve R-6/recovery, deploy and verify the gateway, select a compatible API origin, and run hosted role/RLS/booking/payment/webhook tests.

**Final verdict remains: NOT READY / NO-GO.**

## Final blocker closure package — 2026-12-14

### R-6 approval package

The reviewer-only package is prepared under `docs/release/approvals/r6-promotion/` with six promoted target files, exact SHA-256 values, ordered dependencies, proposed manifest and validation evidence. The owner-only template `docs/release/approvals/R6-APPROVAL-RECORD-TEMPLATE.json` contains six per-file approval entries, all explicitly `PENDING_OWNER_APPROVAL`; the canonical approval record was not created and no approval was fabricated.

Required sequence for the owner:

1. Confirm the actual production target and reconcile any development-target notes.
2. Inspect each promoted file and verify the recorded hash.
3. Capture a fresh certifying preflight for the approved window.
4. Capture a completed backup/PITR point and isolated restore result.
5. Fill one approval entry per file with change reference, approver, timestamps and window.
6. Add matching `APPROVED` register entries.
7. Run the controlled single-file migration installer only after the gate passes; never use an unapproved raw push.
8. Re-query the hosted ledger and run post-migration smoke/RLS checks.

### Edge Function deployment package

The existing `supabase/functions/api-gateway/` package is locally prepared and covers 13 prioritized routes using existing RPCs, including service payment-intent creation. It is not a claim that all 287 routes are migrated; coverage is **13/287 implemented, 274 unresolved**. The package includes gateway unit tests, contract tests, route coverage output and a disposable PostgreSQL integration harness. Hosted Edge Function inventory remains empty.

Owner deployment sequence, after explicit approval:

```bash
supabase link --project-ref <OWNER_CONFIRMED_PRODUCTION_REF>
supabase functions deploy api-gateway --no-verify-jwt
supabase functions list
curl -i https://<OWNER_CONFIRMED_PRODUCTION_REF>.supabase.co/functions/v1/api-gateway/api/health
```

The placeholder project ref must be replaced only after owner confirmation. Function secrets must be set through the approved secret manager; no secret values belong in this repository or Cloudflare Pages.

### API runtime decision

The existing Express server depends on Node/Express, `pg`, Nodemailer, filesystem/build assets and provider-specific server modules. It is not directly runnable as a Supabase Edge Function. Supabase Edge Functions/RPC are production-suitable for the already migrated authenticated command/webhook subset, but they cannot transparently host the remaining Express route inventory without additional reviewed migration work. Cloudflare Pages can serve the React frontend and proxy requests; it is not an Express runtime.

Therefore no API origin was invented. The compatible free-first choices are:

- **Supabase Edge Function/RPC gateway:** preferred for migrated routes; no additional hosting service, but requires route coverage and hosted deployment verification.
- **Existing Express runtime on an owner-approved non-GCP host:** compatible with all current Node dependencies, but the provider, quota, cost and operational controls must be explicitly approved. No provider is assumed here.

Until one of these is approved and live-verified, `BOOKOURSPACE_API_ORIGIN` remains unset.

### New deployment-package evidence

```text
deno test --allow-env supabase/functions/api-gateway/gateway.test.ts
17 passed, 0 failed

node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/cloudflare-pages-contract.test.mjs
6 passed, 0 failed

node scripts/generate-no-gcp-edge-coverage.mjs
287 routes; 13 implemented; 274 unresolved
```

### Remaining blockers

- Supabase identity remains **UNCONFIRMED for production** until the owner approves the observed project ref.
- Six R-6 approvals, fresh backup/PITR and isolated restore evidence are absent.
- Hosted Edge Functions are not deployed.
- No production-compatible API origin has been approved or verified.
- Public `/health/live` and `/api/health` currently return 404.
- Cloudflare Pages deployment/DNS routing is not authorized or verified.
- Sandbox identities/provider credentials and live booking/payment/webhook/admin/concurrency tests remain unavailable.

**Final verdict remains: NOT READY / NO-GO.**

## Final enablement evidence — 2026-12-14

### Independently verified Supabase identity

Read-only connected Supabase metadata returned exactly one project:

```text
name: React
project/ref: obkfgxjzlscungkhbyvq
organization: xmdplhsezwoxmoxkciow
region: ap-south-1
status: ACTIVE_HEALTHY
PostgreSQL: 17.11.0.011
URL: https://obkfgxjzlscungkhbyvq.supabase.co
```

This is the independently observed connected project, not an identifier inferred from local environment files. The owner must still confirm that this project is the intended production target before any R-6 or deployment action.

Read-only hosted inventory also returned:

```text
latest hosted migration: 20261213090000 bind_stay_property_listing_ownership
hosted Edge Functions: []
```

Therefore the locally prepared `booking-command` and `admin-command` functions are **not deployed**, and their hosted RPC availability is not certified.

### Public health verification

Read-only HTTPS checks against the current public hostname returned:

```text
GET https://bookourspace.com/health/live -> HTTP 404, server: cloudflare
GET https://bookourspace.com/api/health -> HTTP 404, server: cloudflare
```

This confirms that the current public deployment has no verified API runtime behind those paths. Cloudflare Pages configuration is prepared, but Pages remains only the frontend/proxy boundary; `BOOKOURSPACE_API_ORIGIN` must point to an independently verified non-GCP API runtime before routing can be configured.

### R-6 promotion and recovery package

`node scripts/r6-promotion-proposal.mjs` produced a reviewer-only six-file proposal with hashes, dependency order, and a proposed 103-entry manifest. `node scripts/r6-migration-execution-preflight.mjs` returned structural **PASS** but execution **BLOCKED** because target confirmation, per-file approvals, pending-set promotion, and fresh recovery evidence are absent. The disposable PostgreSQL rehearsal passed 31 checks and the push-token transaction-wrapper validation passed; neither is production backup/PITR or hosted restore evidence.

No approval records were fabricated. The six approval records must be created by the owner/reviewer only after the target, change reference, execution window, certifying preflight and `recovery VERIFIED` evidence are available.

### Unresolved owner decisions

1. Confirm whether `obkfgxjzlscungkhbyvq` is the production Supabase project.
2. Approve the R-6 window and six per-file records after fresh backup/PITR and isolated restore evidence.
3. Approve deployment of the local Edge Function package and verify hosted function inventory afterward.
4. Select and authorize a real non-GCP API runtime compatible with the Express route inventory; Cloudflare Pages alone is insufficient.
5. Authorize Cloudflare deployment/DNS routing and verify both health endpoints.
6. Provide sandbox identities/provider credentials for booking, inventory, Razorpay webhook, admin, concurrency and idempotency tests.

**Final verdict remains: NOT READY / NO-GO.**

## Deployment-readiness validation — 2026-12-14

No new backend surface was added in this round. Deployment preparation was validated locally only.

### Supabase Edge Functions/RPC package

The source package contains `booking-command`, `admin-command`, `register-device-token`, and `send-push-notification`. The command functions use caller JWTs and allowlisted RPC names; no service-role secret is required by the booking/admin façades. The existing database RPCs remain the authority for RLS, role checks, ownership, locking, idempotency and transactional state changes.

The package is **not deployed**. No Supabase project was linked, no hosted function invocation was performed, and no hosted migration was run. A deployment still requires owner approval, the verified production project ref, Edge Function environment configuration, and disposable authenticated test accounts.

### No-GCP API origin architecture

The only approved repository path remains:

```text
Cloudflare Pages frontend -> Pages Function /api/* boundary
                         -> owner-approved HTTPS BOOKOURSPACE_API_ORIGIN
                         -> verified non-GCP API runtime or approved Supabase Edge Function gateway
```

The Pages Function is fail-closed when the origin is absent, rejects non-HTTPS origins, strips `set-cookie`, and does not contain backend credentials. Cloudflare Pages is not treated as the API backend. `BOOKOURSPACE_API_ORIGIN` remains unset because no origin has been independently verified. Therefore public `/api/health` cannot be certified.

### R-6 and recovery evidence

```text
node scripts/r6-migration-execution-preflight.mjs
structuralVerdict: PASS
executionStatus: BLOCKED — OWNER ACTION REQUIRED
```

The preflight identified no structural failures. It confirmed six ordered proposal files, hashes, dependencies and rollback references, but remains blocked by target confirmation, absent per-file approval records, pending-set/manifest promotion, fresh recovery evidence and hosted preconditions.

```text
node scripts/r6-migration-rehearsal.mjs
verdict: PASS
PostgreSQL 17.11 (Homebrew), 31 checks, disposable local database

node scripts/r6-push-wrapper-validate.mjs
verdict: PASS
hostedTouched: false
```

The push-token rehearsal proves the required single-transaction wrapper behavior locally; it is not production backup or restore evidence. `npm run migration:approval` correctly refused execution because no migration approval input was supplied.

### Cloudflare Pages preparation

`wrangler.toml`, `public/_redirects`, `public/_headers`, and the Pages Function are present and locally contract-tested. The Wrangler CLI was not available as a local executable, and no Cloudflare login or deployment was attempted. Owner action is required to authenticate, deploy the already-built `dist`, configure the approved origin secret, and verify HTTPS responses.

### Sandbox E2E and rollback readiness

Local command/RPC contract and failure-path tests remain green, but booking, payment, webhook, and admin tests against a live sandbox require an approved API origin, Supabase test identities, provider sandbox credentials, and explicit permission to perform test writes. No live payment, refund, webhook delivery, hosted concurrency test, or production rollback was executed.

## Owner actions required

1. Confirm the production Supabase project ref, region and migration window; create per-file R-6 approvals and fresh backup/PITR plus isolated restore evidence.
2. Approve and deploy the Edge Functions/RPC package through Supabase’s controlled release process.
3. Supply an approved non-GCP API origin and verify `/health/live` and `/api/health` before setting the Cloudflare Pages secret.
4. Authenticate Cloudflare, deploy Pages, then provide public HTTPS health evidence.
5. Supply disposable authenticated customer/provider/admin test accounts and sandbox payment/webhook credentials; authorize test writes.
6. Run concurrency/idempotency/rollback rehearsal against the approved disposable or staging target and record results.

**Final verdict remains: NOT READY / NO-GO.**

## Production-critical command surfaces — local closure update — 2026-12-14

Added `supabase/functions/admin-command/index.ts` as a separate authenticated façade for the existing authorization-gated admin RPCs:

- `pg_admin_adjust_booking`
- `pg_admin_approve_refund`
- `platform_admin_save_module_settings`

The function reconstructs allowlisted arguments, binds the verified caller ID for actor-based settings changes, forwards the caller JWT to Postgres, and maps authorization failures to `403`. It does not use a service-role key and cannot invoke arbitrary RPC names. Added `tests/admin-command-contract.test.mjs` for these boundaries.

The Razorpay webhook path was not duplicated in Edge Functions: the repository already has signed webhook verification and server-only settlement RPCs. Creating a second unverified event parser would create a split-brain payment path. The existing webhook must be promoted and tested in the approved hosted runtime before payment readiness can be claimed.

Local evidence:

```text
node --test tests/booking-command-contract.test.mjs tests/admin-command-contract.test.mjs tests/backend-runtime-contract.test.mjs tests/cloudflare-pages-contract.test.mjs
9 passed, 0 failed
```

This does not prove Edge Function deployment, hosted RPC availability, live concurrency behavior, webhook delivery, or admin authorization against production data. Those remain NO-GO gates.

## No-GCP / Cloudflare Pages implementation update — 2026-12-14

The repository now contains a no-GCP frontend deployment boundary:

- `wrangler.toml` targets Cloudflare Pages with `dist` as the build output.
- `public/_redirects` preserves SPA routes and routes `/api/*` through the Pages Function boundary.
- `functions/api/[[path]].ts` proxies only to an owner-supplied HTTPS `BOOKOURSPACE_API_ORIGIN`; it returns 503 when unset, rejects non-HTTPS origins, strips upstream `set-cookie`, and never contains database, Supabase service-role, HMAC or payment secrets.
- `public/_headers` disables API caching, applies security headers and permits immutable asset caching.
- `tests/cloudflare-pages-contract.test.mjs` covers the fail-closed proxy and static routing/cache contract.
- `scripts/generate-api-route-map.mjs` generated [BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md](BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md), accounting for **287 unique Express API route registrations** found in the repository. The apparent prior “266” count excluded route aliases/registrations; the generated inventory is the authoritative current count.

The route map classifies public reads separately from server-authoritative booking, payment, webhook, admin, provider, auth and notification mutations. Those mutations are not falsely claimed to be migrated to the browser or Supabase; they require equivalent authenticated Supabase Edge Functions/RPC implementations and regression evidence before the Pages proxy can point at an approved API runtime.

### New local evidence

```text
node scripts/generate-api-route-map.mjs
{"routes":287,"output":"docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md"}

node --test tests/cloudflare-pages-contract.test.mjs
2 passed, 0 failed

npm run lint
PASS

npm run build
PASS — production bundle built; existing >500 kB chunk warnings remain
```

This does not constitute a Cloudflare deployment or live `/api` verification. The Pages secret `BOOKOURSPACE_API_ORIGIN`, an approved non-GCP API runtime, DNS cutover, Supabase Edge Function/RPC promotion and provider credentials remain owner-controlled.

## Backend runtime boundary update — 2026-12-14

The repository already contains server-authoritative Postgres functions for the core transactional paths, including `create_stay_checkout`, `pg_create_booking`, `stay_hold_units`, `pg_create_payment_intent`, and actor-aware cancellation/confirmation. The migration sources enforce authenticated users, role checks, ownership checks, row locking and idempotency at the database boundary. These functions were not changed or executed against a hosted database.

Implemented locally:

- Added `supabase/functions/booking-command/index.ts` as a narrow authenticated Edge Function façade for checkout, PG booking, payment-intent creation and inventory holds.
- The façade accepts only four literal operations, validates and reconstructs the RPC argument object, forwards the caller JWT through the Supabase client, and never accepts an arbitrary RPC name or service-role credential.
- Database authorization remains authoritative because the RPC executes with the caller JWT and `auth.uid()`; the function returns stable non-sensitive errors and does not expose database error text.
- Added `tests/booking-command-contract.test.mjs` covering authentication, allowlisting, argument reconstruction, idempotency-key handling and the absence of service-role credentials.

Evidence:

```text
node --test tests/booking-command-contract.test.mjs tests/cloudflare-pages-contract.test.mjs
4 passed, 0 failed

npm run lint
PASS — TypeScript, ESLint and Supabase CLI guard

npm run build
PASS — production bundle built; existing >500 kB chunk warnings remain
```

This is source-level and local contract evidence only. The Edge Function is not deployed, the hosted RPC ledger was not changed, and no live booking or payment occurred. Admin operations, payment-provider webhooks and notification delivery still require separate server-side handlers and approved hosted integration evidence; the API route inventory is therefore not declared operational.

### Current blocker closure

| Gate | Local status | Production status | Required next action |
|---|---|---|---|
| Server-authoritative booking/inventory/payment command boundary | **Implemented and tested** | Unverified | Deploy the approved Edge Function/RPC package through the owner-approved process and run disposable authenticated tests |
| `BOOKOURSPACE_API_ORIGIN` | **Fail-closed when unset** | **BLOCKED** | Supply and independently verify an approved non-GCP API origin; do not point Pages at a proxy or unverified service |
| R-6 migration | **Package/preflight only** | **BLOCKED** | Confirm target/window, per-file approval, fresh backup/PITR and isolated restore evidence; then obtain explicit migration approval |
| Cloudflare Pages/public `/api/health` | **Configuration only** | **BLOCKED** | Owner-authorized deployment and DNS/routing verification |
| Live booking/payment E2E | **Not run** | **BLOCKED** | Approved sandbox credentials/test accounts and verified API origin |

**Final verdict remains: NOT READY / NO-GO.**
