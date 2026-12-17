-- BookOurSpace Phase 8 (AI enterprise) — persistent memory, human escalation and
-- knowledge-ingestion jobs.
--
-- REVIEWED BUT UNAPPLIED: this file is intentionally not part of the deployed
-- migration package. Apply only through the approved migration gate. It is
-- additive and safe to re-run.

begin;

-- ---------------------------------------------------------------------------
-- A. Persistent conversational memory (subject + conversation isolated)
-- ---------------------------------------------------------------------------
create table if not exists public.ai_conversations (
  id           uuid primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  language     text not null default 'en' check (language in ('en','te')),
  preferences  jsonb not null default '{}'::jsonb,
  turns        integer not null default 0 check (turns >= 0),
  summary      text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  expires_at   timestamptz not null default (now() + interval '30 days')
);

create index if not exists ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create index if not exists ai_conversations_expiry_idx on public.ai_conversations (expires_at);

alter table public.ai_conversations enable row level security;
revoke all on table public.ai_conversations from public, anon, authenticated;
grant select on table public.ai_conversations to authenticated;
grant select, insert, update, delete on table public.ai_conversations to service_role;

drop policy if exists "Owners read own AI conversations" on public.ai_conversations;
create policy "Owners read own AI conversations" on public.ai_conversations
  for select to authenticated
  using (user_id = (select auth.uid()));

create table if not exists public.ai_conversation_messages (
  id              bigserial primary key,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role            text not null check (role in ('user','assistant')),
  content         text not null,
  intent          text not null default '',
  created_at      timestamptz not null default now()
);

create index if not exists ai_conversation_messages_conversation_idx
  on public.ai_conversation_messages (conversation_id, created_at desc);

alter table public.ai_conversation_messages enable row level security;
revoke all on table public.ai_conversation_messages from public, anon, authenticated;
grant select on table public.ai_conversation_messages to authenticated;
grant select, insert, update, delete on table public.ai_conversation_messages to service_role;
grant usage, select on sequence public.ai_conversation_messages_id_seq to service_role;

drop policy if exists "Owners read own AI conversation turns" on public.ai_conversation_messages;
create policy "Owners read own AI conversation turns" on public.ai_conversation_messages
  for select to authenticated
  using (exists (
    select 1 from public.ai_conversations c
     where c.id = ai_conversation_messages.conversation_id
       and c.user_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- B. Human support / escalation workflow (AI can request, only humans decide)
-- ---------------------------------------------------------------------------
create table if not exists public.ai_support_escalations (
  id               uuid primary key,
  user_id          uuid not null references auth.users(id) on delete cascade,
  conversation_id  uuid references public.ai_conversations(id) on delete set null,
  reason           text not null,
  summary          text not null default '',
  requested_action text not null default 'support',
  status           text not null default 'pending'
                   check (status in ('pending','approved','rejected','expired')),
  decided_by       uuid references auth.users(id) on delete set null,
  decided_at       timestamptz,
  decision_note    text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  expires_at       timestamptz not null default (now() + interval '72 hours')
);

create index if not exists ai_support_escalations_user_idx on public.ai_support_escalations (user_id, created_at desc);
create index if not exists ai_support_escalations_pending_idx on public.ai_support_escalations (status, expires_at);

alter table public.ai_support_escalations enable row level security;
revoke all on table public.ai_support_escalations from public, anon, authenticated;
grant select on table public.ai_support_escalations to authenticated;
grant select, insert, update, delete on table public.ai_support_escalations to service_role;

drop policy if exists "Owners read own AI escalations" on public.ai_support_escalations;
create policy "Owners read own AI escalations" on public.ai_support_escalations
  for select to authenticated
  using (user_id = (select auth.uid()));

-- No client write policy exists: creation and decisions are server-only, and a
-- decision additionally requires an authenticated administrator role check in
-- the API. The AI has no path to approved/rejected.

-- ---------------------------------------------------------------------------
-- C. Durable knowledge-ingestion jobs (references only, never file bytes)
-- ---------------------------------------------------------------------------
create table if not exists public.ai_knowledge_ingestion_jobs (
  id               uuid primary key,
  requested_by     uuid not null references auth.users(id) on delete cascade,
  source_type      text not null default 'document' check (source_type in ('document','listing_media')),
  storage_path     text not null,
  mime_type        text not null,
  bytes            bigint not null check (bytes > 0 and bytes <= 20971520),
  checksum         text not null,
  listing_id       text references public.listings(id) on delete cascade,
  status           text not null default 'queued'
                   check (status in ('queued','processing','completed','failed')),
  attempts         integer not null default 0 check (attempts >= 0),
  max_attempts     integer not null default 3 check (max_attempts between 1 and 10),
  idempotency_key  text not null,
  last_error_code  text,
  next_attempt_at  timestamptz not null default now(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  completed_at     timestamptz,
  unique (requested_by, idempotency_key)
);

create index if not exists ai_knowledge_jobs_queue_idx on public.ai_knowledge_ingestion_jobs (status, next_attempt_at, created_at);
create index if not exists ai_knowledge_jobs_user_idx on public.ai_knowledge_ingestion_jobs (requested_by, created_at desc);

alter table public.ai_knowledge_ingestion_jobs enable row level security;
revoke all on table public.ai_knowledge_ingestion_jobs from public, anon, authenticated;
grant select on table public.ai_knowledge_ingestion_jobs to authenticated;
grant select, insert, update, delete on table public.ai_knowledge_ingestion_jobs to service_role;

drop policy if exists "Owners read own AI ingestion jobs" on public.ai_knowledge_ingestion_jobs;
create policy "Owners read own AI ingestion jobs" on public.ai_knowledge_ingestion_jobs
  for select to authenticated
  using (requested_by = (select auth.uid()));

-- Storage policies remain the existing owner-scoped media/document policies;
-- this table only stores the Storage object reference.

commit;
