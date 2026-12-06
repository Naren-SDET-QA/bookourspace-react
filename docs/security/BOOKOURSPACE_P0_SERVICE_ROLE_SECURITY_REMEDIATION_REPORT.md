# BookOurSpace P0 Service-Role Security Remediation Report

## Executive result

Local source inspection found no concrete, locally verifiable service-role credential exposure. No application or infrastructure source was changed. The remaining risk is verification of deployed configuration and external consumers, not an established browser leak.

The unresolved LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**. No hosted Supabase resource was contacted.

## Usage inventory

| Location | Environment | Observed use | Exposure classification |
|---|---|---|---|
| `server.ts:1913,1919` | Server runtime | Reads `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` into server configuration | Server-only by source review; deployed exposure NOT VERIFIED |
| `src/server/accountClosureApi.ts:4-8,25-50` | Server HTTP handler | Uses the server key for `close_account_server` only after Auth-verified identity and recent `auth_time` checks | No secret value returned or logged; authorization is locally evidenced |
| `src/server/mediaValidationApi.ts:25-45,59-77,80-115` | Server HTTP handler | Uses the server key for metadata/object validation; database transaction is read-only and sets authenticated claims | No browser key exposure found; deployed behavior NOT VERIFIED |
| `deploy/cloudrun/service.yaml:90-94` | Cloud Run manifest | Maps `SUPABASE_SECRET_KEY` from Secret Manager at runtime | Secret payload and deployed revision NOT VERIFIED |
| `deploy/env.production.example:38-45` | Configuration template | Declares server-only secret placeholders | No secret value present |
| `src/lib/supabaseConfig.ts:139-182` | Browser build | Rejects `sb_secret_` and service-role JWT-like keys; browser resolver accepts publishable configuration only | Defensive check verified locally |
| `deploy/cloudrun/verify-deployment-config.py:43-50,69-75` | Deployment audit | Checks Secret Manager references and rejects VITE-prefixed secret configuration | Static guard passed |
| `supabase/tests/realtime-local-supabase.e2e.mjs:233` | Local test harness | Uses a local service key for isolated-stack administration | Test-only reference; hosted use NOT VERIFIED |
| SQL migrations containing `service_role` grants/policies | Database role metadata | Role grants/policy clauses, not credential material | Requires hosted privilege verification; not an exposed secret |

No primary-repository `supabase/functions` source tree was found, so Edge Function service-role usage is UNKNOWN rather than assumed safe.

## Classification and findings

### Verified

- Service-role values are referenced by server-side code and a Cloud Run runtime Secret Manager mapping, not by a `VITE_` browser variable.
- Browser configuration rejects service-role-shaped keys and `sb_secret_` keys.
- Account closure requires a server-verified identity and a recent authentication event before invoking the privileged RPC.
- Media validation uses a read-only transaction and does not log the server key.
- Deployment configuration checks passed and the production build completed.
- No source-level service-role exposure or secret logging defect was established.

### Not verified / blocked

- Cloud Run deployed revision, active Secret Manager version, IAM access, and runtime environment cannot be verified locally.
- CI/CD secret payloads and deployment-time environment cannot be inspected without external access.
- Edge Functions and external consumers are absent from this repository inventory.
- Hosted RLS, grants, service-role privileges, and the provider-side LOGIN-role incident remain unverified.

Accordingly, AUTH-03 remains **PARTIALLY VERIFIED / OPEN**. This phase produced no justified source remediation. The prior AUTH findings retain their previous statuses; this report does not close them.

## Validation

- `npm run lint`: PASS (`tsc --noEmit`).
- `npm run build`: PASS; emitted only a pre-existing-style chunk-size warning for chunks over 500 kB.
- `python3 deploy/cloudrun/verify-deployment-config.py`: PASS.
- Focused Node tests: 14 tests passed; 2 test files failed to load because Node could not resolve extensionless TypeScript imports (`src/server/supabaseGoogleIdentity` and `src/lib/supabaseClient`). This is an existing test-runner/module-resolution issue, not a suppressed assertion.
- `scripts/check-google-oauth.mjs`: NOT RUN successfully in the first invocation because it was mistakenly invoked through Bash; no repository change resulted. It must be run with Node in a follow-up validation if needed.
- `git diff --check`: PASS.

## Changes and rollback

Only this report was added. No source, migration, policy, infrastructure, credential, or hosted resource changed. Rollback is limited to removing this documentation file; no application rollback is required.

## Required next evidence

1. Inspect deployed Cloud Run revisions and Secret Manager bindings without retrieving payloads.
2. Inventory CI/CD and Edge Function deployment environments.
3. Obtain provider evidence for hosted role/grant state and the unresolved LOGIN-role incident.
4. Re-run the focused server tests under the repository’s supported TypeScript-aware test command.

