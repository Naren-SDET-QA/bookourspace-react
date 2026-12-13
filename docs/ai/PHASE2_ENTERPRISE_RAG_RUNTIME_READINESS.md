# BookOurSpace — Phase 2: Enterprise RAG Runtime & Migration Readiness

**Date:** 2026-12-14 (Asia/Kolkata)
**Starting commit:** `4793c99` (verified present)
**Branch:** `feat/universal-gps-tracking`
**Scope:** prove the Phase 1 enterprise multi-agent RAG system beyond mocked tests, using a disposable local PostgreSQL 17 + pgvector cluster and the existing local Ollama models. No hosted Supabase write, no deployment, no paid dependency.

---

## 1. Repository state (verified, not assumed)

| Check | Result |
|---|---|
| Branch | `feat/universal-gps-tracking` |
| HEAD | `4793c99de3458c9ba7bdb36d033066e54ab9710b` |
| `4793c99` present | yes (`git cat-file -t` → commit) |
| Tracked modifications before Phase 2 | 4 pre-existing owner files (`docs/release/BOOKOURSPACE_PHASE37_FINAL_OWNER_HANDOFF.md`, `docs/release/CI_ENVIRONMENT_SETUP.md`, `ios/App/CapApp-SPM/Package.swift`, `tests/phase5-local-e2e.mts`) — preserved, never staged |
| Untracked pre-existing docs | 124 — preserved |
| Pending migration under review | `docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql` (also `20261211000000_ai_listing_embeddings.sql` for the embeddings RPC) |

Environment used for all runtime evidence:

| Component | Version / evidence |
|---|---|
| PostgreSQL | 17.11 (Homebrew), disposable cluster per run (`tests/lib/disposable-postgres.mjs`) |
| pgvector | 1.0.0 (`vector` extension created in disposable DB only) |
| Ollama | local daemon at `127.0.0.1:11434` |
| LLM | `qwen2.5:3b` (availability checked by the runtime script) |
| Embeddings | `nomic-embed-text` — measured **768 dimensions** |
| Docker | not available (daemon not running); not required |
| Hosted Supabase | **not contacted** |

---

## 2. P0 — Migration security and compatibility review

Harness: `scripts/phase2-ai-migration-review.mjs` → `docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json`

```bash
npx tsx scripts/phase2-ai-migration-review.mjs
```

Applied to a **disposable** cluster that already contains the Supabase stubs, `supabase/schema_and_rls.sql` and all 98 deployed migrations. The pending migration was first wrapped in an outer transaction and rolled back (no objects survived), then applied for real. Catalog inspection followed.

### Findings (exact SQL references)

| Area | Finding | Reference |
|---|---|---|
| Ordering | Pending timestamps sort after the deployed package and embeddings precede enterprise; no duplicate/conflicting objects existed before apply | review JSON `ordering`, `no-preexisting-objects` |
| Ownership FKs | `ai_conversations.user_id → auth.users on delete cascade`; messages cascade from conversation; escalation keeps `conversation_id` with `on delete set null`; ingestion cascades from `auth.users` and `public.listings`; `decided_by` set null | lines 15, 40, 70–71, 77, 107, 113 |
| User isolation | Every owner-read policy uses `(select auth.uid())`; messages policy re-checks conversation ownership | lines 36, 62, 96, 138 |
| RLS | enabled on all four tables; `relforcerowsecurity` not needed because no owner bypass exists | review JSON `rls`; lines 27, 49, 87, 129 |
| Grants | `anon`: **zero** table grants. `authenticated`: **SELECT only**. `service_role`: SELECT/INSERT/UPDATE/DELETE on all four tables + sequence usage. No client INSERT/UPDATE/DELETE grant and no write policy | lines 29–31, 51–54, 89–91, 131–133 |
| Constraints | approval status check (`pending/approved/rejected/expired`), ingestion status check, `bytes ≤ 20 MiB`, unique `(requested_by, idempotency_key)`, positive attempts | lines 76, 111, 115, 124 |
| Retry/backoff | `next_attempt_at` added; queue index `(status, next_attempt_at, created_at)` supports bounded retry | lines 120, 127 |
| Expiry | decisions require `status='pending' and expires_at > now()`; stale pending rows are flipped by `expireStale()` (operational job) | `escalationRepository.decide/expireStale`; verified against real DB |
| Retention | conversations expire after 30 days; cleanup is explicit (`cleanupExpired`), not a DB TTL | `conversationRepository`; verified deleting only expired rows |
| SECURITY DEFINER | The new migration defines **no** function. The pre-existing embeddings RPC is `security definer` with `set search_path = ''`, execute revoked from public/anon/authenticated and granted only to `service_role` | `20261211000000_ai_listing_embeddings.sql` lines 53–54, 89–90 |
| PostgreSQL 17 | migration applied cleanly on 17.11; `power()/interval` backoff and all constraints exercised by real queries | integration test log |
| Rollback | DDL is transactional; rollback left zero tables. Down-migration drops four additive tables (reverse FK order); AI memory/escalation/job history is lost, no existing table is altered | `transactional-rollback`, `rollbackPlan` |
| Data-loss risk | additive only; no ALTER of existing tables; no hosted impact until promoted under the migration gate | review JSON |

**Verdict 1 — Migration security: PASS** (16/16 checks, 0 blockers, disposable PG 17.11).
Residual operational notes: expiry state transition and retention cleanup need a scheduled invocation; ingestion listing ownership is enforced by API/worker, not by a DB constraint (server-only writes).

---

## 3. P0 — Isolated database integration verification

Harness: `tests/ai-enterprise-db-integration.test.mjs` (real `pg.Pool`, real disposable PG, real RLS roles)

```bash
node --test tests/ai-enterprise-db-integration.test.mjs
```

7/7 tests pass against PostgreSQL 17.11:

| Scenario | Result |
|---|---|
| memory create / resume / reset / delete | PASS |
| cross-user memory read returns null; foreign `conversationId` rejected `CONVERSATION_FORBIDDEN` | PASS |
| retention cleanup deletes only expired conversations | PASS |
| escalation pending → approved; second decision rejected; expired approval rejected; `expireStale` marks `expired` | PASS |
| unauthorized approval (`decidedBy=''`) rejected `APPROVER_IDENTITY_REQUIRED`; no AI approve method exists | PASS |
| ingestion idempotency (unique user+key), atomic `claimNext`, concurrent claims distinct, rollback leaves `queued`, backoff pushes `next_attempt_at` into the future, bounded attempts | PASS |
| worker indexes listing media into real pgvector (768d) and retrieval returns it; other tenant’s listing rejected; document job fails closed with stable code | PASS |
| two workers concurrently claim distinct jobs; each job processed exactly once | PASS |
| **RLS as `authenticated` role**: only own conversations/messages visible; INSERT/UPDATE denied; `anon` has no grants; `service_role` DML present | PASS |

**Verdict 2 — Local database integration: PASS** (disposable local cluster only).

---

## 4. P1 — Durable ingestion worker

Implemented: `src/server/ai/ingestionWorker.ts`

- Reuses repository `claimNext` (`for update skip locked`), `complete`, `fail`, `recoverStaleProcessing`, `statusSnapshot`, `cleanupCompleted`.
- Bounded batch (`maxJobs ≤ 50` API cap 25) and bounded claim/process concurrency (`BOS_AI_INGESTION_CONCURRENCY`, 1–8).
- Exponential backoff (15 s → 300 s) via `next_attempt_at`; retry only while attempts < max; terminal `failed` after 3 attempts.
- Interrupted `processing` jobs are recovered after a lease (`recoverStaleProcessing`), and the processor contract is documented as idempotent (listing embedding upsert is content-hash/idempotent).
- Ownership/tenant isolation enforced in the default listing processor (`LISTING_NOT_FOUND`, `LISTING_NOT_OWNED`, `LISTING_NOT_PUBLISHED`); failures never leak provider text (`INGESTION_PROCESSING_FAILED`).
- Metrics: `getIngestionWorkerMetrics()` (runs, claimed, completed, requeued, failed, failure codes, duration) and `statusSnapshot()`.

**Invocation contract (no new scheduler invented):**

```bash
# Admin-triggered bounded run (existing authenticated admin surface):
curl -X POST "$APP/api/ai/knowledge/worker/run" \
  -H "Authorization: Bearer $ADMIN_SESSION" -H 'content-type: application/json' \
  -d '{"maxJobs":10}'
# Recovery + metrics:
POST /api/ai/knowledge/worker/recover   {"olderThanMinutes":15}
GET  /api/ai/knowledge/worker/metrics
```

Recommended host invocation: call `POST /api/ai/knowledge/worker/run` from the existing scheduler/admin console every minute (or on demand). If a scheduler is later approved, the same handler can invoke `worker.runOnce()` directly. No Redis/BullMQ/paid scheduler was added.

**Verdict 3 — Ingestion worker: PASS** (implementation + real PG concurrency/idempotency). *Automatic scheduling remains an owner decision, not silently installed.*

---

## 5. P1 — Real local AI integration

Harness: `scripts/phase2-ai-runtime-verify.mjs` → `docs/ai/PHASE2_RUNTIME_VERIFICATION.json`
Real Ollama + real PG/pgvector + the actual Express handlers; 14/14 checks pass.

```bash
npx tsx scripts/phase2-ai-runtime-verify.mjs
```

| Check | Evidence |
|---|---|
| Qwen / nomic | `qwen2.5:3b` availability OK; embedding dimensions **768**, model `nomic-embed-text` |
| Real retrieval | discovery answer 200; intent `discovery`; source `listing:hall-hyd-grand`; evaluation score 1.0; persistent memory |
| Supervisor routing through API | discovery/policy/support/booking routes executed; policy `policy:refund-policy` source |
| Policy/support avoid retrieval | retrieval delta **0**, LLM delta **0** |
| Insufficient evidence | unsupported query → `insufficientEvidence:true`, sources `[]`, **0 LLM calls**, honest answer |
| Persistent memory through API | same conversation resumed; 4 turns stored; other user gets **403 CONVERSATION_FORBIDDEN** |
| Evaluator rejection | forced confirmation answer replaced by deterministic evidence fallback; no confirmation claim; LLM calls 1 |
| Bounded regeneration | first ungrounded answer → exactly one regeneration (LLM calls **2**) → grounded answer |
| Timeout / deadline | slow model → **503 AI_TIMEOUT** at ~1.2 s |
| Ollama unavailable | dead endpoint → **503 AI_SERVICE_UNAVAILABLE**; core `/api/health` **200** |
| AI disabled | `BOS_ENABLE_LIVE_RAG=0` → **503 LIVE_RAG_DISABLED**; core **200** |
| Database failure | closed DB target → **503**; no host/credential text leaked |
| Human approval lifecycle | create 201 pending; user decision **403**; admin decision 200 approved; re-decision **409** |
| Rate limit | `maxConcurrency=1`: first 200, second **503 AI_BUSY** |
| Concurrency | 6 parallel requests → **6×200**, max latency 4.74 s, RSS ~120 MB |

**Verdict 4 — Ollama runtime: PASS.**

---

## 6. P1 — English and Telugu retrieval quality

Harness: `scripts/phase2-ai-benchmark.mjs` → `docs/ai/PHASE2_RAG_BENCHMARK_RESULTS.json`

```bash
npx tsx scripts/phase2-ai-benchmark.mjs
```

Deterministic generated catalogue: 68 published listings (stays, function halls, classes, movies + bilingual Telugu listings) and 2 forbidden listings (draft + pending approval). **209 cases**: 147 English, 52 Telugu, 10 unsupported/ambiguous, plus knowledge-only routing cases. Cases with no direct hit perform the same single bounded query rewrite used by the API (4 recovered).

| Metric | Overall | English | Telugu |
|---|---|---|---|
| Cases | 209 | 147 | 52 |
| Recall@5 | **0.9898** | 0.9861 | **1.0000** |
| Precision@5 | **0.9325** | 0.9080 | **1.0000** |
| MRR | **0.9889** | 0.9848 | **1.0000** |
| Supervisor routing accuracy | **100%** | 100% | 100% |
| Unsupported-answer rate (evidence returned) | **0.00** | — | — |
| Cross-tenant/unpublished leakage | **0** | — | — |
| Supported cases with zero results | **0** | — | — |
| Duration (real nomic embeddings + SQL) | 6.3 s | — | — |

Method notes: retrieval is real pgvector + full-text RPC with nomic embeddings; thresholds are the API defaults (EN 0.48, TE 0.30); unsupported answers pass the evidence-sufficiency gate before any model call. The Telugu corpus is generated, not the live catalogue, so Telugu quality is **measured for the synthetic corpus only**.

**Verdict 5 — English retrieval: PASS.**
**Verdict 6 — Telugu retrieval: PASS (synthetic 52-case corpus; live-catalogue validation still recommended).**

---

## 7. P2 — Reliability and security testing

| Control | Evidence | Result |
|---|---|---|
| Concurrent user requests | 6 parallel real API requests, 6×200, RSS 120 MB, max 4.7 s | PASS |
| Concurrent ingestion workers | 2 workers, 4 jobs, no duplicate processing | PASS |
| Database connection failure | 503, no internal host/credential leakage | PASS |
| Ollama timeout / unavailability | 503 AI_TIMEOUT; 503 AI_SERVICE_UNAVAILABLE; core 200 | PASS |
| Rate-limit enforcement | AI_BUSY on second concurrent request at cap | PASS |
| Memory isolation | real RLS + repository checks; cross-user 403/null | PASS |
| Unauthorized admin access | user decision 403; admin-only metrics 403 for non-admin (mocked + role checks) | PASS |
| Expired approvals | decide rejects expired; expireStale marks expired | PASS |
| Malicious retrieved content | source injection treated as data (unit test); PII/injection sanitisation; no secret leakage | PASS |
| Excessive agent/tool execution | per-request tool/LLM/retrieval budgets throw closed | PASS |
| AI-disabled behaviour | AI endpoints 503 while core routes remain 200; booking/payment authority untouched | PASS |

Resource observations: runtime verification duration 15 s, process RSS ≈ 120 MB, CPU user ≈ 0.51 s / system ≈ 0.20 s for the scripted checks; no production traffic generated.

**Verdict 7 — Security and isolation: PASS.**
**Verdict 8 — Reliability: PASS** (controlled local load only; no production soak test claimed).

---

## 8. Changes made in Phase 2

| File | Change |
|---|---|
| `src/server/ai/ingestionWorker.ts` (new) | bounded worker, recovery, metrics, default listing-media processor |
| `src/server/ai/knowledgeIngestion.ts` | `next_attempt_at` backoff, `recoverStaleProcessing`, `statusSnapshot` |
| `src/server/ai/enterpriseApi.ts` | admin worker run/recover/metrics routes |
| `src/server/ai/supervisor.ts` | “tickets” no longer implies booking; “near” implies location; Telugu booking words |
| `src/server/ai/retrievalPlanner.ts` | evidence-sufficiency gate (`hasEvidenceSupport`) + synonym expansion |
| `src/server/ai/answerEvaluation.ts` | bounded regeneration when an answer is ungrounded but evidence exists |
| `src/server/ai/multiAgentSearchApi.ts` | unsupported-evidence gate before any model call |
| `server.ts` | worker wiring with local Ollama embeddings |
| `docs/ai/pending-migrations/20261214000000_ai_memory_escalation_ingestion.sql` | `next_attempt_at`, queue index, `service_role` DML grants (still reviewed-but-unapplied) |
| `tests/ai-ingestion-worker.test.mjs` (new) | worker batch/retry/recovery/error-safety |
| `tests/ai-enterprise-db-integration.test.mjs` (new) | real PG17 repositories, RLS, worker concurrency, rollback |
| `tests/ai-memory-approval-ingestion.test.mjs` | updated grant/migration assertions |
| `scripts/phase2-ai-migration-review.mjs` (new) | migration catalog + rollback evidence |
| `scripts/phase2-ai-benchmark.mjs` (new) | 209-case bilingual benchmark |
| `scripts/phase2-ai-runtime-verify.mjs` (new) | real Ollama/DB API verification |
| `docs/ai/PHASE2_*_RESULTS.json` (new) | raw evidence |

Validation gates re-run after changes:

```text
npm test             → 1040 tests, 1039 pass, 0 fail, 1 environment skip
npm run lint         → tsc + eslint + Supabase CLI guard PASS
npm run build        → PASS
node --test tests/ai-enterprise-db-integration.test.mjs → 7/7 PASS
node --test tests/ai-ingestion-worker.test.mjs          → 5/5 PASS
```

---

## 9. Remaining blockers and deferred work (explicit)

1. **Hosted migration is intentionally unapplied.** Promotion requires the owner’s approved migration gate. Until then persistent memory falls back to the bounded in-memory store and escalation/ingestion routes fail closed with 503.
2. **No automatic scheduler was installed** (by design, to avoid inventing infrastructure). Worker runs via the admin endpoint; expiry transition and retention cleanup need the same scheduled invocation.
3. **Document processing is not implemented** — documents fail with a stable `DOCUMENT_PROCESSING_NOT_CONFIGURED` code until a text extractor is approved; only listing-media indexing is end-to-end.
4. **No hosted Supabase or production evidence**; all evidence is disposable-local by instruction.
5. **Telugu quality is measured on a generated corpus**, not the live catalogue; the 52-case result is strong but not a production sign-off.
6. Synthetic benchmark catalogue (68 listings) does not represent full production data volume; 209 cases meet the Phase 2 minimum, not a large-scale soak.

---

## 10. Final GO / NO-GO

| # | Gate | Verdict |
|---|---|---|
| 1 | Migration security | **PASS** (disposable PG 17.11; 16/16 checks; rollback clean) |
| 2 | Local database integration | **PASS** (7/7 real-DB tests, real RLS roles) |
| 3 | Ingestion worker | **PASS** (real concurrency/idempotency; scheduling contract documented) |
| 4 | Ollama runtime | **PASS** (qwen2.5:3b + nomic 768; real API paths) |
| 5 | English retrieval | **PASS** (Recall@5 0.986, P@5 0.908, MRR 0.985; 147 cases) |
| 6 | Telugu retrieval | **PASS** (Recall@5 1.000, P@5 1.000, MRR 1.000; 52 cases; synthetic corpus) |
| 7 | Security and isolation | **PASS** (RLS, grants, memory isolation, approvals, guardrails) |
| 8 | Reliability | **PASS** (controlled local: concurrency, failure modes, timeouts, limits) |

**Overall decision: GO for local/controlled Phase 2 readiness and owner review. NO-GO for hosted promotion or deployment** until (a) the migration is approved and applied through the migration gate, (b) a scheduler invokes the worker/retention/expiry jobs, and (c) document extraction (or explicit scope exclusion) is decided. Nothing was pushed, deployed, or written to hosted Supabase.
