# BookOurSpace — Deferred Change SQL and Listing-Only Deployment Plan

Date: 2026-12-17  
Status: **PREPARED — NOT EXECUTED**

## Candidate A — disable online booking flags

Prepared SQL: `supabase/recovery/platform_module_flags_listing_only_remediation.sql`

Required approval arm, in the approved hosted session only:

```sql
set bos.listing_only_flags_approved = 'yes';
```

The script requires a non-read-only session, verifies exactly four expected live
rows, rejects unexpected enabled modules, updates only `function_hall`, `hotels`,
`pg` and `services`, and verifies `still_true=0, now_false=4`.

Rollback is separately armed and must not be combined with forward execution:

```sql
set bos.listing_only_flags_rollback_approved = 'yes';
```

Rollback requires all four rows to be false, restores only those four rows and
removes the `[listing-only-20261217]` marker. No SQL was executed.

## Candidate B — sample-data deletion protection

Prepared SQL: `supabase/recovery/sample_record_protection.sql`

Required approval arm in the approved hosted session:

```sql
set bos.sample_protection_apply_approved = 'yes';
```

The script creates an inventory and fail-closed delete triggers for the classified
sample media, Storage objects and sample Auth users. It never deletes data.
Rollback/removal requires a separately reviewed owner-approved SQL change after
confirming no customer ownership references the classified records.

## Listing-only deployment artifact

The deployable scope is limited to the reviewed `api-gateway` listing/read and
owner-management routes. The release operator must record the exact artifact
digest, target project, environment variable names (not values), deployment IDs,
HTTPS origin, smoke results and rollback revision.

Deployment remains blocked until Edge/Pages authorization, secrets/configuration,
rollback owner and smoke window are approved. `wrangler` is absent and no
deployment was attempted.

## Fail-closed endpoint checks

The targeted local suite passed 30/30 tests covering booking command boundaries,
listing owner isolation, media ownership, missing payment credentials/webhook
secrets, forged signatures, foreign bookings, duplicate callbacks, duplicate
payments, wrong amounts and oversized refunds. These results do not establish
hosted verification. Booking and payment operations remain disabled.

## Remaining approvals

- `cli_login_postgres` cleanup and R-4 field 8;
- booking-flag change approval;
- sample-protection application approval;
- listing-only Edge/Pages deployment and rollback approval;
- hosted owner-isolation and smoke verification;
- recovery plan approval before real customer data;
- separate R-6 migration approval; deferred candidates remain deferred.
