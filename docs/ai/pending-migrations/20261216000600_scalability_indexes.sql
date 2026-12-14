-- BookOurSpace scalability indexes (REVIEWED BUT UNAPPLIED; pending R-6 approval).
-- Targets the public catalogue keyset query (status='active', updated_at desc, id)
-- and the ilike title/subcategory search path. Additive only; RLS is unchanged.
begin;

create extension if not exists pg_trgm;

create index if not exists idx_listings_public_keyset
  on public.listings (updated_at desc, id asc)
  where status = 'active';

create index if not exists idx_listings_public_category_keyset
  on public.listings (category_id, updated_at desc, id asc)
  where status = 'active';

create index if not exists idx_listings_public_subcategory_keyset
  on public.listings (subcategory, updated_at desc, id asc)
  where status = 'active';

create index if not exists idx_listings_public_title_trgm
  on public.listings using gin (title gin_trgm_ops)
  where status = 'active';

create index if not exists idx_listings_public_subcategory_trgm
  on public.listings using gin (subcategory gin_trgm_ops)
  where status = 'active';

commit;
