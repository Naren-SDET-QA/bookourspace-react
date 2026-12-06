# BookOurSpace Phase 23 PG Booking Ownership Remediation Report

## Outcome

The confirmed PG booking ownership defect was fixed locally in the application repository. New bookings now derive `business_id` from the trusted listing row and persist it through a narrowly scoped server-side update. Client-supplied business identifiers are ignored.

No migration, RLS policy, hosted database, production data, credential, deployment, or Flutter code was changed. Production authorization remains **NO-GO**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Root cause

1. `POST /api/pg/bookings` in `src/server/pgBookingsApi.ts` authenticates the customer and delegates to `PgBookingRepository.createBooking`.
2. `PgBookingRepository.createBooking` calls `public.pg_create_booking(...)`.
3. The trusted function in `supabase/migrations/20261103210000_pg_booking_lifecycle.sql` creates `public.bookings` rows from the selected PG listing but does not populate `business_id`.
4. Owner reads in `PgBookingRepository.listBookings` require both `l.owner_id = auth.uid()` and, for a business-scoped actor, `b.business_id = $1`.
5. The business relationship is already present on the trusted `public.listings.business_id` row, and the database column accepts the value.

This caused an authorized listing owner’s own booking to be omitted from `GET /api/pg/bookings`. It did not expose another owner’s booking.

## Implementation

Changed application file:

- `src/server/pgBookingRepository.ts`

After the booking function returns a new booking ID, the repository:

- Reads `business_id` from the selected listing using the server-controlled `listingId`.
- Does not read or trust any client-supplied business field.
- Switches the existing transaction to the server-only `service_role` database context using the already verified actor subject.
- Updates only the newly created booking when its ID, listing ID, authenticated customer ID, and `business_id is null` all match.
- Leaves replayed bookings unchanged and preserves existing pricing, inventory, idempotency, cancellation, and approval behavior.

This is intentionally application-local because the required column and relationship already exist. No schema or migration change was necessary.

## Regression coverage

Changed test file:

- `tests/pg-bookings.integration.mjs`

The test now sends a hostile `business_id` for Owner B while creating a customer booking for Owner A’s listing, then queries the disposable database to verify that the stored value is Owner A’s listing business. Existing owner-read and cross-customer isolation assertions remain intact.

Covered behaviors:

- New PG booking stores the listing-derived business ID.
- Client cannot assign the booking to another business.
- Listing owner can retrieve the booking.
- Another customer cannot retrieve it.
- Admin can retrieve it.
- Existing booking validation, allocation, idempotency, occupancy, concurrency, cancellation, and persistence continue to work.

## Validation results

### Disposable PostgreSQL harness

Command:

```sh
bash supabase/tests/run_pg_integration.sh
```

Passed before the harness reached a later unrelated admin-console browser journey:

- Listing Phase 1: 31/31.
- Direct listing RLS: Owner A saw their own listing; Owner B saw zero rows.
- Listing Phase 2: 9/9.
- PG booking Phase 1: 38/38, including the new business-ID assertion and owner booking visibility.
- PG booking Phase 2 after API restart: 6/6.
- Browser PG discovery/inventory/customer journey: 12 checks passed.

The complete harness was then stopped after hanging in the existing later provider/Admin console/customer browser journey. The process was interrupted safely; the harness cleanup ran. That bounded UI failure does not invalidate the passing booking regression, but it prevents claiming a completely green harness.

### Express runtime suite

Command:

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

### Hygiene and secret checks

- `git diff --check`: passed.
- Trailing-whitespace scan over changed Phase 23 files: passed.
- Secret-leak scan over changed Phase 23 files: passed.

## Existing booking data

No existing production or hosted records were inspected or modified. No bulk backfill was performed.

The local fix only assigns `business_id` to newly created, non-replayed bookings when the selected trusted listing has a non-null business relationship. Existing rows with missing `business_id` remain unchanged. A future repair would need to reconstruct relationships from trusted `listing_id`/venue references, identify ambiguous or missing mappings, and receive separate approval for any migration or data update.

## Remaining risks and gaps

- Existing historical bookings with null `business_id` may still be invisible to business-scoped owner reads.
- The repository’s service-role post-processing must receive focused review before production use; hosted function and grant parity remain unverified.
- Venue ownership, venue-booking access, profile role/status mutation, suspended identities, and service-role boundary coverage remain incomplete.
- Hosted migrations, deployed function privileges, effective RLS, and production data are unverified.
- The later admin-console browser journey remains blocked/hanging and needs separate investigation.

## Files changed in Phase 23

- `src/server/pgBookingRepository.ts`
- `tests/pg-bookings.integration.mjs`
- `docs/security/BOOKOURSPACE_PHASE23_PG_BOOKING_OWNERSHIP_REMEDIATION_REPORT.md`

## Recommended Phase 24

Perform a read-only local audit and separately approved repair design for historical bookings with null `business_id`, then expand database tests for venue bookings, role/status escalation, suspended identities, and service-role ownership boundaries. Do not backfill hosted data until mapping completeness, migration approval, and independent verification are available.

**Production authorization: NO-GO.**

