# BookOurSpace Authoritative Authorization Contract

## Executive summary

BookOurSpace has several authorization layers: Supabase Auth identity, PostgreSQL/RLS predicates, server-side profile checks, Express actor checks, and client route guards. The authoritative boundary must be PostgreSQL/RLS and trusted backend code. React and Flutter UI roles are navigation hints only and must never grant access by themselves.

This contract is a design, not an implementation. Local evidence supports a conditional model, but hosted effective policies, Edge Functions, deployed consumers, and the canonical Flutter repository remain incomplete. Final recommendation: **NO-GO for production authorization sign-off; CONDITIONAL GO for controlled local implementation planning**.

The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Existing architecture

### React and backend

- React uses Supabase publishable/anonymous configuration; privileged keys are server-only (`server.ts:1909-1919`, `src/lib/supabaseConfig.ts:139-182`).
- Express handlers derive actors from authenticated sessions and check role/ownership before privileged operations (`src/server/venueBookingRepository.ts:39-53,143-210,233-246`).
- Payment settlement is intended to require trusted provider events; server code uses a service-role database context only for bounded RPC execution (`src/server/stayPayments.ts:192-215,479-513`).
- Account closure and media validation have server-side identity/read-only protections, but deployed behavior is not verified.

### PostgreSQL and RLS

- Profiles expose a database `role` and `account_status`; local migrations use `auth.uid()`, `is_active_user()`, and `is_admin()` (`supabase/migrations/20261104100000_profiles_private_access.sql:16-23,74-86`).
- Listing ownership is represented by `owner_id`; newer business membership uses `business_members`, `business_role`, and `can_access_business` (`supabase/migrations/20261112010000_business_ownership_phase1.sql:128-180,288-348`).
- Booking policies and functions compare customer/provider ownership with `auth.uid()` and admin predicates (`supabase/migrations/20261103190000_stay_checkout_and_payment_intents.sql:102,451`; `20261111200000_dynamic_service_category_builder.sql:1099-1169`).
- These are local migration facts, not proof of hosted migration parity.

### Flutter

The inspected copy is `/Users/aa/Downloads/bookmyspace (5)`. It initializes Supabase with the anon/publishable key, listens to auth state, refreshes/signs out through the SDK, and gates routes in `lib/core/router/app_router.dart:147-185`. `lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223` also reads mutable `userMetadata` when deriving roles; this is not an authoritative source and is a verified client-side weakness.

### Edge Functions

No local `supabase/functions` source or function deployment tree was found. Edge Function authorization is UNKNOWN/BLOCKED.

## Authoritative contract

1. **Identity:** the verified Supabase Auth subject (`auth.uid()` / verified JWT `sub`) is the only user identity. Email, display name, client IDs, and deep-link parameters are not identity proof.
2. **Role source:** authoritative role and account status come from protected database state or a trusted backend/RPC that reads it. `user_metadata`, client JSON, route parameters, and locally cached role strings are untrusted presentation inputs.
3. **Role assignment:** only approved server/database workflows may assign or revoke roles. A client may request onboarding; it may not self-promote.
4. **Ownership:** every resource operation must verify the resource owner/member relationship against `auth.uid()` or a trusted server actor. IDs supplied by clients are selectors, never proof of access.
5. **Administration:** admin access requires an active authoritative profile/admin predicate. Email matching and UI visibility are insufficient.
6. **Sessions:** invalid, expired, revoked, or unverifiable sessions fail closed. Refresh failure clears protected client state and requires reauthentication.
7. **Service role:** service-role/database-bypass credentials are server-only and may be used only by narrowly scoped handlers/RPCs after independent actor authorization.
8. **Default deny:** missing identity, missing role, inactive account, unknown resource, and ambiguous ownership all return denial without sensitive detail.

## Permission matrix

| Capability | Anonymous | Customer | Owner/provider | Admin | React/Flutter | Backend/RLS |
|---|---:|---:|---:|---:|---|---|
| Browse public listings | Allow | Allow | Allow | Allow | UI only | RLS/public predicate |
| Create booking | Deny | Own request | Only where explicitly allowed | Allow per policy | UI hint | RPC/RLS + `auth.uid()` |
| Read own bookings | Deny | Own rows | Own/owned listing rows | Authorized scope | UI only | RLS/backend |
| Manage venue | Deny | Deny | Own business/listing | Authorized scope | UI only | Ownership/member predicate |
| Approve owner/listing | Deny | Deny | Deny unless explicit workflow | Allow | UI only | Admin RPC/RLS |
| Payments/refunds | Deny | Own payment actions | Owned listing scope where defined | Authorized scope | UI only | Trusted backend/provider event |
| Offline settlement | Deny | Deny | Deny by default | Controlled operational role if established | UI only | Trusted provider/RPC; currently UNKNOWN for support role |
| Advertising administration | Deny | Deny | Own scope if defined | Allow | UI only | Admin/ownership predicate |
| User management | Deny | Self-service only | No | Active admin only | UI only | Protected RPC/RLS |
| Account deletion | Deny | Own verified account | Own verified account | Support/admin workflow only if explicitly defined | UI only | Authorized server/function |

Where backend evidence is absent, the matrix is a target contract, not a verified permission claim.

## Trust boundaries and threat model

| Threat | Mitigation | Acceptance criterion |
|---|---|---|
| Mutable metadata tampering | Ignore `user_metadata` for authority; re-read protected role state | Metadata-only admin/owner attempt is denied |
| Forged JWT claims | Supabase verifies signature/expiry; backend never trusts decoded unsigned input | Invalid/expired token receives denial |
| Customer-to-owner escalation | Owner/member predicates use `auth.uid()` and active status | Customer cannot create/update another owner’s resource |
| Owner-to-admin escalation | Admin predicate/profile state is server-controlled | Owner cannot invoke admin-only RPCs |
| IDOR/cross-venue access | Query predicates bind resource to subject/member relationship | Alternate resource ID returns denial/not-found without data |
| Revoked role persistence | Fresh authoritative check for privileged operations; session refresh/revocation handling | Revoked role loses access without relying on stale UI state |
| Stale sessions | Handle refresh failure, sign-out, and protected-route re-evaluation | Expired session cannot continue protected operation |
| Service-role bypass | Keep secret server-side; authorize actor before bypass RPC | Unauthenticated request cannot reach privileged service path |
| Webhook forgery | Verify raw-body provider signature and replay/idempotency | Unsigned, forged, and replayed events do not settle/refund |

## Cross-platform rules

React and Flutter may hide or show controls based on cached role state, but every action must be reauthorized by Express, Edge Function, RPC, or RLS. The two clients must use the same role vocabulary and must not independently interpret mutable metadata as authority. PostgreSQL remains the final data boundary.

## Dependency-aware roadmap

1. **Evidence:** identify canonical Flutter/Edge Function repositories and verify local/hosted migration parity.
2. **Backend contract:** enumerate every privileged Express/RPC/function operation and define actor/ownership predicates.
3. **Database/RLS:** only after schema review, add or adjust policies/functions with local synthetic cross-user tests; no migration is proposed by this document.
4. **Clients:** change React/Flutter route and role display logic to consume authoritative responses, never grant authority locally.
5. **Session lifecycle:** add expiry, refresh failure, logout, revocation, deep-link, and offline tests.
6. **Hosted verification:** inspect deployed functions, RLS, grants, runtime secrets, and effective configuration under separate approval.
7. **Independent security review:** approve rollout only when all privileged operations have objective denial tests.

## Acceptance criteria

- Every privileged operation maps to a verified server/RLS authorization rule.
- No client-supplied role, email, resource owner, or JWT payload can grant authority.
- Customer, owner, admin, inactive, revoked, anonymous, invalid-token, and cross-user tests all produce expected outcomes.
- Service-role keys never enter browser/mobile bundles or logs.
- React and Flutter permission outcomes agree for the same authoritative user/resource state.
- Hosted migration and deployed Edge Function evidence matches the reviewed local contract.

## Unresolved evidence gaps

- Hosted RLS/grant/function behavior and migration parity.
- Canonical Flutter repository ownership and deployed mobile build provenance.
- Edge Function source, JWT configuration, secrets, and webhook handlers.
- Effective role revocation and session invalidation semantics.
- Support/operations role definition, if required.
- Provider-side LOGIN-role incident closure.

No files other than this contract were changed. No hosted resources, credentials, migrations, policies, deployments, or infrastructure were accessed or modified.

