# BookOurSpace P0 Flutter Authentication & Authorization Security Report

## Scope and repository identity

The Flutter source inspected is `/Users/aa/Downloads/bookmyspace (5)`, identified by its `pubspec.yaml` and Supabase/Riverpod application structure. It is not a Git worktree. The requested report is stored in the React repository. No Flutter source was modified.

## Executive result

Flutter uses `supabase_flutter` with the publishable/anonymous key, persists Supabase sessions through the SDK, and provides reactive auth state to Riverpod and GoRouter. Protected navigation tests pass locally.

One concrete client-side authorization weakness is verified: `lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223` merges roles from both `userMetadata` and `appMetadata`, then `lib/core/router/app_router.dart:169-185` uses those roles for admin/owner route gating. User metadata is not a trusted authorization source. This can cause incorrect UI access decisions, although it does not by itself prove a server-side privilege escalation. The safe fix requires confirming the authoritative profile/RLS/API boundary; no speculative Flutter change was made.

Overall Flutter security status: **CONDITIONAL / P1 REMEDIATION REQUIRED**. Hosted Supabase authorization remains unverified. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Authentication architecture

| Area | Evidence | Assessment |
|---|---|---|
| Supabase initialization | `lib/features/auth/presentation/auth_providers.dart:10-15` uses `Supabase.initialize` with `AppConfig.supabaseUrl` and `AppConfig.supabaseAnonKey` | Verified local source; hosted target not verified |
| Session state | `supabase_auth_repository.dart:24-36` reads current user and maps `onAuthStateChange` | Verified |
| Login | OTP email/phone and OAuth flows at `:40-128` | Verified local source |
| Refresh | `:157-165` calls `refreshSession` | Verified; expiry behavior requires integration evidence |
| Logout | `:131-145`; notifier resets state in `auth_providers.dart:73-85` | Verified local behavior; server token invalidation not proven |
| Account deletion | `:147-155` invokes `delete-account`, then signs out | Edge Function implementation is unavailable in the React repository |
| Local storage | Supabase SDK session persistence plus `flutter_secure_storage` preferences in `lib/core/config/settings_controller.dart:8-25` | Secure storage dependency present; exact SDK storage behavior/version must be verified |
| Protected navigation | `app_router.dart:147-185` gates bookings, payments, admin, and owner paths | UI protection verified; not a server boundary |
| Direct database access | Repositories use Supabase client; no service-role key found in Flutter source inventory | Local source review only |

## Authorization matrix

| Scenario | Local evidence | Result |
|---|---|---|
| Unauthenticated protected navigation | `test/core/router_redirect_test.dart` | PASS locally |
| Non-admin admin route | Router regression test | PASS locally |
| Non-owner owner route | Router regression test | PASS locally |
| Expired/invalid JWT | No live Supabase integration test in inspected suite | NOT TESTED |
| Logout invalidation | Mock state transition tested; provider invalidation not proven | PARTIALLY VERIFIED |
| Cross-user booking access | No Flutter-specific hosted/RLS test | BLOCKED |
| Venue ownership | UI/repository source reviewed but trusted enforcement is backend/RLS-dependent | BLOCKED |
| Client role manipulation | User metadata is included in role derivation | FAIL — client trust weakness |
| Deep links | GoRouter path guards cover matched protected paths | PARTIALLY VERIFIED; platform deep-link delivery not tested |
| Offline session behavior | No dedicated security test found | NOT TESTED |

## Findings

### FLUTTER-AUTH-01 — P1 — roles derived from mutable user metadata

Evidence: `lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223` reads `u.userMetadata['roles']` and `u.userMetadata['role']` in addition to app metadata. The router then trusts `AuthUser.isAdmin`/`isOwner` at `app_router.dart:169-185`.

Impact: a locally mutable metadata claim can influence which privileged screens are displayed. This is not proof that Supabase RLS or server APIs accept the same claim; server-side authorization must remain authoritative.

Required remediation: derive display roles from an authoritative profile/RPC/API response or use only provider-controlled claims whose mutation path is verified. Add tests proving customer metadata cannot produce owner/admin authorization, and separately test backend denial. This cannot be safely completed without confirming the authoritative backend contract.

### FLUTTER-AUTH-02 — P1 — account deletion function cannot be reviewed here

Evidence: `supabase_auth_repository.dart:147-155` invokes `delete-account`, but no local Edge Function source was found in the React repository and no canonical Flutter backend repository was established.

Status: BLOCKED, not a confirmed vulnerability. Required evidence is the function source/configuration and its authorization/RLS behavior.

### FLUTTER-AUTH-03 — P2 — session lifecycle and offline/deep-link coverage incomplete

The SDK and router provide a reasonable baseline, but expiry, refresh failure, offline reuse, deep-link authorization, and cross-user resource access lack dedicated live tests. These are evidence gaps, not proven defects.

## Remediation status

No Flutter source changes were made because the trusted authorization boundary and canonical repository ownership are unresolved. Changing role derivation blindly could break legitimate owner/admin workflows or create a false sense of security.

## Validation

- Flutter auth and router tests: **PASS**, 33 tests passed.
- `flutter analyze`: **FAIL**, 115 issues reported, including missing imports/types in `example/owner_app.dart`; existing warnings/deprecations also remain.
- Flutter integration tests for JWT expiry, RLS, ownership, logout invalidation, and offline behavior: **NOT TESTED / BLOCKED**.
- React repository TypeScript/build validation: prior phase passed; no React source changes were made here.
- Secret-leak scan of this report: PASS; no secret values included.
- `git diff --check`: PASS.

## Hosted verification gaps

The following require separately authorized verification and must not be inferred from UI behavior:

- Effective Supabase JWT validation and refresh behavior.
- RLS enforcement for booking, venue, admin, and cross-user access.
- Account-deletion function authorization.
- Whether app metadata is provider-controlled in the hosted project.
- Session revocation semantics after logout or password/account changes.

## Rollback

No source or infrastructure changes were made; no application rollback is required. If a future role-source change is implemented, rollback means restoring the prior role-resolution implementation only after preserving regression evidence for customer, owner, and admin flows.

