# Hosted DEV Privilege Hardening — APPLIED

Target: Supabase project ref `obkfgxjzlscungkhbyvq` (project metadata name `React`)  
Prepared: 2026-11-27  
Access: hosted DEV migration applied after user approval of the exact SQL. No Production access or changes.

## Executive summary

Live catalog checks confirmed `anon` has effective `TRUNCATE` on 28 public tables and `authenticated` on 43 public tables. No affected relation was found in `private`, `storage`, `graphql`, or `graphql_public`. RLS does not govern `TRUNCATE`. The public schema’s default ACLs grant TRUNCATE to both API roles for future tables under grantors `postgres` and `supabase_admin`. The same API roles also receive REFERENCES and TRIGGER in those defaults; this proposal intentionally changes **TRUNCATE only**.

Local searches found no application or operational workflow issuing SQL TRUNCATE. SQL test fixtures use TRUNCATE to assert append-only protections or reset isolated test probes. Those fixtures run with privileged test connections and do not require API-role TRUNCATE. No current application code path legitimately needs an API role to truncate an application table.

`business_backfill_review` is treated separately: retain its current SELECT/INSERT table ACL in this proposal. It has RLS enabled, no policy, and no direct application consumer found. Its effective privilege contract remains unresolved; do not revoke SELECT/INSERT or add a policy until the table owner confirms intended use and dependencies.

## Evidence and exact scope

### Direct privileges: affected relations

The live `has_table_privilege` inventory found exactly these 28 public relations for `anon`:

`bookings`, `business_backfill_review`, `enquiries`, `listings`, `movie_refunds`, `movie_support_tickets`, `notifications`, `payment_intents`, `payment_provider_events`, `payment_verifications`, `platform_component_registry`, `platform_field_types`, `provider_contact_events`, `provider_contact_settings`, `reviews`, `seat_locks`, `service_delivery_profiles`, `service_tracking_events`, `service_tracking_locations`, `stay_allocations`, `stay_audit_events`, `stay_blocks`, `stay_properties`, `stay_room_types`, `stay_units`, `transactions`, `user_favorites`, `user_module_configs`.

For `authenticated`, exactly 43 public relations:

`bookings`, `business_audit_events`, `business_backfill_review`, `business_invitations`, `business_member_access`, `business_members`, `business_module_access`, `business_ownership_transfers`, `businesses`, `class_batches`, `class_enrollments`, `enquiries`, `listings`, `movie_refunds`, `movie_support_tickets`, `notifications`, `payment_intents`, `payment_provider_events`, `payment_verifications`, `platform_component_registry`, `platform_field_types`, `provider_contact_events`, `provider_contact_settings`, `provider_registration_requests`, `reviews`, `seat_locks`, `service_booking_events`, `service_bookings`, `service_delivery_profiles`, `service_payment_claims`, `service_provider_blackouts`, `service_reviews`, `service_tracking_events`, `service_tracking_locations`, `stay_allocations`, `stay_audit_events`, `stay_blocks`, `stay_properties`, `stay_room_types`, `stay_units`, `transactions`, `user_favorites`, `user_module_configs`.

Current policy checks: 92 public relations; 92 RLS enabled; 0 forced RLS. Direct TRUNCATE inventory above is based on `has_table_privilege`, so includes effective role membership. Role checks reported `anon.rolbypassrls=false` and `authenticated.rolbypassrls=false`. TRUNCATE is not filtered by RLS.

### Default privileges

Live `pg_default_acl` has TRUNCATE for both `anon` and `authenticated` in these owner/schema scopes:

| Object creator/grantor | Schema | Future table scope | Decision |
|---|---|---|---|
| `postgres` | `public` | Future public tables created by postgres | Revoke API-role TRUNCATE |
| `postgres` | `storage` | Future Storage-schema tables created by postgres | Revoke API-role TRUNCATE; affects future postgres-owned Storage-schema tables only |
| `supabase_admin` | `public` | Future public tables created by supabase_admin | Revoke API-role TRUNCATE; confirm control-plane ownership/authorization before applying |
| `supabase_admin` | `graphql` | Future GraphQL tables created by supabase_admin | Revoke API-role TRUNCATE; platform compatibility risk; owner approval required |
| `supabase_admin` | `graphql_public` | Future GraphQL public tables created by supabase_admin | Revoke API-role TRUNCATE; platform compatibility risk; owner approval required |

These are distinct default ACL owner/schema rows; there was no matching `<all schemas>` rule in the returned results. The grantee OIDs resolved to the `anon` and `authenticated` roles. Defaults also grant other privileges, but those are preserved by this proposal.

### Local usage/dependency review

- `rg` across application, migrations, tests, and operations found no application-issued TRUNCATE statement.
- `supabase/tests/public_rpc_security_test.sql:97-104,187-196` asserts service-role append-only behavior and that payment-event TRUNCATE is refused; it does not require API-role TRUNCATE.
- `supabase/tests/live_edit_audit_test.sql:173-174` checks append-only rejection; line 193 truncates a disposable restart probe using the test database connection.
- `supabase/tests/run_guardrails_audit.sh:171-172` creates a broad default-privilege fixture in its test setup; that is test-only and does not establish an application dependency.
- No production/development operational workflow requiring direct API-role TRUNCATE was found. Owner confirmation is still required for platform-managed `storage`, `graphql`, and `graphql_public` defaults.

## Proposed migration SQL

Applied migration: `supabase/migrations/20261127155114_revoke_api_role_truncate.sql` (hosted migration name `revoke_api_role_truncate`).

This migration removes only TRUNCATE from current public relations and from future tables created by `postgres` in `public` and `storage`. Live catalog inspection found no effective API-role TRUNCATE on the 10 existing storage relations, and those relations are not owned by `postgres`; therefore it has no current Storage-table revoke. It preserves SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER, MAINTAIN, sequence privileges, policies, and table definitions. It does not alter `business_backfill_review` SELECT/INSERT. Deferred `supabase_admin` default ACL changes are excluded.

```sql
begin;

-- Existing application tables. No DML privileges or policies are changed.
revoke truncate on all tables in schema public from anon, authenticated;

-- Future tables. Each rule applies only to objects created by the named role
-- in the named schema. The supabase_admin scopes are explicitly deferred.
alter default privileges for role postgres in schema public
  revoke truncate on tables from anon, authenticated;
alter default privileges for role postgres in schema storage
  revoke truncate on tables from anon, authenticated;

commit;
```

This SQL is a proposal only. Before application, confirm the migration executor can modify each owner's default ACL, and confirm the managed schemas can be changed safely. If Supabase does not permit or support modifying `supabase_admin` defaults, omit those statements only with an explicit residual-risk decision; do not silently report the default grant as fixed.

## Before/after privilege matrices

### Direct relation privileges (live result and proposed effect)

| Role | Tables with TRUNCATE now | After proposal | CRUD and other ACLs |
|---|---:|---:|---|
| `anon` | 28 public tables; 0 storage | 0 in `public` and `storage` | Preserved exactly; SELECT/INSERT/UPDATE/DELETE unchanged |
| `authenticated` | 43 public tables; 0 storage | 0 in `public` and `storage` | Preserved exactly; SELECT/INSERT/UPDATE/DELETE unchanged |
| `service_role` | Not changed by proposal | Unchanged | Unchanged |
| `postgres`, `supabase_admin` | Owners/platform grants | Unchanged | Unchanged |

`business_backfill_review` special case: current authenticated SELECT=true, INSERT=true, TRUNCATE=true; anon SELECT=false, INSERT=false, TRUNCATE=true. After proposal, authenticated SELECT and INSERT remain true, both API-role TRUNCATE values become false. RLS/policy behavior is unchanged.

### Future-table default privileges

| Creator role/schema | Current default TRUNCATE for anon/authenticated | Proposed default | Other default privileges |
|---|---|---|---|
| postgres / public | Both granted | Both revoked | Preserved |
| postgres / storage | Both granted | Both revoked | Preserved |
| supabase_admin / public | Both granted | Deferred | Unchanged |
| supabase_admin / graphql | Both granted | Deferred | Unchanged |
| supabase_admin / graphql_public | Both granted | Deferred | Unchanged |

## Eight RLS-enabled/no-policy objects

Current DEV catalog reports zero policies on all eight; direct client SELECT/INSERT checks were queried. No policy additions are proposed.

| Relation | RLS / FORCE | Current anon SELECT/INSERT | Current authenticated SELECT/INSERT | Service-role read/write | Source intent / conclusion |
|---|---|---|---|---|---|
| `public.account_closure_audit` | on / off | no / no | no / no | yes / yes | Account-closure audit; no direct client path found. **Intentionally inaccessible by table API**; service path evidence; runtime workflow test still required. |
| `public.business_backfill_review` | on / off | no / no | yes / yes | no / no | Migration-only ambiguity backfill; no application consumer found. **Contract unresolved**; keep SELECT/INSERT unchanged. |
| `public.india_locations` | on / off | no / no | no / no | yes / no | Catalog search is service-side; no direct client grants. **Intentionally inaccessible by table API**; test RPC path. |
| `public.media_asset_publication_audit` | on / off | no / no | no / no | no / no | Audit writes controlled by publication function; verify routine owner/security/execute path before classification. **No direct client access**; runtime function test required. |
| `public.service_delivery_otps` | on / off | no / no | no / no | no / no | OTP access intended through controlled functions; **no direct client access**; test customer/provider function paths. |
| `public.user_access_audit_events` | on / off | no / no | no / no | no / no | Audit mutation via privileged function/trigger; **no direct client access**; verify trigger execution identity and function path. |
| `public.venue_payment_events` | on / off | no / no | no / no | yes / yes | Service payment-event insertion; append-only triggers reported in migration/tests. **No direct client access**; test settlement/retry and immutable behavior. |
| `private.api_rate_limit_windows` | on / on | no / no | no / no | yes / yes | Private server-only rate-limit state. **Intentionally inaccessible by client API**; test server rate limiting. |

“Intentionally inaccessible” here means no direct API-role table privileges and/or no RLS policy; it does not certify all indirect function access. `business_backfill_review` is explicitly excluded from that conclusion because it has direct client DML grants.

## `business_backfill_review` investigation

Live facts: owner `postgres`; RLS enabled, not forced; zero policies; `anon` cannot SELECT/INSERT; `authenticated` can SELECT/INSERT per `has_table_privilege`; both API roles currently have TRUNCATE. The authenticated SELECT/INSERT appears in local migration `20261112010000_business_ownership_phase1.sql:126`. Local source references are migration-time backfill inserts (`20261112020000_business_ownership_phase2_backfill.sql:124-149`), with no application/RPC/trigger consumer found.

The catalog has no policy, so RLS should deny authenticated row reads/inserts even though table ACL permits those commands. That behavior is not proven by the privilege function alone. A real DEV role/session test is needed. This proposal revokes only TRUNCATE, retaining SELECT/INSERT pending owner decision; do not infer that the latter grant is harmless or remove it without dependency authorization.

## Compatibility risks

1. Direct TRUNCATE is a DDL-level privilege and not part of normal PostgREST row CRUD. Removing it should not affect application select/insert/update/delete workflows. This is a source-based expectation, not an integration-test result.
2. Any existing custom client that connects directly as `anon`/`authenticated` and runs TRUNCATE will break. No such path was found; the application uses Supabase API flows.
3. Altering `postgres` defaults in `storage` could affect future tables created by the Storage subsystem. Verify Storage uploads, signed/public reads, object deletion, multipart operations, and migrations after the change.
4. Altering `supabase_admin` defaults for `graphql`/`graphql_public` is platform-sensitive. It may be rejected or affect future platform-created objects; obtain Supabase/platform owner review before including these three statements.
5. Existing RLS and CRUD policies remain unchanged. The proposal does not resolve business_backfill SELECT/INSERT intent, function grants, search paths, or any other security finding.

## Read-only pre-migration verification queries

Run on DEV immediately before migration and retain output. These are SELECT-only:

```sql
select n.nspname as schema, c.relname as table_name, r.rolname,
       has_table_privilege(r.rolname, c.oid, 'TRUNCATE') as can_truncate,
       has_table_privilege(r.rolname, c.oid, 'SELECT') as can_select,
       has_table_privilege(r.rolname, c.oid, 'INSERT') as can_insert,
       has_table_privilege(r.rolname, c.oid, 'UPDATE') as can_update,
       has_table_privilege(r.rolname, c.oid, 'DELETE') as can_delete
from pg_class c join pg_namespace n on n.oid=c.relnamespace
cross join (values ('anon'), ('authenticated')) r(rolname)
where c.relkind='r' and n.nspname in ('public','storage')
order by 1,2,3;

select d.defaclrole::regrole as creator_role,
       coalesce(nullif(d.defaclnamespace,0)::regnamespace::text,'<all schemas>') as schema,
       x.grantee::regrole as grantee, x.privilege_type, x.is_grantable
from pg_default_acl d cross join lateral aclexplode(d.defaclacl) x
where d.defaclobjtype='r' and x.privilege_type='TRUNCATE'
  and x.grantee in (select oid from pg_roles where rolname in ('anon','authenticated'))
order by 1,2,3;

select c.relowner::regrole as owner, c.relrowsecurity, c.relforcerowsecurity,
       c.relacl, (select count(*) from pg_policies p
                  where p.schemaname=n.nspname and p.tablename=c.relname) as policies,
       has_table_privilege('anon',c.oid,'SELECT') anon_select,
       has_table_privilege('anon',c.oid,'INSERT') anon_insert,
       has_table_privilege('authenticated',c.oid,'SELECT') auth_select,
       has_table_privilege('authenticated',c.oid,'INSERT') auth_insert
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='business_backfill_review';
```

## Read-only post-migration verification queries

Repeat the first two preflight queries. Expected: zero public tables where anon or authenticated has effective TRUNCATE; no storage tables with that privilege before or after; zero matching default ACL grant rows for `postgres` in `public` and `storage`. The three `supabase_admin` default rows are expected to remain unchanged and must be reported as deferred. CRUD privilege booleans must be unchanged from before. Repeat the business_backfill query: authenticated SELECT/INSERT must remain unchanged and policy count remains zero until separately resolved.

Additionally compare all current RLS policy counts and Storage bucket/object policy counts to the captured preflight. The migration should not alter them.

## Tests required before calling DEV ready

- ACL regression: run `has_table_privilege` checks for all relations; assert no `anon`/`authenticated` TRUNCATE while desired CRUD privileges match captured baseline.
- Default-ACL regression: create disposable tables as each owner role in a rollback-only isolated test transaction/schema where supported; assert API roles receive no TRUNCATE and unrelated defaults remain unchanged. Do not use actual app tables as test fixtures.
- Application workflows: anonymous listing/search reads; authenticated booking create/read; provider/business listing updates; business invitations/membership; class enrollment; stay/venue booking and payment-state read paths; user favorites; notifications.
- Storage integration: profile image upload/read/signing, listing media upload/finalize/publication, private document upload/download authorization, delete behavior, and multipart path if used.
- RPC/function matrix: test every API-facing RPC affected by table grants/default ACL changes under anon/authenticated and owner/business identities, including payment, OTP and publication functions.
- `business_backfill_review`: test anon denial, authenticated SELECT/INSERT behavior, owner/service path, and no cross-account data exposure in disposable DEV fixture; obtain data-owner decision before changing its two DML grants.

No test has been run for this proposal.

## Rollback SQL

The following restores the observed API-role TRUNCATE defaults and grants for the exact currently affected relation lists, if rollback is required and no intervening ACL changes have occurred. Do not use this rollback after grants have been intentionally changed by another deployment without re-review.

```sql
begin;
grant truncate on table
  public.bookings, public.business_backfill_review, public.enquiries, public.listings,
  public.movie_refunds, public.movie_support_tickets, public.notifications,
  public.payment_intents, public.payment_provider_events, public.payment_verifications,
  public.platform_component_registry, public.platform_field_types, public.provider_contact_events,
  public.provider_contact_settings, public.reviews, public.seat_locks,
  public.service_delivery_profiles, public.service_tracking_events, public.service_tracking_locations,
  public.stay_allocations, public.stay_audit_events, public.stay_blocks, public.stay_properties,
  public.stay_room_types, public.stay_units, public.transactions, public.user_favorites,
  public.user_module_configs to anon;

grant truncate on table
  public.bookings, public.business_audit_events, public.business_backfill_review,
  public.business_invitations, public.business_member_access, public.business_members,
  public.business_module_access, public.business_ownership_transfers, public.businesses,
  public.class_batches, public.class_enrollments, public.enquiries, public.listings,
  public.movie_refunds, public.movie_support_tickets, public.notifications,
  public.payment_intents, public.payment_provider_events, public.payment_verifications,
  public.platform_component_registry, public.platform_field_types, public.provider_contact_events,
  public.provider_contact_settings, public.provider_registration_requests, public.reviews,
  public.seat_locks, public.service_booking_events, public.service_bookings,
  public.service_delivery_profiles, public.service_payment_claims, public.service_provider_blackouts,
  public.service_reviews, public.service_tracking_events, public.service_tracking_locations,
  public.stay_allocations, public.stay_audit_events, public.stay_blocks, public.stay_properties,
  public.stay_room_types, public.stay_units, public.transactions, public.user_favorites,
  public.user_module_configs to authenticated;

alter default privileges for role postgres in schema public
  grant truncate on tables to anon, authenticated;
alter default privileges for role postgres in schema storage
  grant truncate on tables to anon, authenticated;
commit;
```

The rollback intentionally restores only TRUNCATE, not REFERENCES/TRIGGER/MAINTAIN; those were not changed. Default ACL rollback restores broad future-table TRUNCATE only for the listed creator/schema pairs.

## Execution record

Preflight immediately before apply: 92 public tables, all owned by `postgres`; 28 effective anon TRUNCATE grants and 43 authenticated grants; zero current Storage tables with either API-role TRUNCATE; four matching postgres-owned default ACL entries (two roles × two schemas). `business_backfill_review` had zero policies and authenticated SELECT/INSERT ACL.

The migration tool returned `success: true`. Postflight read-only catalog verification showed:

- anon effective TRUNCATE on public tables: **0**; authenticated: **0**.
- Both API roles effective TRUNCATE on current Storage tables: **0**.
- Matching postgres default TRUNCATE ACL entries in public and storage: **0**.
- Deferred `supabase_admin` default entries in public/graphql/graphql_public: **6** (two API roles across three schemas), unchanged.
- `business_backfill_review` retains authenticated SELECT and INSERT; its policy count remains zero.
- Public tables: 92; public policies: 175; Storage object policies: 8.
- Latest hosted migration-history entry: version `20261127155114`, name `revoke_api_role_truncate`.

Static tests before apply: parser self-test passed (exit 0). Full `local_security_contract_test.sh` failed (exit 1) because it treats the unchanged authenticated SELECT/INSERT grant on `business_backfill_review` as forbidden. This is a pre-existing unresolved contract/test assertion, not a TRUNCATE regression. No real application authentication, CRUD, or Storage integration test was run. No Production operation or deployment occurred.
