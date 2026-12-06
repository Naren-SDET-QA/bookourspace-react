# BookOurSpace Phase 14 Authorization Test Effectiveness Review

## Executive assessment

Phase 13 provides limited regression evidence, not effective authorization-enforcement evidence. All seven tests read production source or local migration text and assert that selected authorization markers remain present. None invokes an Express route, exercises a real session, executes a database function, evaluates RLS, or proves an HTTP denial.

The tests are useful as lightweight source-contract tripwires. They are not substitutes for runtime negative tests. Production authorization remains **NO-GO**; hosted enforcement remains UNKNOWN, PostgreSQL/RLS enforcement remains NOT TESTED, Flutter authorization remains BLOCKED, and the LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Seven-test effectiveness matrix

| # | Test | Exact behavior asserted | Evidence type | Would fail if control were removed? | Denial evidence / risks |
|---:|---|---|---|---|---|
| 1 | Direct customer profile role mutation | Self-profile insert is bound to `auth.uid()`, role is `customer`, role/email insert is revoked, and the role-management function has restricted grants | Static SQL fixture | Usually, if the matched SQL text is removed; not if enforcement is weakened elsewhere or an alternate path is added | Does not assert a denied INSERT/UPDATE. False positive: protective text exists but effective grants/RLS differ. False negative: a secure equivalent implementation is refactored and the regex fails |
| 2 | Customer owner/admin escalation | React/server source normalizes requested roles and re-reads profile role/status | Static Express source | Often, if these exact source fragments disappear; not if another escalation path remains | Does not submit a customer request or assert 403/denial. It also does not prove provider/owner onboarding cannot escalate |
| 3 | Unauthorized account-status changes | Protected SQL function requires active super-admin, blocks self/target-super-admin changes, and maps status actions inside the function | Static SQL fixture | Often, if those guards are deleted; not if direct table UPDATE remains available | No non-admin call is made and no status remains unchanged assertion exists. Effective EXECUTE and table privileges are untested |
| 4 | Cross-venue/business access | Business context and membership/actor markers exist in Express and SQL source | Static source/SQL fixture | Only if the particular markers disappear; an incorrect predicate can still satisfy them | No owner A/B request or alternate venue ID is exercised. It does not establish cross-venue denial or not-found behavior |
| 5 | Active-session role revocation | Multiple profile-status checks and session verification calls remain in `server.ts` | Static Express source | May fail if all matched checks are removed; can pass if the relevant privileged route loses its check but other checks remain | No role is revoked during a live session and no privileged request is attempted afterward. It cannot prove token/session invalidation |
| 6 | Service-role boundary | Payment source contains an active-profile check before a service-role boundary and session/JWT markers | Static service source | May fail if the exact payment path markers are removed; does not cover every service-role use | It does not execute an anonymous request or inspect actual DB role/grants. The first service-role occurrence and all other modules are not fully proven by this test |
| 7 | Account deletion authorization | Local closure API uses verified subject ID, binds `p_owner_id` to that ID, requires recent auth, and has no request target field | Static source fixture | Often, if subject binding or recent-auth marker is removed | No cross-user request is sent and no repeated/partial-failure behavior is tested. Flutter Edge Function behavior is unavailable |

## Source-to-test traceability

| Test | Production source / function | Intended enforcement point | Expected security behavior | Uncovered boundary |
|---|---|---|---|---|
| 1 | `supabase/migrations/20261104140000_restrict_profile_self_insert_columns.sql`; `private/public.manage_user_access` in `20261104160000_super_admin_role_management.sql` | PostgreSQL column privileges, RLS insert policy, protected security-definer function | Customer cannot supply privileged role/status fields; only authorized admin workflow changes them | Effective local schema, direct UPDATE, triggers, grants, RLS, and hosted parity |
| 2 | `server.ts` authentication/session role resolution around lines 2277–2391, 2637–2754, 2819–2855 | Verified session plus fresh `profiles.role/account_status` | Client-requested role does not grant authority; inactive/unknown profile fails closed | Actual route invocation, local-dev branches, provider onboarding, alternate APIs, and RLS |
| 3 | `private.manage_user_access` and public wrapper | Active super-admin predicate and target/self checks inside the database function | Customer/provider/ordinary admin cannot change account status; self-change is denied | Function execution as each role, direct table mutation, grant state, and transaction outcome |
| 4 | `server.ts` business-context middleware around lines 2421–2512; `business_members` and ownership SQL in `20261112010000_business_ownership_phase1.sql`; venue repository | Express business membership/owner checks plus database ownership predicates | Owner A cannot read or mutate owner B’s venue/business | Cross-venue read/write matrix, RLS evaluation, booking/payment/media routes, and alternate IDs |
| 5 | `server.ts` profile re-resolution around lines 2277–2391, 2655–2754, 2922–3006; session verification helper | Fresh profile status/role check on privileged requests | Suspended/revoked actor loses privileged access while a session exists | Live session state, refresh/revocation semantics, every privileged endpoint, and hosted Auth behavior |
| 6 | `src/server/stayPayments.ts` actor/profile checks and `SET LOCAL ROLE service_role` paths around lines 192–215 and 479–513 | Express actor authorization before bounded service-role/RPC operation | Anonymous or unauthorized actor cannot reach privileged payment operation | Every service-role switch in repository, actual PostgreSQL role/grants, RPC EXECUTE, and failure rollback |
| 7 | `src/server/accountClosureApi.ts` | Verified Auth user lookup, recent-authentication check, subject-bound closure RPC | Self-only verified deletion; no arbitrary target deletion | HTTP denial matrix, retained financial records, partial failure, deployed Edge Function, and Flutter caller |

## Mock, fixture, and static-contract limitations

There are no runtime mocks in the Phase 13 file. The fixtures are strings loaded from the working tree. This avoids falsely presenting a hand-written mock as database enforcement, but it also means the tests observe source text rather than behavior.

The assertions are vulnerable to both structural false positives and maintenance false negatives:

- A matching guard can be unreachable, attached to a different route, or bypassed by another route.
- A SQL predicate or grant can appear in a migration while the ordered schema, effective privileges, or hosted schema differs.
- Counting repeated `account_status` checks does not show that every privileged operation is covered.
- Presence of `SET LOCAL ROLE service_role` after one profile check does not establish all service-role transitions are actor-authorized.
- Absence of a request-body target field in account-closure source does not verify upstream identity validation or deployed Edge Function behavior.
- Regexes are coupled to source wording and can fail after a safe refactor.

Therefore Phase 13 should be classified as **static contract regression coverage**, not negative authorization testing in the stronger runtime sense.

## Reassessment of security gaps

| Gap | Local conclusion after Phase 14 | Database/hosted dependency |
|---|---|---|
| Direct profile role mutation | Intended local constraints are represented in migrations; denial is not executed | Effective column grants, UPDATE policy/RLS, triggers, and hosted parity |
| Unauthorized `account_status` changes | Protected function design contains active super-admin and self-target checks | Function EXECUTE grants and direct table mutation behavior |
| Customer-to-owner/admin escalation | React source re-reads role/status and normalizes request role values | Actual route matrix, onboarding workflow, and database role authority |
| Cross-venue access | Business context and ownership predicates are present as local source contracts | RLS and complete cross-resource route execution |
| Active-session role revocation | Fresh profile checks are present in several server paths | Runtime revocation, stale JWT/session behavior, and endpoint completeness |
| Service-role boundaries | Some payment paths show actor/profile checks before privileged context | All service-role paths, RPC grants, and actual database behavior |
| Account deletion | Local React API is subject-bound and recent-auth gated by source contract | HTTP matrix, financial retention, Flutter/Edge Function implementation |
| PostgreSQL/RLS enforcement | NOT TESTED | Requires an approved disposable local PostgreSQL/Supabase harness |

## Verified versus unverified guarantees

### Supported by local source evidence

- The intended React authority is protected profile role/status plus trusted server checks.
- The reviewed source contains explicit actor, active-status, business-context, subject-binding, and service-role boundary markers.
- Phase 13 tests are isolated, local, deterministic, and do not contact hosted services.

### Not established

- Any actual HTTP denial response from the seven scenarios.
- Effective PostgreSQL column privileges, RLS policies, function grants, or service-role behavior.
- Complete route coverage or absence of alternate bypass routes.
- Hosted migration parity, deployed route behavior, Auth revocation semantics, or Edge Function authorization.
- Flutter authorization; the canonical Flutter repository and trusted role source remain unresolved.

## Recommended next implementation scope

The next meaningful scope should be a separately approved, disposable local PostgreSQL/RLS negative-test harness only if its ownership, cleanup, and no-hosted-access protections are established. It should use synthetic customer A/B, provider/owner A/B, admin, super-admin, inactive, and revoked actors and assert actual denial for:

1. Profile role/status/ownership/approval mutation attempts.
2. Cross-business and cross-venue reads and writes.
3. Owner approval and role-management RPC calls.
4. Booking, payment, refund, media, and advertising ownership boundaries.
5. Service-role RPC grants and actor checks.
6. Anonymous, invalid-token, inactive, revoked, and stale-session cases.

If a safe database harness cannot be authorized, the next safe deliverable should be a route-to-authority inventory and targeted local loopback HTTP tests for Express handlers, without claiming RLS coverage.

## Explicit prerequisites and approval requirements

- Written authorization for the exact test-only or disposable-database scope.
- Canonical React repository confirmation and preservation of all dirty/untracked work.
- Complete local schema/function/grant inventory and migration ordering review.
- Verified cleanup and isolation plan; no hosted URL, credentials, Supabase CLI, or linked project access.
- Separate approval before any migration, RLS, policy, credential, deployment, or hosted operation.
- Canonical Flutter and Edge Function source ownership before cross-platform or deletion claims.
- Provider evidence and owner decision for the unresolved LOGIN-role incident.

## Validation and disposition

Read-only review commands:

```text
git diff --check
secret-pattern scan of the new report
```

`git diff --check` produced no output for tracked diffs; the new report is untracked, so a trailing-whitespace scan was also required. The secret-pattern scan produced no matches.

Only this report was created in Phase 14. No source, test, configuration, SQL, migration, RLS, hosted resource, credential, role, deployment, or infrastructure change was made.

Final status: **PARTIALLY VERIFIED locally; PostgreSQL/RLS and hosted authorization UNKNOWN/BLOCKED; production NO-GO**.
