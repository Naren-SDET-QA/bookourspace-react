# Phase 3 Independent Validation Report

Date: 2026-11-27  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
Scope: local static review only. No hosted Supabase, database, Docker, credentials, or application changes.

## Overall verdict

**FAIL for the local static review.** The repository and reports are inspectable, and the shell test exits 0, but the test has a material false-negative: its grant regex does not match comma-separated privileges. `business_backfill_review` contains `grant select, insert ... to authenticated` at `20261112010000_business_ownership_phase1.sql:126`, yet the test passes. The Phase 3 “three checks passed” claim is therefore not reliable as written.

Hosted authorization remains **UNVERIFIED**. No runtime role, cross-account, function privilege, Storage, or Production test was performed.

## Files inspected

- `supabase/tests/local_security_contract_test.sh`
- `PHASE3_REMEDIATION_LOG.md`
- `PHASE3_SECURITY_TEST_MATRIX.md`
- `PHASE3_SQL_REMEDIATION_CANDIDATES.sql`
- `/Users/aa/Documents/ChatGPT/react/PRODUCTION_RLS_SECURITY_REPORT.md`
- `/Users/aa/Documents/ChatGPT/react/PRODUCTION_BLOCKER_REGISTER.md`
- The relevant local migrations, including 82 migration files in `supabase/migrations`.

## Commands and exit codes

| Command | Exit | Result |
|---|---:|---|
| `git status --short --branch` | 0 | Dirty tree confirmed; pre-existing modifications/untracked files preserved. |
| `git diff --check` | 0 | No whitespace errors. |
| `bash supabase/tests/local_security_contract_test.sh` | 0 | Three PASS lines, but one check is unsound as described below. |
| `type -a node npm pnpm` | 0 | `node` and `npm` unavailable; fallback `pnpm` exists. |
| bounded executable search under `/Users/aa`, `.nvm`, `.volta`, `.asdf`, Homebrew | 0 | No Node executable found in searched locations. |

The earlier `pnpm exec tsc --version` attempt emitted package-manager warnings and attempted dependency movement/download; no tracked project file was intentionally changed, and the generated untracked lockfile was removed. This was not counted as a test result.

## Test-quality assessment

### Check 1 — seven public zero-policy tables

Script lines 13–31 verify that each listed migration exists, contains an RLS-enable phrase, and does not match a grant regex.

The test validates only one named migration per table:

- `account_closure_audit`: `20261105163924_profile_media_and_account_closure.sql:67,75–77` — RLS enabled; client revoke; service-role grant.
- `business_backfill_review`: `20261112010000_business_ownership_phase1.sql:100,117,126` — RLS enabled, but **authenticated `SELECT, INSERT` is explicitly granted** at line 126.
- `india_locations`: `20261107183158_india_location_catalog_search.sql:60` and later grant/revoke lines — RLS and server-only intent.
- `media_asset_publication_audit`: `20261105160000_media_published_listing_visibility.sql:26,36–37` — RLS and client revoke.
- `service_delivery_otps`: `20261111190000_universal_delivery_tracking.sql:65,80–82` — RLS and client revoke; controlled functions write/read it.
- `user_access_audit_events`: `20261104160000_super_admin_role_management.sql:36,57–58` — RLS and client revoke; privileged functions write it.
- `venue_payment_events`: `20261103173631_venue_booking_inventory.sql:122,139,149,154` — RLS, client revoke in the multi-table revoke, service-role grant.

False-negative: the regex requires `grant select` followed by a space, but `grant select, insert` has a comma. Therefore it fails to detect the known `business_backfill_review` client grant while returning exit 0.

It also does not inspect the complete migration history, policies, table ownership, `FORCE ROW LEVEL SECURITY` for public tables, function bodies, inherited privileges, or runtime access. The check proves only that selected text patterns exist in selected files; it does not prove safe authorization.

### Check 2 — private rate-limit table

Lines 33–36 verify text in `20261108140000_distributed_api_rate_limits.sql:7,16–19`: forced RLS and client-role revoke. This is a useful static contract check, but it does not verify owner, later grants/revokes, function callers, `SECURITY DEFINER` behavior, or runtime access.

### Check 3 — search-path/helper contract

Lines 39–48 verify:

- client revokes for `service_catalog_is_medicine(text,jsonb)`, `service_catalog_apply_hard_rules(text,jsonb)`, and `service_catalog_validate_config(text,jsonb)` at `20261111200000_dynamic_service_category_builder.sql:61–76,131–135,323–328`;
- presence of `business_module_for_listing(text,text)` at `20261112010000_business_ownership_phase1.sql:366–369`;
- absence of the literal `security definer` between the function declaration and the first `$$`.

The check does **not** inspect `service_catalog_current_tenant()`, despite that being one of the five hosted advisor names. That function is at `20261111200000_dynamic_service_category_builder.sql:29–37`, is not declared SECURITY DEFINER, and is executable by anon/authenticated. It has no explicit `search_path`, but its body uses `current_setting` only; the hosted finding still needs exact hosted-definition reconciliation.

The check also does not prove fixed search paths, schema qualification, ownership, grants after later migrations, or absence of dynamic SQL.

## Eight no-policy tables: independent classification

| Object | Local source conclusion | Classification |
|---|---|---|
| `account_closure_audit` | Server-only grant; client roles revoked; written by account-closure server function | SAFE BY DESIGN, runtime unverified |
| `business_backfill_review` | RLS enabled but authenticated SELECT/INSERT grant exists; no policy means ordinary client access is likely denied, but the grant is contradictory to “server-only” documentation and must be reviewed | CONFIRMED DEFECT in the static contract/documentation; runtime effect NOT VERIFIED |
| `india_locations` | Client table grants revoked; search function is service-role-only in local migration | SAFE BY DESIGN, runtime unverified |
| `media_asset_publication_audit` | Client roles revoked; publication function is authenticated-executable and performs authorization checks | SAFE BY DESIGN by intended path, runtime unverified |
| `service_delivery_otps` | Client roles revoked; OTP functions are authenticated-executable and contain booking/customer/provider checks | SAFE BY DESIGN by intended path, runtime unverified |
| `user_access_audit_events` | Client roles revoked; privileged access functions write audit records | SAFE BY DESIGN by intended path, runtime unverified |
| `venue_payment_events` | Client roles revoked; service role owns payment event insertion | SAFE BY DESIGN by intended path, runtime unverified |
| `private.api_rate_limit_windows` | Forced RLS; client roles revoked; service role grant | SAFE BY DESIGN by intended path, runtime unverified |

The “safe by design” labels are source-intent classifications, not runtime PASS results. Table ownership, later migration overrides, trigger execution identity, and function-body authorization remain unresolved.

## Five mutable-search-path findings

Local source evidence:

1. `service_catalog_current_tenant()` — no argument; not SECURITY DEFINER; no explicit search path; anon/authenticated/service-role EXECUTE granted at lines 29–37. Body uses `current_setting('request.tenant_id', true)` and a literal fallback. Hosted status is not verified locally.
2. `service_catalog_is_medicine(text,jsonb)` — immutable, not SECURITY DEFINER, client EXECUTE revoked; service role granted at lines 61–71 and 323–328. No search path is needed for the shown body, but the hosted advisor finding remains unreconciled.
3. `service_catalog_apply_hard_rules(text,jsonb)` — immutable, not SECURITY DEFINER, client EXECUTE revoked; definition lines 73–129 and grants lines 323–328. No hosted conclusion may be inferred.
4. `service_catalog_validate_config(text,jsonb)` — immutable, not SECURITY DEFINER, client EXECUTE revoked; definition lines 131–321 and grants lines 323–328. No hosted conclusion may be inferred.
5. `business_module_for_listing(text,text)` — immutable, not SECURITY DEFINER; definition lines 366–381 of `20261112010000_business_ownership_phase1.sql`. No explicit search path is shown. The body uses built-in functions and literals, but hosted state is unverified.

The prior report’s phrase “local source pins/restricts the inspected helpers” is too broad: three helpers are restricted, while `service_catalog_current_tenant` is intentionally client-executable and not explicitly path-pinned. This report corrects that distinction.

## SQL candidate safety assessment

`PHASE3_SQL_REMEDIATION_CANDIDATES.sql` contains comments only; it has no executable SQL statements. It correctly says not to execute it and does not present a required Production fix. However:

- Candidate A is too abstract to review for correctness; adding policies to currently server-only tables could expose audit, OTP, payment, or internal data.
- Candidate B’s example path is not universally safe; `auth` and `storage` must be included only when required, and a fixed path does not replace authorization checks.
- Candidate C is directionally sound but cannot be applied without exact signatures, callers, inherited grants, and role-matrix tests. Public quote/availability functions may be intentional.

No candidate was executed. No migration should be created from these comments until the `business_backfill_review` contradiction and hosted/local function-version mismatch are resolved.

## Report consistency findings

- The remediation log labels zero-policy contracts `PASS`, which conflicts with the required conservative vocabulary and the absence of runtime tests. They should be treated as **SAFE BY DESIGN, runtime unverified**.
- The test matrix says the static tests are `PENDING EXECUTION`, but the shell test was executed and exited 0. This is inconsistent; its result should be `EXECUTED WITH LIMITATION`, not PASS.
- The Production report says the seven public tables revoke client access, but `business_backfill_review` grants authenticated SELECT/INSERT. This claim is unsupported and corrected here.
- The blocker register’s “NEEDS RUNTIME VERIFICATION” for SEC-001 is appropriate; it must not be closed.

## Missing evidence and unresolved questions

1. Is the authenticated grant on `business_backfill_review` intentional for a controlled non-policy path, or an obsolete grant left after RLS was enabled?
2. What are the final hosted definitions/signatures/owners/grants for the five advisor functions?
3. Do later migrations re-grant any client privileges or add policies?
4. What are the table owners and whether any table uses `FORCE ROW LEVEL SECURITY` beyond the private rate-limit table?
5. Do function bodies enforce caller identity and schema qualification under the hosted deployed version?
6. Can an isolated local/staging database and test accounts be provided for role-matrix tests?

## Next actions, ordered

1. Correct the static test to parse comma-separated and multi-table grants, then add an explicit assertion for `business_backfill_review`.
2. Reclassify report rows from PASS/FAIL language to the approved conservative classifications.
3. Reconcile hosted migration/function identities without changing Production.
4. Run isolated positive/negative role, RPC, and Storage tests.
5. Only after evidence, prepare exact SQL remediation candidates with signatures and rollback notes.
6. Re-run the full local test suite once an already-approved Node runtime is available; do not install or modify tooling as part of this review.

## Final verdict

**FAIL** — local static review, because the regression guard has a demonstrated false negative and report classifications overstate static evidence.  
Hosted authorization: **UNVERIFIED**.
