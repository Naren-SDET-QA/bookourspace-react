# Phase 3E — Independent Evidence Reconciliation

Date: 2026-11-27  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Scope: reconcile local reports and source references only. No database, hosted Supabase, Docker, or SQL execution.

## Executive conclusion

The evidence supports one **confirmed source-contract violation/inconsistency**: `business_backfill_review` is granted authenticated SELECT and INSERT while RLS is enabled and no source-defined policy or application consumer was found. That does **not** prove an exploitable vulnerability. With RLS enabled and no applicable policy, ordinary API roles may be denied row access; effective grants, role attributes, ownership, and deployed policy state are not available here.

No confirmed exploitable vulnerability is established by the reports reviewed. That is not a clean bill of health: complete final policy/function/Storage inventories and runtime authorization evidence are absent. Phase 3 remains **INCOMPLETE**.

## Evidence sources and reconciliation

Reviewed:

- `PHASE3_REMEDIATION_LOG.md`
- `PHASE3_SECURITY_TEST_MATRIX.md`
- `PHASE3_INDEPENDENT_VALIDATION_REPORT.md`
- `PHASE3B_SECURITY_TEST_REPAIR_REPORT.md`
- `PHASE3C_BUSINESS_BACKFILL_ACCESS_REVIEW.md`
- `PHASE3_COMPLETE_LOCAL_INVENTORY.md`
- `PHASE3D_FUNCTION_POLICY_STORAGE_INVENTORY.md`
- Local migration references cited below.

Reconciliation notes:

- The remediation log’s prior **PASS** wording for zero-policy table contracts overstates static evidence. It is superseded by the more conservative classifications in the later independent/local inventories.
- The initial independent-validation report documented a false negative in the then-tested grant parser. The later Phase 3B report describes a parser repair. Neither report establishes deployed database behavior. The source grant itself remains present at migration line 126.
- The old test matrix’s `PENDING EXECUTION` labels conflict with execution evidence in the independent-validation report; static checks were executed, but database role tests remained blocked. A static pass is not runtime authorization evidence.
- Phase 3C and 3D correctly preserve the distinction between the source-level grant/policy contradiction and exploitability, which is not established.
- Earlier hosted counts (92 tables, 175 public policies, 8 Storage policies, 12 anon and 64 authenticated executable definer routines, and five advisor flags) are historical observations recorded in `PRODUCTION_RLS_SECURITY_REPORT.md`, not current local catalog evidence. They must not be presented as final local counts.

## Consolidated finding register

| ID | Severity | Affected object | Exact source references | Evidence and confidence | Status |
|---|---|---|---|---|---|
| P3E-001 | Potential Medium; impact depends on effective access | `public.business_backfill_review` | `supabase/migrations/20261112010000_business_ownership_phase1.sql:100-117,126`; `supabase/migrations/20261112020000_business_ownership_phase2_backfill.sql:124-149`; `PHASE3C_BUSINESS_BACKFILL_ACCESS_REVIEW.md` | High confidence that migration source enables RLS, grants authenticated SELECT/INSERT, performs a one-time backfill, and no policy/application consumer was found in the cited searches. Lower confidence on intended product contract because no owner decision is recorded. | **CONFIRMED SOURCE-CONTRACT VIOLATION; EXPLOITABILITY NOT VERIFIED** |
| P3E-002 | Unknown | Five names from historical mutable-search-path report | `supabase/migrations/20261111200000_dynamic_service_category_builder.sql:29-37,61-129,131-321,323-328`; `supabase/migrations/20261112010000_business_ownership_phase1.sql:366-381`; historical report `PRODUCTION_RLS_SECURITY_REPORT.md` | High confidence these local definitions exist at cited signatures/locations. No evidence maps exact local signatures/owners/final ACLs to the historical hosted advisor rows. | **NOT VERIFIED** |
| P3E-003 | Unknown / potentially High for sensitive functions | SECURITY DEFINER routine surface | Raw scan and limitations in `PHASE3D_FUNCTION_POLICY_STORAGE_INVENTORY.md`; 82 migrations | Raw 215 phrase occurrences are not unique routines or final definitions. No complete ordered signature/owner/ACL ledger exists. | **NOT VERIFIED** |
| P3E-004 | Unknown / potentially High for sensitive tables | Final RLS policy composition | Raw 243 CREATE POLICY occurrences, migration history; `PHASE3D_FUNCTION_POLICY_STORAGE_INVENTORY.md` | CREATE/DROP history not normalized into a final policy set. Roles, USING/WITH CHECK and permissive/restrictive composition are not fully enumerated. | **NOT VERIFIED** |
| P3E-005 | Unknown / potentially High for private objects | Storage bucket and object policies | `supabase/migrations/20261105040000_universal_media_assets.sql:107-184`; `20261105130000_media_finalization.sql:187-190`; `20261105140000_media_anon_policy_split.sql:9-35`; `20261105160000_media_published_listing_visibility.sql:150-174`; `20261105163924_profile_media_and_account_closure.sql:29-40`; `20261111210000_service_document_storage_access.sql:18-43` | High confidence these migrations create/replace relevant bucket and policy definitions. Low confidence on final surviving configuration and effective behavior without ordered resolution/catalog/runtime tests. | **NOT VERIFIED / REQUIRES RUNTIME TEST** |
| P3E-006 | Unknown | Application-to-policy authorization paths | `src/` and `server.ts` searches summarized in Phase 3D; media helpers under `src/lib/media/` | Some RPC and Storage call sites exist, but there is no exhaustive path-to-policy mapping with matching final SQL signatures/claims. | **NOT VERIFIED** |
| P3E-007 | N/A (verification gap) | Historical static contract test | `supabase/tests/local_security_contract_test.sh`; `PHASE3_INDEPENDENT_VALIDATION_REPORT.md`; `PHASE3B_SECURITY_TEST_REPAIR_REPORT.md` | Earlier parser false negative was documented; later repair report exists. Current script’s self-test and whole-suite result were not independently re-executed in this reconciliation. | **NOT VERIFIED in this pass** |

### Source-contract violation vs exploitable vulnerability

P3E-001 is confirmed at the source-contract level because direct authenticated privileges conflict with the migration-only use and absence of a policy/application consumer found in local text. It is not classified as exploitable: the actual RLS evaluation, role memberships and bypass attributes, table owner, deployed policies, schema/API exposure, and final ACLs are unavailable. No other confirmed exploitable vulnerability is established by these reports.

## Five mutable-search-path findings — individually reconciled

The five historical names are listed in `PRODUCTION_RLS_SECURITY_REPORT.md` and the Phase 3D inventory. The local definitions do not prove that the same deployed signatures were flagged. The status for each is therefore **NOT VERIFIED**, even where local migration text exposes some characteristics.

| Historical name | Local source evidence | What remains unresolved |
|---|---|---|
| `service_catalog_current_tenant` | `public.service_catalog_current_tenant()` at `20261111200000_dynamic_service_category_builder.sql:29-37`; local report notes no explicit function `SET search_path`, and grants EXECUTE to `anon`, `authenticated`, `service_role` at line 37. | Exact hosted signature/version, function owner, SECURITY DEFINER status in deployed state, default PUBLIC ACL, final EXECUTE ACL, and whether any object resolution is attacker-influenced. |
| `service_catalog_is_medicine` | `public.service_catalog_is_medicine(text,jsonb)` at `20261111200000_dynamic_service_category_builder.sql:61-71`; client revoke and service-role grant at `:323-328`. | Exact hosted identity, owner, all prior/replacement definitions, final ACL/default ACL, complete body analysis and execution context. |
| `service_catalog_apply_hard_rules` | `public.service_catalog_apply_hard_rules(text,jsonb)` at `:73-129`; client revoke and service-role grant at `:323-328`. | Same identity/owner/ACL uncertainties; complete ordered replacement history, any dynamic SQL, and deployed call context. |
| `service_catalog_validate_config` | `public.service_catalog_validate_config(text,jsonb)` at `:131-321`; client revoke and service-role grant at `:323-328`. | Same identity/owner/ACL uncertainties; complete ordered replacement history and deployed execution context. |
| `business_module_for_listing` | `public.business_module_for_listing(text,text)` at `20261112010000_business_ownership_phase1.sql:366-381`; local definition is SQL IMMUTABLE and contains no SECURITY DEFINER or explicit SET clause; backfill references in `20261112020000_business_ownership_phase2_backfill.sql:23,28-29,84`. | Exact historical hosted signature, owner, final grants and default ACL, earlier definitions/renames/overloads, and final deployed `proconfig`. |

No final owner, deployed ACL, or deployed function definition is inferred from the migrations. “Immutable” and “not SECURITY DEFINER” in one local definition do not by themselves resolve a historical mutable-search-path advisor finding.

## `business_backfill_review` evidence reconciliation

The source facts agree across Phase 3C and Phase 3D: table definition at Phase 1 migration lines 100-109; RLS enable at line 117; authenticated SELECT/INSERT grant at line 126; Phase 2 migration-only backfill writes at lines 124-149; no source-defined policy or application/RPC/trigger consumer was found by the documented searches.

The grant is unresolved because the actual effect depends on final effective privileges, whether RLS is forced, table owner and role attributes, inherited grants/default ACLs, final deployed policies, and whether another privileged path exposes rows. Neither a revoke nor an access policy is recommended absent evidence of the intended owner-approved contract and dependency analysis.

## Evidence classes

| Evidence class | Available | Limits |
|---|---|---|
| Local static evidence | Migration definitions and text references cited above; Phase 3 reports; prior static shell-test history | Textual migration chronology is not a replayed final schema; report summaries are not a complete catalog. |
| Historical hosted evidence | Counts/advisor names documented in `PRODUCTION_RLS_SECURITY_REPORT.md` and earlier reports | Historical date/environment; not re-queried and not permitted to be queried for this task. No exact mapping to current checkout guaranteed. |
| Runtime evidence | None in this reconciliation | No effective `pg_class`, `pg_policies`, ACL/role-membership, `pg_proc`, Storage bucket/policy catalog, or role-matrix results. |

## Missing evidence

- Complete final RLS policy set after ordered DROP/CREATE, including command, roles, USING, WITH CHECK, and permissive/restrictive composition.
- Function ledger keyed by schema/name/argument types with complete final definitions, owners, `prosecdef`, function `proconfig`, and ordered EXECUTE grant/revoke/default ACL history.
- Current table owners, RLS enabled/forced state, effective grants, role inheritance and bypass attributes.
- Final Storage bucket public flags/configuration and surviving object policies with operations, roles, path predicates, and ownership checks.
- Exhaustive application route/API/RPC/Storage caller map tied to exact SQL function signatures and claims.
- Isolated runtime positive/negative authorization tests for anonymous, customer A/B, provider/business boundaries, admin roles, RPC EXECUTE, and Storage paths.

## Closure checklist

- [ ] Parse/reconcile all 82 migration files in timestamp order, including dynamic SQL and conditional DDL; record exact final object signatures.
- [ ] Determine the owner-approved intended access contract for `business_backfill_review`; inspect final effective ACL/RLS/owner state in an authorized isolated database before deciding on a change.
- [ ] Resolve each of the five historical advisor findings to an exact deployed signature and compare its full deployed definition, owner, `proconfig`, and ACL to the local migration chain.
- [ ] Produce a unique final table ledger with owner, RLS/force flags, grants and policies.
- [ ] Produce a unique final policy ledger with command, roles, USING and WITH CHECK for every surviving policy.
- [ ] Produce a unique final SECURITY DEFINER ledger with complete body, owner, search path, EXECUTE ACL and sensitive dependencies.
- [ ] Produce a final Storage bucket/object-policy ledger and map each policy to upload/read/update/delete callers.
- [ ] Complete the application-to-policy path trace and verify identity/ownership checks end-to-end.
- [ ] Run positive and negative role, RPC and Storage authorization tests in an isolated environment; record actual database state after mutation cases.
- [ ] Reconcile and update earlier reports only after evidence is captured; do not relabel static checks as runtime PASS.

## Final verdict

- Confirmed source-contract violation: **1** (`business_backfill_review` grant/use mismatch).
- Confirmed exploitable vulnerabilities: **0 established by reviewed evidence** (absence of confirmation is not proof of safety).
- Five mutable-search-path findings: **5 NOT VERIFIED** against deployed identity/owner/ACL.
- Final policy, definer-function, Storage, and app-path inventories: **INCOMPLETE**.
- Hosted authorization verification: **NOT VERIFIED**.
- Production readiness: **NOT VERIFIED**.
