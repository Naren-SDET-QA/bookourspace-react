# BookOurSpace Security Remediation Master Plan

Date: 2026-11-29  
Scope: planning only; local repository evidence  
Incident status: **POSSIBLE WRITE — UNRESOLVED**  
Provider response: **PENDING**

## Executive summary

The authentication audit found a mixed architecture: Supabase JWT/Auth sessions for browser/native clients, an application session layer for React APIs, PostgreSQL connectivity through a shared `pg` pool, RLS-backed database authorization, and server-only Supabase secret/service-role references.

The immediate priority is containment and evidence, not implementation. The unresolved Supabase CLI login-role incident blocks hosted verification and any PostgreSQL LOGIN-role change. The plan below separates confirmed repository facts from verification gaps and proposes remediation only after the relevant evidence and approvals exist.

**Current recommendation: NO-GO for production remediation execution.**

## Consolidated findings register

| ID | Priority | Component | Evidence | Risk / impact | Root cause | Dependencies / verification |
|---|---|---|---|---|---|---|
| AUTH-01 | P0 | Supabase CLI / PostgreSQL credential | [`OVERLAPPING_LOGIN_ROLE_CLI_SAFETY_INCIDENT_REPORT.md:9-13`](/Users/aa/Downloads/bookourspace-react/docs/security/OVERLAPPING_LOGIN_ROLE_CLI_SAFETY_INCIDENT_REPORT.md:9); CLI v2.117.0 binary contains `createLoginRole(... read_only:false)` | Possible temporary hosted role or privilege change; incident scope and customer-data risk unknown | Passwordless linked CLI path can mint a provider-managed login role | Provider audit response, role identity/TTL/grants/cleanup; no CLI or cleanup action permitted |
| AUTH-02 | P1 | React route authorization | [`src/server/platformApi.ts:127-165`](/Users/aa/Downloads/bookourspace-react/src/server/platformApi.ts:127); many route-specific checks | Missing or inconsistent check could expose admin/provider operations or cross-tenant data | Authorization is distributed across route modules | Build exhaustive route inventory and negative tests for unauthenticated, wrong-role, wrong-owner, suspended, stale-session callers |
| AUTH-03 | P1 | Trusted service-role execution | [`src/server/stayPayments.ts:197-203`](/Users/aa/Downloads/bookourspace-react/src/server/stayPayments.ts:197); [`src/server/postgresPool.ts:90-110`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:90) | Route mistake plus trusted DB claims could bypass ordinary RLS | Server reuses a database pool while setting `service_role` claims for trusted paths | Review every trusted operation, require explicit server authorization, and test denial paths; hosted role state remains blocked |
| AUTH-04 | P1 | Cloud Run secrets | [`deploy/cloudrun/service.yaml:80-94`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:80) | Secret version/revision drift or logging exposure could leak DB/service credentials or break recovery | Runtime secret references are configured but deployed state is unverified | Read-only revision/secret-reference evidence; no payload access |
| AUTH-05 | P1 | Flutter / Edge Functions | Candidate sources only; canonical production source not established | Platform-specific authorization could diverge or privileged functions could trust UI claims | Multiple repositories and deployment ownership unresolved | Confirm canonical repositories/deployments, audit JWT/resource ownership/signature checks |
| AUTH-06 | P1 | JWT validation / RLS | [`src/server/supabaseGoogleIdentity.ts:24-51`](/Users/aa/Downloads/bookourspace-react/src/server/supabaseGoogleIdentity.ts:24); [`supabase/schema_and_rls.sql:20`](/Users/aa/Downloads/bookourspace-react/supabase/schema_and_rls.sql:20) | Invalid/stale tokens or policy drift could permit unauthorized access | Hosted issuer/audience/key rotation and complete policy coverage unverified | Local negative tests plus approved hosted metadata/behavior evidence |
| AUTH-07 | P2 | Session lifecycle | [`src/lib/supabaseClient.ts:46-58`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:46); [`src/context/MarketplaceContext.tsx:634-650`](/Users/aa/Downloads/bookourspace-react/src/context/MarketplaceContext.tsx:634) | Refresh/revocation/logout gaps extend compromise window | Persistent sessions and auto-refresh are enabled; provider settings/tests incomplete | Local expiry/logout tests and approved Auth configuration evidence |
| AUTH-08 | P2 | Browser token storage | [`src/lib/supabaseClient.ts:701-728`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:701) | XSS or same-origin compromise can access stored application token | Browser storage is used for authoritative session material | CSP/XSS review, token lifetime reduction, and safe storage decision; no claim of exploit without testing |
| AUTH-09 | P1 | PostgreSQL credential separation | [`src/server/venueBookingRepository.ts:29-54`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:29) | Shared/exposed credential has large blast radius; replacement role may break RLS/pooler | Runtime, migration, backup, and CLI identities are not fully separated | Resolve incident, inventory consumers, verify grants/pooler/RLS/backup before design approval |

## Target security architecture

1. Supabase Auth remains the end-user identity provider; clients use only publishable/anon credentials.
2. React and Flutter clients send verified sessions/tokens; local UI roles are presentation state only.
3. Every privileged API performs server-side identity, account-status, role, resource-ownership, and freshness checks.
4. PostgreSQL RLS remains a database backstop; server trusted operations are narrowly scoped and separately reviewed.
5. Server-only Supabase secret/service-role credentials remain in approved secret stores and never enter client bundles, `VITE_` variables, logs, or test fixtures.
6. Runtime, migration, backup/recovery, and provider CLI identities are separate unless evidence proves a narrower safe arrangement.
7. A separate PostgreSQL LOGIN role is optional, not assumed. It may proceed only after the provider incident closes and hosted grants, pooler behavior, RLS, and all consumers are verified.

## Remediation workstreams

### WS-0 — Incident containment and provider evidence (P0 / BLOCKED)

Current behavior: CLI v2.117.0 may call `v1.createLoginRole` with `read_only:false` during linked database commands.

Target: authoritative provider response covering request receipt, result, role identity, grants, TTL, cleanup, and other changes.

Required changes: none until evidence arrives. Prohibit linked CLI database commands and role cleanup.

Benefit: establishes incident scope before any new credential or role action.

Regression/rollback: none; preserve all evidence and do not attempt self-remediation.

Testing: provider audit evidence review only.

### WS-1 — React route authorization (P1)

Current behavior: authorization is distributed among route modules and helpers; client calls attach application/session headers.

Target: one documented authorization contract with centralized authentication extraction and explicit checks for role, account status, resource ownership, tenant/business scope, and sensitive-operation freshness.

Required changes: inventory routes first; then consolidate or wrap checks without weakening existing RLS. Add deny-by-default tests.

Benefit: reduces privilege-escalation and cross-tenant authorization drift.

Regression risks: legitimate provider/admin workflows may be rejected; rollback must be route-versioned and reversible.

Testing: unauthenticated, invalid JWT, expired/stale token, wrong role, wrong owner, suspended user, cross-business, replay, and successful authorized cases.

### WS-2 — Trusted service-role boundaries (P1)

Current behavior: trusted server paths set `service_role` claims in transactions, for example [`src/server/stayPayments.ts:197-203`](/Users/aa/Downloads/bookourspace-react/src/server/stayPayments.ts:197).

Target: explicit allowlisted trusted operations with independent server authorization and audit logging; no client-controlled path can select `service_role`.

Required changes: inventory every `service_role` claim assignment, map its caller checks, narrow SQL/RPC permissions where possible, and add negative tests.

Benefit: limits the impact of a route bug or forged client role.

Regression risks: payments, account closure, booking settlement, and admin workflows may fail if checks are too strict.

Testing: direct route calls, forged role/body fields, cross-user IDs, replayed requests, and database denial tests.

### WS-3 — Cloud Run secret management (P1 / hosted evidence blocked)

Current behavior: Cloud Run references database and server-only secrets by Secret Manager name/version alias ([`deploy/cloudrun/service.yaml:80-94`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:80)).

Target: secret payloads never appear in source, CI logs, images, browser variables, or diagnostics; revisions and secret versions are auditable and rollbackable.

Required changes: verify deployed metadata read-only, rotate only after incident closure, stage revisions, and confirm health before traffic changes.

Benefit: limits credential exposure and supports controlled rollback.

Regression risks: missing/incorrect secret version can prevent startup or database access.

Testing: static secret scans, image/bundle scans, non-secret revision inspection, startup/health checks in an approved environment.

### WS-4 — Flutter authentication and authorization (P1 / canonical source blocked)

Current behavior: candidate Flutter repositories use `supabase_flutter`, auth streams, and route gating; canonical production source is unresolved.

Target: Flutter uses the same token, role, account-status, ownership, and server-authorized operation contract as React.

Required changes: identify canonical repository, remove debug/test accounts from release paths, centralize permission policy, and ensure privileged actions call protected server APIs.

Benefit: prevents platform-specific authorization bypass.

Regression risks: existing mobile deep links and offline behavior may change.

Testing: token expiry, logout, deep-link replay, wrong-role routes, cross-user resources, release-build secret scan, and parity matrix against React.

### WS-5 — Edge Function authorization (P1 / source/deployment blocked)

Current behavior: no confirmed Edge Function tree exists in the primary repository; sibling candidates use Supabase clients and service-role environment references.

Target: every function explicitly validates caller JWT, ownership/tenant scope, webhook signature, idempotency, and server-side amounts before privileged writes.

Required changes: identify canonical functions/deployments, audit auth headers/CORS/service-role use, and add function-level negative tests.

Benefit: protects privileged backend operations outside React.

Regression risks: webhooks and payment flows can reject legitimate provider callbacks if signature/clock handling is wrong.

Testing: missing/invalid JWT, wrong user/resource, forged webhook, duplicate webhook, altered amount, CORS abuse, and service-role exposure tests.

### WS-6 — JWT refresh and session lifecycle (P1/P2)

Current behavior: PKCE, persistence, auto-refresh, and auth-state listeners are enabled.

Target: defined session age, refresh-token reuse/revocation behavior, logout semantics, suspension response, and cross-device invalidation.

Required changes: document provider settings after authorized evidence, add local lifecycle tests, and align React/Flutter handling.

Benefit: reduces stale-session and post-compromise windows.

Regression risks: unexpected sign-outs and interrupted checkout/onboarding flows.

Testing: expired access token, invalid refresh token, refresh reuse, logout on all tabs/devices, suspension during active session, offline/online transitions.

### WS-7 — Cross-platform permission consistency (P1)

Current behavior: React uses server-authoritative APIs; Flutter parity is unverified.

Target: shared authorization matrix for customer/provider/admin/super-admin and resource ownership.

Required changes: publish a contract, implement platform tests, and ensure UI checks never replace server checks.

Benefit: consistent security outcomes.

Regression risks: mobile/web behavior differences and support burden.

Testing: identical request fixtures and expected status/results across React and Flutter.

### WS-8 — PostgreSQL credential separation (P0/P1 / BLOCKED)

Current behavior: server uses `BOS_LISTINGS_DATABASE_URL`; historical exposure and CLI incident remain unresolved.

Target: separate least-privileged runtime, migration, backup, and CLI/provider identities, or an evidence-backed decision to retain one contained runtime identity.

Required changes: provider incident closure, consumer inventory, hosted role/grant/RLS/pooler/backup evidence, local role compatibility tests, then independent approval.

Benefit: potentially reduces credential blast radius.

Regression risks: pooler authentication failure, RLS drift, missing sequence/function privileges, backup failure, Cloud Run outage, and unknown external consumer outage.

Testing: disposable local role tests first; hosted verification only through approved procedures; staged consumer migration with old credential retained until complete.

## Prioritization and dependencies

| Priority | Work | Depends on |
|---|---|---|
| P0 | Freeze linked CLI database operations; obtain provider incident response | Owner/provider support |
| P0 | Preserve current credential and do not create/invalidate roles | Incident closure |
| P1 | Route authorization and trusted-operation inventory/tests | Stable local test harness; no hosted access required initially |
| P1 | Canonical Flutter/Edge repository and deployment inventory | Owner confirmation / Gate D |
| P1 | Cloud Run/CI secret-reference and revision evidence | Hosted metadata approval |
| P1 | Hosted JWT/RLS/pooler/role evidence | Incident closure and safe provider method |
| P2 | Session lifecycle and browser-storage hardening | Local test design; provider Auth metadata for final settings |
| P2 | Decide whether separate LOGIN role is needed | All P0/P1 evidence |

## Acceptance criteria

Remediation is accepted only when measurable evidence shows:

- unauthenticated and invalid/expired JWT requests receive denial responses;
- wrong-role, wrong-owner, cross-tenant, suspended, and stale-session operations are rejected;
- every privileged operation is authorized server-side, independent of UI role/local storage/body hints;
- service-role credentials are absent from client bundles, Flutter release assets, `VITE_` variables, logs, and CI artifacts;
- trusted service-role paths are allowlisted, audited, and covered by negative tests;
- React and Flutter produce the same authorization result for the same actor/resource matrix;
- Edge Functions validate JWT/signatures/ownership/idempotency where applicable;
- RLS remains enabled and denies unauthorized reads/writes in disposable local tests and approved hosted evidence;
- refresh-token failure, logout, suspension, and expiry behavior is safe and documented;
- Cloud Run secret references and rollback revisions are verified without exposing payloads;
- no PostgreSQL LOGIN-role implementation proceeds while the provider incident or a critical consumer remains unresolved.

## Rollback strategy

- Documentation and tests are reversible independently; preserve existing behavior until acceptance evidence passes.
- Route authorization changes must be deployed behind a reversible release boundary with immediate reversion available.
- Secret changes require old/new version mapping, health verification, and a documented rollback that does not assume the old password remains valid after provider reset.
- Session policy changes require staged rollout and support monitoring for sign-out spikes.
- A new PostgreSQL LOGIN role, if ever approved, must overlap the old identity until every consumer passes verification; invalidation is a separate owner-approved step.
- Never use Git reset/clean/stash or destructive infrastructure rollback as a substitute for controlled change rollback.

## Approval requirements

Before implementation:

1. Supabase/provider incident closure evidence and owner acceptance.
2. Owner approval of the final auth/authorization contract.
3. Independent security review of trusted service-role paths and route matrix.
4. Canonical Flutter and Edge Function ownership/deployment confirmation.
5. Hosted metadata approval for Cloud Run, CI/CD, Auth/RLS, pooler, backup/PITR, and consumer inventory.
6. Explicit decision on whether separate LOGIN roles are necessary.
7. Approved maintenance, monitoring, recovery, and rollback window for any credential change.

## Phased execution roadmap

### Phase 0 — Contain and preserve

Keep incident **POSSIBLE WRITE — UNRESOLVED**, stop linked CLI database commands, preserve evidence, and obtain provider response.

### Phase 1 — Local hardening evidence

Build route/operation inventory, service-role boundary map, session lifecycle tests, Flutter/React permission contract, and local RLS denial tests. No hosted access or code changes are implied by this plan.

### Phase 2 — Owner-approved hosted evidence

After incident reconciliation, inspect non-secret hosted role/RLS/pooler/Cloud Run/backup/CI/external metadata through a demonstrably read-only method.

### Phase 3 — Design approval

Choose retained contained credential versus separate runtime LOGIN role based on evidence. Keep migration/backup/admin identities separate.

### Phase 4 — Controlled implementation

Implement one workstream at a time, test locally, stage deployment, monitor, and retain a rollback path. No credential invalidation occurs until all consumers pass.

## Final recommendation

**NO-GO.** Do not implement fixes, create PostgreSQL LOGIN roles, alter grants/RLS, rotate credentials, or access hosted infrastructure under this plan. The unresolved provider incident and missing hosted/external evidence are hard blockers. This document is a remediation plan only.

