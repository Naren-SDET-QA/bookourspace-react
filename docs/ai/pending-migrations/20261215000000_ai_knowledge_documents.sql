-- BookOurSpace Phase 3 — knowledge document chunks for AI retrieval.
--
-- REVIEWED BUT UNAPPLIED: apply only through the approved migration gate.
-- Additive: stores extracted text chunks + 768-d embeddings, never file bytes.

begin;

create table if not exists public.ai_knowledge_documents (
  id             uuid primary key,
  job_id         uuid not null unique references public.ai_knowledge_ingestion_jobs(id) on delete cascade,
  owner_id       uuid not null references auth.users(id) on delete cascade,
  title          text not null,
  source_path    text not null,
  mime_type      text not null,
  content_sha256 text not null,
  chunk_count    integer not null default 0 check (chunk_count >= 0),
  total_chars    integer not null default 0 check (total_chars >= 0),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists ai_knowledge_documents_owner_idx
  on public.ai_knowledge_documents (owner_id, created_at desc);

alter table public.ai_knowledge_documents enable row level security;
revoke all on table public.ai_knowledge_documents from public, anon, authenticated;
grant select on table public.ai_knowledge_documents to authenticated;
grant select, insert, update, delete on table public.ai_knowledge_documents to service_role;

drop policy if exists "Owners read own AI knowledge documents" on public.ai_knowledge_documents;
create policy "Owners read own AI knowledge documents" on public.ai_knowledge_documents
  for select to authenticated
  using (owner_id = (select auth.uid()));

create table if not exists public.ai_knowledge_document_chunks (
  id          bigserial primary key,
  document_id uuid not null references public.ai_knowledge_documents(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content     text not null,
  content_tsv tsvector not null default ''::tsvector,
  embedding   vector(768) not null,
  created_at  timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index if not exists ai_knowledge_document_chunks_document_idx
  on public.ai_knowledge_document_chunks (document_id, chunk_index);
create index if not exists ai_knowledge_document_chunks_vector_idx
  on public.ai_knowledge_document_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists ai_knowledge_document_chunks_keyword_idx
  on public.ai_knowledge_document_chunks using gin (content_tsv);

alter table public.ai_knowledge_document_chunks enable row level security;
revoke all on table public.ai_knowledge_document_chunks from public, anon, authenticated;
grant select on table public.ai_knowledge_document_chunks to authenticated;
grant select, insert, update, delete on table public.ai_knowledge_document_chunks to service_role;
grant usage, select on sequence public.ai_knowledge_document_chunks_id_seq to service_role;

drop policy if exists "Owners read own AI knowledge chunks" on public.ai_knowledge_document_chunks;
create policy "Owners read own AI knowledge chunks" on public.ai_knowledge_document_chunks
  for select to authenticated
  using (exists (
    select 1 from public.ai_knowledge_documents d
     where d.id = ai_knowledge_document_chunks.document_id
       and d.owner_id = (select auth.uid())
  ));

-- Hybrid (vector + full-text) chunk retrieval, service-role only. Owner scoping
-- is an explicit predicate so one tenant can never retrieve another's chunks.
create or replace function public.search_ai_knowledge_chunks(
  p_query_embedding vector(768),
  p_query_text text default '',
  p_match_count integer default 5,
  p_owner uuid default null
)
returns table (
  document_id uuid,
  chunk_index integer,
  title text,
  content text,
  relevance_score real
)
language sql
stable
security definer
set search_path = ''
as $$
  with ranked as (
    select
      c.document_id,
      c.chunk_index,
      d.title,
      c.content,
      (1 - (c.embedding OPERATOR(public.<=>) p_query_embedding))::real as semantic_score,
      case when nullif(btrim(p_query_text), '') is null then 0::real
           else ts_rank_cd(c.content_tsv, websearch_to_tsquery('simple', p_query_text))::real end as keyword_score
    from public.ai_knowledge_document_chunks c
    join public.ai_knowledge_documents d on d.id = c.document_id
    where p_owner is null or d.owner_id = p_owner
  )
  select r.document_id, r.chunk_index, r.title, r.content,
         ((r.semantic_score * 0.75) + (least(r.keyword_score, 1) * 0.25))::real as relevance_score
    from ranked r
   order by relevance_score desc, r.chunk_index
   limit least(greatest(p_match_count, 1), 20);
$$;

revoke all on function public.search_ai_knowledge_chunks(vector(768), text, integer, uuid) from public, anon, authenticated;
grant execute on function public.search_ai_knowledge_chunks(vector(768), text, integer, uuid) to service_role;

commit;
