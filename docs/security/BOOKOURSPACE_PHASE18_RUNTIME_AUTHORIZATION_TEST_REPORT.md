# BookOurSpace Phase 18 Runtime Authorization Test Report

## Executive summary

Phase 18 added five isolated runtime tests for the existing Express route modules. The tests execute the real route handlers registered by `registerProviderListingsApi` and `registerPlatformApi` without importing `server.ts`, opening a listener, starting a database, executing SQL, or contacting hosted services.

Result: **5 passed, 0 failed, 0 skipped** under the repository’s configured `tsx` runner.

The tests provide genuine Express route-handler evidence for session and role gates. They do not prove PostgreSQL/RLS, database function grants, cross-venue SQL enforcement, hosted behavior, or complete active-session revocation semantics.

No application source behavior was changed. Production readiness remains **NO-GO**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**. Flutter authorization remains **BLOCKED**.

## Test architecture

Changed test file:

`tests/runtime-authorization-route-modules.test.mjs`

The test:

- Creates an actual Express app instance.
- Registers the real route modules with their production registration functions.
- Locates the registered Express route layer and invokes the real route handler.
- Uses controlled request/response fixtures without opening a TCP listener.
- Injects only external dependencies: session verifier, repository, local store, super-admin verifier, and user-management dependency.
- Records downstream repository/management calls and asserts they are suppressed on denial.

The authorization logic under test is not mocked. The injected session/profile/database/Auth dependencies are mocks or fakes and are explicitly not evidence of database enforcement.

## Actual route and middleware coverage

### `registerProviderListingsApi`

Routes exercised:

- `GET /api/provider/listings`

Actual code executed:

- `actorOrReject` session extraction.
- Provider/admin role allowlist.
- Verified Supabase identity requirement.
- Repository call only after authorization.

Mocked dependency:

- `ProviderListingRepository.listForActor`.

### `registerPlatformApi`

Route exercised:

- `POST /api/super-admin/users/action`

Actual code executed:

- `authorize` session extraction.
- Role allowlist requiring `admin`.
- Super-admin scope requirement.
- Audit reason and target/action validation path was reached only after authorization.
- Management dependency call suppression on denied requests.

Mocked dependencies:

- Local store and blocked-user lookup.
- Database super-admin/user-management functions.
- Session verifier returning controlled actors.

The full `server.ts` middleware chain was intentionally not imported because it starts the application during module execution. PostgreSQL-backed business middleware was not executed because that requires a database pool and SQL behavior.

## Scenarios tested

| Scenario | Route/module | Expected result | Result |
|---|---|---|---|
| Unauthenticated provider listing request | `GET /api/provider/listings` / `providerListingsApi` | 401 `UNAUTHORIZED_SESSION`; repository not called | PASS |
| Customer attempting owner/provider listing access | Same | 403 `FORBIDDEN_PROVIDER_ROLE_REQUIRED`; repository not called | PASS |
| Authorized provider request | Same | 200 response; repository called once | PASS |
| Customer attempting super-admin user mutation | `POST /api/super-admin/users/action` / `platformApi` | 403 `FORBIDDEN_ROLE`; management dependency not called | PASS |
| Non-admin/revoked super-admin scope attempt | Same | 403 `FORBIDDEN_ROLE`; management dependency not called | PASS |

The final scenario demonstrates denial before mutation for a non-admin actor carrying a forged `super_admin` scope value. It is not a database revocation test.

## Exact commands and results

Initial direct Node invocation:

```text
node --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **blocked before test execution** by the existing extensionless TypeScript import-resolution failure:

```text
ERR_MODULE_NOT_FOUND: Cannot find module .../src/server/persistencePolicy
imported from .../src/server/platformApi.ts
```

No production configuration was changed to address this.

Configured repository runner:

```text
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **5 passed, 0 failed, 0 skipped**.

The runner emitted the existing safe configuration notice that live Supabase is disabled and no project is selected implicitly. No hosted request was made.

Validation:

```text
git diff --check
awk '/[[:blank:]]$/{print FILENAME ":" FNR ": trailing whitespace"; found=1} END{exit found}' tests/runtime-authorization-route-modules.test.mjs docs/security/BOOKOURSPACE_PHASE18_RUNTIME_AUTHORIZATION_TEST_REPORT.md
secret-pattern scan of changed files
```

Results: no tracked-diff whitespace errors, no trailing whitespace, and no secret-pattern matches.

## Mocked dependencies and safety

Mocked/faked:

- Verified-session return values.
- Provider listing repository result and call recorder.
- Local compatibility store and blocked-user lookup.
- Super-admin identity/user-management operation.
- Request and response transport objects.

Not used:

- `server.ts` full application startup.
- TCP listeners or background processes.
- PostgreSQL, Docker, Supabase, migrations, SQL, or RLS.
- Hosted Supabase APIs or production credentials.
- External Auth, payment, or provider services.

The tests perform no database writes and require no cleanup beyond in-memory fixture lifetime.

## Remaining authorization gaps

- Owner A accessing Owner B’s venue remains database/repository-bound and was not claimed as tested here.
- Direct profile role/status mutation remains PostgreSQL/RLS/function-grant dependent.
- Account-status changes through the authoritative database function remain unexecuted.
- Active-session role revocation is not proven; the test only denies a non-admin actor before mutation.
- Service-role boundaries and RPC privileges remain untested at the database layer.
- Account deletion has existing isolated handler tests, but Flutter/Edge Function behavior remains blocked.
- Full `server.ts` middleware/route registration and endpoint completeness remain untested.
- Hosted migration parity, deployed routes, effective grants, RLS, Auth revocation, Flutter authority, and Edge Functions remain UNKNOWN/BLOCKED.

## Discovered reproducible vulnerability

No new exploitable vulnerability was discovered by these runtime tests. They confirmed expected denial behavior for the selected route handlers.

The tests do not establish that equivalent denial occurs in every alternate route, repository, SQL function, or deployed environment.

## Recommended remediation and next scope

Retain these tests as route-handler regression coverage. A subsequent authorized local phase may add:

1. Additional injected route-module tests for `businessApi`, `stayHostApi`, `stayAdminApi`, and `venueBookingsApi` where their dependencies can be controlled without a database.
2. A separate disposable-local PostgreSQL/RLS phase for cross-venue, direct profile mutation, protected function grants, and service-role boundaries.
3. A narrow test seam for full application middleware only if separately approved and designed to avoid listener startup.

Do not interpret this report as proof of PostgreSQL/RLS or production authorization.

## Final status

| Area | Status |
|---|---|
| Express route-handler runtime evidence | VERIFIED for five selected cases |
| Mocked dependency boundaries | Explicit and documented |
| PostgreSQL/RLS enforcement | NOT TESTED |
| Hosted/deployed authorization | UNKNOWN/BLOCKED |
| Flutter authorization | BLOCKED |
| LOGIN-role incident | POSSIBLE WRITE — UNRESOLVED |
| Production readiness | NO-GO |
