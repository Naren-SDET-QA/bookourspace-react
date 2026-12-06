-- Pin invoker helper functions away from caller-controlled search_path values.
-- This migration is local/prepared only; it has not been applied to Supabase.

BEGIN;

alter function public.business_module_for_listing(text, text)
  set search_path = pg_catalog;

alter function public.service_catalog_apply_hard_rules(text, jsonb)
  set search_path = pg_catalog, public;

alter function public.service_catalog_current_tenant()
  set search_path = pg_catalog;

alter function public.service_catalog_is_medicine(text, jsonb)
  set search_path = pg_catalog;

alter function public.service_catalog_validate_config(text, jsonb)
  set search_path = pg_catalog;

COMMIT;
