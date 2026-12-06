# BookOurSpace Phase 21 PostgreSQL/RLS Remediation Report

## Outcome

The approved disposable PostgreSQL harness was executed locally. It created a temporary PostgreSQL 17.11 cluster on loopback, applied the repository schema and migrations to that scratch database, started the real API against it, and exercised real HTTP routes. No hosted service, production database, credential, deployment, Docker process, or Flutter code was used.

No authorization bypass was reproduced, so no application, SQL, migration, RLS, or test-source fix was made in this phase. Production readiness remains **NO-GO**. Flutter remains **BLOCKED**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Pre-flight and safety

- Repository: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- Existing dirty and untracked work was preserved.
- The approved harness is `supabase/tests/run_pg_integration.sh`.
- PostgreSQL version: `17.11` (local Homebrew installation).
- Database target: temporary database `bos_pg_it` inside a temporary, marker-protected `PGDATA` directory.
- Network target: loopback only (`127.0.0.1`); the browser build used a deliberately unusable local Supabase URL.
- Cleanup: the harness stopped the API and PostgreSQL cluster and removed its owned temporary directory after the failed run.
- No production or hosted connection configuration was used.

## Database harness execution

Command:

```sh
bash supabase/tests/run_pg_integration.sh
```

Observed results:

- PostgreSQL 17.11 started successfully on a random loopback port.
- Baseline schema and repository migrations applied successfully to the scratch database.
- Scratch database contained 92 tables and 346 indexes after setup.
- Disposable browser build completed.
- Synthetic admin, Owner A, Owner B, and customer identities were seeded.
- The real API started on loopback.

The run stopped in the existing Phase 1 HTTP assertions with `checks=31 failures=6`.

Passed security-relevant assertions included:

- Owner B could not edit Owner A’s listing (`404`).
- Owner B could not deactivate Owner A’s listing (`404`).
- Owner B’s list did not include Owner A’s listing.
- Owner B’s list contained only Owner B’s listing.
- Customer access to the provider-listings API was denied.
- Provider owner identity was derived from the authenticated session rather than the request body.
- Provider B could create and access its own listing.
- Admin listing visibility worked for the seeded super-admin path.

## Existing harness failures

The six failures were:

1. Stale `expectedUpdatedAt` expected `409`, received `403`.
2. Owner A update expected `200`, received `403`.
3. Update price-unit preservation could not be evaluated because the update was denied.
4. Update entity-type preservation could not be evaluated because the update was denied.
5. Update payload merge could not be evaluated because the update was denied.
6. Unmapped identity expected `403 POSTGRES_IDENTITY_UNMAPPED`, received `500 BUSINESS_CONTEXT_UNAVAILABLE`.

Source inspection explains the first five as existing harness drift: current `server.ts` requires a valid `x-business-id` for providers who have business rows, while the legacy Phase 1 fixture requests do not provide that header. The route is failing closed before the repository’s stale-write or owner-update logic is reached. This is not evidence of an authorization bypass.

The unmapped-identity result is also fail-closed (`500`) rather than an unauthorized success. It indicates an error-contract or test-fixture mismatch that should be investigated separately; it does not establish data disclosure or mutation.

Because the harness stopped before its later phases, its direct RLS checks and restart/persistence checks were not reached in this run. No claim is made that those checks passed.

## Vulnerability assessment

### Cross-owner listing read and write

The real route/API path denied Owner B’s attempts to edit and deactivate Owner A’s listing and filtered Owner A’s listing from Owner B’s list. This is meaningful runtime evidence for the exercised listing routes and identities.

The run did not complete the full venue, booking, profile-role, account-status, suspended-account, or customer-escalation matrix. Those remain unverified at the PostgreSQL/RLS boundary.

### Role and account-status mutation

No local PostgreSQL test in this run reached profile role or `account_status` mutation endpoints. No vulnerability was reproduced. Database enforcement remains unverified and requires dedicated route/RLS cases with separate authenticated identities and safe mutation fixtures.

### Suspended or revoked accounts

No database-backed suspended-account mutation/read case completed. Existing local Express tests cover a revoked scope denial in the super-admin route, but that is not equivalent to PostgreSQL/RLS enforcement.

### Service-role operations

No service-role key was exposed or inspected. The local source pattern was previously found to derive identity before bounded privileged operations, but service-role queries and RPCs remain dependent on predicates that were not all exercised by this run. No service-role bypass was reproduced.

## Regression validation

Command:

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**. These are isolated Express runtime tests; they do not prove hosted PostgreSQL/RLS security.

No application source, SQL, migration, RLS policy, configuration, or test file was changed in Phase 21. The only intended new file is this report.

## Remaining gaps and required follow-up

- Repair or version the existing disposable harness fixture so provider requests include an approved business context, then rerun the full harness.
- Add a separate local DB test phase for venue ownership, listing ownership, booking visibility/actions, profile role/status mutation, customer escalation, and suspended identities.
- Ensure direct RLS assertions run under separate `authenticated` identities and are not replaced by service-role or application mocks.
- Add safe assertions for service-role RPCs, including server-derived identity, ownership, active status, and business scope.
- Investigate the `BUSINESS_CONTEXT_UNAVAILABLE` versus `POSTGRES_IDENTITY_UNMAPPED` error-contract mismatch without weakening fail-closed behavior.
- Verify hosted migration parity and deployed policy/function privileges separately before production approval.

Any fix to SQL, migrations, RLS policies, hosted functions, credentials, or production data requires a separate approved phase and must not be inferred from this local run.

## Final status

The local run provides useful evidence for provider-listing cross-owner isolation and confirms the existing Express runtime suite remains green. It does not establish complete PostgreSQL/RLS security, and the six harness assertion failures must be resolved or explicitly re-baselined before treating the database harness as a complete regression gate.

**Production authorization: NO-GO.**

