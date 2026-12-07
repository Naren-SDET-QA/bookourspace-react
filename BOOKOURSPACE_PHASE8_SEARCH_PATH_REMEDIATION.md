# Phase 8 Search-Path Remediation

## Root cause

Five invoker helper functions had no explicit function-level `search_path`, so caller/session search-path state could influence unqualified resolution. Although they are not `SECURITY DEFINER`, pinning the path removes avoidable name-shadowing risk and addresses the provider warning.

## Prepared fix

The local migration pins:

| Function | Fixed path |
|---|---|
| `business_module_for_listing(text,text)` | `pg_catalog` |
| `service_catalog_apply_hard_rules(text,jsonb)` | `pg_catalog, public` |
| `service_catalog_current_tenant()` | `pg_catalog` |
| `service_catalog_is_medicine(text,jsonb)` | `pg_catalog` |
| `service_catalog_validate_config(text,jsonb)` | `pg_catalog` |

The migration is in the manifest and checksum inventory. It has not been applied to the hosted project.

## Compatibility review

- `service_catalog_apply_hard_rules` calls the schema-qualified `public.service_catalog_is_medicine` and other public objects; it retains `public`.
- The remaining helpers use PostgreSQL built-ins and do not require an application schema.
- No `GRANT`, `REVOKE`, policy, table, or data operation is included.

## Required hosted verification

After separate approval, apply only through the project’s approved migration workflow, then verify `pg_proc.proconfig`, representative helper outputs, advisor status, and application service-catalog tests. Do not infer hosted completion from local results.
