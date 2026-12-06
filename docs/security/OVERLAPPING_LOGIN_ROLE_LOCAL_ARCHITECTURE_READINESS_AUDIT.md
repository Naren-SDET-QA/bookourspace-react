# Overlapping Login Role — Local Architecture & Implementation Readiness Audit

Date: 2026-11-29  
Scope: local repository and sibling-source inspection only  
Hosted project: `obkfgxjzlscungkhbyvq` (owner-confirmed shared Development/Production)

## Executive summary

The current architecture uses both Supabase JWT authentication and PostgreSQL connectivity:

1. Browser/native clients use `@supabase/supabase-js` with a publishable/anon key and Supabase Auth sessions.
2. The React server uses `BOS_LISTINGS_DATABASE_URL` through a `pg` pool and applies database roles plus JWT claim settings for RLS-protected operations.
3. Server-only Supabase secret/service-role references exist for selected server APIs.

A separate PostgreSQL LOGIN role has no demonstrated security benefit yet. It could reduce sharing of the historical `postgres` credential if it is least-privileged and independently managed, but it could also create a new privileged path or break `SET LOCAL ROLE`, RLS, pooler, backup, or deployment assumptions. The provider incident remains unresolved.

**Final verdict: NO-GO.** Local architecture is conditionally compatible in theory, but implementation readiness is blocked by the unresolved provider incident and missing hosted role, pooler, Cloud Run, backup, CI/CD, and external-consumer evidence.

## Incident status

- Classification: **POSSIBLE WRITE — UNRESOLVED**
- Supabase provider response: **PENDING**
- Cleanup: not attempted
- New Supabase CLI commands: not executed
- Hosted access/database connections: none in this audit
- Previous incident reports: preserved unchanged

The prior CLI incident remains a hard gate. Local binary evidence showed that Supabase CLI v2.117.0 can call `v1.createLoginRole` with `read_only:false` before linked migration inspection. No role identity, privilege set, TTL, or cleanup state is known.

## Local architecture findings

### 1. Database authentication architecture

**VERIFIED locally.** The React server reads `BOS_LISTINGS_DATABASE_URL` and uses a shared `pg.Pool` ([`src/server/venueBookingRepository.ts:29-33`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:29); [`src/server/postgresPool.ts:90-110`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:90)). Pool settings are max 8 connections, 3-second connection timeout, and 10-second idle timeout. Startup validates connectivity and required relations ([`src/server/postgresPool.ts:145-180`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:145)).

The runtime is therefore not purely PostgREST/JWT-based: it has a direct PostgreSQL credential path as well as browser/native Supabase Auth.

### 2. Supabase client initialization

**VERIFIED locally.** [`src/lib/supabaseClient.ts:16-58`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:16) resolves an explicit Supabase URL/project configuration and creates a client with a publishable key. It uses PKCE, persistent sessions, automatic token refresh, and browser-only URL detection. No project is implicitly selected.

The client rejects service-role/secret keys in frontend configuration through [`src/lib/supabaseConfig.ts:139-182`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseConfig.ts:139). This is a useful boundary, but it does not protect server-only environment variables.

### 3. React and Flutter authentication flows

**React: VERIFIED locally.** The React client calls `getSession`, `getUser`, and `onAuthStateChange` ([`src/context/MarketplaceContext.tsx:634-650`](/Users/aa/Downloads/bookourspace-react/src/context/MarketplaceContext.tsx:634)). Email/password and OTP helpers are explicitly disabled; Google sign-in is the supported flow ([`src/lib/supabaseClient.ts:93-117`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:93)). Native callbacks exchange an OAuth code for a session in [`src/mobile/nativeApp.ts:42`](/Users/aa/Downloads/bookourspace-react/src/mobile/nativeApp.ts:42).

**Flutter: UNKNOWN.** Candidate sibling paths exist, including `/Users/aa/Downloads/bookmyspace (5)` and `/Users/aa/Downloads/bookmyspace (1)`, and they contain `supabase_flutter` references. Canonical ownership and production deployment status were not established. No Flutter database credential consumer was confirmed in this audit.

### 4. JWT and session assumptions

**VERIFIED locally, hosted behavior UNKNOWN.** The server's transaction path sets `SET LOCAL ROLE authenticated` or `anon` and sets `request.jwt.claim.sub`, `request.jwt.claim.role`, and `request.jwt.claims` ([`src/server/venueBookingRepository.ts:46-54`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:46)). RLS functions therefore depend on both database role identity and request claim state. A replacement LOGIN role must be able to use this path without inheriting bypass-RLS or administrative privileges.

### 5. RLS dependencies in local SQL

**VERIFIED locally.** [`supabase/schema_and_rls.sql`](/Users/aa/Downloads/bookourspace-react/supabase/schema_and_rls.sql:20) and later sections define policies targeted at `anon`/`authenticated`, helper functions, and SECURITY DEFINER functions. Local development scaffolding creates `anon`, `authenticated`, and `service_role` roles and grants `auth.uid()`/`auth.role()` execution ([`scripts/dev-with-stays-db.sh:41-56`](/Users/aa/Downloads/bookourspace-react/scripts/dev-with-stays-db.sh:41)).

This proves local design dependencies only. It does not prove the hosted current role memberships, ownership, default privileges, or ability of a future LOGIN role to switch roles.

### 6. Edge Function database access

**UNKNOWN for this repository.** No `supabase/functions` source tree was found in the primary React repository during this audit. The sibling Flutter-oriented repositories contain Edge Function source using Supabase clients and service-role keys by environment reference, but they are not confirmed as the canonical BookOurSpace production source. Edge Functions therefore cannot be treated as inventoried consumers.

### 7. Service-role key references

**VERIFIED locally as references; values not read.** [`server.ts:1894-1920`](/Users/aa/Downloads/bookourspace-react/server.ts:1894) reads `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` for server-only media/account APIs. Cloud Run maps `SUPABASE_SECRET_KEY` from Secret Manager ([`deploy/cloudrun/service.yaml:90-94`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:90)). No values were accessed. These keys are separate from PostgreSQL LOGIN credentials and must not be replaced by an application database role.

### 8. Connection pooling assumptions

**PARTIALLY VERIFIED locally.** The application has one shared `pg` pool with bounded size/timeouts ([`src/server/postgresPool.ts:90-110`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:90)). The transaction path uses `SET LOCAL ROLE`, which is transaction-scoped and sensitive to pooler mode and connection reuse. Direct/session pooler username behavior is documented in deployment scripts, but custom replacement-role behavior is not locally or hosted verified.

### 9. Cloud Run configuration

**VERIFIED locally as configuration references; deployed state UNKNOWN.** [`deploy/cloudrun/service.yaml:63-94`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:63) configures project variables, publishable key, database URL from Secret Manager, and server-only secret references. Startup/liveness probes and a max instance count are configured earlier in the file. Actual revision, secret version, service account, runtime role, and reconnect behavior require hosted inspection.

### 10. External database consumers

**PARTIALLY VERIFIED locally.** Known references include `BOS_LISTINGS_DATABASE_URL`, historical `BOS_HOSTED_DATABASE_URL`, `BOS_MUMBAI_DATABASE_URL`, `BOS_DEV_DATABASE_URL`, backup variables, migration tooling, and the sibling Capacitor worktree. Canonical Flutter, Edge Functions, scheduled jobs, third-party integrations, and external operator processes remain UNKNOWN/BLOCKED.

## Existing authentication design

| Layer | Current identity | Evidence | Status |
|---|---|---|---|
| Browser React | Supabase publishable/anon key + Supabase Auth JWT/session | `src/lib/supabaseClient.ts:46-58` | VERIFIED locally |
| Native app | Supabase Auth OAuth callback/session exchange | `src/mobile/nativeApp.ts:42` | VERIFIED locally for React/Capacitor source |
| React server auth | Supabase project config + bearer/session-derived identity | `server.ts:1894-1920`, auth helpers | PARTIALLY VERIFIED |
| React server database | PostgreSQL URL + `pg` pool + `SET LOCAL ROLE` + claims | `src/server/venueBookingRepository.ts:46-54` | VERIFIED locally |
| Server privileged APIs | Server-only Supabase secret/service-role reference | `server.ts:1909-1920` | VERIFIED as reference; runtime use UNKNOWN |
| Database authorization | RLS policies for `anon`/`authenticated` plus SECURITY DEFINER functions | `supabase/schema_and_rls.sql` | VERIFIED locally; hosted state UNKNOWN |

## Three-design comparison

| Design | Security boundary | RLS/pooling | Secret/operations | Compatibility and risk |
|---|---|---|---|---|
| A. Existing Supabase Auth + shared PostgreSQL credential | JWT controls client access; database credential is a broad server trust boundary | Existing `SET LOCAL ROLE` and claims path is known locally; shared credential exposure is a major risk | One database credential is operationally simple but historically exposed; backups/migrations may share it | Lowest migration risk, highest blast radius if credential is broad or exposed |
| B. Separate PostgreSQL LOGIN roles | Dedicated runtime identity can reduce blast radius if least-privileged; introduces another credential and membership boundary | Must preserve `SET LOCAL ROLE`, claims, RLS, pooler username/session behavior, and function grants | Requires separate secret, rotation, audit, backup/migration identities, and consumer updates | Potential security improvement, but no demonstrated benefit until hosted grants/pooler/RLS are verified; can cause outage or privilege drift |
| C. Application-level authorization without additional LOGIN roles | Keeps database identity centralized; application authorization and Supabase JWT remain primary controls | Avoids custom pooler-role compatibility, but does not reduce shared database credential exposure | Simplifies operations and preserves current connection path; requires strong secret containment and least privilege at existing role | Lowest architectural change, but does not resolve the historical shared-credential exposure by itself |

### Assessment

Separate LOGIN roles do **not** provide a demonstrated benefit from local evidence alone. Their benefit is conditional: reducing credential blast radius and separating runtime from administrative access. That benefit exists only if the role is least-privileged, does not bypass RLS, works through the selected pooler, and every consumer is migrated and verified. Otherwise Design C may be safer operationally while the existing credential is contained through approved secret management and provider remediation.

## Eight-area compatibility status

| Area | Status | Local conclusion |
|---|---|---|
| PostgreSQL grants/memberships/ownership | UNKNOWN/BLOCKED | SQL dependencies are known; hosted catalog is unavailable and incident is unresolved. |
| RLS/JWT behavior | PARTIALLY VERIFIED | Local policy and claim assumptions are explicit; hosted equivalence is unverified. |
| Connection pooler | PARTIALLY VERIFIED | Pool size and transaction-scoped role switching are known; custom-role behavior is unverified. |
| Cloud Run | PARTIALLY VERIFIED | Manifest references are known; deployed revision and secret version are unavailable. |
| Backup/restore | PARTIALLY VERIFIED | Local guarded procedures exist; role requirements and hosted recovery evidence are unavailable. |
| CI/CD | PARTIALLY VERIFIED | Local CI runs tests/build/security checks; organization secrets and deployment consumers are unknown. |
| Supabase CLI | BLOCKED | Provider incident is unresolved; no CLI commands are permitted. |
| External consumers | UNKNOWN/BLOCKED | React references are known; canonical Flutter/Edge/scheduled/third-party consumers are not established. |

## Implementation readiness checklist

| Gate | Requirement | Status |
|---|---|---|
| Incident | Provider response confirms createLoginRole outcome, identity, TTL, privileges, and cleanup | **BLOCKED / PENDING** |
| Hosted roles | Current role attributes, memberships, ownership, grants, and default privileges | **BLOCKED** |
| RLS/JWT | Approved representative hosted behavior without customer-data exposure | **BLOCKED** |
| Pooler | Custom-role username, pooling mode, `SET LOCAL ROLE`, and reconnect behavior | **BLOCKED** |
| Cloud Run | Revision, service account, secret references/version, and health evidence | **BLOCKED** |
| Backup/PITR | Retention, RPO/RTO, encrypted recovery evidence, and separate backup identity | **BLOCKED** |
| CI/CD | Migration/deployment identities and secret references inventoried | **UNKNOWN/BLOCKED** |
| External consumers | Flutter, React worktrees, Edge Functions, schedules, integrations, and operators inventoried | **UNKNOWN/BLOCKED** |
| Security review | Least privilege, no bypass-RLS, no unsafe ownership/membership, redacted evidence | **NOT STARTED** |
| Independent approval | Owner and independent reviewer approve implementation design and staged rollout | **NOT AUTHORIZED** |

## Outstanding provider dependencies

- Supabase support response to [`OVERLAPPING_LOGIN_ROLE_PROVIDER_ESCALATION.md`](/Users/aa/Downloads/bookourspace-react/docs/security/OVERLAPPING_LOGIN_ROLE_PROVIDER_ESCALATION.md) is pending.
- No provider-side confirmation exists for whether the temporary CLI role was created, its grants, expiry, or cleanup.
- No hosted role/grant/RLS/pooler/Cloud Run/backup/CI/CD/external-consumer evidence is available.
- No cleanup or rollback is authorized or attempted.

## Final decision

**NO-GO.** Do not create, modify, delete, or rotate PostgreSQL LOGIN roles. Do not invalidate the historical credential. Do not run Supabase CLI linked database commands. Preserve the incident as **POSSIBLE WRITE — UNRESOLVED** until authoritative provider evidence and the implementation checklist are complete.

## Safety and validation scope

This audit used local repository and sibling-source inspection only. No Supabase CLI, hosted API, database connection, credential access, migration, role operation, RLS change, deployment, infrastructure change, or application-code change occurred. The seven previous reports were not modified.

