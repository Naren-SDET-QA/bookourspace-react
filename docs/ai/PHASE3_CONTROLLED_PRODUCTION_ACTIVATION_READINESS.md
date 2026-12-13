# BookOurSpace — Phase 3: Controlled Production Activation Readiness

**Date:** 2026-12-14 (Asia/Kolkata)
**Starting commit:** `ad32647` (Phase 2 evidence)
**Branch:** `feat/universal-gps-tracking`
**Scope:** close the remaining operational gaps without deploying, without applying the pending migration, and without paid dependencies. All database work used disposable PostgreSQL 17.11 + pgvector clusters; Ollama stayed local.

---

## 1. Repository state (verified)

| Check | Result |
|---|---|
| HEAD before Phase 3 | `ad32647` (Phase 2 commit) |
| Pre-existing owner work | 4 modified tracked files + 124 untracked docs preserved, never staged |
| Pending AI migrations | embeddings `20261211000000`, memory/escalation/ingestion `20261214000000`, knowledge documents `20261215000000` |
| Hosted Supabase writes | **none** |
| Deployments / pushes | **none** |

---

## 2. Item 1 — Migration approval and execution

**Verdict: BLOCKED — awaiting explicit owner target confirmation and approval.**

- Prepared [PHASE3_MIGRATION_APPROVAL_PACKAGE.md](</Users/aa/Downloads/bookourspace-react/docs/ai/PHASE3_MIGRATION_APPROVAL_PACKAGE.md>) with exact SHA-256 hashes, promotion mechanics, rollback plan, post-apply checklist and the verified gate refusal.
- Verified the R-6 gate refuses the AI migrations because they live outside the deployed pending set and no `R-6-migration-approvals.json` exists:
  ```text
  FAIL  Requested migration is pending … not in the current pending set (13 files)
  RESULT: REFUSED — 1 blocker(s). No migration is authorized.
  ```
- Confirmed the target ref baked into the gate is `obkfgxjzlscungkhbyvq`; **the owner has not confirmed this target for production**, and `npm run migration:preflight` correctly requires an explicit approved target (`PREFLIGHT_TARGET_REQUIRED`).
- Re-ran the migration security review with the new document migration: **PASS, 17/17 checks**, transactional rollback leaves zero objects, owner-scoped RLS/grants intact, SECURITY DEFINER functions keep `search_path=''` (`docs/ai/PHASE2_MIGRATION_REVIEW_RESULTS.json`).
- Hosted Supabase remains untouched; nothing was applied.

**Owner action required:** confirm target + window, promote files into `supabase/migrations` with manifest/hash updates, create the R-6 approval record, then run the gate per file immediately before applying.

---

## 3. Item 2 — Reliable scheduled worker invocation

**Verdict: PASS (runner implemented and tested; host scheduler installation remains an owner ops action).**

New bounded maintenance entrypoint: `scripts/phase3-ai-maintenance-runner.mjs` (`npm run ai:maintenance`), backed by `src/server/ai/aiMaintenance.ts`.

- Reuses only existing, tested operations: `expireStale`, `cleanupExpired`, `recoverStaleProcessing`, one bounded `worker.runOnce`, `cleanupCompleted`.
- Bounded batch (`BOS_AI_MAINTENANCE_MAX_JOBS`, ≤25) and bounded worker concurrency.
- Safety guard: refuses hosted Supabase targets or `NODE_ENV=production` unless `BOS_AI_MAINTENANCE_CONFIRM=1`; failure output uses stable codes only and never prints credentials.
- Test evidence (`tests/ai-maintenance-runner.test.mjs`, **3/3**): real disposable DB run completes the queued listing job, deletes expired conversations, expires stale approvals, recovers an interrupted job; hosted/production URLs are refused without confirmation; an unmigrated database returns `AI_TABLES_NOT_MIGRATED`.

**Cron contract (owner-configured, no new infrastructure):**

```bash
BOS_AI_MAINTENANCE_CONFIRM=1 \
BOS_LISTINGS_DATABASE_URL='postgres://…' \
OLLAMA_BASE_URL='http://127.0.0.1:11434' \
npx tsx scripts/phase3-ai-maintenance-runner.mjs
# every 1–5 minutes; inspect the JSON summary / non-zero exit
```

The existing admin routes remain available for manual runs (`POST /api/ai/knowledge/worker/run`, `/recover`, `GET …/metrics`).

---

## 4. Item 3 — Safe document text extractor

**Verdict: PASS (selected, implemented, verified end-to-end on real PostgreSQL + pgvector).**

- **Selection:** local `pdftotext` (poppler 26.10, already installed) for PDFs; native decoding for `text/plain`, `text/markdown`, `text/html`. No paid API, no upload, no new npm dependency, no OCR.
- `src/server/ai/documentExtractor.ts`: size cap 20 MiB, 200k-char cap, HTML script/style stripping, PDF `%PDF` signature check, `execFileSync` with isolated temp file (no shell), 20 s timeout, 4 MiB output cap, cleanup, stable error codes, and fail-closed `PDF_EXTRACTOR_UNAVAILABLE` when poppler is absent.
- `src/server/ai/documentIngestion.ts`: injected Storage reader (bytes never come from the request body or a DB column), size + SHA-256 checksum verification, chunking (~1200 chars, bounded), 768-d embeddings, transactional idempotent upsert (one document per job id, chunks replaced).
- New reviewed-but-unapplied migration `20261215000000_ai_knowledge_documents.sql`: `ai_knowledge_documents` + `ai_knowledge_document_chunks`, RLS owner-read, service-role DML, HNSW/GIN indexes, `search_ai_knowledge_chunks(...)` with explicit `p_owner` predicate, `security definer`, `search_path=''`, service_role-only execute.
- Server wiring: document jobs read from the private bucket `bos-private-documents` using the existing server secret; without credentials they fail closed (`DOCUMENT_STORAGE_NOT_CONFIGURED`).

Evidence:

| Test | Result |
|---|---|
| `tests/ai-document-extraction.test.mjs` | **5/5** — text/markdown, HTML sanitisation, stable error codes, real PDF extraction (generated with existing `jspdf`), chunk bounds |
| Real DB (`tests/ai-enterprise-db-integration.test.mjs`) | document indexed (768-d chunks), exact retrieval with owner scope, foreign-owner retrieval returns 0, RLS hides documents from the other user, idempotent re-run, checksum mismatch fails closed |

---

## 5. Item 4 — English and Telugu against representative real catalogue data

**Verdicts: English PASS. Telugu PASS (conditional) — measured improvement, not a production-wide claim for broad category discovery.**

Harness: `scripts/phase3-ai-real-catalogue-benchmark.mjs` → `docs/ai/PHASE3_REAL_CATALOGUE_BENCHMARK_RESULTS.json`. Uses the repository's real catalogue fixtures (`src/data/comprehensiveListings.ts`): **181 active listings**, 4 entity types, real titles, descriptions and Telugu titles/subcategories. Real nomic embeddings + pgvector.

| Segment | Cases | Metric | Result |
|---|---|---|---|
| English category discovery | 42 | Recall@5 / Precision@5 / MRR | **0.976 / 0.296 / 0.99** |
| English exact-title lookup | 40 | Hit@5 / MRR | **1.000 / 1.000** |
| English budget queries | 16 | Top-5 within budget | **0.938** |
| Telugu category discovery (glossary-expanded) | 60 | Recall@5 / Precision@5 / MRR | **0.600 / 0.120 / 0.537** |
| Telugu exact-title lookup | 40 | Hit@5 / MRR | **0.975 / 0.797** |
| Unsupported queries | 4 | Answered with evidence | **0** |

Key changes that produced this measurement:

- Expanded deterministic Telugu→English marketplace glossary (~110 terms) in `retrievalPlanner.ts` and applied it **before the first** Telugu embedding (previously only on retry).
- Indexed real bilingual fields (`titleTe`, `descriptionTe`) in listing embeddings and agent text matching.
- Tightened the evidence-sufficiency gate with generic section tokens (`rental`, `service`, `private`, …) so unsupported queries fail closed; synthetic benchmark stayed at Recall@5 0.9898 / unsupported 0 / leakage 0.

**Honest limitation:** broad Telugu category discovery remains weak (Recall@5 0.60, Precision@5 0.12) because `nomic-embed-text` is English-focused. Telugu exact-title/lookup queries are strong (0.975 hit@5). Recommendation before enabling broad Telugu category search in production: evaluate an approved multilingual embedding model in Ollama, or gate Telugu to title/location-style queries. This is an owner decision; no model was downloaded in this phase.

---

## 6. Item 5 — Production configuration, authentication, RLS and rollback

**Verdict: PASS for local configuration/security evidence; production release readiness remains BLOCKED by pre-existing non-AI gates.**

- `scripts/phase3-ai-production-readiness-check.mjs` → `docs/ai/PHASE3_PRODUCTION_READINESS_RESULTS.json`: **PASS, 7/7 checks** on disposable PG:
  - AI optionality: `BOS_ENABLE_LIVE_RAG=0` → AI **503**, core `/api/health` **200**.
  - Missing-migration fail-closed: policy/support still answer with in-memory memory; enterprise escalation **503**; metrics admin endpoint available.
  - Auth: unauthenticated search **401**; user approval attempt **403**; admin approval **200**.
  - Persistent memory: conversation row created on the real database.
- RLS/grants: verified against real roles (`authenticated` read-only own rows; `anon` no grants; service role DML), including document tables.
- Rollback: transactional rollback proof and down-migration plan; no destructive change to core tables.
- Pre-existing release gates re-run read-only: `npm run release:readiness` → **12 PASS, 1 BLOCKED** (GitHub release environment not queried outside approved CI). This blocker is unrelated to the AI work and keeps hosted promotion NO-GO.
- `npm run migration:preflight` refuses without an explicit approved target (by design).

---

## 7. Item 6 — Final production-readiness assessment (no deployment)

| # | Gate | Verdict |
|---|---|---|
| 1 | Migration approval & execution | **BLOCKED** — target/approval not confirmed; gate refuses; nothing applied |
| 2 | Scheduled worker invocation | **PASS** — bounded runner + guard + real-DB tests; scheduler install = owner ops |
| 3 | Document text extractor | **PASS** — pdftotext selection, safe pipeline, real PG/pgvector verification |
| 4 | English retrieval (real catalogue) | **PASS** — category Recall@5 0.976, title hit@5 1.0, budget correctness 0.938 |
| 5 | Telugu retrieval (real catalogue) | **PASS (conditional)** — title hit@5 0.975, MRR 0.797; category Recall@5 0.60 (not production-wide) |
| 6 | Security, auth, RLS, rollback | **PASS** — local evidence; production release gates still blocked externally |
| 7 | Final production readiness | **NO-GO** — no deployment; owner decisions and release blockers remain |

**GO/NO-GO:** **NO-GO for hosted promotion or deployment.** Phase 3 closes the engineering gaps (worker, extractor, real-catalogue evidence, config checks), but the migration requires explicit owner target confirmation and approval, an operational scheduler must be installed, and the pre-existing release-readiness blocker remains. **GO** for the owner to review the approval package and decide on the Telugu embedding strategy.

---

## 8. Validation evidence

```text
npm test                                        → 1049 tests, 1048 pass, 0 fail, 1 env skip
npm run lint                                    → tsc + eslint + Supabase guard PASS
npm run build                                   → PASS
node --test tests/ai-enterprise-db-integration.test.mjs → 8/8 PASS (real PG 17.11 + pgvector)
node --test tests/ai-maintenance-runner.test.mjs        → 3/3 PASS
node --test tests/ai-document-extraction.test.mjs       → 5/5 PASS (incl. real PDF)
npx tsx scripts/phase2-ai-migration-review.mjs          → PASS 17/17
npx tsx scripts/phase2-ai-benchmark.mjs                 → 209 cases, Recall@5 0.9898, unsupported 0
npx tsx scripts/phase3-ai-real-catalogue-benchmark.mjs  → 202 cases (real fixtures)
npx tsx scripts/phase2-ai-runtime-verify.mjs            → 14/14 real Ollama/DB checks
npx tsx scripts/phase3-ai-production-readiness-check.mjs→ PASS 7/7
npm run release:readiness                               → 12 PASS, 1 BLOCKED (pre-existing)
```

## 9. Files changed in Phase 3

| File | Change |
|---|---|
| `docs/ai/pending-migrations/20261215000000_ai_knowledge_documents.sql` (new) | document + chunk schema, RLS, owner-scoped retrieval RPC |
| `src/server/ai/documentExtractor.ts` (new) | pdftotext/native extraction with limits and stable errors |
| `src/server/ai/documentIngestion.ts` (new) | checksum-verified, idempotent chunk indexing |
| `src/server/ai/aiMaintenance.ts` (new) | bounded maintenance orchestration |
| `src/server/ai/ingestionWorker.ts` | document processor branch + readObject option |
| `scripts/phase3-ai-maintenance-runner.mjs` (new) | scheduled runner with production/hosted confirmation guard |
| `scripts/phase3-ai-real-catalogue-benchmark.mjs` (new) | real-fixture bilingual benchmark |
| `scripts/phase3-ai-production-readiness-check.mjs` (new) | AI optionality / auth / RLS / fail-closed checks |
| `src/server/ai/retrievalPlanner.ts` | Telugu glossary (~110 terms), filler removal, generic-token evidence gate |
| `src/server/ai/multiAgentRag.ts`, `ragRepository.ts` | bilingual catalogue fields indexed/matched |
| `src/server/ai/multiAgentSearchApi.ts` | first-pass Telugu expansion |
| `src/server/ai/enterpriseApi.ts` | missing-table/DB failures return 503 instead of 400 |
| `server.ts` | Storage-backed document reader wiring |
| `tests/ai-document-extraction.test.mjs`, `tests/ai-maintenance-runner.test.mjs` (new) | extractor + runner coverage |
| `tests/ai-enterprise-db-integration.test.mjs` | document pipeline / RLS test |
| `package.json` | `ai:maintenance` script |
| `docs/ai/PHASE3_*` (new) + refreshed Phase 2 evidence JSONs | evidence and approval package |

## 10. Remaining blockers (owner decisions)

1. **Migration approval/target** — confirm `obkfgxjzlscungkhbyvq` (or another target), promote the three migrations into the approved package, create R-6 approvals, then apply through the gate. Nothing was applied.
2. **Scheduler installation** — run `npm run ai:maintenance` from the owner's scheduler every 1–5 minutes (worker, retention, expiry, cleanup).
3. **Document-producer contract** — document files must be uploaded to `bos-private-documents` under `knowledge/<user-id>/…` with the matching size/checksum recorded in the ingestion request; server Storage secret required.
4. **Telugu production policy** — broad category Telugu discovery (Recall@5 0.60) needs an approved multilingual embedding model or a scoped UX; exact-title Telugu is already strong.
5. **Pre-existing release blocker** — GitHub release environment query blocked outside approved CI (12 PASS / 1 BLOCKED).
6. No hosted migration execution, no deployment, no credential changes, no paid dependency, no GCP.
