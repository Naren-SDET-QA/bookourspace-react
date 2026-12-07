# Phase 10 Executable Remediation

## Local, ready to execute

The following local migration is prepared and manifest-pinned:

`supabase/migrations/20261201000000_pin_catalog_function_search_paths.sql`

It pins five invoker helpers to `pg_catalog` or `pg_catalog, public`. It contains no grants, revokes, policies, data changes, or role operations.

Local verification already passes: migration manifest/checksum, pending-migration safety validation, search-path regression, TypeScript, build, and full suite.

## Hosted SQL, approval required

No SQL is to be applied until the owner approves the exact target and operation. The following are templates only:

```sql
ALTER FUNCTION public.business_module_for_listing(text, text) SET search_path = pg_catalog;
ALTER FUNCTION public.service_catalog_apply_hard_rules(text, jsonb) SET search_path = pg_catalog, public;
ALTER FUNCTION public.service_catalog_current_tenant() SET search_path = pg_catalog;
ALTER FUNCTION public.service_catalog_is_medicine(text, jsonb) SET search_path = pg_catalog;
ALTER FUNCTION public.service_catalog_validate_config(text, jsonb) SET search_path = pg_catalog;
```

Rollback is the prior function configuration only after capturing it from `pg_proc`; do not guess a previous path. Function grant/RLS/Auth/extension changes require separate function/table/setting-specific approval and pre/post tests.
