-- Restores the advertisement projection without security_invoker. ACLs are
-- left untouched. Use only with separate approval.

BEGIN;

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

COMMIT;
