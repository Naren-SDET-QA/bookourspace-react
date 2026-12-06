# BookOurSpace Authorization Remediation Design

## Executive decision

The design prioritizes removal of client-trusted roles, completion of server/RLS ownership checks, and evidence collection for unavailable Edge Functions and hosted state. It is a planning document only. No source, migration, policy, credential, or hosted change is authorized.

Current status: **NO-GO for hosted implementation**. Local implementation planning is possible for client role handling and test coverage. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Evidence baseline

Primary findings are from `BOOKOURSPACE_LOCAL_AUTHORIZATION_GAP_INVENTORY.md` (GAP-01 through GAP-15), the authoritative contract, and the P0 reports. React and Flutter are separate architectures: React routes through Express/server repositories; Flutter uses Supabase directly in several repositories. Their schemas and enforcement cannot be assumed equivalent.

## Workstream 1 — Flutter client trust removal

**Findings:** GAP-01, GAP-02, GAP-15. Evidence: `/Users/aa/Downloads/bookmyspace (5)/lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223`; `/Users/aa/Downloads/bookmyspace (5)/lib/features/owner/infrastructure/supabase_owner_repository.dart:56-83`; `lib/core/router/app_router.dart:169-185`.

**Affected components:** Flutter auth repository, owner repository, auth state model, router guards, and tests. The Flutter copy is not a Git worktree; ownership must be confirmed before implementation.

**Required behavior:** derive roles from an authoritative protected profile/business-membership response or trusted backend result; ignore mutable `userMetadata` for authority; treat router state as presentation only; re-check privileged operations after refresh/revocation.

**Tests:** positive customer browsing and owner workflow; negative metadata-only admin/owner claims, inactive user, revoked role, expired session, cross-user owner resource, and direct deep-link access.

**Risks/dependencies:** authoritative Flutter schema/API is not established; changing role resolution could break owner onboarding. Approval requires canonical Flutter source ownership and a documented backend contract. Rollback is reverting role resolution while retaining the negative tests.

## Workstream 2 — React and Express authorization completeness

**Findings:** GAP-04, GAP-05, GAP-06, GAP-07, GAP-10, GAP-12. Evidence: `server.ts:2896-3006,4218-4400,4643-4809,4820-4893`; `src/server/venueBookingRepository.ts:39-53,143-210,233-246`.

**Affected components:** Express route modules, actor/session resolver, provider listing and venue repositories, admin APIs, and authorization tests.

**Required behavior:** every mutation derives identity from a verified session, re-reads active role where needed, binds resource IDs to owner/member relationships, rejects client role/owner fields, and uses default-deny errors. UI guards remain convenience only.

**Tests:** anonymous, invalid-token, customer/provider/admin, inactive account, cross-user, cross-venue, owner self-approval, alternate route, IDOR, and stale-role cases for every privileged endpoint.

**Risks/dependencies:** some fallback in-memory routes are conditional on repository availability; production path must be identified before changing behavior. No hosted implementation until endpoint-to-RPC/RLS mapping is complete. Rollback is route-level revert with prior negative-test evidence retained.

## Workstream 3 — PostgreSQL/RLS and ownership model

**Findings:** GAP-03, GAP-04, GAP-05, GAP-07, GAP-13. Evidence: `supabase/migrations/20261104100000_profiles_private_access.sql:16-23,74-86`; `supabase/migrations/20261112010000_business_ownership_phase1.sql:128-180,288-348`; booking policies in `supabase/migrations/20261103190000_stay_checkout_and_payment_intents.sql:102,451`.

**Required behavior:** `auth.uid()` is the subject; `profiles.role/account_status` and business membership are authoritative; listings, venues, bookings, payments, media, and advertising rows must be constrained by explicit ownership/member/admin predicates; unknown or inactive actors are denied.

**Tests before any migration:** disposable local stack; synthetic customer A/B, owner A/B, admin, inactive and revoked users; cross-venue reads/writes; owner approval; booking/payment/refund ownership; service-role bypass boundary; function EXECUTE privileges; policy behavior under authenticated and anonymous claims.

**Dependencies/approval:** first reconcile schema/table/function inventory and migration ordering. Then review SQL and rollback plan independently. Hosted migration parity and provider evidence are mandatory before production RLS change. Rollback must be a reviewed down procedure or forward corrective migration; never assume destructive rollback is safe.

## Workstream 4 — Payments, refunds, and offline settlement

**Findings:** GAP-08, GAP-09. Evidence: `src/server/stayPayments.ts:192-215,479-513`; `server.ts:3266-3320,3602-3665`; `tests/razorpay-sandbox-webhook.e2e.test.mjs`.

**Required behavior:** client UTR/screenshots never establish settlement; provider signature verification must precede state transition; event IDs are idempotent; refunds require authorized owner/admin scope and exact booking/payment linkage; service-role RPC execution follows actor authorization.

**Tests:** unsigned/forged/replayed webhook, wrong amount/order, duplicate event, customer reading another payment, owner reading another venue payment, unauthorized refund, and service-role path without valid actor.

**Dependencies:** provider webhook contract, raw-body handling, hosted RPC grants, and operational settlement policy. No payment implementation change until those are documented. Rollback is traffic/revision rollback plus reconciliation review; do not reverse ledger state ad hoc.

## Workstream 5 — Account deletion and Edge Functions

**Findings:** GAP-11, GAP-14. Evidence: `src/server/accountClosureApi.ts:25-50`; Flutter invokes `delete-account` at `/Users/aa/Downloads/bookmyspace (5)/lib/features/auth/infrastructure/supabase_auth_repository.dart:147-155`; no local `supabase/functions` tree exists.

**Required behavior:** deletion requires verified current identity/recent authentication, is limited to the subject or an explicitly authorized support/admin workflow, protects legal/financial retention, and returns non-sensitive errors. Every Edge Function must verify JWT/authz and avoid service-role bypass before resource checks.

**Tests:** unauthenticated, expired token, delete another user, recently reauthenticated self-delete, repeated request, partial failure, and retained financial records.

**Blocked:** canonical Edge Function source, deployed names/configuration, and deletion schema are missing. No Edge Function remediation may be designed as implementation until source is available.

## Workstream 6 — Auth/JWT/session lifecycle

**Findings:** GAP-01, GAP-11, GAP-15. Existing evidence: React profile re-reads in `server.ts:2277-2365,2637-2736`; Flutter refresh/sign-out at `supabase_auth_repository.dart:131-165`.

**Required behavior:** verify JWT signature/expiry through supported Supabase/server mechanisms; never authorize from decoded client claims alone; on refresh failure clear protected state; privileged routes re-check active role; logout removes local session and prevents further privileged requests.

**Tests:** malformed/expired JWT, refresh failure, logout then request, role revocation during session, app restart with stale session, and deep-link before auth restoration.

**Hosted dependency:** effective Auth/session configuration and revocation semantics are not locally provable.

## Workstream 7 — Advertising and user administration

**Findings:** GAP-06, GAP-10. Evidence: `server.ts:4218-4400,4820-4893`.

**Required behavior:** only active authoritative admins manage users, roles, statuses, modules, and campaigns; provider scope cannot edit global configuration; client role fields are ignored; audit events identify the verified actor.

**Tests:** customer/provider/inactive admin/regular admin/super-admin boundaries, target-user IDOR, role promotion/demotion, module-key allowlist, and audit attribution.

**Dependency:** confirm database-backed repository is the production path and reconcile fallback behavior. Hosted grants/RLS remain UNKNOWN.

## Minimum evidence before database/RLS/hosted implementation

1. Canonical Flutter and Edge Function source ownership confirmed.
2. Complete schema, RPC, policy, grant, and migration dependency inventory.
3. Endpoint-to-database authorization map with no unowned privileged operation.
4. Local synthetic negative-test suite passing for all roles and resources.
5. Confirmed hosted migration parity and approved backup/rollback plan.
6. Provider confirmation for unresolved LOGIN-role incident.
7. Owner approval for each hosted operation, maintenance window, and rollback authority.

## Prioritized sequence

1. P0: identify Edge Functions and hosted evidence blockers; preserve default-deny payment/deletion behavior.
2. P1: remove Flutter metadata authority and complete React/Express endpoint negative tests.
3. P1: validate local RLS/ownership matrix and payment/refund boundaries.
4. P1: define account deletion and operational/support permissions.
5. P2: align client UX, stale-session handling, and deep-link/offline tests.
6. Hosted implementation only after all prerequisites and independent approval.

## Validation and safety

This document was created by local inspection only. No source, migration, RLS policy, credential, hosted resource, deployment, or infrastructure changed. The LOGIN-role incident remains `POSSIBLE WRITE — UNRESOLVED`.

