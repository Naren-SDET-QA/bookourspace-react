# BookOurSpace Phase 19 Runtime Authorization Coverage Report

## Phase 18 baseline

Phase 18 established five passing isolated route-handler tests using `registerProviderListingsApi` and `registerPlatformApi`. Those tests executed real registered handlers without importing `server.ts`, opening a listener, starting a database, executing SQL, or using hosted services.

Phase 19 preserved all five tests and expanded the same test file to nine runtime tests.

## New tests added

Modified:

`tests/runtime-authorization-route-modules.test.mjs`

New tests:

1. Unauthenticated `GET /api/businesses/:id` is rejected before the pool is called.
2. Non-Google actor `GET /api/businesses/:id` is rejected before the pool is called.
3. Customer `GET /api/admin/venues/categories` is rejected before the repository is called.
4. Authorized customer `POST /api/venue-bookings` continues to the repository and returns the expected booking response.

The five Phase 18 tests remain unchanged in behavior:

- Unauthenticated provider-listing request denied.
- Customer provider-listing request denied.
- Authorized provider listing request allowed.
- Customer super-admin mutation denied before management dependency.
- Non-admin forged/revoked super-admin scope denied before management dependency.

## Actual runtime coverage

The tests execute actual handlers registered by:

- `registerProviderListingsApi` from `src/server/providerListingsApi.ts`.
- `registerPlatformApi` from `src/server/platformApi.ts`.
- `registerBusinessApi` from `src/server/businessApi.ts`.
- `registerVenueBookingsApi` from `src/server/venueBookingsApi.ts`.

Actual authorization logic exercised includes:

- Session presence checks.
- Provider/admin role allowlists.
- Verified Google identity requirements.
- Super-admin scope and role checks.
- Customer-only venue booking requirement.
- Downstream repository/pool call suppression on denied requests.
- Authorized provider/customer continuation to controlled repository fakes.

No full `server.ts` import or listener was used. The route harness creates an Express app, registers the production route module, obtains the registered route layer, and invokes the real handler with deterministic request/response fixtures.

## Scenario classification

| Scenario | Classification | Phase 19 result |
|---|---|---|
| Unauthenticated protected endpoint | Runtime-testable locally | Covered; PASS |
| Customer admin-only operation | Runtime-testable locally | Covered; PASS |
| Customer owner/provider operation | Runtime-testable locally for route role gate | Covered; PASS |
| Authorized customer operation | Runtime-testable locally with repository fake | Covered; PASS |
| Authorized provider operation | Runtime-testable locally with repository fake | Covered; PASS |
| Owner accessing another owner’s venue | Requires repository/database ownership boundary | Not tested; no safe local SQL/RLS harness |
| Owner modifying another owner’s listing | Requires repository/database ownership boundary | Not tested; no safe local SQL/RLS harness |
| Direct profile role mutation | Requires PostgreSQL privileges/RLS/protected function | Not tested |
| Unauthorized account-status mutation | Route gate is testable; authoritative mutation is database-bound | Not tested in this phase |
| Suspended/revoked account on fresh profile | Requires profile re-resolution dependency or database | Not tested beyond non-admin scope denial |
| Manipulated `user_metadata`/`app_metadata` | Not an authority input in these React route handlers | Not supported by selected route modules; Flutter remains blocked |
| PostgreSQL/RLS/service-role enforcement | Requires disposable database/integration harness | Blocked |
| Hosted/deployed authorization | Requires separately approved hosted verification | Blocked |

## Exact test command and results

```text
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result:

```text
9 passed, 0 failed, 0 skipped
```

The runner emitted the existing safe notice that live Supabase is disabled and no project is selected implicitly. No hosted request was made.

Validation commands:

```text
git diff --check
awk '/[[:blank:]]$/{print FILENAME ":" FNR ": trailing whitespace"; found=1} END{exit found}' tests/runtime-authorization-route-modules.test.mjs docs/security/BOOKOURSPACE_PHASE19_RUNTIME_AUTHORIZATION_COVERAGE_REPORT.md
secret-pattern scan of changed files
```

Results: `git diff --check` passed for tracked diffs, trailing-whitespace scan passed, and secret-leak scan produced no matches.

## External dependencies mocked

Only external/data-bound dependencies were controlled:

- Session verifier return values.
- Provider listing repository.
- Business pool.
- Venue booking repository.
- Local compatibility store and super-admin management dependency.

The authorization code in the registered route handlers was not replaced or mocked. The fake repositories and pools do not prove SQL predicates, RLS, database grants, or service-role behavior.

## Security vulnerabilities

No reproducible authorization vulnerability was discovered. All tested denial paths returned the expected status/error and suppressed the relevant downstream dependency call. Authorized provider/customer paths continued to the controlled repository as expected.

No application source code was changed.

## Remaining gaps

- Cross-venue and cross-owner isolation remains database/repository-bound.
- Direct profile role/status mutation and protected management functions remain PostgreSQL/RLS dependent.
- Service-role transitions and RPC privileges remain untested at the database boundary.
- Active-session revocation semantics remain unverified across all privileged routes.
- Account deletion’s Flutter Edge Function remains unavailable.
- Full application middleware and route registration remain untested because `server.ts` starts the application during import.
- Hosted migration parity, deployed route behavior, Auth revocation, and effective grants remain UNKNOWN/BLOCKED.
- Flutter metadata authority remains a separate blocked architecture and was not changed.

## Recommended next phase

Retain the nine route-handler tests as local Express regression coverage. The next meaningful security phase requires explicit approval for a disposable loopback-only PostgreSQL/RLS harness to test customer A/B, owner A/B, admin, inactive, and revoked actors against actual ownership predicates, profile mutation controls, protected functions, and service-role boundaries.

Do not replace those missing database tests with mocks or static assertions. Do not infer hosted security from the local runtime results.

## Final status

| Area | Status |
|---|---|
| Express runtime route-handler coverage | 9 passing tests |
| Reproducible application vulnerability | None found |
| PostgreSQL/RLS enforcement | NOT TESTED |
| Hosted authorization | UNKNOWN/BLOCKED |
| Flutter authorization | BLOCKED |
| LOGIN-role incident | POSSIBLE WRITE — UNRESOLVED |
| Production readiness | NO-GO |
