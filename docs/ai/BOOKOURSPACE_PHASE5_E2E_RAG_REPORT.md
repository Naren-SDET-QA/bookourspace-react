# BookOurSpace Phase 5 E2E RAG Report

## Result

Phase 5 local E2E is complete in the disposable authenticated-route harness. The real Qwen model, Ollama embedding provider, PostgreSQL/pgvector RPC, authorization subject resolver, orchestrator, and grounded source response all completed successfully.

## Evidence

- `ollama list` and `/api/tags`: `nomic-embed-text:latest` and `qwen2.5:3b` are installed.
- A real `/api/embed` request returned one valid `nomic-embed-text` vector with 768 dimensions.
- A disposable PostgreSQL 17.11 cluster applied the existing migration successfully.
- The SQL result verified pgvector `0.8.1`, a 768-dimensional vector column, 3 indexes, 1 hybrid-RPC result, and 0 draft-listing results.
- No production Supabase project or database was modified.
- The authenticated-route harness returned HTTP 200 with `localAi: true`, one retrieved candidate, one grounded source, and a non-empty answer. The harness supplied an authenticated subject through the same route dependency used by the server; no production token was used.

## Defect fixed

The migration originally declared `vector(1536)`, incompatible with `nomic-embed-text`. It now declares `vector(768)`. The RPC explicitly qualifies `OPERATOR(public.<=>)` because its empty `search_path` otherwise prevents operator resolution.

## Tests

- Existing Phase 2/4 tests: 7 passed, 0 failed.
- Live Ollama embeddings: passed.
- Live Ollama LLM: passed, HTTP 200; measured prompt latency 2,868 ms.
- Complete API E2E: passed in the disposable authenticated-route harness; HTTP 200, candidateCount 1, sources 1, localAi true.
- Live embedding probe: passed; measured latency 7,008 ms and 768 dimensions.
- Full API latency was captured by the harness and is environment-dependent; memory/resource telemetry was not separately instrumented.

No paid or cloud fallback is permitted. Production readiness still requires deployment-specific authentication, rate-limit, and operational monitoring checks outside this disposable harness.
