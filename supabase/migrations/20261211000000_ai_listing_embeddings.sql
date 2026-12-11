-- Additive Phase 2 RAG foundation. Review and apply only through the approved
-- migration gate; this file is intentionally not executed by this change.
begin;

create extension if not exists vector;

create table if not exists public.ai_listing_embeddings (
  listing_id text primary key references public.listings(id) on delete cascade,
  content_hash text not null,
  embedding_model text not null,
  embedding_dimensions integer not null check (embedding_dimensions > 0),
  embedding vector(768) not null,
  content_tsv tsvector not null default ''::tsvector,
  indexed_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.ai_listing_embeddings enable row level security;
revoke all on table public.ai_listing_embeddings from public, anon, authenticated;
grant select on table public.ai_listing_embeddings to service_role;

create index if not exists ai_listing_embeddings_vector_idx
  on public.ai_listing_embeddings using hnsw (embedding vector_cosine_ops);
create index if not exists ai_listing_embeddings_keyword_idx
  on public.ai_listing_embeddings using gin (content_tsv);

create or replace function public.search_ai_listing_embeddings(
  p_query_embedding vector(768),
  p_query_text text default '',
  p_match_threshold real default 0.72,
  p_match_count integer default 20,
  p_section_type text default null,
  p_city text default null
)
returns table (
  listing_id text,
  title text,
  category_id text,
  subcategory text,
  section_type text,
  city text,
  area text,
  price numeric,
  price_unit text,
  payload jsonb,
  semantic_score real,
  keyword_score real,
  relevance_score real,
  source_ref text
)
language sql
stable
security definer
set search_path = ''
as $$
  with ranked as (
    select
      l.id as listing_id,
      l.title,
      l.category_id,
      l.subcategory,
      l.entity_type as section_type,
      coalesce(l.payload->>'city', '') as city,
      coalesce(l.payload->>'area', l.payload->>'locality', '') as area,
      l.price,
      l.price_unit,
      l.payload,
      (1 - (e.embedding OPERATOR(public.<=>) p_query_embedding))::real as semantic_score,
      case when nullif(btrim(p_query_text), '') is null then 0::real
           else ts_rank_cd(e.content_tsv, websearch_to_tsquery('simple', p_query_text))::real end as keyword_score,
      e.listing_id as source_ref
    from public.ai_listing_embeddings e
    join public.listings l on l.id = e.listing_id
    where l.status = 'active'
      and (p_section_type is null or l.entity_type = p_section_type)
      and (p_city is null or lower(coalesce(l.payload->>'city', '')) = lower(p_city))
  )
  select r.listing_id, r.title, r.category_id, r.subcategory, r.section_type,
         r.city, r.area, r.price, r.price_unit, r.payload, r.semantic_score,
         r.keyword_score,
         ((r.semantic_score * 0.75) + (least(r.keyword_score, 1) * 0.25))::real as relevance_score,
         ('listing:' || r.source_ref) as source_ref
    from ranked r
   where ((r.semantic_score * 0.75) + (least(r.keyword_score, 1) * 0.25)) >= greatest(p_match_threshold, 0.0)
   order by relevance_score desc, r.listing_id
   limit least(greatest(p_match_count, 1), 50);
$$;

revoke all on function public.search_ai_listing_embeddings(vector(768), text, real, integer, text, text) from public, anon, authenticated;
grant execute on function public.search_ai_listing_embeddings(vector(768), text, real, integer, text, text) to service_role;

commit;
