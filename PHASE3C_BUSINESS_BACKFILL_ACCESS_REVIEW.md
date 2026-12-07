# Phase 3C — `business_backfill_review` access-path review

Date: 2026-11-27  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Scope: local source and migration text only. No database, hosted Supabase, Docker, or SQL execution.

## Summary

The migration grants `authenticated` SELECT and INSERT on `public.business_backfill_review`, enables RLS, and the repository-wide text search found no policy declaration on this table and no later table-specific GRANT or REVOKE. The Phase 2 migration uses the table for a one-time ambiguity backfill, not an application workflow. No application/API/RPC/trigger reference was found in `src`, `server.ts`, migrations, or tests beyond that backfill, a migration-presence check, and the static security test.

This is a **CONFIRMED ACCESS-CONTRACT INCONSISTENCY**: a migration with a one-time migration-only use grants direct table privileges to `authenticated`, without a corresponding policy or documented client use. It is **NOT VERIFIED** whether any authenticated operation succeeds or discloses/modifies rows under the final deployed RLS, grants, role inheritance, ownership, and schema configuration. Therefore this report does not label the table safe or exploitable.

## Migration chronology

1. `supabase/migrations/20261112010000_business_ownership_phase1.sql:100-109` creates the table. Columns: generated identity `id`; `table_name`, `record_id`, `reason`; nullable `owner_user_id`, `module_type`; `created_at`; and uniqueness on `(table_name, record_id, reason)`. No explicit table owner is assigned.
2. `20261112010000_business_ownership_phase1.sql:117` enables RLS. No `FORCE ROW LEVEL SECURITY` statement for this table was found in the repository migration/schema text.
3. `20261112010000_business_ownership_phase1.sql:119-125` revokes access from `public, anon` on several business tables and grants selected operations on those tables to `authenticated`.
4. `20261112010000_business_ownership_phase1.sql:126` grants `SELECT, INSERT` on `public.business_backfill_review` to `authenticated`. The migration contains no policy for this table.
5. `supabase/migrations/20261112020000_business_ownership_phase2_backfill.sql:124-149` inserts unresolved mapping rows for listings, bookings, service bookings, venue bookings, payment intents, and provider profiles. This is migration-time remediation/reporting. No SELECT or ongoing client workflow is present in these statements.
6. Repository-wide exact-name search found no subsequent table-specific `ALTER`, RLS toggle, `FORCE`, policy, GRANT, or REVOKE after Phase 1. Search coverage: `supabase/migrations/`, `supabase/schema_and_rls.sql`, `supabase/tests/`, `src/`, and `server.ts`.

## Grant/revoke history

| Order | Source | Statement | Meaning |
|---|---|---|---|
| 1 | `supabase/migrations/20261112010000_business_ownership_phase1.sql:126` | `GRANT SELECT, INSERT ON public.business_backfill_review TO authenticated` | Direct table privileges for the Supabase authenticated role. |
| 2 | Later migration text | No table-specific grant or revoke found | Local migrations do not show a subsequent correction. |

This is source chronology only. It does not resolve privileges inherited through role membership, default privileges, grants to `PUBLIC`, ownership, owner bypass, service role, or privileges present outside this migration chain.

## Final source-defined policy inventory

No `CREATE POLICY` or `DROP POLICY` targeting `public.business_backfill_review` was found in the searched migration/schema sources. Source-defined policy count: **0 found**. For that source-defined state, there is no policy command, target role, `USING`, or `WITH CHECK` expression to report for SELECT or INSERT.

RLS is enabled but not explicitly forced in this table’s migration. With RLS enabled and no applicable policy, ordinary roles generally have no rows visible and cannot insert through RLS; table ACL grants alone do not bypass RLS. However, table owners and `BYPASSRLS` roles can behave differently, and effective state is not established by this source review.

## Application and database access paths

- Application source (`src/`, `server.ts`): no reference found.
- RPC/function definitions: no routine reference to the table found by exact-name search.
- Triggers: no trigger referencing the table found.
- Migration-only reads/writes: six `INSERT ... ON CONFLICT DO NOTHING` backfill statements in `20261112020000_business_ownership_phase2_backfill.sql:124-149`.
- Test references: `supabase/tests/verify_pending_migrations.sql:19-24` checks that the relation exists; `supabase/tests/local_security_contract_test.sh:73` includes it in a client-grant contract check. Neither is an application data path.

The evidence suggests the table is intended as a migration audit/ambiguity queue, but intent is inferred from the migration-only backfill use and naming/comments; no explicit access-contract comment or owner approval was found. Direct authenticated client access is not demonstrated as intended.

## Findings and risk

### F3C-001 — Authenticated table grant has no matching source-defined client workflow or RLS policy

- **Evidence:** `20261112010000_business_ownership_phase1.sql:117,126`; Phase 2 inserts at `20261112020000_business_ownership_phase2_backfill.sql:124-149`; no table policy or later table grant/revoke found in searched sources.
- **Classification:** **CONFIRMED ACCESS-CONTRACT INCONSISTENCY; EXPLOITABILITY NOT VERIFIED**.
- **Severity:** Potentially Medium due to internal ownership-mapping metadata; actual severity depends on whether RLS blocks authenticated operations and on whether the table has rows in the target database.
- **Potential impact if effective access exists:** SELECT could expose unresolved record identifiers and owner mapping metadata; INSERT could let a client forge/poison review rows. The current source contains no user/business ownership predicate because it contains no policy at all.
- **Limits:** No proof that SELECT or INSERT succeeds. RLS with no policy, effective table ACLs, role bypass, table ownership, schema exposure, and deployed catalog state must be verified before asserting disclosure or mutation.

No cross-account or business-ownership bypass is confirmed from source, because no application/API path or row policy exists to assess. The lack of a row policy means there is no source-defined per-user isolation if an elevated/bypass execution path accesses the table, but no such client path was located.

## Effective catalog/runtime evidence needed

To determine actual effect, an authorized isolated database would need read-only catalog inspection of:

- relation owner, `relrowsecurity`, `relforcerowsecurity`, schema exposure, and final policy rows;
- table and sequence ACLs, including expanded privileges, grants to `PUBLIC`, inherited roles, default ACLs, and effective privileges for `anon`, `authenticated`, `service_role`, owner, and relevant function owners;
- role `BYPASSRLS` and membership attributes;
- final function definitions/owners/SECURITY DEFINER/search-path and any indirect references;
- whether rows exist and the intended data retention/use.

Runtime tests in a disposable environment should test authenticated SELECT and INSERT, anonymous access, service/owner access, and post-test row state. No such inspection or test was run here.

## Recommended remediation options (proposals only)

1. **If migration-only/server-only is confirmed:** remove the authenticated SELECT/INSERT grant in a separately reviewed forward migration, retain only the minimum needed migration/owner/service access, and verify post-change effective grants/RLS with tests. Adding a broad policy is not indicated by current evidence.
2. **If direct authenticated access is intentionally required:** document the consumer and define least-privilege SELECT/INSERT policies tied to a verified administrative role and immutable/validated columns; add negative tests for ordinary customers, providers, and cross-business access. Do not trust client-submitted owner or role fields.
3. **If controlled RPC access is required:** keep direct table ACLs revoked and expose only a narrowly authorized function with pinned search path, qualified object references, explicit caller checks, and tests. No such function is currently found in source.

No option was implemented. No SQL candidate is supplied because the intended contract and effective runtime state are unresolved; writing an executable speculative migration would exceed the evidence.

## Verdict

- Source grant chronology: **REVIEWED** for matching table references in the searched local sources.
- Source-defined SELECT/INSERT policy inventory: **0 policies found**.
- Intended direct client use: **NOT VERIFIED**; source evidence points to migration-only use.
- Effective permissions, exploitability, row exposure, and owner/bypass behavior: **REQUIRES CATALOG/RUNTIME TEST**.
- Table classification: **NEITHER DECLARED SAFE NOR DECLARED EXPLOITABLE** on current evidence.

## Required classification split

- **Source-contract violation:** **CONFIRMED.** A migration-only ambiguity table has a direct `authenticated` `SELECT, INSERT` grant at `20261112010000_business_ownership_phase1.sql:126`, while no source-defined policy or application consumer was found.
- **Confirmed exploitable defect:** **NOT CONFIRMED.** RLS is enabled at line 117, and no policy was found; ACL grants alone do not establish successful row access. Owner/bypass/effective ACL behavior was not executed or inspected in a database.
- **Safe-by-design access path:** **PARTIALLY SUPPORTED, NOT PROVEN.** The Phase 2 migration-only inserts at `20261112020000_business_ownership_phase2_backfill.sql:124-149` are a legitimate server-side use. They do not justify direct authenticated table privileges.
- **Runtime verification required:** **YES.** Effective grants, owner/bypass behavior, final policy state, row exposure, and authenticated INSERT behavior require an isolated database and role tests.

## Exact commands and exit codes

The following read-only commands were run in the local checkout:

| Command | Exit | Evidence |
|---|---:|---|
| `rg -n -i -C 3 "business_backfill_review" supabase/migrations supabase/schema_and_rls.sql src server.ts scripts tests e2e` | 0 | Found table definition, RLS, grant, Phase 2 inserts, and test references. |
| `rg -n -i "business_backfill_review|backfill review|backfill_review" . --glob '!node_modules/**' --glob '!dist/**'` | 0 | Complete repository-wide textual references found. |
| `git log --all --oneline -- ...` | 0 | Migration history reviewed; no later correction identified in the local history output. |
| `git status --short --branch` | 0 | Existing dirty and untracked files preserved. |

No SQL, database, hosted Supabase, Docker, migration, grant, policy, application code, or configuration was changed.
