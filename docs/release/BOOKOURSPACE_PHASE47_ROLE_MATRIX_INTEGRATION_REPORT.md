# BookOurSpace Phase 47 — Role Matrix Integration & Security Regression

Date: 2026-11-29

## Outcome

Phase 41's role-matrix test artifacts were not present in this checkout, so they were not copied or assumed to be integrated. Independent local verification found both requested authorization controls in the PostgreSQL route module and notification route. It also found and fixed one concrete defect in the JSON compatibility fallback for anonymous provider-listing reads.

Production remains **NO-GO**. This phase did not modify migrations, manifests, PostgreSQL policies, session revocation, hosted configuration, credentials, Flutter files, or production data.

## Checkout evidence

- Repository: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Remote: `https://github.com/Naren-SDET-QA/bookourspace-react.git`
- The checkout was already dirty with tracked and untracked work, including `server.ts`, migration manifest/checksum files, and prior phase documentation. All unrelated changes were preserved.
- Phase 41, 45 and 46 reports were present. The Phase 41 role-matrix test files and `tests/role-access-matrix.e2e.test.mjs` were not present.

## Changes made

1. `src/server/providerListingProjection.ts` — added a small server-side projection that removes provider contact and owner identity fields from anonymous listing responses.
2. `server.ts` — changed only the no-PostgreSQL JSON fallback of `GET /api/provider/listings`: anonymous responses now include active listings only and apply the contact-free projection. Authenticated admin and owner paths remain unchanged.
3. `tests/listing-public-surface.test.mjs` — added regression coverage for the projection contract.
4. This report and the React completion tracker were updated.

No Phase 45/46 migration, manifest, checksum, or session-store work was changed.

## Confirmed authorization findings

### `GET /api/provider/listings`

The PostgreSQL implementation executes `actorOrReject`, requiring a signed session, provider/admin role, and verified Supabase identity before `repository.listForActor(actor)`. The repository path is therefore not an anonymous marketplace feed.

The legacy JSON fallback previously returned `allProviderListings` for an anonymous request, including pending records and fields such as `providerPhone`, `providerEmail`, `ownerUserId`, and `providerId`. This was a reproducible local privacy/visibility defect. The corrected fallback filters `status === 'active'` and removes those fields. Admin access still retains the intended management view; owner access still remains scoped to the signed identity.

### `POST /api/notifications/send`

The route obtains the signed session and checks blocked-account state before body processing. Unauthorized callers ultimately receive `401 UNAUTHORIZED_SESSION` or `403 FORBIDDEN_ADMIN_ONLY`; body validation is not an authorization bypass. The handler requires `hasCurrentAdminSession(claims)` before appending a notification or campaign. No change was required.

## Role matrix

| Identity | Marketplace | Provider portal / listing API | Admin console/API | Notification send | Evidence |
|---|---|---|---|---|---|
| Guest | Public active catalog only; no private data | Denied to management route; anonymous fallback is active/contact-free | Denied | 401 | Full suite, browser 6/6, route tests |
| Customer | Allowed customer operations | Denied with provider-role failure | Denied | 403 or 401 as applicable | Runtime route tests, auth tests, full suite |
| Provider | Public/customer surfaces as allowed | Own listing operations only; foreign mutation denied | Denied | 403 | PostgreSQL Phase 40/46 evidence and runtime tests |
| Admin | Allowed | Authorized management and moderation paths | Allowed after current admin-session check | Reaches validation/processing path | Existing admin/runtime and Phase 40/46 evidence |
| Super Admin | Admin authority is subject to verified authority scope | Elevated database actions remain authority-gated | Super-admin actions require verified database authority | Admin path only | Local fail-closed tests; successful hosted authority not verified |

The existing tests also cover forged role claims, expired/revoked sessions, blocked accounts, customer notification privacy, cross-provider listing isolation, and customer-data isolation. The local JSON fallback correction is covered by the new projection regression test; the PostgreSQL route and RLS paths remain covered by the existing disposable-local evidence rather than by this JSON test.

## Commands and results

Focused authorization and projection checks:

```text
npx tsx --test tests/listing-public-surface.test.mjs tests/runtime-authorization-route-modules.test.mjs tests/authorization-negative-gaps.test.mjs tests/admin-authorization.test.mjs tests/authentication-security.test.mjs
36 passed, 0 failed, 0 skipped; exit 0
```

Static typecheck and production build:

```text
npm run lint
exit 0

npm run build
exit 0; existing Vite chunk-size advisory only
```

Browser role/session coverage:

```text
BOS_PLAYWRIGHT_PORT=4577 npx playwright test e2e/auth-role-and-session.spec.ts --project=chromium
6 passed, 0 failed; exit 0
```

Port `4547` was already occupied by an existing process in another checkout, so the isolated browser run used a separate local port. No existing process was killed or modified.

Full local test suite:

```text
npm test
528 total; 510 passed, 0 failed, 18 skipped; exit 0
```

The skipped tests are existing database/payment/browser-gated cases, not newly skipped role tests. No hosted API or production database was contacted.

## Database-gated and unverified paths

- PostgreSQL/RLS enforcement is not proven by the JSON projection test. Existing Phase 40/46 disposable-local evidence remains the relevant evidence for database ownership and cross-provider isolation.
- Successful super-admin database-authority operations were not re-run in this phase; local fail-closed behavior is verified.
- Multi-instance durable session revocation remains blocked by the Phase 45/46 approval-gated session-store decision.
- Hosted Supabase configuration, production RLS, migration application, backup/PITR, and deployment behavior remain unverified.
- No dedicated Phase 41 role-matrix artifact was available to compare commit-for-commit; this report records the current checkout evidence instead.

## Remaining blockers and risks

- Production remains **NO-GO** pending hosted verification and independent release approvals.
- Migration-manifest provenance/reconciliation and durable session revocation remain independent Phase 45/46 workstreams.
- The JSON compatibility store is not a substitute for PostgreSQL/RLS enforcement and must not be used as production security evidence.
- LOGIN incident status remains exactly **`POSSIBLE WRITE — UNRESOLVED`**.
- Flutter/native work remains out of scope and unchanged.
