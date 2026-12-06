# BookOurSpace Phase 15 Runtime Authorization Test Feasibility Report

## Executive conclusion

Genuine local runtime authorization tests are **partially feasible** at the isolated Express-module level, but not yet safe or complete as a full application authorization suite.

The repository has injectable route registration functions and existing loopback HTTP harness patterns. Several modules accept a `verifySession` dependency, repositories, pools, and fetch implementations, which makes focused handler tests possible with deliberately local fakes. However, `server.ts` is not a passive app factory: it performs startup checks, creates repositories, loads environment configuration, and starts an HTTP listener from `startServer()` at module execution. Importing the full application is therefore not a safe isolated test seam without a future test-only refactor.

PostgreSQL/RLS runtime testing is **eventually feasible** through existing disposable-local scripts, but those scripts initialize PostgreSQL, execute SQL, create/write fixtures, and run application processes. They were inspected only and were not run in Phase 15. No safe database harness was started or connected.

Phase 16 status: **NO-GO for implementation under the current safety gate; CONDITIONAL GO for a separately approved, test-only route-module harness and a separately approved disposable local database phase.**

Production readiness remains **NO-GO**. Flutter authorization remains **BLOCKED**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Existing runtime test infrastructure

### Package and execution model

`package.json` defines:

- `npm test`: `tsx --test --test-concurrency=1 tests/*.test.mjs`
- `npm run e2e`: Playwright Chromium tests
- Multiple database/service/E2E scripts, including PostgreSQL integration and local Supabase-style harnesses
- No dedicated Jest, Vitest, Supertest, or exported Express-app test entry point

The current tests use Node’s built-in test runner, `tsx`, Express loopback servers, native `fetch`, local fake upstreams, dependency injection, and source-contract assertions.

### Existing runtime patterns

The repository already contains useful patterns:

- Route modules such as `registerAccountClosureApi`, `registerPlatformApi`, `registerBusinessApi`, `registerStayHostApi`, `registerProviderListingsApi`, and payment modules accept an Express app plus injected dependencies.
- Tests create an Express app, register one module, bind to `127.0.0.1` on an ephemeral port, call it with `fetch`, then close the server.
- Tests inject `verifySession`, `fetchImpl`, repositories, stores, and local fake upstream services.
- `tests/account-closure-api.test.mjs`, `tests/authentication-security.test.mjs`, `tests/production-fail-closed.test.mjs`, and `tests/super-admin-session-store-independence.test.mjs` demonstrate relevant harness styles.
- Existing PostgreSQL integration tests are explicitly gated by `BOS_LISTINGS_DATABASE_URL` or start disposable local PostgreSQL through shell scripts.

These are real runtime tests when they invoke the registered handler and inspect an HTTP response. They remain limited by the injected fake authority or database boundary.

## Express initialization and authorization architecture

### Application initialization

`server.ts` creates the Express app inside `startServer()`, registers middleware and routes, creates an HTTP server, and calls `httpServer.listen(...)`. The file ends with `startServer().catch(...)`; it does not export a testable app instance.

Startup also evaluates environment and persistence state, including PostgreSQL repositories, production fail-closed checks, Supabase configuration, CORS/rate limiting, static/Vite setup, and database-free preview behavior.

Consequences:

- Importing `server.ts` for a test can start a listener and execute unrelated startup behavior.
- A test can accidentally load environment/database configuration unless the process is carefully isolated.
- Full-app runtime tests cannot safely be treated as local unit tests today.

### Authentication middleware and session resolution

The local React server uses `verifySessionTokenFromRequest` in `server.ts`:

- Reads `x-bos-session-token` or `Authorization: Bearer`.
- Requires a two-part signed token and verifies the HMAC.
- Validates user ID, allowed role vocabulary, expiry, and issued-at bounds.
- Checks revocation through the local store outside production and an in-memory set in production.

Many routes call this function directly. A shared provider/business middleware covers paths including provider, stay host, services, PG bookings, service bookings, venue bookings, and stay bookings. It verifies a session, checks provider/customer route scope, requires a business ID where applicable, and queries PostgreSQL membership/module state.

This is runtime-capable in principle, but the verifier is private to `server.ts`; route-module tests must inject a verifier or the application needs a future test seam.

### Profile and role resolution

The `/api/auth/me` path re-resolves `profiles.role` and `profiles.account_status` through the provider listing repository in production and fails closed for missing/inactive/unknown profiles. Other privileged handlers also re-read profile state or use injected repositories.

The local compatibility path has separate behavior and is disabled for production. Tests must not treat local JSON compatibility as equivalent to production profile/RLS authority.

### Venue and business ownership

Provider/business middleware derives the actor from the verified session and selects business context from the request header only as a selector. Membership, active status, business approval/enabled state, module access, and route-module alignment are re-derived from PostgreSQL. Venue/listing modules add owner/admin checks and owner-scoped repository queries.

This creates a viable module-level runtime target with a fake repository or pool for Express predicate behavior. It does not prove database RLS or every route path.

### Service-role usage

Payment, booking, media, and related modules use service-role database context for bounded operations. Existing source shows actor/session and profile checks in selected payment paths before `SET LOCAL ROLE service_role` and trusted RPC calls.

A safe runtime test can assert that an injected fake client receives no service-role operation when the actor is absent, inactive, or unauthorized. It cannot prove PostgreSQL grants, SECURITY DEFINER behavior, or service-role bypass semantics without a disposable database.

### Account deletion

`src/server/accountClosureApi.ts` is a good isolated runtime seam: it accepts an Express-like app and injectable `fetchImpl`, verifies the bearer token against the Auth user endpoint, requires recent Google authentication, and passes the verified user ID to the closure RPC. Existing tests already exercise successful self-closure and stale-auth denial.

The local React implementation can support additional runtime tests for missing identity, mismatched subject behavior, repeated requests, and upstream failure. The Flutter `delete-account` Edge Function cannot be tested because its source and deployment are unavailable.

## Runtime feasibility by scenario

| Scenario | Isolated runtime feasibility | Safe evidence possible now | Blocking boundary |
|---|---|---|---|
| Customer attempting admin access | Feasible in a route-module harness; likely feasible for injected `verifySession` handlers | Assert 401/403 from selected registered module using customer claims | Full `server.ts` app is not exported; route inventory and production repository path need selection |
| Customer attempting owner access | Feasible for `registerStayHostApi`, provider/business modules, and similar handlers with injected dependencies | Assert role/ownership denial before repository mutation | Some paths require PostgreSQL business context or repository behavior |
| Owner accessing another venue | Partially feasible with injected repository/pool returning ownership mismatch | Assert handler denies and does not call mutation repository | Actual SQL/RLS cross-venue enforcement remains unavailable without database |
| Unauthorized profile role mutation | Partially feasible for any Express admin route with injected session/store; direct profile mutation is database-bound | Assert route rejects customer/non-admin and does not invoke management dependency | Direct table UPDATE, column grants, RLS, and protected RPC require PostgreSQL |
| Unauthorized account-status changes | Feasible at HTTP/module level for admin route guards with injected dependencies | Assert customer/inactive/non-super-admin is denied | Actual `manage_user_access` function privileges and table state require PostgreSQL |
| Revoked role during active session | Partially feasible with a mutable fake profile resolver and repeated requests to a registered module | Assert the second request is denied after profile state changes | Full active-session/Auth revocation semantics and endpoint completeness are not proven |
| Account deletion authorization | Feasible and already partly implemented through `accountClosureApi` injection | Assert subject binding, recent-auth denial, upstream RPC suppression on failure | Flutter/Edge Function and retention semantics remain blocked |
| PostgreSQL/RLS enforcement | Not feasible under this phase’s no-service/no-SQL restriction | Only inspect harness scripts and safety guards | Requires approved disposable local PostgreSQL/Supabase-compatible environment |

## Database isolation assessment

The repository contains disposable-local database infrastructure, including `run_pg_integration.sh`, `run_local_validation.sh`, `run_local_auth_isolation.sh`, and related scripts. The inspected scripts:

- Allocate loopback ports and temporary directories.
- Start PostgreSQL or local Supabase-style services.
- Apply migrations or SQL fixtures.
- Create and mutate synthetic users/resources.
- Run application processes against loopback URLs.
- Perform cleanup on exit, with scoped-path and ownership-marker checks in several scripts.

This is evidence that a future local database test can be designed, not evidence that it is currently safe to run. Phase 15 did not start Docker, PostgreSQL, Supabase, or any database service, and did not execute SQL.

The repository also contains environment files and scripts that can reference database or Supabase targets. Their presence makes environment isolation mandatory; no environment-file contents were loaded or printed for this review.

Required database prerequisites:

1. Separate written approval for disposable local database startup and writes.
2. A verified loopback-only target assertion before connection.
3. A temporary database/data directory with ownership marker and cleanup trap.
4. No hosted URL, credential, linked Supabase project, or production environment inheritance.
5. Ordered migration/schema review before fixture creation.
6. Synthetic actors/resources only, with explicit cleanup verification.
7. A test report that labels database results local-only and does not infer hosted parity.

## Unsafe or blocked paths

The following were not run and should remain blocked without separate approval:

- `npm test` as a whole, because its glob includes database/integration/E2E-style tests with varied environment behavior.
- `npm run test:db`, `test:db:pg`, payment/service/realtime/database scripts, because they execute SQL, start services, or create/write fixtures.
- Playwright/E2E scripts, because they may start servers, use external-like routes, or exercise database-backed flows.
- `npm run dev`, `start`, or direct `tsx server.ts`, because application startup opens a listener and evaluates environment/database state.
- Supabase CLI, linked commands, hosted URLs, provider APIs, credentials, and any migration execution.
- Any test that reads uncontrolled `.env` values or uses a non-loopback database URL.

The existing extensionless TypeScript import-resolution failure from Phase 12 is an additional obstacle for some imported route modules. It must be investigated in a test-only manner and not “fixed” by changing production TypeScript configuration.

## Recommended test architecture

### Layer 1: dependency-injected route-module runtime tests

Use Node’s test runner with an Express app bound only to `127.0.0.1` and an ephemeral port. Register one route module at a time. Inject:

- A deterministic verifier returning customer/provider/admin/inactive/revoked actors.
- An in-memory or call-recording repository.
- A fake PostgreSQL pool only where the module contract explicitly accepts one.
- A fake Auth/RPC `fetchImpl` restricted to loopback or direct in-memory responses.

Assert HTTP status and error code, repository/RPC call count, resource ID binding, and absence of service-role calls. These tests provide meaningful Express runtime evidence but not database enforcement.

### Layer 2: disposable local PostgreSQL/RLS tests

Run only after the database prerequisites are approved. Use synthetic customer A/B, owner A/B, admin/super-admin, inactive, and revoked actors. Assert both denial response and database state invariants. Include direct table, protected-function, cross-venue, service-role, and session/profile scenarios.

### Layer 3: hosted/deployed verification

Remain blocked. It requires separate authorization, provider evidence, migration parity, deployment identity, and resolution of the LOGIN-role incident. Local runtime results must not be promoted to hosted claims.

## GO/NO-GO for Phase 16

**NO-GO for immediate implementation.** The current repository supports a meaningful route-module runtime test phase, but Phase 16 must first receive explicit scope approval and an exact list of modules/routes. A full-app runtime suite and PostgreSQL/RLS suite are not safe under the current restriction.

**Conditional GO** only for a future test-only Phase 16 that:

- Modifies only test files and reports.
- Uses route-module dependency injection or a narrowly approved test seam.
- Uses loopback-only local fakes and does not import/start `server.ts` wholesale.
- Does not start a database unless separately approved.
- Reports runtime Express evidence separately from database/RLS evidence.
- Preserves all existing dirty/untracked files and does not alter production configuration.

## Validation and disposition

No tests, services, database, SQL, Supabase CLI, hosted API, or application process were executed. This was a local inspection-only phase.

Commands run:

```text
git status --short --branch\n+sed/rg inspection of package scripts, server initialization, route registration, test harnesses, and database guards
```

`git diff --check` was run after creating this report and produced no output for tracked diffs. Because the report is newly untracked, a direct trailing-whitespace scan was also run. A secret-pattern scan of the report produced no matches.

Only this report was created in Phase 15. No source, test, configuration, SQL, migration, RLS, hosted resource, credential, role, deployment, or infrastructure change was made.
