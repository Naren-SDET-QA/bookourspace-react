# Phase 3D — Function, Policy, and Storage Inventory

Date: 2026-11-27  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `2a270eea9db7964c474b60f6169e68422fd8a13e`  
Scope: local migration/schema/application text only. No database, hosted Supabase, Docker, or SQL execution.

## Verdict and worktree

**INCOMPLETE.** This report records discovered source evidence and honest denominators, but does not claim every routine, surviving policy, bucket, and policy predicate has been individually resolved. The worktree was already dirty; all prior files were preserved. This report is the sole new file. No application, migration, policy, grant, or test was changed.

## Inputs and raw counts

Read the Phase 3 local inventory, independent validation, Phase 3C review, and the earlier production RLS report. Migration directory contains **82 SQL files**. Raw scans across migrations plus `supabase/schema_and_rls.sql` found **215 occurrences of the phrase `SECURITY DEFINER`**, **243 occurrences of `CREATE POLICY`**, **579 lines/statements matching GRANT or REVOKE**, and 7 lines mentioning `storage.buckets`; these are occurrence counts, not unique final objects. Storage policy-related text search returned 49 lines, including drops, procedural SQL, and definitions, so it is not a policy denominator.

| Category | Discovered denominator | Fully inspected | Unresolved | Classification |
|---|---:|---:|---:|---|
| SECURITY DEFINER routines | 215 phrase occurrences; unique exact final signatures not yet parsed | 0 complete end-to-end | All unique final signatures, owner, final body, grants/history | **NOT VERIFIED** |
| RLS policy definitions | 243 CREATE POLICY occurrences (includes dropped/replaced history) | 0 final surviving policy ledger | Final unique policies and all predicates/roles | **NOT VERIFIED** |
| Storage buckets | At least 3 source bucket IDs | 0 final configuration rows reconciled | Final bucket state/config, later upserts, runtime public flag | **NOT VERIFIED** |
| Storage policy statements | 49 broad textual matches; includes drop/create/procedural references | 0 final surviving policy ledger | Final command, roles, expressions, policy composition | **NOT VERIFIED** |
| Prior five mutable-search-path names | 5 names | 5 located in local source; 0 fully resolved end-to-end | Owners, final security mode, all grants/history/deployment identity | **NOT VERIFIED** |
| Application authorization paths | No reliable denominator established | 0 comprehensive | Full route/RPC/storage caller mapping | **NOT VERIFIED** |

The report-level totals from earlier hosted catalog observation (175 policies, 8 Storage policy rows, 12 anon and 64 authenticated executable definer functions) are prior hosted evidence and are **not** treated as current local final-state counts. Do not add or compare raw textual occurrences as if they were catalog rows.

## Five named search-path findings — local identity resolution

The five names from the prior hosted report are present in local migrations as follows. Local search establishes a creation site for each name, but exact equivalence to the hosted function signature/advisor row is not established. Function owner and effective/final owner are not declared by these migrations. No `ALTER FUNCTION ... OWNER TO` for these five was established in this pass.

| Name and local signature | Definition and related grants | Static observations | Classification |
|---|---|---|---|
| `public.service_catalog_current_tenant()` | `supabase/migrations/20261111200000_dynamic_service_category_builder.sql:29-37`; EXECUTE grant at line 37 | Prior report identifies `current_setting('request.tenant_id', true)` and no explicit function `SET search_path`. The function is referenced in RLS predicates later in the same migration (lines 493, 500, 509, 516, 524, 570, 577, 589). Complete body, PUBLIC default EXECUTE revocation, owner, and security mode not independently reconstructed here. | **NOT VERIFIED** |
| `public.service_catalog_is_medicine(text,jsonb)` | Same migration `:61-71`; final local revoke/grant at `:323-328` | EXECUTE is revoked from `public, anon, authenticated` and granted to `service_role` in this migration. Called by other routines/triggers (`:92`, `:840`, `:929`, `:1023`). This does not resolve owner, all replacement history, or runtime caller permissions. | **NOT VERIFIED** |
| `public.service_catalog_apply_hard_rules(text,jsonb)` | Same migration `:73-129`; final local revoke/grant at `:323-328` | EXECUTE is revoked from client roles and granted to service_role. Called in functions/triggers (`:422`, `:1281`, `:1444`, `:1704`, `:1738`, `:1774`, `:1807`). Exact mutable-path exploitability cannot be concluded from call-site text. | **NOT VERIFIED** |
| `public.service_catalog_validate_config(text,jsonb)` | Same migration `:131-321`; final local revoke/grant at `:323-328` | EXECUTE is revoked from client roles and granted to service_role. Called in trigger/function bodies (`:423`, `:1282`). Owner, full prior replacements, and final effective settings remain unknown. | **NOT VERIFIED** |
| `public.business_module_for_listing(text,text)` | `supabase/migrations/20261112010000_business_ownership_phase1.sql:366-381`; backfill call sites in `20261112020000_business_ownership_phase2_backfill.sql:23,28-29,84` | SQL IMMUTABLE classification and visible body use CASE/lower/coalesce/literals; no explicit `SET search_path` and no SECURITY DEFINER clause in this definition. No explicit grants found adjacent to this definition. Whether exact hosted finding is the same signature/version is unresolved. | **NOT VERIFIED** |

No code conclusion upgrades these five to SAFE BY DESIGN merely because a body appears simple or a local migration contains a client-role revoke. Need complete per-signature ordered DDL/ACL history and the final catalog to resolve rename, overload, owner, and replacement identity.

## SECURITY DEFINER and EXECUTE history

Unique routine count is **not established** by the phrase scan. The number 215 includes repeated CREATE OR REPLACE definitions and potentially comments. Complete resolution requires parsing all DDL into keys `(schema, name, argument types)`, preserving ordered CREATE/ALTER/DROP/OWNER/GRANT/REVOKE, plus default ACL and owner membership evidence. This transformation has not been performed.

Representative source demonstrates why occurrences are not final counts: `business_ownership_phase1.sql` contains multiple definer functions, while later migrations replace helpers and alter function execution grants. This report does not provide an item-by-item definition/owner/ACL ledger and classifies that required category **NOT VERIFIED**. Dynamic SQL, identity checks, schema qualification, search path, and access to sensitive relations remain unresolved per routine.

## RLS policy inventory

The denominator **243 CREATE POLICY occurrences** comes from migration and schema text scans, not the number of policies surviving migration order. `DROP POLICY`, conditional DO blocks, dynamic SQL, policy replacements, and duplicate names can alter the final set. No complete final policy table has been generated. Consequently SELECT/INSERT/UPDATE/DELETE/ALL counts, role targets, USING/WITH CHECK predicates, permissive/restrictive composition, and table ownership isolation are **NOT VERIFIED** at inventory level.

The earlier report’s 175 policies is a historical hosted catalog observation. It is useful context, not a substitute for the local migration ledger or current database catalog.

## Storage bucket and object-policy evidence

Migration text explicitly configures three private buckets:

- `bos-public-media`: `supabase/migrations/20261105040000_universal_media_assets.sql:107-109`, `public=false`.
- `bos-private-documents`: same file `:112-114`, `public=false`.
- `bos-private-profile-media`: `supabase/migrations/20261105163924_profile_media_and_account_closure.sql:29-32`, `public=false`.

This is source migration evidence, not proof of final hosted bucket configuration. Relevant policy evolution includes:

- `20261105040000_universal_media_assets.sql:134-184`: drops/recreates public-media read and owner upload/private-document policies in a procedural block.
- `20261105130000_media_finalization.sql:187-190`: replaces a public listing-media read policy.
- `20261105140000_media_anon_policy_split.sql:9-35`: splits read policies for anon/authenticated and authenticated owner originals.
- `20261105160000_media_published_listing_visibility.sql:150-174`: replaces public-media read and authenticated inspection policies.
- `20261105163924_profile_media_and_account_closure.sql:35-40`: owner-scoped private profile image SELECT and INSERT policy definitions.
- `20261111210000_service_document_storage_access.sql:18-43`: replaces booking-party private document upload and registration policies.

These references document policy history, not every final surviving object policy’s full predicate. The 49 broad matches include drops, dynamic DDL, and mentions, so unique surviving policy count and complete read/insert/update/delete coverage remain **NOT VERIFIED**. Bucket path ownership, update/delete, signed URL handling, metadata, and cross-user behavior require full predicate review and runtime tests.

Application references: relevant client code includes the media upload/signing utilities under `src/lib/media/` (including `uploadMediaAsset.ts` and `signedStorageUrl.ts`), but a complete caller-to-policy mapping was not completed. Classification for storage behavior: **REQUIRES RUNTIME TEST**.

## Defect and ambiguity ledger

1. **CONFIRMED DEFECT (inventory quality):** prior local report denominators were raw hits and were not complete final inventories. The present report corrects that limitation and does not claim completion.
2. **CONFIRMED SOURCE CONTRACT CONTRADICTION (carried forward):** `business_backfill_review` has authenticated SELECT/INSERT grant at `20261112010000_business_ownership_phase1.sql:126`, RLS enabled at line 117, and no source-defined policy found. Exploitability remains **NOT VERIFIED**; see `PHASE3C_BUSINESS_BACKFILL_ACCESS_REVIEW.md`.
3. **NOT VERIFIED:** exact hosted/local identity for each of the five search-path functions.
4. **NOT VERIFIED:** final unique SECURITY DEFINER and policy sets after ordered migration replay.
5. **NOT VERIFIED:** effective routine owner, inherited privileges, default ACL, bucket state, and runtime role behavior.

## Runtime evidence still required

Without violating the current no-database rule, this inventory cannot establish final catalog state. If separately authorized later, isolated local/disposable database evidence should include: relation owner/RLS/force flags; complete policies; effective table/sequence/routine ACLs and role memberships; routine `pg_get_functiondef`, owner, `prosecdef`, `proconfig`; bucket and `storage.objects` policies; and positive/negative anon/customer/provider/business/admin tests for table, RPC, and Storage operations. No such commands were run.

## Completion status

- Function category: **INCOMPLETE**; 215 raw phrase hits, unique final routine denominator unresolved, 0 fully inspected.
- Policy category: **INCOMPLETE**; 243 raw CREATE occurrences, surviving denominator unresolved, 0 fully inventoried.
- Storage category: **INCOMPLETE**; 3 bucket IDs found, final state unresolved; unique object-policy denominator unresolved, 0 fully inventoried.
- Five named routines: all five located, 0 fully reconciled to deployed identity/effective owner/grants.
- Application path mapping: **INCOMPLETE**.
- Hosted authorization and Production readiness: **NOT VERIFIED**.

## Independent Phase 3D command evidence

The repository identity checks returned exit `0`: root `/Users/aa/Downloads/bookourspace-react`, branch `feat/universal-gps-tracking`, HEAD `2a270eea9db7964c474b60f6169e68422fd8a13e`. `git status --short --branch` returned exit `0` and confirmed the pre-existing dirty/untracked worktree. `git diff --check` returned exit `0`.

Additional read-only scans returned exit `0`:

- `rg -n -i "create( or replace)? function.*security definer|security definer" ... | wc -l` → **215 raw SECURITY DEFINER phrase hits**.
- `rg -n -i "create policy|drop policy" ... | wc -l` → **531 raw policy-operation hits**; this includes create/drop history and is not a surviving-policy denominator.
- Storage bucket/object scan → source evidence for **3 bucket IDs**, dynamic bucket upserts, and object-policy evolution.
- Application authorization scan → Supabase RPC, Storage, and Realtime call sites found in `src/`; no complete caller-to-final-policy proof established.

These counts reinforce the report’s incomplete status. They do not upgrade any category to complete or any security finding to safe/exploitable.
