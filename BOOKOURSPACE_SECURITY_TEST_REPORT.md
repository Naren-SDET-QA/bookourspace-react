# BookOurSpace — Security & Authorization Test Report

**Date:** 2026-11-25
**Repository:** `/Users/aa/Downloads/bookourspace-react` · branch `feat/universal-gps-tracking` (first-round fixes committed as `cd5a498`)
**Data rule:** synthetic identities and disposable loopback PostgreSQL only. No customer/production record was read, exported or modified. No hosted database statement was executed.

---

## 1. Roles exercised with synthetic identities

| Role | Where it is exercised |
| --- | --- |
| Anonymous | `run_local_validation.sh` (anon grants, public catalog reads, public RPC suite), `shared-location-pg.spec.ts`, `app.smoke.spec.ts` |
| Customer | Classes journey (`student.a.browser@example.test`), stays onboarding (`USERS.customerA/B`), stay inventory holds |
| Provider | Classes journey (`trainer.browser@example.test`, plus `otherProvider`), stays provider approve attempt |
| Business owner / manager | `business-ownership.test.mjs`, ownership SQL suites, provider-listing HTTP integration, business-context middleware tests |
| Staff | `business-ownership.test.mjs` membership/role matrix |
| Admin | Classes admin review queue, `admin-authorization.test.mjs`, Super Admin SQL suites (5g/5h) |
| Super Admin | `hosted_security_advisor_test.sql`, `super_admin` SQL suite (12 checks), media moderation (20 checks) |

## 2. Negative security tests run (focused)

| Boundary | Test | Result |
| --- | --- | --- |
| Cross-business access | `business-ownership.test.mjs`, ownership/privileges SQL, business-context middleware tests (`x-business-id` required, module mismatch refused) | PASS |
| Customer cannot perform provider/admin operations | `access-control.test.mjs`, `customer-module-access.test.mjs`, classes journey ("forged fees, unauthorized access and the last-seat race are rejected by the real API") | PASS |
| Customer cannot list host inventory before owning a draft | `stays-onboarding.spec.ts` → 401/403 | PASS |
| Owner cannot self-approve or book before approval | `stays-onboarding.spec.ts` (owner review, provider review both denied) | PASS |
| Forged price/status/ownership | Classes journey (client sends `feeAmount: 1`; server records 5000/4000) and API suite | PASS |
| Duplicate submission | Classes journey (duplicate enrollment → `You are already enrolled in this batch.`), idempotent booking tests | PASS |
| Direct API authorization (browser-less) | `run_local_validation.sh` section 5k → `tests/live-edit-backend-security.integration.test.mjs`: forged sessions, missing/malformed/foreign `x-business-id`, wrong module, suspended business and role changes all refused by the server | **20 / 20 PASS** (added by the concurrent session, executed in this round's rehearsal) |
| Last-seat race / double booking | `run_local_validation.sh` §6: two sessions, identical dates → `SEAT_TAKEN_BY_ANOTHER_GUEST`, 0 double allocations | PASS |
| Booking QR tampering | `booking-qr-security.test.mjs`, `legacy-pass-verification.spec.ts` | PASS |
| Session/auth races | `authentication-security.test.mjs`, `auth-session-race.test.mjs`, `auth-frontend-guards.test.mjs`, `google-oauth-auth-contract.test.mjs` | PASS |
| Payment/refund boundaries | `payment-settlement-safety.test.mjs`, `stay-payment-status.test.mjs`, `pg-payment-readiness.test.mjs` | PASS |
| Cache/privacy headers | `api-cache-privacy.test.mjs`, `movies-inventory-privacy.test.mjs` | PASS |
| Rate limiting | `distributed-api-rate-limit.test.mjs` + §4a1/4a2 limiter privileges and concurrency | PASS |
| Media/storage privacy | media SQL suite (20/20): anon reads only published listing images and the public avatar projection; quarantined/pending/orphan/unpublished media denied; direct publication DML denied; client finalization revoked; cross-owner profile media denied; **storage write policies not widened** | PASS |
| Sensitive-field exposure | `public_rpc_security_test.sql` (**30 PASS / 0 FAIL**) + `authenticated_rpc_security_audit_test.sql` | PASS |
| `SECURITY DEFINER` hardening | `hosted_security_advisor_test.sql` (**8 PASS / 0 FAIL**): pinned `search_path`, minimum grants, no unpinned definers in the pending set | PASS |
| Account closure | `account_closure_test.sql` (2/2): PII scrubbed, sessions revoked, sign-in blocked, audit written, payment record retained; unexpired JWT cannot read profile/register/upload after closure | PASS |
| Stay-host onboarding exemption | `server.ts` middleware exempts customers **only** on `/api/stays/host`; every other provider-only prefix still requires business context, and a provider with a business must still send `x-business-id` | PASS (code inspected + `stays-onboarding.spec.ts` 4/4) |

## 3. RLS posture

Verified on the local replayed schema:

* RLS enabled on `listings`, `bookings`, `stay_properties`, `venue_bookings`, `service_bookings`, `payment_intents`, `service_payment_intents`, `venue_payment_intents`, `pg_invoices`, `enquiries`, `provider_contact_settings`, `pg_payment_claims`, `service_payment_claims`, `business_ownership_transfers`, `venue_categories`, `venue_category_events`, `platform_module_flags`, `provider_registration_requests`, `class_batches`, `class_enrollments`, `media_assets`, `profiles`.
* Business-scoped policies re-apply idempotently (`business_ownership_phase3/4` report `policy … does not exist, skipping` on re-run, i.e. no duplicate or dropped policies).
* Public read policies remain scoped (`public_read_admin_helper_isolation` migration re-applied without widening).
* **No RLS policy was relaxed, disabled or reordered** in this mission. No test was weakened to pass.

## 4. What was **not** verified

| Item | Reason |
| --- | --- |
| Live hosted RLS behaviour | No hosted database connection was made (mission rule) |
| Two-account isolation on the hosted project | Same |
| Production secrets/roles | Owner-controlled gate; no credential was read, used or rotated |
| Live Edit inline editing in a browser | Local sessions are server-signed tokens without a Supabase session (`resolveLiveEditAuthority` reports `NOT_AUTHENTICATED`); covered by the integration suite instead |

## 5. Additional authorization review (second round)

A static pass over every mutating HTTP registration in `src/server/*.ts` (147 `post/put/patch/delete` routes across 20 modules) confirmed that identity is resolved from the session inside each module (`deps.verifySession`) and that privileged operations are gated by `requireSuperAdmin`, `requireAdmin`, `requireHost`, `requireOwnedStayListing` or a module-level `app.use` guard. Routes that appeared unguarded under a naive text window were verified by reading the handler: their guard lives in `handleCommitted`, `withActor`, `validateAndFinalize` or the mount-level middleware. `node scripts/audit-duplicate-routes.mjs` also reports that no route is shadowed by another registration.

No authorization gap was found, and no policy, middleware branch or test assertion was changed in this round. The accessibility fixes in `BOOKOURSPACE_DEFECT_REGISTER.md` D-10 add only `aria-label`/`aria-pressed` attributes; they do not touch access control.

## 6. Verdict

Application authorization boundaries behave as documented under synthetic roles on a locally replayed schema: **PASS**, with the caveat that hosted RLS and production credentials were never exercised here.

---

## R4 — direct-API and cross-business authorization negatives (2026-11-25)

**Suite:** `tests/live-edit-backend-security.integration.test.mjs` — real Express server, disposable PostgreSQL 17 cluster, synthetic users/businesses only; no hosted access.

**Now part of the standing harness.** `supabase/tests/run_local_validation.sh` runs it last as **§5k** (after the SQL fixtures, because it seeds businesses and flips roles). Previous validation runs never executed this suite.

**Result:** PASS, 0 failures. Groups exercised:

- forged roles are rejected by the database profile check
- cross-provider editing is denied and RLS hides the row
- unassigned admins are denied on HTTP **and** direct SQL paths
- assigned admins may edit their scope, review it, and no more
- missing, malformed, foreign and wrong-module business context are denied (`BUSINESS_CONTEXT_REQUIRED` / `BUSINESS_ACCESS_DENIED`)
- suspended accounts are denied even with a signed token
- admins cannot grant themselves assignments

Together with `tests/classes-enrollment-postgres.integration.test.mjs` (anonymous 401, provider-cannot-enroll 403, cross-trainer roster isolation, foreign batch 403, foreign cancel 403) this gives HTTP-level coverage of authentication, role and cross-business isolation. The static suites (`authentication-security`, `customer-module-access`, `business-ownership`, `access-control`, `admin-authorization`) pass **40/40** and cover forged claims, disabled session issuance, fail-closed role changes and provider-prefix gating.

**Not covered / still owner-gated:** hosted RLS with real accounts, hosted ledger state, production identity, restore point. No credential was used and no hosted request was made.

---

## R6 review (2026-11-25) — dependency, delivery and authorization evidence

**Dependency audit.** `npm audit` and `npm audit --omit=dev` both report **0 vulnerabilities**; no dependency was upgraded or added. The new compression middleware uses Node's built-in `zlib`, so the audit surface is unchanged.

**Bundle hygiene (production build, `dist/`).** No source maps are emitted. `dist/assets` is 17 MB, entry `index-*.js` 513 KB raw (147 KB gzip), CSS 459 KB raw (56 KB gzip). A grep of the built bundle for `SUPABASE_SECRET_KEY|service_role|sb_secret_` returns only the two rejection-guard identifiers (`SUPABASE_KEY_IS_SECRET_KEY`, `SUPABASE_KEY_IS_SERVICE_ROLE`) — no credential material is shipped to the browser.

**Delivery hardening (verified against the built bundle).** `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Content-Security-Policy: frame-ancestors 'self'` and (under HTTPS) HSTS are set before any route. The static layer refuses paths that escape the build root, does not gzip already-compressed formats, sets `Vary: Accept-Encoding` on every static response, keeps `/api/` out of the compression path, and answers a **404** (not the SPA document) for a missing file with an extension. `tests/static-compression.test.mjs` — **6/6 pass**.

**Authorization spot check (mutating routes).** Every file that registers `POST/PUT/PATCH/DELETE` resolves a server-verified identity through the injected `verifySession`/`actorOf` before acting: 15–17 verifier calls each in `businessApi`, `classEnrollmentApi`, `moviesShowtimesApi`, `pgAdminApi`, `pgBookingsApi`, `pgPaymentsApi`, `providerListingsApi`, with `401`/`403` responses for unauthenticated, non-admin and out-of-scope callers. Admin fee waivers/refunds additionally require `role === 'admin'` **and** `requireSuperAdmin`, and the repository still enforces ownership (`PG_BOOKING_NOT_OWNED`). `/api/account/close` verifies the Supabase Google identity server-side, requires `auth_time` within the last 10 minutes, keys the RPC on `verified.id` (never a client-supplied id) and calls the service-role RPC only from the server. The distributed API rate limiter is mounted at the top of the stack.

**Schema evidence.** 82 migrations pinned and sha256-verified (`migration_manifest.mjs` PASS); `tests/schema-application-contract.test.mjs` resolves all 74 relations the runtime addresses; the 20-test direct-API negative suite (§5k) covers anonymous, foreign-owner and cross-module denials and passes on every rehearsal.

**Not covered / still owner-gated:** hosted RLS with real accounts, hosted ledger state, production identity, restore point, credential rotation, deployment. No hosted request was made in R6.
