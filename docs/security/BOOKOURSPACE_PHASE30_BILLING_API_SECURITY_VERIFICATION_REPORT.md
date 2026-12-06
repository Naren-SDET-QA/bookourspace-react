# BookOurSpace Phase 30 Billing API Security Verification Report

## Executive summary

The two billing routes secured in Phase 29 were reviewed more deeply. Both now reject unauthenticated and non-admin requests using the signed session and current local admin authority. Expired/forged sessions are rejected by the shared verifier, and inactive/suspended local admin records fail the current-admin check.

No second billing authorization bypass was reproduced. The billing implementation does not define an idempotency or concurrency contract for repeated billing cycles, and the local JSON store has no transaction/lock mechanism. This is documented as an unresolved mutation-safety risk rather than changed speculatively.

The prior full PG harness remains a failed run when its browser component times out; the failure was in PG availability UI rendering and was independent of billing. Local PostgreSQL security validation and the focused authorization suites passed.

Production remains **NO-GO**. Historical bookings remain untouched. The LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Billing records endpoint

Route: `GET /api/billing/records`

Current enforcement:

1. `verifySessionTokenFromRequest` validates the signed HMAC token, structure, issued-at, expiry, and local revocation state.
2. `hasCurrentAdminSession` re-reads the current local authoritative user, requires active account status, and requires current admin authority.
3. Only then are billing records loaded and returned.

Expected results:

- Anonymous: `401 UNAUTHORIZED_SESSION`.
- Customer/provider: `403 FORBIDDEN_ADMIN_ONLY`.
- Expired, forged, revoked, inactive, or suspended session: rejected by the shared verifier/current-admin check.
- Current active admin: allowed in the local compatibility runtime.

No query parameter is read by the route, so there is no query-based authorization bypass. The route returns the full local billing record collection to an authorized admin; field minimization remains a business/privacy decision not defined by the current authorization contract.

## Billing run-cycle endpoint

Route: `POST /api/billing/run-cycle`

Current enforcement is the same signed-session and current-admin gate as the records endpoint. It then:

- transitions existing `auto_scheduled` records to `invoice_sent`/email-sent state;
- prepends client-provided `newRecords`;
- caps the local collection at 100 records;
- appends a billing audit entry;
- persists through the local authoritative store.

No client-supplied role, account, owner, or business identifier is consulted for authorization. A client can influence billing payload fields only after passing the admin boundary; the route has no explicit billing-record schema validation beyond the existing implementation.

## Mutation, duplicate-execution, and transaction safety

The route has no request idempotency key, cycle identity, lock, compare-and-swap, or database transaction. `saveAuthoritativeStore` is the existing local persistence mechanism. Therefore:

- repeated authorized requests can execute the cycle repeatedly;
- concurrent authorized submissions do not have a documented deduplication guarantee;
- arbitrary `newRecords` payloads are accepted by the compatibility route;
- no unintended duplicate behavior was asserted because the repository contains no authoritative billing idempotency contract.

This is classified as **POTENTIAL RISK / CONTRACT UNVERIFIED**, not a confirmed vulnerability. Adding idempotency, record validation, or accounting semantics would require a billing-policy decision and is outside this phase’s safe scope.

## Session and CSRF assessment

- Sessions use signed HMAC tokens with finite future expiry, issued-at sanity checks, signature comparison, and local revocation checks.
- Current-admin authorization is re-evaluated from the authoritative local store, including active account status.
- Billing routes use the session token from the `x-bos-session-token` or `Authorization: Bearer` header; they do not authenticate via ambient cookies.
- Because the mutation requires an explicit authorization header rather than a browser-sent cookie, ordinary cross-site request forgery is not demonstrated for this route. A malicious same-origin script or a client that can obtain a valid admin token remains a separate concern.
- No token, cookie, authorization header, or credential is included in billing error responses.
- Production session/revocation and cookie/deployment configuration remain unverified.

## Confirmed vulnerabilities and fixes

Phase 29 confirmed and fixed:

- Unauthenticated billing-record access.
- Unauthenticated billing-cycle mutation.

Phase 30 reproduced neither a new authorization bypass nor cross-user billing access. No source fix was required in Phase 30.

## Regression evidence

The Phase 29 billing regression assertion was added before the source fix and failed, then passed after the fix.

Before fix:

```sh
node --test tests/authorization-negative-gaps.test.mjs
```

Result: **7 passed, 1 failed** — the new billing authorization assertion detected the missing guard.

After fix:

```sh
node --test tests/authorization-negative-gaps.test.mjs
```

Result: **8 passed, 0 failed**.

## Files changed

No new application or test changes were required in Phase 30. The Phase 29 changes remain:

- `server.ts` — signed-session/current-admin gates for both billing routes.
- `tests/authorization-negative-gaps.test.mjs` — billing authorization regression assertion.
- `docs/security/BOOKOURSPACE_PHASE29_BACKEND_API_AUTHORIZATION_AUDIT_REPORT.md` — prior inventory and remediation evidence.

Phase 30 created only this report. No SQL, migration, RLS, credential, hosted, historical-booking, or Flutter files changed.

## Validation commands and results

### Focused billing authorization regression

```sh
node --test tests/authorization-negative-gaps.test.mjs
```

Result: **8 passed, 0 failed, 0 skipped**.

### Express runtime authorization suite

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

### Disposable PostgreSQL security validation

```sh
bash supabase/tests/run_local_validation.sh
```

Result: **exit 0**. All reported local functional, RLS, RPC privilege, service-role, admin, account-status, media, payment, and concurrency checks passed.

### PG listing/booking/full harness

```sh
bash supabase/tests/run_pg_integration.sh
```

Result: **exit 1**. Listing Phase 1 passed 31/31, listing Phase 2 passed 9/9, and PG booking reached 37/38. The run failed in the unrelated browser helper with a Playwright timeout waiting for the `PG availability and booking` region in `tests/pg-browser-e2e.mjs`. The failure occurred in a browser responsive/discovery journey, not in billing authorization or billing mutation code. It must remain recorded as a failed full-harness run.

### Hygiene

- `git diff --check`: passed.
- Existing trailing-whitespace scan: passed for changed source/test/report files.
- Secret-value scan: passed for changed source/test files; no secret values were printed or added.

## Remaining risks and unverified areas

- Billing-cycle duplicate execution and payload validation are not defined by an authoritative billing contract.
- The local JSON billing store is not a transactional database boundary.
- Hosted billing authority, production deployment behavior, runtime secrets, and production session configuration are unverified.
- The full PG browser harness remains flaky/failed at the availability-region step.
- Historical PG booking ownership counts remain unverified; no backfill was attempted.
- Flutter and hosted Supabase remain outside scope.

## Production readiness

The billing authorization boundary now has local negative evidence for unauthenticated and non-admin access, and the current-admin check protects inactive/revoked local admin state. The unresolved billing mutation contract, failed full harness component, and unverified hosted state prevent production sign-off.

**Production authorization: NO-GO.**

