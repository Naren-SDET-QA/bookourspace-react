# Phase 3 Complete Local Inventory — status: INCOMPLETE

Date: 2026-11-27  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `2a270eea9db7964c474b60f6169e68422fd8a13e`  
Scope: local text inspection only. No database, hosted Supabase, Docker, or SQL execution.

## Worktree protection

The worktree was already dirty at inspection. All existing modifications and untracked files were preserved. This inventory is the only new file from this task; no source, migration, grant, or policy was changed.

## Inputs inspected

- `PHASE3_INDEPENDENT_VALIDATION_REPORT.md`
- `PHASE3_REMEDIATION_LOG.md`
- `PHASE3_SECURITY_TEST_MATRIX.md`
- `supabase/tests/local_security_contract_test.sh`
- Migration directory: 82 SQL files (`supabase/migrations/`)
- `supabase/schema_and_rls.sql`

The independent validation report identifies the comma-separated authenticated grant on `public.business_backfill_review` at `supabase/migrations/20261112010000_business_ownership_phase1.sql:126`. This conflicts with the local shell test’s claim at its assertion loop that all eight objects have no client grants. Migration history also includes backfill inserts in `20261112020000_business_ownership_phase2_backfill.sql:124-145`. The grant’s effect under RLS with no policy, owner/bypass behavior, and intended API contract are not runtime-verified. Classification: **CONFIRMED SOURCE CONTRACT CONTRADICTION; EXPLOITABILITY NOT VERIFIED**. No fix was authorized in this inventory-only task.

## Coverage accounting

| Category | Required denominator | Accounted | Classification |
|---|---:|---:|---|
| Migration files | 82 | 82 enumerated; not all statements normalized into a final-state model | **INCOMPLETE** |
| Application tables | Repository-wide final table set | 78 distinct `CREATE TABLE public.*` names detected by textual scan; not equivalent to all extant tables (ALTER-only, renamed, dropped, private/auth/storage schemas included separately) | **INCOMPLETE** |
| RLS enabled/forced state | Every extant table | No complete final-state table-by-table derivation | **INCOMPLETE** |
| Grants/revokes | All statements and role inheritance | 579 textual GRANT/REVOKE matches across migrations/schema scan; not replayed or normalized; ownership/default privileges/inheritance unknown | **INCOMPLETE** |
| RLS policies | All final policies | 243 textual `CREATE POLICY` matches; drop/replace and duplicate policy history not normalized | **INCOMPLETE** |
| SECURITY DEFINER | All final routines | 215 textual matches; signatures, owner, complete final definitions, effective EXECUTE grants not inventoried | **INCOMPLETE** |
| Storage buckets and policies | All final buckets/policies | Not enumerated in this pass | **INCOMPLETE** |
| Application authorization paths | Every relevant workflow | Not inventoried in this pass | **INCOMPLETE** |

Counts above are raw text-scan counts, not verified database object totals. They are reported to expose the gap, not as completion claims.

## Eight previously reported no-policy objects

Source conclusions below are deliberately limited to the precise evidence found; none is a runtime PASS. The independent report names seven `public` tables and one `private` table.

| Object | Local source evidence | Classification |
|---|---|---|
| `public.account_closure_audit` | Definition/RLS/revoke/service grant referenced in `20261105163924_profile_media_and_account_closure.sql:67-77` | **NOT VERIFIED** — full migration-order grant/policy/owner reconciliation and runtime access not completed |
| `public.business_backfill_review` | Table definition and RLS in `20261112010000_business_ownership_phase1.sql:100-117`; authenticated SELECT, INSERT grant at line 126 | **CONFIRMED SOURCE CONTRACT CONTRADICTION; runtime exploitability NOT VERIFIED** |
| `public.india_locations` | Referenced by location migrations including `20261107183158_india_location_catalog_search.sql`; complete grant history not normalized | **NOT VERIFIED** |
| `public.media_asset_publication_audit` | Definition/RLS/client revoke in `20261105160000_media_published_listing_visibility.sql:26-37` | **NOT VERIFIED** — controlled function, effective grants, owner, and runtime path not fully assessed |
| `public.service_delivery_otps` | Definition and RLS/client revoke in `20261111190000_universal_delivery_tracking.sql:65-82` | **NOT VERIFIED** — complete function and runtime authorization not assessed |
| `public.user_access_audit_events` | Definition/RLS/client revoke in `20261104160000_super_admin_role_management.sql:36-58` | **NOT VERIFIED** — ownership/bypass and function paths not runtime assessed |
| `public.venue_payment_events` | Definition/RLS/client revoke and service grant in `20261103173631_venue_booking_inventory.sql:122-154`; later event hardening in `20261106174309_security_advisor_forward_fixes.sql:246-274` | **NOT VERIFIED** — final privilege/trigger execution behavior needs database evidence |
| `private.api_rate_limit_windows` | RLS ENABLE + FORCE, client revoke, service-role DML grant in `20261108140000_distributed_api_rate_limits.sql:7-19` | **SAFE BY DESIGN (source intent only); runtime NOT VERIFIED** |

## Five original mutable-search-path names

The previous report lists the names below. Migration text alone cannot establish that these are still the deployed routines. Every row remains **NOT VERIFIED** pending complete history/signature resolution and a runtime catalog snapshot.

| Routine | Local references | Static evidence / outstanding items |
|---|---|---|
| `service_catalog_current_tenant` | `20261111200000_dynamic_service_category_builder.sql` | Prior report points to lines 29-37; complete body/privilege/history review not repeated here. Owner and effective EXECUTE grants unknown. |
| `service_catalog_is_medicine` | Same migration | Prior report points to lines 61-71 and 323-328; complete history and caller/runtime evidence missing. |
| `service_catalog_apply_hard_rules` | Same migration | Prior report points to lines 73-129 and 323-328; complete body/history and runtime evidence missing. |
| `service_catalog_validate_config` | Same migration | Prior report points to lines 131-321 and 323-328; complete body/history and runtime evidence missing. |
| `business_module_for_listing` | `20261112010000_business_ownership_phase1.sql:366-381` | SQL immutable helper; prior report says no SECURITY DEFINER. Final owner, EXECUTE grants, prior/replacement signatures, and runtime definition remain unknown. |

Do not infer “safe” from IMMUTABLE or absence of SECURITY DEFINER alone. For the first four names, the current local text and reported hosted findings have not been reconciled to exact deployed signatures.

## Policy, function, grant, and Storage review

The complete requested inventories are **not produced**. The raw textual denominators above cannot identify the final surviving policy/routine after ordered DROP/CREATE/ALTER statements, nor establish effective ACLs. No per-policy predicate/role/command ledger, per-function full-definition/owner/EXECUTE ledger, per-bucket configuration, or object-policy ledger is included. This category is explicitly incomplete rather than inferred safe.

Required runtime evidence, if later authorized in a disposable local database: final `pg_class` RLS/force flags and owners; `aclexplode`/effective privileges including inherited roles and default ACLs; `pg_policies`; `pg_proc` definitions, owners, prosecdef, proconfig and ACLs; Storage bucket/object policy catalogs; role-matrix direct table/RPC/Storage tests. None was run here.

## Test/runtime requirements

`supabase/tests/local_security_contract_test.sh` was inspected as text only in this task; it was not run. The preceding independent report documents its false-negative for the comma-separated grant and that the script was subsequently revised to parse comma-separated grants. This inventory does not assert that revised script passes. No SQL was executed.

## Verdict

- Local inventory: **INCOMPLETE**; most requested categories lack item-by-item accounting.
- `business_backfill_review`: **CONFIRMED SOURCE CONTRACT CONTRADICTION**, exploitability **NOT VERIFIED**.
- Other seven no-policy objects: **NOT VERIFIED** absent complete grant/function history and runtime role tests.
- Five search-path routines: **NOT VERIFIED** absent complete signature/history/ACL resolution.
- Hosted authorization and Production readiness: **NOT VERIFIED**.
