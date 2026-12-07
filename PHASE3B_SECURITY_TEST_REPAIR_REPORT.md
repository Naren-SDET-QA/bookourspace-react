# Phase 3B Security Contract Test Repair Report

Date: 2026-11-27  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Scope: local source only; no hosted Supabase, database, Docker, or migration execution.

## Verdict

The **test-script repair is PASS**: the parser now detects the previously missed comma-separated grant and exercises multiline, quoted, schema-qualified, multiple-grantee, ALL PRIVILEGES, and safe server-role cases.

The **actual local security contract is FAIL**: the real migration source contains an authenticated grant on `public.business_backfill_review`, and the repaired contract scan correctly exits 1. No migration or grant was changed. Database authorization remains **UNVERIFIED** because no runtime database or role tests were run.

## Root cause

The prior assertion used:

```text
grant (select|insert|update|delete|all) .*table.* to ...
```

It required the first privilege to be followed by a space. `GRANT SELECT, INSERT ...` has a comma, so the known unsafe statement at `20261112010000_business_ownership_phase1.sql:126` was missed. The previous test therefore returned exit 0 despite contradictory client access source evidence.

## Changed files

Only this test script was changed:

- `supabase/tests/local_security_contract_test.sh`

Added deliverable:

- `PHASE3B_SECURITY_TEST_REPAIR_REPORT.md`

No migration, policy, grant, application code, configuration, or hosted resource was changed.

## Parser behavior

The repaired parser:

- normalizes whitespace and scans complete semicolon-delimited statements across all migration SQL files;
- strips line and block comments;
- handles single and comma-separated privileges;
- handles `ALL` and `ALL PRIVILEGES`;
- splits and checks multiple grantees;
- handles quoted identifiers such as `"public"."quoted_table"`;
- handles schema-qualified and unqualified table names;
- handles GRANT statements spanning multiple lines;
- treats any client GRANT as contradictory evidence and does not assume a REVOKE cancels it;
- scans all eight no-policy contracts, not only the seven public examples.

The eight checked contracts are:

1. `account_closure_audit`
2. `business_backfill_review`
3. `india_locations`
4. `media_asset_publication_audit`
5. `service_delivery_otps`
6. `user_access_audit_events`
7. `venue_payment_events`
8. `api_rate_limit_windows`

## Regression cases and exact results

### Deliberately unsafe fixture

The self-test creates a temporary SQL fixture containing:

```sql
GRANT
  SELECT, INSERT
ON TABLE "public"."quoted_table"
TO "authenticated", anon;
```

The parser detects it.

### Expected-safe fixture

The self-test also checks:

```sql
REVOKE ALL PRIVILEGES ON public.safe_table FROM PUBLIC, anon, authenticated;
GRANT ALL PRIVILEGES ON TABLE public.safe_table TO service_role;
```

The parser accepts this server-role grant and reports no client grant.

### Actual migration source

The repaired scan detects:

```sql
GRANT SELECT, INSERT ON public.business_backfill_review TO authenticated;
```

at `supabase/migrations/20261112010000_business_ownership_phase1.sql:126`.

## Commands and exit codes

| Command | Exit | Result |
|---|---:|---|
| `bash supabase/tests/local_security_contract_test.sh --self-test` | 0 | Both parser regression cases passed. |
| `bash supabase/tests/local_security_contract_test.sh` | 1 | Correctly failed on the actual `business_backfill_review` client grant. |
| `git diff --check` | 0 | No whitespace errors. |

The actual scan was wrapped only to record its expected nonzero result; the test itself returned 1.

## REVOKE review and coverage

The parser scans all migration files and does not treat a REVOKE as cancelling a GRANT. This is deliberate: source-level contradictions must be reviewed in migration order and against the effective deployed state. The current source contains a direct authenticated grant for `business_backfill_review`, so it cannot be classified safe by this static contract.

The test verifies RLS enablement for all eight entries and FORCE RLS for the private rate-limit table. It does not prove table ownership, later dynamic SQL grants, default privileges, function execution behavior, policies, or runtime effective privileges.

## Remaining actions

1. Resolve whether the `business_backfill_review` authenticated grant is intentional. If not, prepare a reviewed migration candidate; do not change it in this task.
2. Add a source-level assertion for the approved final contract after that decision.
3. Run isolated database role tests covering anonymous, customer A/B, provider, business roles, admin, super-admin, and service role.
4. Verify effective privileges, SECURITY DEFINER bodies, Storage access, and cross-account/cross-business isolation in non-Production.

## Final distinction

- Test-script correctness: **PASS**.
- Local migration security contract: **FAIL** because the repaired test found a real client grant.
- Actual database authorization: **UNVERIFIED**.
- Production readiness: **NOT ESTABLISHED**.
