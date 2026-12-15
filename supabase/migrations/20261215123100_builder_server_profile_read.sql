-- P0.24 local candidate: the Edge application-server role must resolve the
-- verified actor before invoking Builder SECURITY DEFINER RPCs. This is the
-- narrow read needed by builderRoutes.resolveActor; browser roles are unchanged.
begin;
grant select on table public.profiles to service_role;
grant select on table public.platform_entities, public.platform_entity_versions, public.platform_entity_records to service_role;
grant select, update on table public.listings to service_role;
grant insert on table public.live_edit_audit_events to service_role;
commit;
