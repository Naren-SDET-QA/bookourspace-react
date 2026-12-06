# BookOurSpace Local Authorization Gap Inventory

## Scope and verdict

This inventory compares the React/Express repository at `/Users/aa/Downloads/bookourspace-react`, local Supabase migrations, and the separately located Flutter copy at `/Users/aa/Downloads/bookmyspace (5)`. No hosted project, Supabase CLI, SQL execution, migration, or source implementation was used.

Verdict: **NO-GO for authorization sign-off**. Local code contains meaningful defensive checks, but several client/backend/schema boundaries are only partially evidenced, Flutter has client-trusted role paths, and Edge Function source is unavailable. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Authorization flow trace

React UI requests travel through Express route modules registered in `server.ts:2519-2624,4585-4625`. The server authenticates sessions, derives actors, checks roles/ownership, and delegates to PostgreSQL/RPC/RLS. For example, provider listing writes enforce owner/admin checks at `server.ts:4643-4779`; venue booking operations use `src/server/venueBookingRepository.ts:39-53,143-210,233-246`; payments use `src/server/stayPayments.ts:479-513` and trusted provider settlement paths.

Flutter uses Supabase directly in repositories, including booking reads/writes (`/Users/aa/Downloads/bookmyspace (5)/lib/features/booking/infrastructure/supabase_booking_repository.dart:90-168,231-307`) and payment functions/RPCs (`.../payments/infrastructure/supabase_payment_repository.dart:53-136`). GoRouter protects screens in `.../lib/core/router/app_router.dart:147-185`, but these guards are not a trusted authorization boundary.

## Findings register

| ID | Operation / evidence | Current enforcement | Expected enforcement | Classification | Severity / remediation |
|---|---|---|---|---|---|
| GAP-01 | Flutter role derivation, `/Users/aa/Downloads/bookmyspace (5)/lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223` | Merges mutable `userMetadata` with app metadata; router uses resulting `isAdmin/isOwner` | Roles must come from protected profile/RPC/backend state; UI role is advisory | VERIFIED | P1. Remove mutable metadata from authority after confirming authoritative API/schema; add tampering tests |
| GAP-02 | Flutter owner onboarding, `.../features/owner/infrastructure/supabase_owner_repository.dart:56-83` | Accepts owner/admin role values from user/app metadata before owner flow | Server/database must verify role and ownership; client metadata cannot authorize | VERIFIED | P1. Replace with authoritative profile/business-membership query and backend denial tests |
| GAP-03 | Flutter booking direct writes, `.../features/booking/infrastructure/supabase_booking_repository.dart:121-168,231-307` | Direct Supabase table reads/inserts/updates plus local fallback cache | RLS/RPC must enforce subject ownership and cross-user denial | PARTIALLY VERIFIED | P1. Prove local synthetic RLS tests and hosted parity; eliminate unsafe fallback behavior for privileged state |
| GAP-04 | React provider listing writes, `server.ts:4643-4809` | Checks session role, owner identity, admin/super-admin scope, approval transitions | Same checks must remain in database/RLS/RPC | PARTIALLY VERIFIED | P1. Add cross-user and stale-role tests; hosted policy parity remains required |
| GAP-05 | Venue booking repository, `src/server/venueBookingRepository.ts:233-246` | Actor role and owner/admin scope checks plus SQL predicates | Resource ownership must be enforced in trusted backend/RLS | PARTIALLY VERIFIED | P1. Verify every method and database function against cross-venue IDs |
| GAP-06 | Admin user management, `server.ts:4218-4400` | Server routes require current admin/session checks and re-read profile state in key paths | Active authoritative admin predicate for every mutation | PARTIALLY VERIFIED | P1. Enumerate all admin endpoints and add negative tests; hosted grants unknown |
| GAP-07 | Owner approval, `server.ts:4751-4770` and local migrations for admin predicates | Non-admin provider cannot self-approve in this path | Approval must be database-authoritative and immutable against client status fields | PARTIALLY VERIFIED | P1. Test alternate route/RPC and hosted migration parity |
| GAP-08 | Payment/refund/settlement, `src/server/stayPayments.ts:192-215,479-513`; `server.ts:3266+` | Server uses privileged RPC only after actor checks; provider webhook signature/idempotency paths exist | Settlement/refund only from verified provider event and authorized owner/admin scope | PARTIALLY VERIFIED | P0/P1. Verify all payment modules, raw-body signatures, replay protection, and hosted RPC grants |
| GAP-09 | Offline/UPI settlement, `server.ts:3275-3320,3602-3665` | UTR/screenshot cannot alone confirm settlement; trusted event required | Keep default-deny and require provider evidence | VERIFIED locally | P1 operational verification; no client-side weakening |
| GAP-10 | Advertising/admin modules, `server.ts:4820-4893` and admin routes | Some fallback in-memory routes use admin/super-admin checks; DB-backed path is conditional | One authoritative backend path, never fallback production state | PARTIALLY VERIFIED | P1. Prove production repository path and remove/disable unsafe fallback in production |
| GAP-11 | Account deletion, `src/server/accountClosureApi.ts:25-50`; Flutter function call at `.../supabase_auth_repository.dart:147-155` | React handler verifies identity/recent auth; Flutter `delete-account` function source unavailable | Same actor verification and deletion scope across clients | PARTIALLY VERIFIED / BLOCKED | P1. Obtain canonical Edge Function/source and test self-only deletion |
| GAP-12 | Admin/owner route guards, `server.ts:2896-3006`; Flutter router `app_router.dart:161-185` | UI and server route gates exist | UI must never be relied on; backend/RLS denial required | PARTIALLY VERIFIED | P1. Add route bypass tests and direct API/RLS negative tests |
| GAP-13 | Cross-venue access | Local SQL repeatedly binds `owner_id`, business membership, booking IDs, and `auth.uid()` (`supabase/migrations/20261112010000_business_ownership_phase1.sql:128-180,288-348`) | Every resource query must bind subject to resource | PARTIALLY VERIFIED | P1. Run complete synthetic matrix; hosted parity unknown |
| GAP-14 | Edge Functions | No local `supabase/functions` tree or deployment source | Inventory and test every function’s JWT/authz/CORS/service-role behavior | BLOCKED | P0 evidence gap. Identify canonical source before sign-off |
| GAP-15 | Stale/revoked roles and sessions | React re-reads profiles in several handlers; Flutter SDK refresh/listener exists | Privileged operations must re-check active role; refresh failure must clear access | PARTIALLY VERIFIED | P1. Add expiry/revocation tests and hosted session verification |

## Operation-specific status

- **Bookings:** React/Express has explicit actor and ownership logic; Flutter direct table access depends on RLS. Cross-user proof is incomplete.
- **Venue management:** React listing and venue paths have local owner checks. Flutter owner repository metadata trust is a verified weakness.
- **Owner approval:** React prevents normal provider self-approval locally; full database/RPC parity is not proven.
- **Payments/refunds:** trusted-event and idempotency protections exist locally; all deployed grants, webhook consumers, and fallback routes remain unverified.
- **Offline settlement:** local code fails closed for client UTR/screenshot-only evidence. Operational approval and provider evidence remain prerequisites.
- **Advertising administration:** conditional in-memory/database implementations require production-path confirmation.
- **User management:** server routes are guarded, but complete endpoint coverage and hosted authority are not proven.
- **Account deletion:** React server route is partially verified; Flutter Edge Function source is blocked.

## React versus Flutter assumptions

React relies primarily on Express session/actor derivation and server-backed repositories. Flutter uses Supabase directly in multiple repositories and additionally derives role state from user/app metadata. These are not equivalent architectures. Flutter cannot be declared protected merely because React’s Express routes enforce authorization.

## Prioritized remediation phases

### Phase 0 — prerequisites

Identify the canonical Flutter and Edge Function repositories, freeze the contract, preserve the unresolved LOGIN-role incident, and establish local synthetic users/resources. No hosted implementation is authorized.

### Phase 1 — client trust removal

Replace Flutter metadata-based role decisions with authoritative profile/business-membership state. Keep UI guards as convenience only. Add metadata-tampering and stale-session tests.

### Phase 2 — backend/RLS completeness

Map every privileged Express route, RPC, table, and function to an actor/ownership rule. Add local cross-user, cross-venue, customer/provider/admin, inactive-user, and IDOR regression tests. Only then consider a migration, if schema evidence requires one.

### Phase 3 — payments and deletion

Verify provider webhook signatures/replay handling and payment/refund scopes. Obtain and test the account-deletion Edge Function. Keep settlement default-deny.

### Phase 4 — hosted evidence

Under separate approval, compare deployed migrations, RLS, grants, Edge Functions, runtime configuration, and session behavior. Do not infer hosted safety from local tests.

### Phase 5 — release approval

Require independent review of all P0/P1 findings, passing local negative tests, confirmed hosted parity, and closure of the LOGIN-role incident before production authorization.

## Explicit prerequisites for implementation

1. Canonical Flutter and Edge Function source ownership confirmed.
2. Authoritative role/ownership schema and RPC inventory complete.
3. Local synthetic authorization matrix passing.
4. No service-role material in client bundles/logs.
5. Hosted migration/RLS/grant parity verified by authorized owner process.
6. Payment, deletion, and role-revocation evidence complete.
7. LOGIN-role incident resolved or formally risk-accepted by the owner.

No source files, migrations, policies, credentials, hosted resources, deployments, or infrastructure were modified.

