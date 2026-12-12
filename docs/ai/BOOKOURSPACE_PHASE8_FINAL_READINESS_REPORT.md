# Phase 8 — Final AI Production Readiness

## Decision: **NO-GO**

Local implementation and evidence are materially stronger than Phase 7, but the
critical production gates remain unverified. This is not a production-ready
claim.

## Completed fixes

1. **Authentication ordering** — AI search checks the signed subject before
   database/live-RAG state; anonymous requests get 401.
2. **Active-account check** — the subject must still have
   `profiles.account_status = 'active'`; revoked/unknown sessions are rejected.
3. **Middleware order** — the AI route is registered after shared session
   revocation, so revoked sessions cannot bypass it.
4. **AI rate limit** — 30 requests / 60 s per subject; 31st request returns 429
   with `Retry-After`.
5. **Request bounds** — 800-char query, 16 KiB body, clamped filters/results,
   25 s deadline, in-process concurrency 4, 220-token LLM cap.
6. **Safe errors** — provider/SQL details, hostnames and tokens are never
   returned to clients.
7. **Bilingual thresholds** — calibrated English 0.48 / Telugu 0.30; the old
   0.72 default returned zero rows.
8. **Client auth** — AI panel sends the stored bearer token.
9. **Retrieval evidence** — labeled 15-listing, 14-query benchmark across
   Hotels/Stays, Function Halls, Classes and Movies, English and Telugu.
10. **Production package hygiene** — the unapproved AI migration was moved out
    of `supabase/migrations` to
    `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql`; the
    existing migration manifest/package tests pass again.
11. **Failure tests** — provider failure, DB failure, empty retrieval, invalid
    LLM output, timeout, busy, recovery-on-next-request, prompt injection.
12. **PostgreSQL pool resilience** — idle-client errors are handled; a DB restart
    no longer risks an unhandled process crash.
13. **Cross-subject conversation isolation** — reused conversation IDs return
    403 without leaking state.

## Evidence summary

| Gate | Evidence | Status |
|---|---|---|
| Missing/invalid/expired token | 401 locally | PASS (local) |
| Valid token + RAG disabled | 503 safe code | PASS (local) |
| AI rate limit | 30 accepted, 429 after, Retry-After 31 | PASS (local) |
| Retrieval quality | P@5 0.309, Recall@5 0.895, MRR 1.0, coverage 1.0, category/location/budget 1.0, irrelevant 0/3, draft leak false | PASS (synthetic) |
| Performance | 100 sequential p50 850 ms / p95 1,267 ms; concurrency 10 p95 8,849 ms | MEASURED |
| Mobile UI | 390 px panel, English/Telugu, safe error | PASS (viewport only) |
| Failure recovery | unit-level provider/DB/timeout/busy/recovery | PARTIAL |
| Production auth/RLS | not run | **BLOCKED** |
| Physical Android/iOS | not run | **BLOCKED** |
| Real service restart recovery | not run | **BLOCKED** |
| AI migration production apply | not approved/applied | **BLOCKED** |

Unit suite: **929 tests, 928 passed, 0 failed, 1 skipped** (`npm test`).
AI route tests: **15 passed**. Rate-limit tests: **9 passed**. AI mobile e2e:
**1 passed**. Recovery matrix: **7/7 steps behaved as designed**. Build: exit 0.

### Recovery matrix (disposable, local)

| Step | Result |
|---|---|
| Baseline | 200, 1 source |
| Ollama unavailable | 503 `AI_SERVICE_UNAVAILABLE` |
| Ollama returns | 200, 1 source |
| API process restart | 200 |
| PostgreSQL restart (disposable) | same pool recovered, 200 |
| Embedding timeout | 503 `AI_TIMEOUT` |
| Empty retrieval | 200, 0 sources, no fabrication |

Evidence: `docs/ai/evidence/phase8-recovery.json`;
harness: `scripts/phase8-ai-recovery.mjs`.

## Unresolved blockers and next action

1. **Hosted authentication / RLS / proxy**
   Deploy to an approved staging project and run missing/invalid/expired/valid
   token, revoked session, blocked account and RLS leakage tests. Owner: platform
   + security; requires staging authorization.

2. **AI migration approval**
   Review and approve
   `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql` through
   the existing migration gate; do not apply from this workspace. Owner: release
   owner.

3. **Representative retrieval corpus**
   Label 200+ real queries across all four sections and Telugu; rerun
   `scripts/phase8-ai-benchmark.mjs` against staging pgvector. Current evidence
   is a synthetic 15-listing benchmark and must not be treated as production
   precision.

4. **Physical Android/iOS**
   Build the existing Capacitor app and run device tests for AI panel,
   authenticated API, offline/loading, Telugu, source links and resume. Owner:
   mobile; no Flutter rewrite.

5. **Production performance/soak**
   Run staged load with real catalogue size and hardware, including multi-instance
   behavior and Ollama/PostgreSQL resource limits. Local Ollama serializes work;
   concurrency 10 already pushes p95 to ~8.8 s.

6. **Staging failure recovery**
   The local disposable matrix now covers Ollama down/up, API restart, PostgreSQL
   restart, embedding timeout and empty retrieval. Re-run against staging
   infrastructure and verify keyword browsing/booking remain independent. Local
   evidence does not replace staging.

7. **Global abuse protection at 1M users**
   PostgreSQL per-subject limiting is implemented, but an edge/WAF or equivalent
   global limiter is still required for 1M-scale abuse and NAT-safe anonymous
   traffic. No Redis/paid service was added under the zero-cost constraint.

## Remaining release boundary

AI search is optional. Keyword search, browsing, listing details and booking
flows remain independent of Ollama/RAG availability; the AI route fails closed
with safe errors. This supports continued local development and staging
preparation only.
