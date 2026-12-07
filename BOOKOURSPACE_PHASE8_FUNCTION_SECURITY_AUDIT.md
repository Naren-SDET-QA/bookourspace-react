# Phase 8 Function Security Audit

Date: 2026-12-01

## Verified hosted inventory

Supabase advisor reports 12 anonymous-callable and 64 authenticated-callable `SECURITY DEFINER` functions. Read-only catalog inspection confirmed that many are intentional application RPCs and that several already enforce actor, owner, admin, or Super Admin checks in their bodies. The advisor finding alone does not prove exploitability.

The five mutable-search-path findings are invoker helpers:

- `public.business_module_for_listing(text,text)`
- `public.service_catalog_apply_hard_rules(text,jsonb)`
- `public.service_catalog_current_tenant()`
- `public.service_catalog_is_medicine(text,jsonb)`
- `public.service_catalog_validate_config(text,jsonb)`

Their current hosted `prosecdef` value is false. Their function definitions use fixed public references or built-ins; the local fix pins their search paths.

## Grant decision

No blanket `REVOKE EXECUTE` was prepared. Some exposed RPCs are deliberately public discovery/quote functions; others are authenticated booking/admin operations. A safe grant change requires function-by-function product and caller mapping. Revoking all anonymous/authenticated execution would break legitimate workflows and is not an acceptable warning-clearing tactic.

## Local remediation

Prepared but not hosted-applied:

`supabase/migrations/20261201000000_pin_catalog_function_search_paths.sql`

It changes only the five invoker helpers to fixed `pg_catalog` or `pg_catalog, public` paths. No privileges or policies are widened.

## Residual risk

The hosted advisor findings remain OPEN until an owner-approved migration/grant review is executed and rechecked. No hosted function body or grant was changed.
