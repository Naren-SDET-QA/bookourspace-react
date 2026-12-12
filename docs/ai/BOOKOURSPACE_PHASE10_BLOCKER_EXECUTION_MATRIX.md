# Phase 10 Blocker Execution Matrix

| Gate | Exact evidence missing | Local completion | Required owner/input | Pass criterion |
|---|---|---|---|---|
| Sessions | Real Supabase/staging valid, expired, revoked, invalid, switching sessions | Harness and auth tests ready; deployed proof unavailable | Auth/platform owner and disposable project | HTTP outcomes and cross-user isolation recorded |
| Retrieval quality | Approved bilingual labeled corpus across four categories | Schema and scorer added; no labels invented | Product/data owner labels non-sensitive listing IDs | Precision@5, Recall@5, MRR, leakage and constraint metrics reported |
| Full API performance | Cold/warm, 100 sequential, concurrency 1/5/10, CPU/RSS | `scripts/ai-api-load-test.mjs` added; requires running authenticated API | Performance owner supplies local/staging endpoint and test session | p50/p95/p99, errors, timeout, CPU/RSS captured |
| Recovery | Disposable Ollama/Postgres/API restart matrix | Smoke script and procedure ready; no services restarted automatically | Reliability owner approves disposable ports/data | Failure is bounded and recovery returns normal results |
| Physical mobile | Real Android/iOS device session/network/background evidence | Capacitor build/checklist ready | Mobile QA hardware, signing, test account | Login, AI request, interruption, resume and graceful failure pass |
