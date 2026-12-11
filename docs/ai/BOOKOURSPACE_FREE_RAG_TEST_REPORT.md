# Free Local RAG Test Report

No production migration, deployment, credential change, or paid API call was performed.

PostgreSQL 17.11 was available locally. pgvector v0.8.1 was compiled and installed against PG17; the PG17 `vector.control` and `vector.dylib` files are present. Docker was unavailable and was not required. Ollama was reachable at `http://127.0.0.1:11434`.

`embeddingProvider.ts` now uses Ollama by default with bounded retries, timeout, model and dimension validation. `localOllama.ts` checks the configured model and performs bounded `/api/chat` inference. The API rejects disabled or unavailable local AI with 503 and never falls back to OpenAI or another cloud provider.

The pre-existing Phase 2 and Phase 4 suites passed 7/7 before this local-provider change. TypeScript still reports four pre-existing unrelated diagnostics. The disposable PG17 migration and Ollama probes are recorded only after the requested models complete downloading; no live success is claimed before those checks execute.
