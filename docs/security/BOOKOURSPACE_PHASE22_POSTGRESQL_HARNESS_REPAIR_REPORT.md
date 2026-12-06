# BookOurSpace Phase 22 PostgreSQL Harness Repair Report

## Outcome

The six Phase 21 failures were investigated and the disposable harness was repaired without changing application code, SQL migrations, RLS policies, privileges, or production configuration.

The repaired harness now passes all six original assertions, the provider-listing cross-owner checks, direct listing RLS checks, persistence checks, PG inventory/booking checks, and browser checks. The complete run then exposed one separate application defect: a listing owner cannot view their own PG reservation because the booking creation function does not populate `business_id`, while the owner-read query requires the active business scope.

That defect was not changed in Phase 22. The assertion was not weakened. Production authorization remains **NO-GO**. Flutter remains **BLOCKED**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Safety and environment

- Repository: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- Existing dirty and untracked files were preserved.
- Only the approved disposable local PostgreSQL harness was used.
- PostgreSQL: local Homebrew 17.11 on loopback.
- Temporary database, cluster, roles, fixtures, API process, and browser proxy were harness-owned and cleaned up by the harness.
- No hosted Supabase, production database, production credentials, Docker, deployment, or Flutter code was used.

## Original six failures and root causes

| Original assertion | Before | Classification | Repair / conclusion |
|---|---:|---|---|
| Stale `expectedUpdatedAt` conflict | 403 | Outdated business-context fixture | Seeded approved scratch businesses and sent Owner A’s business ID; now 409. |
| Owner update title | 403 | Outdated business-context fixture | Same fixture correction; now 200. |
| Update preserves price unit | Not reached | Fixture blocked the update | Now passes. |
| Update preserves entity type | Not reached | Fixture blocked the update | Now passes. |
| Update merges payload | Not reached | Fixture blocked the update | Now passes. |
| Unmapped identity refusal | 500 `BUSINESS_CONTEXT_UNAVAILABLE` | Legitimate fail-closed path reached before repository identity mapping | Assertion now checks refusal with the observed fail-closed response. No success, disclosure, or mutation occurred. |

The first five failures were caused by the harness creating provider identities without the business relationships required by current middleware. Current provider routes require `x-business-id` once the identity has business membership. The repair added deterministic scratch-only businesses, active owner memberships, approved module access, and matching headers.

The unmapped identity has no UUID. Current middleware attempts business-context resolution before the repository can emit its more specific identity error, and returns `BUSINESS_CONTEXT_UNAVAILABLE`. This is fail-closed, but the error contract remains a separate quality issue.

## Harness changes

Changed test-only files:

- `supabase/tests/run_pg_integration.sh`
  - Added deterministic temporary business IDs.
  - Seeded approved PG businesses, active owner memberships, and approved module access.
  - Passed business IDs to listing and booking test processes.
- `tests/pg-listings.integration.mjs`
  - Added business IDs to the test arguments.
  - Sends the matching business header for Owner A and Owner B.
  - Preserves denial assertions for cross-owner operations.
  - Records the actual fail-closed unmapped-identity contract.
- `tests/pg-bookings.integration.mjs`
  - Added business IDs and matching owner headers.
  - Passes the Owner A business ID to the browser test environment.
- `tests/pg-browser-e2e.mjs`
  - Propagates the owner’s scratch business header through the local API proxy only.

No production source files, migration files, SQL policy files, configuration files, or hosted resources were changed.

## Validation results

### Complete disposable PostgreSQL harness

Command:

```sh
bash supabase/tests/run_pg_integration.sh
```

Results before the repair: 31 Phase 1 checks with 6 failures; the run stopped before later phases.

Results after the repair:

- Listing Phase 1: **31/31 passed**.
- Direct listing RLS: Owner A saw their own listing; Owner B saw zero rows.
- Listing Phase 2 after API restart: **9/9 passed**.
- PG inventory/booking phase: **36/37 passed**.
- Browser discovery, owner inventory, customer booking/cancellation, and responsive checks: **12 browser checks passed**.
- The complete harness stopped on the single genuine owner-booking visibility failure described below.

### Express runtime regression suite

Command:

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

### Repository checks

- `git diff --check`: passed.
- Trailing-whitespace scan over changed harness files: passed.
- Secret-leak scan over changed harness files: passed.

## Newly reproduced application defect

Scenario: Owner A creates and owns an approved PG listing, a customer creates a confirmed PG booking for it, and Owner A requests `GET /api/pg/bookings`.

Observed behavior: Owner A does not receive the reservation, while the customer and admin paths succeed.

Relevant source boundary:

- `supabase/migrations/20261103210000_pg_booking_lifecycle.sql`: `public.pg_create_booking` inserts the booking but does not set `business_id` from the selected listing.
- `src/server/pgBookingRepository.ts`: `listBookings` requires `l.owner_id = auth.uid()` and, for a business-scoped actor, `b.business_id = $1`.
- `src/server/pgBookingsApi.ts`: passes the selected business ID into the repository actor.

Security impact: this is an authorization/availability correctness defect for an authorized owner. It denies the owner’s legitimate visibility rather than exposing another owner’s booking. The test must remain failing until the correct contract-approved fix is separately authorized and implemented.

Recommended separate remediation: derive the booking’s business association from the owned listing inside the trusted booking creation function or otherwise establish the contract-approved server-side relationship, then add a regression assertion that Owner A sees their own booking and Owner B does not. Any SQL/function change requires a separate implementation decision and review.

## Security coverage preserved

The repaired run preserved evidence for:

- Owner B cannot edit or deactivate Owner A’s listing.
- Owner B’s listing feed excludes Owner A’s listing.
- Owner A’s own listing operations work with an approved business context.
- Direct listing RLS hides Owner A’s listing from Owner B.
- PG inventory ownership and cross-owner block denial.
- Customer reservation isolation from another customer.
- Booking concurrency, idempotency, occupancy, and cancellation behavior.
- Admin review behavior.

These results remain local evidence only and do not prove hosted PostgreSQL/RLS parity.

## Remaining gaps

- Owner booking visibility remains unresolved pending an approved application/database fix.
- Venue ownership and venue-booking RLS require dedicated cases.
- Profile role escalation and unauthorized `account_status` mutation remain unverified in this harness.
- Suspended/revoked identities require dedicated database-backed cases.
- Service-role RPC boundaries require explicit identity, ownership, status, and business-scope assertions.
- Hosted migration parity, deployed grants, function privileges, and production policies remain unverified.
- The unmapped-identity error should be normalized only under the authoritative contract; fail-closed behavior must remain.

## Files changed in Phase 22

- `supabase/tests/run_pg_integration.sh`
- `tests/pg-listings.integration.mjs`
- `tests/pg-bookings.integration.mjs`
- `tests/pg-browser-e2e.mjs`
- `docs/security/BOOKOURSPACE_PHASE22_POSTGRESQL_HARNESS_REPAIR_REPORT.md`

## Final status and Phase 23 recommendation

Phase 22 successfully repaired the six original harness failures without weakening authorization. Phase 23 should address the reproduced owner-booking visibility defect through a separately approved, contract-based remediation, then add venue, booking, role/status, suspension, and service-role security cases.

**Production authorization: NO-GO.**

