-- P0.23 local candidate: Builder mutations are callable only by the Edge
-- application-server transaction role. The RPCs validate the actor profile
-- and the gateway passes the verified auth.uid() as both claim and argument.
-- Do not apply to hosted production without the normal migration approval gate.
begin;

revoke all on function public.builder_save_page_draft(uuid, text, jsonb, text, bigint) from public, anon, authenticated;
revoke all on function public.builder_publish_page(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.builder_rollback_page(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.builder_save_entity_draft(uuid, text, jsonb, text, bigint) from public, anon, authenticated;
revoke all on function public.builder_publish_entity(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.builder_rollback_entity(uuid, text, uuid) from public, anon, authenticated;
revoke all on function public.builder_upsert_record(uuid, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.builder_archive_record(uuid, text, uuid) from public, anon, authenticated;

grant execute on function public.builder_save_page_draft(uuid, text, jsonb, text, bigint) to service_role;
grant execute on function public.builder_publish_page(uuid, text, uuid) to service_role;
grant execute on function public.builder_rollback_page(uuid, text, uuid) to service_role;
grant execute on function public.builder_save_entity_draft(uuid, text, jsonb, text, bigint) to service_role;
grant execute on function public.builder_publish_entity(uuid, text, uuid) to service_role;
grant execute on function public.builder_rollback_entity(uuid, text, uuid) to service_role;
grant execute on function public.builder_upsert_record(uuid, text, uuid, jsonb) to service_role;
grant execute on function public.builder_archive_record(uuid, text, uuid) to service_role;

commit;
