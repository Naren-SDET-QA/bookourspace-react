# BookOurSpace Phase 20 Cross-Owner and Database Test Readiness Report

## Executive conclusion

Cross-owner authorization is distributed across Express route handlers, repository ownership checks, PostgreSQL queries/RPCs, and RLS. Phase 18/19 runtime tests prove only the Express role/session layer. They do not prove that Owner A cannot access or modify Owner B’s resources once a request reaches the database.

The repository contains a plausible disposable PostgreSQL integration harness, especially `supabase/tests/run_pg_integration.sh`, with loopback-only connection targets, synthetic UUIDs, temporary clusters, Supabase schema stubs, migration application, real API calls, and cleanup guards. It was inspected but not started, and no SQL or migration was executed in Phase 20.

The correct next proof is a separately approved disposable PostgreSQL/RLS test phase. No current evidence establishes hosted parity or production security.

Production authorization remains **NO-GO**. Flutter remains **BLOCKED**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Cross-owner route inventory and authorization flow

### Provider listings

| Operation | Route / method | Express enforcement | Ownership/database enforcement | Expected result |
|---|---|---|---|---|
| Read provider listings | `GET /api/provider/listings` | `registerProviderListingsApi` calls `actorOrReject`; requires provider/admin and verified Supabase UUID | `ProviderListingRepository.listForActor(actor)` executes under authenticated transaction context; full query/RLS behavior requires DB | Owner A sees only authorized scope; customer denied |
| Create listing | `POST /api/provider/listings` | Same provider/admin gate; body normalized | Repository forces provider owner to `actor.supabaseUserId`; rejects provider-supplied different `ownerId`; admin assignment/provider checks are DB-backed | Provider A cannot create as Owner B; admin may assign only under active-provider/assignment rules |
| Modify listing | `PATCH /api/provider/listings/:id` | Same provider/admin gate | Repository selects listing by ID, returns not-found when hidden, then checks provider `existing.owner_id === actor.supabaseUserId` and business context; SQL/RLS remains authoritative | Owner A denied Owner B listing |
| Deactivate listing | `DELETE /api/provider/listings/:id` | Same provider/admin gate | Repository checks active profile, owner ID, and business context before update; missing/hidden row returns not-found | Owner A denied Owner B listing |
| Review listing | `PATCH /api/admin/provider/listings/:id/review` | Provider API requires admin | Repository checks active DB profile, admin assignment/super-admin, listing state, and review transition | Provider denied; authorized admin allowed per assignment |

Relevant source: `src/server/providerListingsApi.ts`, `src/server/providerListingRepository.ts:transaction`, `create`, `update`, `review`, and `deactivate`.

### Business and venue operations

| Operation | Route / method | Express enforcement | Ownership/database enforcement | Expected result |
|---|---|---|---|---|
| Read business | `GET /api/businesses/:id` | `registerBusinessApi` requires verified Google actor | SQL joins `business_members` on requested business and actor UUID with active status | Owner A/member A cannot read Owner B business |
| Create business | `POST /api/businesses` | Verified Google actor | Insert binds `owner_user_id` and `created_by` to actor UUID; approval starts pending | Client cannot nominate another owner |
| Business access administration | `PATCH /api/admin/businesses/:id/access` | Requires actor role admin | Re-queries `profiles` for admin + active + `is_super_admin`; update is keyed by route ID and audited | Non-super-admin denied; target ownership requires DB policy/function review |
| Venue settings | `PUT /api/provider/venues/:listingId/booking-settings` | `venueBookingsApi` requires verified actor; provider/admin role is checked by repository | `venue_owner_save_settings` RPC and transaction must enforce listing ownership/member scope | Owner A cannot modify Owner B venue if RPC/RLS is correct |
| Venue blocks/rates | Provider block/rate routes | Verified actor and provider/admin role | RPCs and queries receive listing ID; ownership enforcement is in database functions/RLS | Owner A denied Owner B venue |
| Venue booking list | `GET /api/venue-bookings?scope=...` | Verified actor; scope allowlist | Repository `listBookings` and SQL/RLS must bind customer, listing owner/business, or admin scope | Owner A cannot see Owner B venue bookings |
| Venue booking action | `POST /api/venue-bookings/:id/actions` | Verified actor; admin override requires admin + audited reason | Repository action/RPC must bind booking to customer/venue owner/admin | Owner A cannot act on Owner B booking |

Relevant source: `src/server/businessApi.ts`, `src/server/venueBookingsApi.ts`, and `src/server/venueBookingRepository.ts`.

### Stay host and stay-admin operations

| Operation | Route / method | Express enforcement | Ownership/database enforcement | Expected result |
|---|---|---|---|---|
| Host listing read/write | `/api/stays/host/*` | `stayHostApi` extracts verified actor, requires active profile and accepted role | Queries bind listings/properties/media to `owner_id`/actor ID; trusted server path still needs DB proof | Owner A cannot manage Owner B stay |
| Host blocks/media | Host block/media routes | Active actor and host checks | SQL uses `p.owner_user_id = actorId` or `owner_id = actorId`; service-role transaction follows pre-check | Owner A denied Owner B unit/media |
| Host bookings | `GET /api/stays/host/bookings` | Host handler requires active actor | Trusted server query must include owner/property relation keyed to actor ID; service-role bypass makes SQL predicate critical | Owner A sees only Owner A venue bookings |
| Admin review | `/api/stays/admin/listings*` | `stayAdminApi` requires active admin profile; review path checks super-admin/self-approval rules | Listing owner and review state are selected/updated in DB transaction; function/RLS/grants unverified | Provider denied; admin allowed only by policy |

Relevant source: `src/server/stayHostApi.ts` and `src/server/stayAdminApi.ts`.

### PG bookings

`src/server/pgBookingRepository.ts` sets authenticated claims from the actor, then uses ownership predicates such as:

- `b.user_id = auth.uid()` for customer rows.
- `l.owner_id = auth.uid()` plus business scope for owner rows.
- `public.is_admin()` for admin scope.

The repository also re-reads active profile role/status before privileged operations. This is strong local design evidence, but it requires an actual database session with separate identities to prove.

## Scenario-by-scenario status

| Scenario | Local Express evidence | Database/RLS evidence | Current status |
|---|---|---|---|
| Owner A reads Owner B venue | Route and repository receive actor/listing IDs | Required owner/member predicate and RLS | NOT TESTED; database-bound |
| Owner A modifies Owner B venue | Route role gate executes | Venue owner RPC/query must reject mismatched owner | NOT TESTED; database-bound |
| Owner A reads Owner B listing | Provider route role gate executes | Repository select/RLS must hide or reject row | NOT TESTED; database-bound |
| Owner A modifies Owner B listing | Provider route handler executes | `existing.owner_id` and business ID checks plus RLS | NOT TESTED end-to-end; source checks exist |
| Owner A reads Owner B venue bookings | Host/booking handler can be isolated | Trusted server SQL must bind property owner to actor | NOT TESTED; service-role + SQL boundary |
| Customer owner-only operation | Phase 18/19 route role tests cover selected gates | Database functions/RLS still required | PARTIALLY VERIFIED |
| Admin elevated operation | Phase 18/19 super-admin denial tests cover route gates | Active DB admin/super-admin and assignment predicates required | PARTIALLY VERIFIED |

## Confirmed controls and unverified assumptions

### Confirmed from local source inspection

- Identity is derived from verified server session objects in the route modules.
- Provider listing creation does not allow a non-admin caller to select another owner ID.
- Provider listing update/deactivate paths compare existing owner ID to actor UUID before mutation.
- Business reads join active membership using actor UUID.
- PG booking reads include customer ownership, listing owner ownership, business scope, and admin predicates in SQL.
- Several trusted transactions set authenticated claims before checking profile/ownership, then switch to service role only for bounded operations.

### Unverified

- Effective RLS policies, grants, SECURITY DEFINER behavior, and function EXECUTE privileges.
- Whether every venue RPC repeats ownership checks rather than trusting route parameters.
- Whether all alternate route modules apply equivalent owner/business predicates.
- Hosted migration parity and deployed route registration.
- Correctness of service-role claims under the actual local/hosted role configuration.
- Stale/revoked session behavior across every privileged endpoint.

## Service-role trust-boundary findings

### Initialization and use

Service-role transitions are present in repositories and APIs including:

- `src/server/pgBookingRepository.ts`
- `src/server/pgPaymentRepository.ts`
- `src/server/stayApi.ts`
- `src/server/stayHostApi.ts`
- `src/server/stayPayments.ts`
- `src/server/serviceCommerceApi.ts`
- `src/server/providerListingRepository.ts`
- `src/server/classEnrollmentRepository.ts`
- `src/server/locationSearchApi.ts`

The local pattern generally starts with an actor-derived authenticated transaction, sets `request.jwt.claim.sub`, checks active profile/role or ownership, and then performs a bounded service-role operation. Some trusted reads deliberately use service role while narrowing returned fields (for example PG availability).

### Client-controlled input assessment

- Listing owner assignment is constrained: non-admin `ownerId` values that differ from the actor are rejected; admin assignment requires active provider lookup and additional assignment rules.
- Listing status/publication fields are not accepted as an alternate provider publication path; creation forces `pending_approval`.
- Venue/listing IDs and booking IDs are client selectors, not identity proof, but their safety depends on SQL/RPC ownership predicates.
- Service-role claims and custom GUCs are not trusted client inputs; the server sets them. The database functions must still enforce actor/resource relationships because service role bypasses ordinary RLS.

No service-role vulnerability was reproduced or proven by read-only inspection. The highest-risk unverified boundary is a trusted server query or RPC that omits an owner/business predicate.

## Existing disposable database harness

### `supabase/tests/run_pg_integration.sh`

This is the strongest candidate for the next phase. From inspection it:

- Creates a temporary directory and ownership marker.
- Allocates loopback ports.
- Starts a throwaway PostgreSQL cluster.
- Creates a scratch database and Supabase-like roles/schemas.
- Applies baseline schema and migrations.
- Starts the real application against a loopback `BOS_LISTINGS_DATABASE_URL`.
- Drives HTTP endpoints with synthetic identities.
- Restarts the application during the run.
- Stops the server and PostgreSQL and removes the scoped temporary directory on exit.

It is not safe to run under Phase 20 because it starts PostgreSQL, executes SQL/migrations, writes fixtures, and starts the app.

### Other harnesses

- `supabase/tests/run_local_auth_isolation.sh`: Supabase/Docker-based Auth/RLS isolation; creates temporary project resources and synthetic users; not run.
- `supabase/tests/run_local_validation.sh`: broad local SQL/migration/privilege validation; not run.
- `scripts/dev-with-stays-db.sh`: PostgreSQL 15+ development cluster, baseline schema, all migrations, seeded data; not run.
- `supabase/tests/run_pg_admin_e2e.sh`, `run_pg_payment_e2e.sh`, and related scripts: database-backed workflows with writes; not run.

### Required schemas/extensions/roles

The inspected scripts indicate the harness needs:

- PostgreSQL 15+ compatibility; the development script explicitly requires PostgreSQL 15+.
- `auth` schema with `auth.users`, `auth.uid()`, and `auth.role()` stubs/functions.
- `anon`, `authenticated`, and `service_role` roles; `service_role` is configured as a bypass role in the disposable harness.
- `pgcrypto` and `btree_gist` extensions in the development setup.
- Storage stubs and the repository baseline schema.
- All ordered migrations, functions, grants, RLS policies, and helper predicates.
- Synthetic profiles/resources and role-specific `request.jwt.claim.*` settings.

### Separate identities and RLS

The scripts are designed to set `request.jwt.claim.sub` and `request.jwt.claim.role` per transaction. A future test should create separate UUIDs for Owner A, Owner B, Customer A, Customer B, Admin, inactive, and revoked actors, then run each request in a fresh authenticated transaction. This is the required way to distinguish identity-based RLS behavior; a single superuser or service-role connection cannot prove it.

### Isolation and cleanup requirements

Before execution, independently verify:

1. The database URL is generated loopback-only and cannot inherit `.env` hosted values.
2. The temporary cluster/database/data directory has a unique marker and scoped cleanup.
3. Existing Docker resources, PostgreSQL clusters, networks, and volumes are snapshotted if Docker is used.
4. Fixture IDs are unique to the run and no existing database is reused.
5. Cleanup runs on success, failure, interruption, and server-start failure.
6. Final assertions confirm the scratch process, data directory, and resources are gone.
7. No hosted credentials, Supabase CLI project, or production environment is loaded.

## Recommended disposable PostgreSQL/RLS test matrix

### A. Existing Express runtime tests

Keep the nine Phase 19 route-handler tests for session/role denial and authorized continuation. They are useful but not ownership proof.

### B. Additional isolated Express tests

With no database, add only route-level assertions such as:

- Customer/provider denied before repository invocation.
- Owner/admin role gates and invalid identity handling.
- Body-supplied owner IDs do not change the actor passed to repositories.
- Mutation dependencies are not called after denial.

These must be labeled as mocked repository-boundary tests.

### C. Disposable PostgreSQL/RLS integration tests

The next approved database phase should test, for each resource:

| Actor | Read Owner B | Modify Owner B | Read own | Modify own |
|---|---:|---:|---:|---:|
| Owner A | Deny/not-found | Deny/no mutation | Allow | Allow |
| Owner B | Allow | Allow | Allow | Allow |
| Customer A | Deny owner controls | Deny owner controls | Own customer rows only | Own customer operations only |
| Admin | Scoped allow | Scoped allow | Scoped allow | Scoped allow |
| Inactive/revoked owner | Deny | Deny | Deny privileged operations | Deny |
| Anonymous | Public-only where contract permits | Deny | Deny | Deny |

Cover listings, businesses, venue settings/blocks, venue bookings, stay host bookings/blocks/media, PG bookings, payment/refund records, role-management functions, and audit rows. Assert both HTTP result and database state/no mutation.

### D. Hosted verification

Remain blocked pending separate authorization, provider evidence for the LOGIN-role incident, hosted migration/grant/RLS parity, deployed route/function inventory, and a reviewed backup/rollback plan.

## Missing prerequisites and approvals

- Explicit approval to start disposable PostgreSQL/Supabase-compatible services and execute SQL/migrations.
- Independently reviewed local harness safety and cleanup plan.
- Complete ordered schema/function/grant inventory for the chosen test slice.
- Synthetic fixture design for Owner A/B, customer A/B, admin, inactive, and revoked identities.
- Agreement on denial semantics: 403 versus 404/not-found and no sensitive data leakage.
- Separate approval for any application test seam if the existing scripts cannot safely isolate the app.
- No hosted access, credential use, role operations, deployment, Flutter change, or LOGIN-role cleanup.

## Phase 21 recommendation

Phase 21 should be a separately approved disposable PostgreSQL/RLS cross-owner integration phase using the existing `run_pg_integration.sh` architecture only after an independent safety review. It should start with provider listings and venue bookings, then expand to stay host/PG bookings and service-role boundaries. Do not modify migrations or RLS policies in that phase; test the current ordered schema first.

## Final status

| Area | Status |
|---|---|
| Cross-owner Express role gates | PARTIALLY VERIFIED |
| Cross-owner repository/SQL predicates | PARTIALLY VERIFIED by source inspection |
| PostgreSQL/RLS effective enforcement | NOT TESTED |
| Service-role boundaries | PARTIALLY VERIFIED locally; DB grants/functions UNKNOWN |
| Disposable local harness | Exists and appears designable; not executed |
| Hosted authorization | UNKNOWN/BLOCKED |
| Flutter authorization | BLOCKED |
| LOGIN-role incident | POSSIBLE WRITE — UNRESOLVED |
| Production readiness | NO-GO |

Only this report was created. No code, tests, SQL, migrations, RLS, services, credentials, hosted resources, deployments, or infrastructure were changed or executed.
