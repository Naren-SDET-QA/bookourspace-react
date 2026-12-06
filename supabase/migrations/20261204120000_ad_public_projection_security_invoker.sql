-- Recreate the public advertisement projection as a security-invoker view so
-- it cannot bypass RLS on ad_campaigns. Column contract and EXECUTE/SELECT
-- grants are unchanged: only bookourspace_ads_server may read the view.
-- Local/prepared only until hosted apply is separately approved.

BEGIN;

create or replace view public.ad_public_projection
with (security_barrier = true, security_invoker = true) as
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
