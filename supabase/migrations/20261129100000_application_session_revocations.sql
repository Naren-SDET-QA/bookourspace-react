-- Phase 50, owner-approved local/disposable implementation.
-- Raw tokens and raw HMAC signatures are never stored.
begin;

create schema if not exists private;

create table if not exists private.application_session_revocations (
  token_signature_hash bytea primary key,
  revoked_at timestamptz not null,
  expires_at timestamptz not null,
  constraint application_session_revocations_expiry_check check (expires_at > revoked_at)
);

revoke all on table private.application_session_revocations from public, anon, authenticated;
grant usage on schema private to service_role;
revoke all on table private.application_session_revocations from service_role;
grant select, insert, delete on table private.application_session_revocations to service_role;

alter table private.application_session_revocations enable row level security;
alter table private.application_session_revocations force row level security;
create policy application_session_revocations_server_only
  on private.application_session_revocations
  for all to service_role
  using (true)
  with check (true);

commit;
