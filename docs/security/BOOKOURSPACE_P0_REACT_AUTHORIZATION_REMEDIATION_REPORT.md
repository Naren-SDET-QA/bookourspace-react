# BookOurSpace P0 Remediation Phase 1 — React Route Authorization

Date: 2026-11-29  
Scope: local React/server inspection and focused local tests  
Incident status: **POSSIBLE WRITE — UNRESOLVED**  
Provider response: **PENDING**

## Executive result

No concrete missing React route-authorization check was verified in this phase. Existing local controls and focused tests cover several important boundaries: signed-session requirements, admin role checks, verified Supabase identity, account blocking, role-mutation fail-closed behavior, resource/session authority, and protection against caller-supplied identity fields.

Because AUTH-02 describes a distributed route-authorization risk rather than a proven vulnerable endpoint, no application code was changed. Implementing a broad authorization refactor without a complete route inventory could introduce regressions or weaken existing checks. AUTH-02 therefore remains **PARTIALLY VERIFIED / OPEN FOR SYSTEMATIC COVERAGE**, not fixed.

Final phase status: **BLOCKED FOR CODE REMEDIATION — NO VERIFIED LOCAL DEFECT TO PATCH**.

## Original finding

AUTH-02 in [`BOOKOURSPACE_SECURITY_REMEDIATION_MASTER_PLAN.md:21`](/Users/aa/Downloads/bookourspace-react/docs/security/BOOKOURSPACE_SECURITY_REMEDIATION_MASTER_PLAN.md:21) identifies distributed route-level authorization as a P1 risk. The concern is that missing or inconsistent checks could expose privileged operations or cross-tenant data. The audit did not identify a specific endpoint, request, or reproducible bypass.

## Local evidence reviewed

- Admin authorization predicate: [`src/server/adminAuthorization.ts:1-12`](/Users/aa/Downloads/bookourspace-react/src/server/adminAuthorization.ts:1).
- Admin route authorization and Super Admin scope checks: [`src/server/platformApi.ts:127-165`](/Users/aa/Downloads/bookourspace-react/src/server/platformApi.ts:127).
- Signed-session and blocked-account enforcement: [`server.ts:4123-4158`](/Users/aa/Downloads/bookourspace-react/server.ts:4123).
- React client sends the authoritative application token rather than treating a Supabase access token as an application session: [`src/lib/supabaseClient.ts:712-774`](/Users/aa/Downloads/bookourspace-react/src/lib/supabaseClient.ts:712).
- Verified identity path: [`src/server/supabaseGoogleIdentity.ts:24-51`](/Users/aa/Downloads/bookourspace-react/src/server/supabaseGoogleIdentity.ts:24).
- PostgreSQL actor/claim path: [`src/server/venueBookingRepository.ts:46-54`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:46).

## Existing local authorization coverage

The focused suite passed **24/24 tests**:

- `tests/admin-authorization.test.mjs`
- `tests/authentication-security.test.mjs`
- `tests/auth-frontend-guards.test.mjs`

Covered behaviors include:

- only signed admin identities pass admin guards;
- browser role switching cannot elevate a role without server-verified identity;
- missing RLS profile cannot change a server-verified role;
- Supabase sign-out revokes the authoritative application session;
- Supabase access tokens are not accepted as application sessions;
- forged email/Google claims cannot create a server session;
- legacy body-only session issuance is disabled;
- role/account-status mutations fail closed when authority is unavailable;
- malformed, forged, or expired session tokens are rejected;
- notification access requires a signed session and ignores caller filters;
- callback identity fields cannot authenticate or assign roles;
- verified Supabase identity linking rejects takeover;
- Super Admin scope and role changes rely on authenticated Supabase RPCs.

## Root-cause assessment

No exploitable root cause was established. The remaining risk is architectural coverage: authorization is distributed across many route modules, so the current test set does not prove that every privileged endpoint has the correct authentication, role, account-status, ownership, tenant, and freshness checks.

This is an evidence gap, not a confirmed vulnerability. No claim is made that a particular route is exploitable.

## Remediation design, pending a concrete finding

The smallest safe next step is a route inventory and test matrix, not a shared middleware rewrite.

For each state-changing or privileged route, record:

1. required authentication/session type;
2. accepted roles and account statuses;
3. resource-owner or tenant/business boundary;
4. freshness/re-authentication requirement;
5. database/RLS operation and trusted/service-role use;
6. unauthenticated, wrong-role, wrong-owner, suspended, stale-session, and authorized expected results.

Only after a route fails this matrix should the smallest route-local fix be implemented. The fix must preserve Supabase JWT authentication, server-side authorization, RLS, and existing customer/provider/admin workflows.

## Security improvements confirmed by this phase

This phase did not introduce new code. Existing controls confirmed locally include fail-closed admin authorization, verified identity binding, explicit session handling, and protection against client-controlled role/identity fields.

## Remaining risks and blockers

- Complete route inventory and negative-test coverage remain incomplete.
- Trusted `service_role` claim paths require a separate workstream; they were not changed here.
- Hosted JWT/RLS behavior remains unverified.
- Flutter and Edge Function authorization remain outside this approved phase.
- Cloud Run secret state and database credential separation remain unresolved.
- The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**; no Supabase CLI or hosted operation was performed.

## Rollback instructions

No code or configuration was changed, so no rollback is required. Existing dirty and untracked worktree changes were preserved. Any future route fix must be isolated to the verified endpoint, covered by negative tests, and reverted through the normal source change review process.

## Updated AUTH finding status

| Finding | Status | Reason |
|---|---|---|
| AUTH-02 React route authorization | **PARTIALLY VERIFIED / OPEN** | Existing controls and 24 focused tests pass, but exhaustive route coverage and a concrete failing endpoint have not been established. |

## Safety statement

No application source, SQL, RLS policy, credential, Supabase CLI state, hosted resource, migration, deployment, or infrastructure was modified. The unresolved LOGIN-role incident remains isolated and unchanged.

