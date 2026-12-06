# BookOurSpace Phase 28 Service-Role Security Verification Report

## Executive result

Local inspection and the approved disposable PostgreSQL validation found no reproducible service-role privilege-boundary defect. Service-role elevation is present only in trusted server-side code paths or disposable database tests; ordinary browser requests do not receive service-role credentials. Local negative and positive checks passed.

This is not hosted or production verification. Hosted Supabase grants, deployed functions, runtime secrets, and production configuration remain unverified. Historical bookings were not backfilled or modified. Production authorization remains **NO-GO**. The LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Architecture and call-path findings

### Secret and privileged-client initialization

Inspected `server.ts` and the server modules that receive privileged dependencies.

- Browser-facing Supabase configuration uses publishable/anonymous values.
- Server-only secret values are read from `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` only when registering media-validation and account-closure server APIs.
- The secret is passed into server modules and is not placed in `VITE_*` variables or logged.
- `tests/` and `supabase/tests/` use synthetic local fixtures or disposable role setup; no production credential was read or printed.

### Database service-role transitions

Inspected service-role call paths include:

- `src/server/pgBookingRepository.ts`: trusted availability reads and the Phase 23 booking-business association update.
- `src/server/stayHostApi.ts`: owner-scoped trusted stay-booking reads and server inventory paths.
- `src/server/stayPayments.ts`: trusted provider/payment transactions after request or provider authentication.
- `src/server/serviceCommerceApi.ts`: customer identity/profile validation precedes service-payment RPC elevation.
- `src/server/stayApi.ts`, `src/server/locationSearchApi.ts`, `src/server/pgPaymentRepository.ts`, and `src/server/providerListingRepository.ts`: bounded server transactions with actor-derived predicates or trusted provider/admin boundaries.

The recurring pattern is:

1. Verify the signed session or trusted provider callback.
2. Validate the authenticated UUID, role, account status, ownership, business scope, or provider signature.
3. Start a transaction and set a server-controlled subject claim.
4. Elevate only the bounded query/RPC that requires service-role access.
5. Return only the authorized result.

### Browser exposure

No service-role key or privileged client is imported by React browser modules. The inspected application passes only publishable/anonymous configuration to browser-facing code. The test-only diagnostic logging reviewed in Phase 27 also does not log credentials, authorization headers, cookies, or request bodies.

## Disposable PostgreSQL roles and permissions

The approved local harness creates temporary `anon`, `authenticated`, and `service_role` roles. PostgreSQL 17.11 was used locally in the disposable validation environment. No hosted or production database was contacted.

Existing local SQL checks verified:

- `anon` and `authenticated` cannot execute trusted booking/payment/media/audit RPCs.
- `service_role` retains intended execution rights for the trusted server RPC set.
- Direct client roles have no table access to private rate-limit buckets, audit tables, or payment-event ledgers where prohibited.
- `service_role` can read/append the venue payment ledger but cannot update, delete, or truncate it.
- Append-only payment-event triggers remain active.
- Public discovery RPCs have explicit intended grants and pinned empty search paths.
- Public execution of protected SECURITY DEFINER functions is denied.
- Super Admin bootstrap functions remain owner-only and are not executable by authenticated clients.
- RLS remains enabled on the tested protected tables.

## Positive and negative results

### Direct service-role/RPC checks

The disposable local validation reported:

- Authenticated RPC security audit: **all trusted RPC boundary checks passed**.
- Public RPC exposure and payment-ledger privacy: **30/30 passed**.
- Distributed rate limiter privilege checks: all passed; `service_role` allowed, client roles denied.
- Profile privacy and protected writes: **10/10 passed**.
- Account closure and post-closure denial checks passed.
- Super Admin role-management checks: **12/12 passed**.
- Media finalization/service-role boundary checks: **20/20 passed**.

### Ordinary request-path authorization

The same local validation reported:

- Live Edit backend security: **20/20 passed**.
- Cross-provider editing and RLS hiding passed.
- Unassigned admins, suspended accounts, stale assignments, and forged roles were denied.
- Admin self-assignment and provider verification/publication escalation were denied.
- Service/payment and venue authorization checks passed.
- PG booking Phase 1: **38/38 passed** in the Phase 23/26 disposable harness evidence.
- PG booking Phase 2 after restart: **6/6 passed**.
- Express runtime authorization suite: **9 passed, 0 failed, 0 skipped**.

No unauthorized request was observed to obtain service-role access or privileged data through the tested ordinary customer/provider/admin paths.

## Files inspected and changed

Inspected:

- `server.ts`
- `src/server/pgBookingRepository.ts`
- `src/server/stayHostApi.ts`
- `src/server/stayPayments.ts`
- `src/server/serviceCommerceApi.ts`
- `src/server/stayApi.ts`
- `src/server/locationSearchApi.ts`
- `src/server/pgPaymentRepository.ts`
- `src/server/providerListingRepository.ts`
- `supabase/tests/run_local_validation.sh`
- `supabase/tests/authenticated_rpc_security_audit_test.sql`
- `supabase/tests/public_rpc_security_test.sql`
- `supabase/tests/ownership_and_privileges_test.sql`
- Relevant Phase 21–27 security reports.

Changed in Phase 28:

- `docs/security/BOOKOURSPACE_PHASE28_SERVICE_ROLE_SECURITY_VERIFICATION_REPORT.md` only.

No application source, test, SQL, migration, RLS, configuration, credential, historical data, or infrastructure change was required.

## Exact commands and results

### Disposable local PostgreSQL validation

```sh
bash supabase/tests/run_local_validation.sh
```

Result: **exit 0 — ALL CHECKS PASSED**. The harness reported functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, with no double booking. The temporary cluster and fixtures were cleaned up.

### Express runtime suite

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

### Existing PG/browser evidence

The Phase 26 full local harness completed successfully, including the admin/provider/customer browser journey, PG booking Phase 1 (38/38), PG booking Phase 2 (6/6), listing RLS isolation, and browser PG checks. No Phase 28 source or policy change altered those paths.

### Repository hygiene

- `git diff --check`: passed.
- Trailing-whitespace scan: passed.
- Secret-leak scan: passed.

## Confirmed defects and fixes

No service-role security defect was reproduced. No local fix was made.

The Phase 23 booking-business association remains a bounded server-side service-role operation and is covered by the existing hostile-client regression: the stored business is derived from the trusted listing rather than client input.

## Remaining gaps

- Hosted Supabase service-role grants, deployed RPC privileges, function ownership, and effective RLS remain unverified.
- Runtime secret injection and production log handling remain unverified.
- Service-role use in every less frequently exercised route still requires independent production review.
- Historical PG booking ownership counts remain unverified; no backfill was attempted.
- Flutter remains outside scope and unchanged.
- Local disposable-role success does not prove production authorization.

## Production readiness

The local evidence supports the intended service-role boundary for the tested paths, but it is insufficient for production sign-off because hosted parity, deployed configuration, secrets, and all privileged routes are not independently verified.

**Production authorization: NO-GO.**

