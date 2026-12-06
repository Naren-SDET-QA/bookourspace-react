-- Phase 52C: dedicated advertisement persistence.
-- Local/disposable implementation only. Hosted apply remains separately gated.
-- No LOGIN role is created. bookourspace_ads_server is NOLOGIN.
begin;

create schema if not exists public;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'bookourspace_ads_server') then
    create role bookourspace_ads_server nologin noinherit;
  end if;
end $$;

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  campaign_name text not null check (char_length(campaign_name) between 1 and 80),
  advertiser_name text not null check (char_length(advertiser_name) between 1 and 80),
  placement text not null check (
    placement in ('top_spotlight', 'mid_feed_banner', 'category_sponsor', 'footer_promo')
  ),
  target_section text not null check (
    target_section in ('all', 'pg_hostels', 'classes', 'venues', 'services', 'hotel_stay', 'movies')
  ),
  target_city text check (target_city is null or char_length(target_city) between 1 and 80),
  target_audience text not null check (
    target_audience in ('all_users', 'students_pg', 'event_planners', 'homeowners', 'travelers')
  ),
  headline text not null check (char_length(headline) between 1 and 120),
  subheadline text not null check (char_length(subheadline) between 1 and 240),
  cta_text text not null check (char_length(cta_text) between 1 and 40),
  cta_url_or_query text not null check (char_length(cta_url_or_query) between 1 and 512),
  image_ref text not null check (char_length(image_ref) between 1 and 512),
  badge_text text check (badge_text is null or char_length(badge_text) between 1 and 40),
  start_at timestamptz not null,
  end_at timestamptz not null,
  status text not null check (status in ('draft', 'published', 'paused', 'archived')),
  revision bigint not null default 1 check (revision >= 1),
  created_by uuid not null,
  updated_by uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  archived_at timestamptz,
  constraint ad_campaigns_window_check check (end_at > start_at)
);

create table if not exists public.ad_campaign_audit (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.ad_campaigns(id),
  actor_id uuid not null,
  actor_role text not null check (actor_role in ('admin', 'super_admin')),
  action text not null check (
    action in ('create', 'update', 'publish', 'pause', 'archive', 'restore')
  ),
  from_status text,
  to_status text not null,
  revision bigint not null check (revision >= 1),
  created_at timestamptz not null default now(),
  detail jsonb not null default '{}'::jsonb
);

create index if not exists ad_campaigns_public_window_idx
  on public.ad_campaigns (status, start_at, end_at);
create index if not exists ad_campaigns_targeting_idx
  on public.ad_campaigns (target_section, target_city, target_audience);
create index if not exists ad_campaigns_updated_at_idx
  on public.ad_campaigns (updated_at desc);
create index if not exists ad_campaign_audit_campaign_idx
  on public.ad_campaign_audit (campaign_id, created_at desc);

create or replace view public.ad_public_projection as
select
  id,
  placement,
  target_section,
  headline,
  subheadline,
  cta_text,
  cta_url_or_query,
  image_ref,
  badge_text,
  target_city
from public.ad_campaigns
where status = 'published'
  and start_at <= now()
  and now() < end_at;

alter table public.ad_campaigns enable row level security;
alter table public.ad_campaigns force row level security;
alter table public.ad_campaign_audit enable row level security;
alter table public.ad_campaign_audit force row level security;

revoke all on table public.ad_campaigns from public, anon, authenticated, service_role;
revoke all on table public.ad_campaign_audit from public, anon, authenticated, service_role;
revoke all on table public.ad_public_projection from public, anon, authenticated, service_role;

grant bookourspace_ads_server to postgres;
grant select, insert, update on table public.ad_campaigns to bookourspace_ads_server;
grant insert, select on table public.ad_campaign_audit to bookourspace_ads_server;
grant usage, select on sequence public.ad_campaign_audit_id_seq to bookourspace_ads_server;
grant select on table public.ad_public_projection to bookourspace_ads_server;

drop policy if exists ad_campaigns_server_only on public.ad_campaigns;
create policy ad_campaigns_server_only
  on public.ad_campaigns
  for all
  to bookourspace_ads_server
  using (true)
  with check (true);

drop policy if exists ad_campaign_audit_server_only on public.ad_campaign_audit;
create policy ad_campaign_audit_server_only
  on public.ad_campaign_audit
  for all
  to bookourspace_ads_server
  using (true)
  with check (true);

comment on table public.ad_campaigns is
  'Durable advertisement campaigns. Click/impression/conversion events are deferred. Retention: rows are archived, never hard-deleted by the API. Audit rows are retained with campaigns.';
comment on table public.ad_campaign_audit is
  'Append-only advertisement audit. Super Admin read via the server repository only. No auto-purge in v1.';

commit;
