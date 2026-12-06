# BookOurSpace Phase 24 Post-Remediation Audit Report

## Executive result

Phase 23’s local correction is supported by source inspection and disposable PostgreSQL regression evidence. New PG bookings derive `business_id` from the trusted listing relationship, hostile client input cannot override it, the listing owner can read the booking, and another customer remains isolated.

The Phase 24 audit made no source, test, SQL, migration, RLS, configuration, database, hosted, or Flutter changes. Historical production/local records were not inspected or modified. Production authorization remains **NO-GO**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 23 verification

### Source-to-test trace

- `src/server/pgBookingsApi.ts` authenticates the request and permits only an authenticated customer to create a PG booking.
- `src/server/pgBookingRepository.ts:createBooking` calls the database booking function, then reads `business_id` from `public.listings` using the server-controlled `listingId`.
- The follow-up update is constrained by booking ID, listing ID, authenticated customer ID, and `business_id is null`, and runs under the server-only service role inside the same transaction.
- Client input is not used to select the stored business. The Phase 23 test intentionally sends Owner B’s business ID and verifies Owner A’s listing business is stored.
- `listBookings` applies the owner/business scope, while customer and admin paths remain covered.

### Focused evidence

Command:

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

The approved disposable harness was also run:

```sh
bash supabase/tests/run_pg_integration.sh
```

Before the later admin-console journey stopped, it recorded:

- Listing Phase 1: **31/31 passed**.
- Direct listing RLS: Owner A saw their listing; Owner B saw zero rows.
- Listing Phase 2: **9/9 passed**.
- PG booking Phase 1: **38/38 passed**, including listing-derived `business_id`, owner visibility, and cross-customer isolation.
- PG booking Phase 2 after restart: **6/6 passed**.
- PG browser discovery/inventory/customer journey: **12 passed**.

The harness then stopped in its existing admin-console browser journey after logging:

```text
PASS provider submits a PG application in the real customer UI
```

The next awaited operation is the admin-console transition and heading wait in `tests/pg-admin-console-e2e.mjs` (`Open All Sections & Quick Menu` → `Admin` → `BookOurSpace Admin Console`, timeout 45 seconds). No later success log was emitted. The process was interrupted safely after it remained running; disposable cleanup completed.

## Historical PG booking audit

### What was inspected

The local schema and migration definitions show:

- `public.bookings.business_id` is an existing nullable relationship column.
- PG bookings retain `listing_id` and are marked with `payload->>'source' = 'pg_booking'`.
- The business backfill migration already uses trusted listing relationships for rows with a non-null listing business:

```sql
update public.bookings x
   set business_id = l.business_id
  from public.listings l
 where l.id = x.listing_id
   and x.business_id is distinct from l.business_id
   and l.business_id is not null;
```

- Rows still lacking a relationship are placed in the migration’s review inventory rather than guessed.

### Classification method

For a future approved read-only audit, classify only PG bookings with `business_id is null`:

| Classification | Trusted evidence | Safe conclusion |
|---|---|---|
| Safely reconstructable | Exactly one referenced listing by `listing_id`, with non-null `listings.business_id`, and consistent owner/business relationship | Candidate for a reviewed backfill; no automatic update in Phase 24. |
| Ambiguous | Listing exists but business is null, multiple historical ownership/business candidates exist, or venue/property references disagree | Requires manual review and an explicit authority decision. |
| Unrecoverable | Missing listing, deleted relationship, invalid reference, or no trusted owner/business chain | Do not guess; retain for incident/data review. |

### Counts and limitations

No historical database was queried in Phase 24. The disposable Phase 23 database was destroyed by the harness, and hosted/production access is prohibited. Therefore exact counts for safely reconstructable, ambiguous, and unrecoverable records are **NOT VERIFIED / NOT AVAILABLE** in this phase. No claim is made about production data volume or completeness.

Recommended future audit output is a read-only report containing counts and record identifiers only after a separately approved disposable snapshot or authorized export is provided. Any backfill requires a separate migration/data-change approval.

## Admin-console hang investigation

### Observed boundary

The last successful action was the applicant’s provider registration submission in the real local UI. The next code path is the admin browser context loading the marketplace, opening the quick menu, selecting `Admin`, and waiting for the `BookOurSpace Admin Console` heading.

Relevant waits and dependencies include:

- `gotoMarketplace`: local UI navigation and root rendering.
- Admin quick-menu and banner role lookups.
- Admin console heading wait with a 45-second timeout.
- Subsequent PostgreSQL-backed provider-application fetch and UI registration wait.

The available output does not include a timeout stack, browser network trace, console trace, screenshot, or response status from the admin transition. Therefore the precise failure mechanism is **NOT VERIFIED**.

### Classification

The hang is currently best classified as a **test-harness/browser-flow issue or unresolved environment-dependent UI state**, not a confirmed authorization defect. The prior successful API and PostgreSQL booking checks do not establish that the admin UI route, menu state, or registration fetch completed. No application behavior was changed to mask it.

### Smallest safe next investigation

Run the admin-console journey as an isolated disposable test with bounded diagnostics around each transition:

1. Record the URL/hash and DOM after the quick-menu click.
2. Capture local `/api/` request/response status and browser console/page errors.
3. Add an explicit timeout message around the `Admin` button and console heading waits.
4. Capture a screenshot only in the disposable harness.
5. Determine whether the failure is missing UI state, a local API response, or a selector/timeout mismatch.

Only after evidence should a test-only selector/wait correction be considered. No production behavior change is currently justified.

## Remaining security gaps

- Historical booking rows with null `business_id` remain unverified and may require approved remediation.
- Hosted migration parity, deployed grants, function privileges, effective RLS, and production data remain unverified.
- Venue ownership and venue-booking isolation need dedicated database tests.
- Profile role escalation, account-status mutation, suspension/revocation, and service-role boundaries remain incomplete.
- The admin-console browser journey remains unresolved.
- Existing local tests cannot establish production authorization readiness.

## Exact commands and results

- `npx tsx --test tests/runtime-authorization-route-modules.test.mjs` — **9 passed, 0 failed**.
- `bash supabase/tests/run_pg_integration.sh` — listing and PG booking phases passed; later admin-console browser journey remained running after the provider-application success log and was safely interrupted; cleanup completed.
- `git diff --check` — passed.
- Trailing-whitespace scan — passed for the report and audited Phase 23 files.
- Secret-leak scan — passed for the report and audited Phase 23 files.

## Recommended Phase 25

Obtain separate approval for a read-only historical booking relationship audit using a disposable snapshot or approved local export, then investigate the admin-console browser transition with bounded diagnostics. Do not backfill records, modify policies, or change hosted data until counts, mapping completeness, and authority are independently reviewed.

**Production authorization: NO-GO.**

