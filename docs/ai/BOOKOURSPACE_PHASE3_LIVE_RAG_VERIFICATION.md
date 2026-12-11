# BookOurSpace Phase 3 — Live RAG Verification

Date: 2026-12-11 (Asia/Kolkata)

## Verification classification

| Layer | Result | Evidence |
|---|---|---|
| Code-level RAG contracts | PASS | `src/server/ai/*` type/runtime inspection |
| Offline deterministic embedding tests | PASS | `npx tsx --test tests/ai-rag-phase2.test.mjs` — 3/3 |
| Local PostgreSQL version | PASS | PostgreSQL 17.11 detected |
| Local pgvector | BLOCKED | No `vector.control` found under Homebrew PostgreSQL 17 |
| Supabase disposable runtime | BLOCKED | `supabase status` could not connect to Docker |
| Live embedding provider | BLOCKED | No configured `OPENAI_API_KEY`, `BOS_EMBEDDING_API_KEY`, or endpoint |
| Hosted/production verification | NOT RUN | Explicitly out of scope |

## Commands executed

Credential values were not printed or accessed:

```text
node --version
psql --version
supabase --version
supabase status
find /opt/homebrew /usr/local -name vector.control
npx tsx --test tests/ai-rag-phase2.test.mjs
```

Observed versions: Node 26.7.0, PostgreSQL 17.11, Supabase CLI 2.117.0.
The linked Supabase project was not contacted for migration or data access.

## Live blockers

The migration requires PostgreSQL `vector`. The local Homebrew PostgreSQL
installation does not contain the extension control file, and the Supabase
local runtime cannot start because Docker is unavailable. No approved
disposable pgvector target was available.

The provider abstraction uses the explicit `deterministic-fixture-v1` provider
for offline tests, but production refuses that fallback. No live provider key
or endpoint is configured in `.env` or `.env.local`; the example file contains
only a placeholder.

## Security evidence

- `ai_listing_embeddings` has RLS enabled and table access is service-role-only.
- The similarity RPC is service-role-only and joins only `status = 'active'` listings.
- The API requires a configured database and refuses production without a live provider.
- Existing rate-limit middleware remains in front of the route.
- Listing content is treated as data, never as agent instructions.
- No production migration, deployment, credential access, or hosted query occurred.

## LangGraph decision

No adoption. The typed orchestrator already provides state, conditional stages,
bounded execution, retries, traces and error boundaries. Adding LangGraph
without a live workflow benchmark would add dependency and operational surface
without demonstrated value.

## Required next step

Provide an approved disposable Supabase/PostgreSQL target with pgvector enabled
and a server-only embedding provider endpoint/key. Then run the migration and
SQL/RLS/API integration harness against that target. Until then, the repository
is not production-ready for live RAG.
