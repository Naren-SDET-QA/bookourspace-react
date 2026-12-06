# BookOurSpace Authentication & Authorization Security Audit

Date: 2026-11-29  
Scope: local React repository, local SQL/configuration, and available sibling-source inspection only  
Hosted access: none

## Final security verdict

**NO-GO for production security sign-off.**

The repository has meaningful controls: Supabase Auth with PKCE, server verification of Google/Supabase identity, RLS-oriented database transactions, strict frontend key validation, and server-only secret references. However, several high-impact properties remain unproven locally or depend on hosted state: complete RLS coverage, exact server authorization on every route, Edge Function ownership, Flutter parity, service-role execution boundaries, refresh-token lifecycle, and the unresolved Supabase CLI login-role incident.

This is an audit, not a remediation. No source, SQL, policy, credential, hosted resource, or infrastructure was changed.

## Incident preservation

- LOGIN-role incident: **POSSIBLE WRITE — UNRESOLVED**.
- Supabase provider response: **PENDING**.
- No cleanup or rollback attempted.
- No Supabase CLI, hosted API, database connection, credential retrieval, migration, or role operation performed during this audit.

## Architecture overview

BookOurSpace uses two authorization planes:

1. Browser/native clients use `@supabase/supabase-js` with a publishable/anon key and Supabase Auth sessions.
2. The React server uses a PostgreSQL connection URL through a shared `pg` pool, then sets database roles and request JWT claims before RLS-protected queries.

The server also references a server-only Supabase secret/service-role key for selected operations. Cloud Run maps the database URL and server-only secret through Secret Manager. These identities must remain separate.

## React authentication and session handling

### Verified controls

- [`src/lib/supabaseClient.ts:16-58`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:16) requires explicit Supabase configuration and creates the client with PKCE, persistent sessions, automatic token refresh, and browser-only URL detection.
- [`src/lib/supabaseClient.ts:74-86`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:74) uses `auth.getUser()` for authenticated operations and `auth.getSession()` for session retrieval.
- [`src/context/MarketplaceContext.tsx:634-650`](/Users/aa/Downloads/bookourspace-react/src/context/MarketplaceContext.tsx:634) hydrates sessions and subscribes to `onAuthStateChange`.
- Password and OTP helpers are disabled in [`src/lib/supabaseClient.ts:93-117`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:93); Google sign-in is the intended flow.
- Native OAuth code exchange is explicit in [`src/mobile/nativeApp.ts:42`](/Users/aa/Downloads/bookourspace-react/src/mobile/nativeApp.ts:42).
- The client sends the stored authoritative application token as a Bearer header in [`src/lib/supabaseClient.ts:712-728`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:712).

### Risks and gaps

**P1 — Token/session lifecycle not fully proven.** The code persists sessions and refreshes tokens, but repository inspection does not establish refresh-token revocation, reuse detection, maximum session age, logout invalidation across devices, or response behavior after account suspension. These require focused local tests and authorized hosted Auth configuration evidence.

**P1 — Multiple session authorities.** The browser uses Supabase sessions while application APIs also use an authoritative application session token. [`src/lib/supabaseClient.ts:756-790`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:756) exchanges a Supabase/Google token for an application session. This is defensible, but stale-token precedence, logout synchronization, and token audience/issuer validation must be tested across every route.

**P2 — Browser storage exposure.** The application stores authoritative session material in browser storage by design ([`src/lib/supabaseClient.ts:701-706`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:701)). Any XSS or compromised same-origin script could access it. The repository has security controls, but no complete CSP/XSS assessment was performed here.

## Flutter authentication and session handling

**Status: UNKNOWN/PARTIALLY VERIFIED.** Candidate Flutter repositories `/Users/aa/Downloads/bookmyspace (5)` and `/Users/aa/Downloads/bookmyspace (1)` contain `supabase_flutter`, auth repositories, route guards, and Edge Functions. They are not proven to be the canonical BookOurSpace production Flutter source.

Observed candidate patterns include `authStateChanges()` and role-based route gating. One candidate contains debug/test account references and owner/admin role checks; these require provenance and release-build review before being considered production controls. No Flutter build, runtime, token-storage review, or cross-platform authorization test was run.

Required evidence: canonical repository identity, production configuration, secure token storage, refresh/logout behavior, deep-link validation, admin/provider route enforcement, and parity tests against the React/server authorization contract.

## JWT validation and server authorization

### Verified local mechanisms

- Supabase access tokens are sent to server endpoints as Bearer tokens ([`src/lib/supabaseClient.ts:756-774`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:756)).
- The server calls Supabase identity verification helpers before trusting user identity ([`src/server/supabaseGoogleIdentity.ts:24-51`](/Users/aa/Downloads/bookourspace-react/src/server/supabaseGoogleIdentity.ts:24)).
- Admin APIs use server-side authorization helpers and Super Admin scope checks, for example [`src/server/platformApi.ts:127-165`](/Users/aa/Downloads/bookourspace-react/src/server/platformApi.ts:127).
- The server rejects missing/invalid configuration rather than silently selecting an implicit project through [`src/lib/supabaseConfig.ts:205-244`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseConfig.ts:205).

### Gaps

**P1 — Route-wide authorization coverage is not proven.** The repository contains many route modules with different actor/role checks. A static search cannot prove every state-changing endpoint verifies the correct user, tenant, role, account status, freshness, and resource ownership. An endpoint inventory with negative tests is required.

**P1 — JWT validation configuration is not independently demonstrated.** The source passes access tokens to Supabase verification, but hosted issuer/audience/key rotation behavior and failure-mode tests were not executed. Do not treat decoded client claims or local role state as authorization proof.

**P2 — Caller-controlled role hints require continued scrutiny.** The client sends requested roles and routing hints, but comments indicate they are presentation hints. This is safe only if every server authorization decision ignores those hints and uses verified profile/session state. That invariant needs route-level tests.

## RLS policy coverage

**Status: PARTIALLY VERIFIED locally; hosted coverage UNKNOWN.** [`supabase/schema_and_rls.sql`](/Users/aa/Downloads/bookourspace-react/supabase/schema_and_rls.sql:20) and migrations define role-targeted policies, `auth.uid()`/`auth.role()` dependencies, and SECURITY DEFINER functions. Local security harnesses previously passed Auth/Storage/Reatime isolation assertions, but those prove disposable local-stack behavior only.

The server database path explicitly sets `LOCAL ROLE authenticated`/`anon` and request claims ([`src/server/venueBookingRepository.ts:46-54`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:46)). Other server repositories set `service_role` claims for trusted operations, such as [`src/server/stayPayments.ts:197-203`](/Users/aa/Downloads/bookourspace-react/src/server/stayPayments.ts:197). This creates a strong trust boundary around the server and makes the database connection credential highly sensitive.

**P1 — Trusted server bypass surface.** Any route-level authorization mistake combined with service-role claim execution could bypass ordinary RLS. The code contains route-specific checks, but a complete proof requires negative tests for every trusted operation and verification that the database login cannot independently bypass RLS.

**P2 — Policy drift risk.** The repository contains rollback/hardening and default-privilege artifacts. Migration order, hosted migration state, and policy parity remain unresolved because the LOGIN-role incident blocks hosted inspection.

## Edge Function authorization

**Status: UNKNOWN for the primary React repository.** No `supabase/functions` source tree was found in the primary repository during this audit. Candidate sibling Flutter repositories contain Edge Function code that forwards the caller Authorization header to a Supabase client and uses service-role environment references. Those repositories are not confirmed canonical production source.

Risks requiring review if those functions are deployed:

- service-role clients must never be reachable without explicit caller authentication and resource authorization;
- webhook functions must verify provider signatures before privileged writes;
- account deletion must bind the requested user to the authenticated user;
- payment/refund functions must enforce ownership, idempotency, and trusted server-side amounts;
- CORS, JWT verification mode, and function-level role checks must be explicit.

No Edge Function deployment or hosted function configuration was inspected.

## Service-role key exposure

**P1 — Server-only secret boundary requires deployment verification.** [`server.ts:1909-1920`](/Users/aa/Downloads/bookourspace-react/server.ts:1909) reads `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` for server-only APIs. [`deploy/cloudrun/service.yaml:90-94`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:90) maps a secret reference into runtime configuration. The frontend configuration validator rejects service-role keys ([`src/lib/supabaseConfig.ts:150-166`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseConfig.ts:150)).

Remaining risks: actual deployed revision, secret version, logs, source maps, CI variables, crash reports, and external function environments were not inspected. No secret values were read. Service-role keys must not be placed in `VITE_` variables, browser bundles, Flutter assets, test fixtures, or logs.

## PostgreSQL credential usage

**P0 — Historical credential incident remains open.** The server uses `BOS_LISTINGS_DATABASE_URL` in a shared PostgreSQL pool ([`src/server/postgresPool.ts:90-110`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:90)). The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED** and provider response is **PENDING**. No new database role should be created and no old credential should be invalidated.

The database role is not a substitute for Supabase JWT authentication. A PostgreSQL LOGIN role authenticates the server connection; it does not establish end-user identity. End-user identity still depends on verified tokens, explicit claim setup, route authorization, and RLS.

## Refresh-token and session lifecycle assessment

| Control | Finding | Status |
|---|---|---|
| PKCE | Enabled in client | VERIFIED locally |
| Persistent sessions | Enabled | VERIFIED locally; storage threat remains |
| Auto refresh | Enabled | VERIFIED locally; revocation behavior untested |
| URL session detection | Browser only; native callback exchanged explicitly | VERIFIED locally |
| Logout | Calls Supabase sign-out; application-token invalidation across devices not proven | PARTIALLY VERIFIED |
| Suspension/blocking | Client/server checks exist | PARTIALLY VERIFIED; race/freshness tests needed |
| Refresh-token reuse/revocation | No complete local or hosted evidence | UNKNOWN |
| Maximum session age/device limits | No complete evidence | UNKNOWN |

## Cross-platform authorization consistency

React has server-authoritative APIs and PostgreSQL-backed authorization. Flutter candidates appear to use Supabase clients and role-based route gating, but canonical source and deployment are unresolved. The principal risk is UI-level role gating diverging from server/RLS enforcement. Every privileged action must be authorized again at the server/database/function boundary; a hidden route or local role must never be the control.

## CI/CD and runtime secrets

- `.github/workflows/ci.yml` runs tests, local safety checks, lint, build, secret scanning, and browser E2E; it does not prove organization-level workflow or environment-secret safety.
- Cloud Run references `BOS_LISTINGS_DATABASE_URL`, `SUPABASE_SECRET_KEY`, and other Secret Manager entries in [`deploy/cloudrun/service.yaml:80-94`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:80).
- Actual secret versions, deployed revisions, GitHub environment secrets, release logs, and runtime logs were not inspected.
- The unresolved CLI incident prohibits further linked Supabase CLI use until provider reconciliation.

## Risk-ranked findings

| ID | Severity | Finding | Evidence/status |
|---|---|---|---|
| AUTH-01 | P0 | Historical database credential / possible CLI role write remains unresolved | Incident reports; provider response pending |
| AUTH-02 | P1 | Complete route-level authorization and trusted service-role operation coverage is not proven | Many route-specific checks; no exhaustive negative-test matrix |
| AUTH-03 | P1 | Deployed service-role/database secret exposure and revision state are unverified | Cloud Run manifest only; no hosted inspection |
| AUTH-04 | P1 | Flutter and Edge Function canonical production security posture is unresolved | Candidate source only; ownership/deployment unknown |
| AUTH-05 | P1 | Hosted JWT issuer/audience, RLS parity, and pooler behavior are unverified | Local SQL/source only |
| AUTH-06 | P2 | Persistent browser session material increases XSS impact | `src/lib/supabaseClient.ts:701-706` |
| AUTH-07 | P2 | Refresh-token revocation, session-age, and cross-device logout evidence is incomplete | Local source does not establish provider settings |

## Recommended remediation plan

1. Preserve and close the provider-side LOGIN-role incident through authoritative Supabase evidence before any role or credential action.
2. Build a complete route authorization inventory with unauthenticated, cross-user, wrong-role, suspended-user, and stale-session tests.
3. Verify deployed secret references, revision provenance, logging redaction, and frontend bundle exclusion using approved non-secret metadata.
4. Confirm canonical Flutter and Edge Function repositories and audit their JWT, service-role, webhook, and resource-ownership checks.
5. Complete local refresh/logout/session-expiry tests and cross-platform authorization contract tests.
6. Reconcile local migrations and RLS policy coverage only in disposable local environments until hosted approval exists.
7. Perform an independent security review of trusted server operations that set `service_role` claims.
8. Only after all evidence passes, decide between credential containment with the existing role and a separately approved least-privilege LOGIN-role design.

## Implementation priorities

- **P0:** incident closure, credential containment, no new role creation or invalidation.
- **P1:** route authorization matrix, service-role boundary, Cloud Run/CI secret verification, canonical Flutter/Edge inventory, hosted JWT/RLS evidence.
- **P2:** refresh-token/session lifecycle tests, browser-storage/XSS hardening review, cross-platform contract tests.
- **P3:** documentation and operational monitoring improvements after security gates pass.

## Conclusion

The architecture combines Supabase JWT authentication, application sessions, PostgreSQL credentials, RLS, and server-trusted service-role execution. The design can be secured, but local evidence does not establish production authorization correctness or prove a separate LOGIN role is safe or beneficial. Maintain **NO-GO**, preserve **POSSIBLE WRITE — UNRESOLVED**, and keep the provider response **PENDING**.

