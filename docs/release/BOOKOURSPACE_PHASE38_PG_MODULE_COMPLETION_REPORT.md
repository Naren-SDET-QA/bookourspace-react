# BookOurSpace Phase 38 PG Module Functional E2E Report

## Verdict

The PG module is **not complete or release-verified**. React-only inspection and non-database contract tests passed, but the required customer/provider/admin PostgreSQL and Playwright journeys could not run because the disposable harness cannot initialize a fresh cluster safely.

No application or test-source changes were made. No hosted Supabase, migration, SQL, credentials, real email, payment, refund, or Flutter action occurred.

Production remains **NO-GO**. LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Implementation map

Customer surfaces include PG discovery/category navigation, Style 1/2/3 cards and detail flows, owner contact, availability, reservation and My Bookings surfaces. Relevant files include `src/components/PGSectionExperience.tsx`, `src/components/PGDekhoExperience.tsx`, `src/components/pg/PgStyleThreeDetail.tsx`, `src/components/pg/PgOwnerDashboard.tsx`, and PG booking clients/repositories.

Provider/server routes are registered under PG provider inventory, blocks, bookings and business-scoped routes. Admin PG operations are implemented through `src/server/pgAdminApi.ts` and the admin console components. PostgreSQL authority is implemented through the PG repository and local migration/RLS functions, not client state.

Existing tests include:

- `tests/pg-listings.integration.mjs`
- `tests/pg-bookings.integration.mjs`
- `tests/pg-browser-e2e.mjs`
- `tests/pg-browser-journey.e2e.mjs`
- `tests/pg-admin-console-e2e.mjs`
- `tests/pg-admin-browser-journey.e2e.mjs`
- PG payment/readiness and style/category tests.

These inventories show implementation exists, but do not prove complete end-to-end behavior.

## Local contract results

Command:

```sh
npx tsx --test tests/pg-category-filter.test.mjs tests/pg-owner-dashboard.test.mjs tests/pg-style3.test.mjs tests/pg-payment-readiness.test.mjs
```

Result: **11 passed, 0 failed**.

Coverage verified:

- PG category/subcategory filtering.
- Service Apartments/non-empty category behavior.
- Generic demo-card hiding during filters.
- Category selection persistence/clear behavior.
- Admin category-bar presentation.
- PG owner dashboard branding and avoidance of invented tenant/money counts.
- PG Style 3 card/detail behavior and owner contact/live-booking affordances.
- PG payment readiness requires merchant configuration and signed settlement verification.

An attempted combined invocation also included `tests/pg-payment-lifecycle.e2e.mjs` without its documented `phase1` or `phase2` argument. It exited **1** with `phase must be phase1 or phase2` before executing assertions. This is an invocation error, not a product failure.

## PostgreSQL harness blocker

Command:

```sh
bash supabase/tests/run_pg_integration.sh
```

Result: **exit 1 at initdb**, before migrations, fixtures, APIs, or browser journeys.

Observed error:

```
FATAL: could not create shared memory segment: No space left on device
```

Filesystem capacity was healthy. Local inspection showed multiple long-lived PostgreSQL clusters and shared-memory segments, including clusters associated with existing local development/test paths. Under the safety rules, unrelated processes and existing database data were not killed or deleted. No destructive cleanup was attempted.

The harness therefore cannot currently provide the required isolated customer/provider/admin PG evidence. The prior availability-region timeout cannot be fairly re-evaluated until a fresh disposable cluster can be initialized.

## Required journeys not verified

### Customer

Not verified end to end:

- Discovery through database-backed listing.
- Location/name search, filters, sorting and pagination against PostgreSQL.
- Detail media/amenities/pricing/rules from persisted records.
- Favorites/contact/enquiry persistence.
- Availability, guest/occupancy, booking status/history and cancellation persistence.

### Provider

Not verified end to end:

- Registration/onboarding through persisted PG business/listing.
- Listing creation/edit, image management, rooms/beds/capacity/pricing.
- Availability/block management.
- Draft/approval/publish visibility.
- Enquiry and booking-request management.

### Admin

Not verified end to end:

- PG dashboard search/filter/pagination.
- Provider/detail review.
- Approve/reject/suspend transitions.
- Post-action customer visibility and access restrictions.

### Email and payment

No local email sandbox was invoked. No real customer email was sent. PG payment source and tests were inspected only; no real transaction/refund or hosted gateway was used. Local payment lifecycle remains blocked on the disposable database harness and valid phase arguments.

## Source/test changes

None.

No confirmed, authorized local application defect was reproduced, so no fix or regression test was added. The only observed failures were harness/resource or invocation failures.

## Next safe action

1. Obtain owner-approved cleanup/maintenance of the stale local PostgreSQL clusters, or use a separately provisioned disposable loopback environment.
2. Confirm the target is disposable and has sufficient shared-memory resources.
3. Run the documented PG integration phases with the harness-generated identities and exact arguments.
4. Run PG browser customer/provider/admin journeys and inspect API/database persistence.
5. Run payment phase tests only with local fixtures/test-mode semantics and no real money.
6. Reassess any application defect only after a genuine runtime failure is reproduced.

The PG module must not be marked complete based on the 11 passing contract tests.
