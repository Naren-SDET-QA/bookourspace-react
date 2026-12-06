# BookOurSpace Phase 25 Historical Booking and Admin Journey Report

## Executive result

No historical booking records were accessed or modified. The repository contains no production snapshot or reliable local historical dataset from which counts can be calculated. Historical PG booking ownership is therefore **not verifiable with available evidence**.

Phase 23’s new-booking behavior remains supported by source inspection and the existing disposable harness evidence. The admin-console journey remains unresolved: the last emitted success is provider application submission, followed by the admin transition/console-heading wait. The available run did not capture a definitive browser, network, or application error, so root cause remains **unknown**.

No source, test, SQL, migration, RLS, configuration, database, hosted, credential, deployment, or Flutter changes were made. Production remains **NO-GO**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Objective A — Historical PG booking inventory

### Available evidence

Inspected:

- `docs/security/BOOKOURSPACE_PHASE23_PG_BOOKING_OWNERSHIP_REMEDIATION_REPORT.md`
- `docs/security/BOOKOURSPACE_PHASE24_POST_REMEDIATION_AUDIT_REPORT.md`
- `src/server/pgBookingRepository.ts`
- `tests/pg-bookings.integration.mjs`
- `supabase/migrations/20261103210000_pg_booking_lifecycle.sql`
- `supabase/migrations/20261112020000_business_ownership_phase2_backfill.sql`
- Existing local PG harness fixtures and tests.

The local fixtures create synthetic records inside a temporary database and clean them up. They are not historical data. The Phase 23 harness creates new PG bookings with the listing-derived business and verifies owner visibility; it does not provide evidence about pre-existing records.

### Trusted relationship

PG bookings retain `listing_id` and identify themselves with `payload->>'source' = 'pg_booking'`. `public.listings.business_id` is the trusted business relationship used by the Phase 23 correction. The database column `public.bookings.business_id` is nullable.

### Classification

| Classification | Evidence required | Phase 25 finding |
|---|---|---|
| Safely reconstructable | PG booking has one valid `listing_id`; that listing has one non-null `business_id`; owner/business relationship is consistent | Classification rule established, but no records/counts available. |
| Ambiguous | Listing exists but business is null, ownership changed, references disagree, or multiple business candidates exist | Classification rule established, but no records/counts available. |
| Unrecoverable | Missing/deleted listing, invalid reference, or no trusted business/owner chain | Classification rule established, but no records/counts available. |
| Not verifiable with available evidence | No approved historical snapshot/export or hosted access | **All historical counts and record-level classifications are in this category.** |

### Exact counts

| Population | Count |
|---|---:|
| Historical PG bookings inspected | Not available |
| Historical PG bookings with missing `business_id` | Not available |
| Safely reconstructable | Not available |
| Ambiguous | Not available |
| Unrecoverable | Not available |

These are evidence limits, not zero counts. No SQL was executed against a historical or hosted database, and no backfill was attempted.

### Recommended safe audit

With separate approval for an approved disposable snapshot or local export, run a read-only inventory that selects only PG bookings with null `business_id`, joins by trusted `listing_id`, checks listing/business consistency, and writes results to an isolated report. Do not update rows. Any reconstruction with missing or conflicting relationships must remain manual-review data.

## Objective B — Admin-console journey

### Exact sequence

The existing `tests/pg-admin-console-e2e.mjs` sequence is:

1. Applicant customer context opens the local marketplace.
2. Applicant submits the provider application.
3. Test logs `PASS provider submits a PG application in the real customer UI`.
4. A separate admin context opens the local marketplace.
5. Admin clicks `Open All Sections & Quick Menu`.
6. Admin clicks the banner `Admin` button.
7. Test waits up to 45 seconds for heading `BookOurSpace Admin Console`.

The observed Phase 23/24 run emitted step 3 and no later success log. The process remained active and was safely interrupted. Cleanup completed.

### Relevant source behavior

- `src/App.tsx` applies the `#admin`/admin-console state only after `authUser` and `isAdminSession` are available.
- The same component rejects non-admin roles and retains the hash while session hydration is unresolved.
- `tests/pg-admin-console-e2e.mjs` uses a signed local admin session in a fresh browser context.
- `gotoMarketplace` waits for the root, but intentionally allows the loading-text wait to expire silently.
- The test has no per-step diagnostic around the quick-menu click, Admin button click, resulting hash, `/api/auth/me`, console errors, or network failures before the heading wait.

### Failure timeline and evidence

| Point | Evidence | Result |
|---|---|---|
| Applicant application submission | Explicit PASS log | Succeeded. |
| Admin marketplace navigation | No log | Not directly verified. |
| Quick-menu click | No log | Not directly verified. |
| Admin banner click | No log | Not directly verified. |
| Admin-console heading | No success or timeout stack captured in the retained output | Not verified. |
| Network/console/page errors | No retained trace for this transition | Not available. |

### Root-cause classification

The exact cause remains **unknown**. The available evidence cannot distinguish:

- admin route/state rendering,
- session hydration or `/api/auth/me`,
- provider-application side effects,
- admin data loading,
- selector timing/sticky UI behavior, or
- local browser/test-environment timing.

It is not justified to call this an authorization defect. The test uses an admin fixture and the prior local API authorization checks passed, but the transition itself was not observed sufficiently.

### Smallest reproducible failure

The smallest currently reproducible boundary is: after the applicant submission succeeds, the admin-context transition fails to produce a verified `BookOurSpace Admin Console` heading within the existing flow. The exact failing wait is inferred from the next source statement but was not captured with a timeout stack.

### Recommended minimal remediation

Before any implementation, run this existing journey with bounded diagnostics only:

- log URL/hash after each navigation and click;
- capture `/api/auth/me` request/response status and body shape with secrets redacted;
- capture browser console, page errors, and failed local requests;
- wrap the Admin button and console-heading waits with explicit step labels;
- capture a disposable screenshot at the first failed transition.

Then choose the smallest test-only wait/selector correction if the evidence shows automation timing. If the evidence shows application routing or session failure, open a separate implementation decision; do not alter authorization to make the test pass.

## Tests and commands

Executed:

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

Reviewed existing command/evidence:

```sh
bash supabase/tests/run_pg_integration.sh
```

Prior retained Phase 23 evidence: listing 31/31, listing persistence 9/9, PG booking phase 1 38/38, PG booking phase 2 6/6, PG browser journey 12 passed; later admin-console journey stopped after the provider-application success log. No new database run was required to answer the read-only evidence question, and no historical data was available.

Validation:

- `git diff --check`: passed.
- Trailing-whitespace scan: passed.
- Secret-leak scan: passed.

## Remaining gaps and authorization blockers

- Historical counts and records require an approved disposable snapshot/export; hosted access remains prohibited.
- Any historical backfill requires separate data-change/migration approval and must not guess ambiguous relationships.
- Admin-console diagnostics are insufficient to identify a definitive root cause.
- Venue booking, role/status escalation, suspension/revocation, and service-role boundaries remain incomplete.
- Production RLS/function/grant parity remains unverified.

## Recommended next phase

Phase 26 should be a diagnostics-only admin journey run with step-level browser/network evidence, plus a separately approved read-only historical booking inventory against an explicitly disposable snapshot or export. No fixes or backfill should begin until those evidence prerequisites are met.

**Production authorization: NO-GO.**

