# BookOurSpace Phase 40 — PG Module E2E Execution Report

Date: 2026-11-29

## Result

The approved disposable PostgreSQL harness completed successfully. The real local API and browser journey covered customer, provider, and admin PG operations, persistence, ownership isolation, and booking conflict handling. Production remains **NO-GO**.

The PG module is not marked fully release-complete because fresh no-demo loading/error coverage, local email delivery, and gateway-backed payment verification were not all executed in this run.

## Environment recovery

Initial `initdb` failure was reproduced as PostgreSQL shared-memory exhaustion (`No space left on device`), not filesystem exhaustion. Local disk had approximately 94 GB available. Read-only inspection showed multiple pre-existing local PostgreSQL clusters and shared-memory segments. Existing processes and databases were preserved; no process was killed and no data was deleted.

A separate disposable cluster was then initialized with bootstrap-only options:

```text
BOS_PG_INITDB_OPTIONS='-c dynamic_shared_memory_type=mmap -c shared_buffers=32MB' bash supabase/tests/run_pg_integration.sh
```

The test harness was minimally adjusted so those initdb options do not leak into later `psql` or `pg_ctl` connections. This is test infrastructure only and does not change application behavior, schema, migrations, RLS, or production configuration.

## Actual execution and results

Command:

```text
BOS_PG_INITDB_OPTIONS='-c dynamic_shared_memory_type=mmap -c shared_buffers=32MB' bash supabase/tests/run_pg_integration.sh
```

Result: exit code 0.

Observed results:

- PostgreSQL 17.11 disposable cluster created and migrations applied.
- Listing phase 1: 31/31 checks passed.
- Listing phase 2: 9/9 checks passed after API restart.
- PG booking phase 1: 38/38 checks passed.
- PG booking phase 2: 6/6 checks passed after API restart.
- Browser/admin-provider-customer journey: 9 named workflow checks passed.
- Final verdict: `state=persisted rows=2 rls_isolation=verified conflict_atomicity=verified pg_bookings=verified json_store=untouched`.
- Harness output was recorded under its disposable temporary output directory and was cleaned up by the harness.

The browser checks exercised:

- Admin activation of a provider application through the server-authorized action.
- Provider creation of a pending PG listing through the real API.
- Admin approval and public-feed visibility.
- Provider date blocking/restoration with customer availability updates.
- Provider-owned listing isolation, room/bed creation and live availability.
- Owner inventory and server-side pricing.
- Customer unpaid booking, My Bookings, cancellation and bed restoration.
- Provider-side persisted resident booking lifecycle after refresh.

These were actual local route/API/database/browser executions, not static assertions. Hosted Supabase and production resources were not used.

## Changed files

The only Phase 40 support change made was in:

- `supabase/tests/run_pg_integration.sh` — permits an explicitly supplied, bootstrap-only `BOS_PG_INITDB_OPTIONS` value and clears `PGOPTIONS` before readiness checks. This addressed the local shared-memory constraint for the disposable harness.

All other dirty and untracked files were pre-existing and were preserved. No React application source, SQL, migration, RLS policy, Flutter file, credential, or production file was changed for Phase 40.

## Loading, error, email, and payment boundaries

The dedicated `e2e/loading-states.spec.ts` suite requires `BOS_E2E_NO_DEMO=1` and a newly started no-demo server. It was not run against an existing demo server, because that would not provide valid evidence. The normal `dev:local` bootstrap path does not yet accept the safe initdb-option seam used by the Phase 40 harness; starting another cluster without that seam risked repeating the shared-memory failure and creating another long-lived local process. Fresh no-demo loading, network-failure, retry, and duplicate-submission behavior therefore remains unverified.

Local source inspection confirms PG reservations are pay-later and that trusted payment-provider settlement is intentionally unavailable. No real payment, refund, customer email, or external email sandbox action was executed. Gateway settlement and delivery evidence remain blocked/approval-gated.

## Security and isolation evidence

The run verified local ownership and RLS behavior for the exercised fixtures, including cross-user booking isolation and provider-owned listing boundaries. This does not prove hosted PostgreSQL/RLS configuration, production grants, hosted service-role behavior, or production data correctness. Historical booking ownership remains untouched and unverified.

## Remaining blockers

- Fresh no-demo loading/error/retry browser suite.
- Complete browser coverage across all requested viewport sizes and installed engines in this Phase 40 run.
- Local email-sandbox delivery evidence.
- Gateway test-mode payment verification and financial consistency evidence.
- Hosted PostgreSQL/RLS, migration reconciliation, backup/restore, and deployment verification.
- Billing policy approvals.
- LOGIN incident remains `POSSIBLE WRITE — UNRESOLVED`.

## Final assessment

Local PG customer/provider/admin API and browser execution: **PASS**.

PG module complete for production release: **NO-GO** pending the unverified boundaries above and independent production approval/verification.
