# BookOurSpace Phase 29 Backend API Authorization Audit Report

## Executive summary

The Express inventory covered health/auth, public discovery, customer booking, provider/business operations, admin operations, platform configuration, payments, notifications, media, service commerce, classes, venues, stays, PG inventory/bookings, movies, and legacy compatibility endpoints.

One confirmed local authorization vulnerability was found and fixed: `/api/billing/records` and `/api/billing/run-cycle` exposed and mutated financial billing state without authentication or admin authorization. The fix adds current signed-session authentication and `hasCurrentAdminSession` checks, preserving the existing billing behavior for authorized administrators. A regression assertion was added first; it failed before the fix and passed afterward.

No other confirmed authorization bypass was reproduced in the inspected local paths. Several routes remain potential risks or blocked from complete proof because they are legacy compatibility paths, depend on hosted Supabase authority, or lack focused end-to-end coverage.

Production authorization remains **NO-GO**. Flutter remains unchanged. The LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Confirmed vulnerability and remediation

### Billing routes

Before the fix:

- `GET /api/billing/records` loaded and returned all local billing records without checking a session.
- `POST /api/billing/run-cycle` accepted cycle parameters and `newRecords`, mutated billing records, appended an admin-looking audit record, and returned the result without checking a session.

This violated the contract’s administration rule and exposed a financial-management boundary to anonymous and ordinary users.

Fix:

- Require `verifySessionTokenFromRequest`.
- Return `401 UNAUTHORIZED_SESSION` when no signed session exists.
- Require `hasCurrentAdminSession`.
- Return `403 FORBIDDEN_ADMIN_ONLY` for non-admin or stale/invalid admin sessions.

No client-supplied role, account status, or ownership value is used as authority. No database, migration, RLS, credential, or hosted change was required.

## Complete backend API inventory

The following inventory was built from direct registrations in `server.ts` and indirect registrations in `src/server/*Api.ts` modules. “Coverage” identifies available local evidence, not a claim of complete hosted verification.

### Public and infrastructure endpoints

| Routes | Expected access | Enforcement / data boundary | Coverage |
|---|---|---|---|
| `GET /health/live`, `/api/live`, `/api/health/live`, `/live`; `GET /api/health`, `/api/ready`, `/health` | Public | Health/readiness only; no user data | Source inspected; no auth required by design |
| `GET /api/live-page-config` | Public read | Platform settings repository or compatibility response | Source inspected; hosted authority not verified |
| `GET /api/builder/registry`, `GET /api/builder/pages`, `GET /api/builder/pages/:key` | Public/published configuration | Repository/RLS public projection | Local SQL security suites cover public builder reads |
| `GET /api/stays/search`, `/api/stays/:listingId/calendar`, `/api/stays/:listingId/reviews`, `/api/stays/hosts/:hostId`; `GET /api/services/listings/:id/profile`, `/availability`; `GET /api/classes/listings/:listingId/batches`; `GET /api/venues/categories`, `/api/venues/:listingId/booking-settings`, `/calendar`, `/payment-capabilities`; `GET /api/movies/showtimes`, `/api/movies/inventory` | Public discovery | Public predicates/RPCs, published/active filtering, no private unit data | Local PostgreSQL/public-RPC suites cover selected paths; complete hosted parity blocked |
| `GET /api/services/payment-config`, `GET /api/pg/payment-capabilities`, `GET /api/venues/payment-capabilities` | Public capability metadata | Configuration only; no privileged payment data | Source inspected |
| `POST /api/ai/quick-book` | Public concierge | Client candidate data is ranked; no booking mutation in this route | Potential input/resource-integrity risk; not reproduced as authorization bypass |
| `POST /api/auth/google/authenticate`, `GET /api/auth/google/url`, callback routes, `POST /api/auth/session`, `POST /api/auth/logout` | Auth lifecycle | Signed/verified session logic and provider configuration | Auth tests and source inspection; hosted OAuth not verified |
| `POST /api/auth/local-dev/session`, `POST /api/dev/demo-session` | Local/test-only | Disabled or constrained outside approved local modes | Source inspected; production path must remain disabled |

### Customer-authenticated endpoints

| Routes | Enforcement | Ownership/input checks | Coverage |
|---|---|---|---|
| `POST /api/services/bookings`; `GET /api/services/bookings`; `POST /api/services/bookings/:id/actions`; tracking, OTP, confirm-delivery, review routes | Signed Google actor, customer/provider role as appropriate, active profile | Repository/action ownership, idempotency, validated action/state transitions | Local services suites and route tests |
| `GET /api/classes/enrollments`; `POST /api/classes/enrollments`; `POST /api/classes/enrollments/:id/cancel` | Authenticated customer and active profile | Student ownership, batch capacity, payment mode, cancellation policy | Local classes SQL/HTTP suite |
| `POST /api/venue-bookings`; `GET /api/venue-bookings`; booking actions, disputes, payment-intent | Verified actor, customer/provider/admin scope | Repository/RLS binds customer, listing owner, business, or admin scope | Venue PostgreSQL suite; full hosted parity blocked |
| `POST /api/pg/bookings`; `GET /api/pg/bookings`; PG payment/cancel routes | Verified Google actor and role; active profile | PG RPC validates customer/listing/inventory; owner reads use listing/business scope; Phase 23 derives booking business server-side | PG Phase 1/2 and runtime suites |
| `GET /api/notifications`; `POST /api/notifications/read`, `/clear` | Signed session; active/block checks in compatibility store | Notification recipient is derived from session; admins receive admin scope | Source/static coverage; broader integration coverage limited |
| `GET /api/isolation/bookings` | Signed session; block check | Admin all, provider own provider ID, customer own customer ID | Source inspected; isolated route behavior not fully runtime-tested |
| `POST /api/account/close` | Verified Google identity and recent authentication | Target user is verified identity, not client body | Account-closure SQL suite and source assertions |
| `POST /api/media/finalize` | Verified server actor and configured server secret path | Ownership, byte inspection, checksum/dimensions, status transitions | Media SQL/security suite |

### Provider/business-owner endpoints

| Routes | Enforcement | Ownership/business scope | Coverage |
|---|---|---|---|
| `/api/provider/registrations/me`, `POST /api/provider/registrations` | Verified Google actor; customer onboarding path | Server derives user ID; registration validation and idempotency | PG/browser and provider registration suites |
| `/api/provider/listings` GET/POST/PATCH/DELETE | Provider/admin role, active profile, business middleware | Owner UUID, selected business membership/module, protected fields and review state | Listing Phase 1/2, RLS, runtime tests |
| `/api/provider/pg/listings/:listingId/inventory`, `/blocks`, `/blocks/:blockId` | Provider/admin and business context | PG listing ownership and server RPC checks | PG Phase 1/2 and browser tests |
| `/api/provider/venues/:listingId/booking-settings`, `/blocks`, `/seasonal-rate`; `/api/provider/venue-bookings/:id/reschedule` | Provider/admin, active actor, business/listing ownership | Venue repository/RLS ownership and business predicates | Venue PostgreSQL suite; some routes lack focused runtime cases |
| `/api/provider/classes/enrollments`, `/batches`, `/listings/:listingId/batches`, `PATCH /batches/:id` | Provider/admin and active profile | Course ownership, publication/review state, validated batch fields | Classes suite |
| `/api/services/provider/schedule`, `/blackouts`, `/earnings`, `/payment-claims` | Provider-only middleware and active business scope | Service listing/business predicates and trusted repository | Services suite; hosted parity blocked |
| `/api/stays/host/*` listings, onboarding, documents, properties, rooms, units, blocks, bookings, scans, actions, media order | Verified actor, host role and active status | Owner/listing/property checks; trusted server reads may elevate to service role after identity validation | Stay inventory suite; some alternate paths remain less covered |
| `/api/movies/screens`, `/api/movies/screens/:screenId/owner` | Provider/admin and module/business scope | Screen owner/assignment and admin checks | Local source and SQL security suites |

### Admin and platform-privileged endpoints

| Routes | Enforcement | Privileged boundary | Coverage |
|---|---|---|---|
| `/api/admin/provider-registrations`, review; `/api/admin/provider/listings`, review, owners | Current admin/Super Admin checks and active DB profile | Provider activation, assignment, review state, protected fields | Full local admin/browser and listing suites |
| `/api/admin/businesses`, access, invitations/ownership transfer acceptance | Verified actor; Super Admin for access/transfer operations | Business membership, transfer tokens, audit events | Business source and local SQL evidence; complete route matrix not exhaustive |
| `/api/admin/users`, user status/role/verify | Session plus production database authority or local current-admin store | Trusted Supabase/admin function; role/status cannot come from request | Static/runtime negative tests and SQL role-management suites |
| `/api/admin/classes/enrollments`, `/batches`, `/api/stays/admin/*`, `/api/admin/venues/categories`, `/api/admin/venue-disputes/:id/resolve`, `/api/admin/pg/bookings/:id/adjust`, `/api/admin/services/payment-claims/:id/decision` | Admin/active profile and route-specific repository/RPC checks | Review, dispute, payment, and inventory authority | Local PostgreSQL suites cover selected paths; per-route hosted verification blocked |
| `/api/admin/modules`, `/api/admin/modules/:moduleKey`, platform settings draft/publish/rollback/policies | Current admin/Super Admin and persisted settings authority | Configuration mutations and audit trails | Local platform/config suites |
| `/api/isolation/admin-summary` | Signed active admin and block check | Admin-only platform telemetry | Source inspected; no dedicated runtime test |
| `/api/admin/movies/records`, movie screen/showtime/review/support routes | Admin/provider checks vary by module | Ownership, assignment, support/admin state transitions | Source inspected; selected SQL suites |
| `GET /api/notifications` admin scope; `POST /api/notifications/send` | Current admin session | Broadcast/campaign creation and store mutation | Source inspected; no focused runtime test for broadcast |
| `GET /api/billing/records`, `POST /api/billing/run-cycle` | **Now signed session + current admin** | Local billing state and financial audit mutation | New negative contract test; route was confirmed vulnerable before fix |

### Internal/provider-callback/service-to-service endpoints

| Routes | Trust boundary | Coverage |
|---|---|---|
| Payment/provider webhooks: `/api/payments/webhook-settle`, `/api/stays/payments/razorpay/webhook`, `/api/services/payments/sandbox/webhook`, `/api/pg/*` provider/payment actions, `/api/venue-payments/sandbox/webhook` | Provider signature/HMAC or sandbox-only guard; service-role transaction after verification | Payment suites and SQL privilege tests; hosted signatures/config blocked |
| `/api/payments/verify-upi`, `/api/stays/payments/razorpay/verify`, refund/payment-intent routes | Verified actor plus server-priced intent/booking ownership or trusted provider result | Local payment/booking suites; hosted provider verification blocked |
| `/api/seats/*`, `/api/movies/bookings/*`, `/api/bookings/atomic`, `/api/passes/verify` | Legacy/compatibility or module-specific checks; some routes explicitly return unavailable | Source inspected; legacy behavior requires separate contract review |

## Cross-cutting authorization findings

### Confirmed vulnerability — fixed

Billing endpoints lacked authentication and admin authorization. The fix is limited to `server.ts` and is covered by a new regression assertion.

### Potential risks

- Legacy compatibility routes use different stores and authorization idioms than PostgreSQL-backed modules.
- Some public routes accept client candidate/catalogue data for ranking or display; this is not proof of private resource access but requires data-integrity review.
- Service-role reads are safe only if their preceding actor/resource predicates remain intact; hosted function and grant parity is not proven.
- Several route families have source-level checks but no dedicated negative test for every HTTP method/resource combination.
- Error contracts vary between `401`, `403`, `404`, `409`, and `503`; this can complicate monitoring but was not shown to leak protected data in the tested paths.

### Not reproduced

- Customer-to-provider/admin escalation through the tested session/profile paths.
- Cross-provider listing modification or cross-business listing visibility.
- Suspended-account access in the tested database suites.
- Service-role acquisition through ordinary customer/provider/admin requests.
- Customer access to another customer’s PG booking.
- Provider self-approval or client-supplied listing ownership.

### Blocked / not verifiable

- Hosted Supabase RLS/grants/function privileges and deployed secret configuration.
- Historical booking counts and any production backfill need.
- Every legacy endpoint’s effective production authorization without a route-by-route integration fixture.
- Flutter and Edge Function authorization; Flutter remains outside scope.

## Files changed

- `server.ts` — added authentication and current-admin checks to both billing endpoints.
- `tests/authorization-negative-gaps.test.mjs` — added a regression contract assertion for billing route protection.
- `docs/security/BOOKOURSPACE_PHASE29_BACKEND_API_AUTHORIZATION_AUDIT_REPORT.md` — this report.

No SQL, migration, RLS, credential, hosted, production, or Flutter files were changed.

## Regression and validation results

### Red/green regression

Command before the source fix:

```sh
node --test tests/authorization-negative-gaps.test.mjs
```

Result: **7 passed, 1 failed** on the new billing assertion, confirming the missing guard.

After the fix:

```sh
node --test tests/authorization-negative-gaps.test.mjs
```

Result: **8 passed, 0 failed**.

### Express runtime authorization suite

```sh
npx tsx --test tests/runtime-authorization-route-modules.test.mjs
```

Result: **9 passed, 0 failed, 0 skipped**.

### Full local PG listing/booking/browser harness

```sh
bash supabase/tests/run_pg_integration.sh
```

Result: **exit 1** during the browser subjourney. Listing Phase 1 was **31/31**, listing Phase 2 **9/9**, and PG booking assertions reached **37/38** before the browser helper failed with a Playwright timeout waiting for the PG availability region in `tests/pg-browser-e2e.mjs`. The failure was unrelated to the billing route change and the service-role/API assertions passed. It must not be reported as a green full harness.

### Existing local PostgreSQL security validation

```sh
bash supabase/tests/run_local_validation.sh
```

Previously executed in this remediation sequence with **exit 0 / all checks passed**, including RPC privilege audits, RLS, cross-owner, suspended-account, service-role, admin, media, payment, and audit-boundary checks. No repository migration or policy change was made in Phase 29.

### Hygiene

- `git diff --check`: passed.
- Trailing-whitespace scan: passed for changed source/test/report files.
- Secret-value scan: passed for changed source/test files; no credential values were printed or added.

## Remaining gaps and approvals

- Hosted Supabase verification and production readiness require separate approval and independent review.
- Legacy billing behavior now has local admin gating, but production deployment and persistent financial authority remain unverified.
- Historical booking ownership remains unverified; no backfill is authorized.
- Complete route-by-route runtime denial coverage should be expanded for legacy seats, movies, notifications, billing, and platform settings.
- Any fix requiring database schema, migration, RLS, hosted configuration, credentials, or unresolved role authority must stop for separate approval.

## Production readiness

The confirmed local billing vulnerability is fixed with a minimal server-side authorization gate and a regression assertion. Local tests provide meaningful evidence for the exercised paths, but the incomplete full browser harness and unverified hosted configuration prevent production authorization sign-off.

**Production authorization: NO-GO.**

