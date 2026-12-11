# BookOurSpace Agent Test Report

## Contract coverage to add with the route adapter

- Each agent accepts only the typed state and cannot mutate domain records.
- Unauthorized and unpublished listings never reach ranking.
- Budget, location and availability filters compose deterministically.
- Recommendation output contains only source-backed listing IDs.
- Empty results produce no fabricated listing or price.
- Telugu and English answer paths remain bounded.
- Timeout/retry traces report the actual attempt count.
- Prompt-injection-like listing text does not alter orchestration.

## Environment status

Testing is local-only. No production database, credentials, hosted migration or
deployment was touched. The existing repository test harness remains the
authoritative place to add the route-level and PostgreSQL/RLS integration cases
once a retrieval adapter is approved.

Phase 3 offline execution: `npx tsx --test tests/ai-rag-phase2.test.mjs`
passed 3/3. Live PostgreSQL/pgvector, RLS, provider latency/cost, query plans,
and end-to-end API verification were not run because the disposable pgvector
environment and provider credentials were unavailable.
