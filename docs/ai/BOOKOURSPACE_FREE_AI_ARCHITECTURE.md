# BookOurSpace Free AI Architecture

The live AI path is local-only. Ollama serves `nomic-embed-text` for 768-dimensional embeddings and `qwen2.5:3b` for grounded response generation. PostgreSQL 17 with pgvector stores and searches listing vectors. Missing Ollama models or an unavailable local server returns HTTP 503; there is no paid-provider fallback.

Existing typed agents, authorization filtering, source references, conversation state and the pgvector migration remain the system of record. The LLM receives only the query and already-authorized source summaries; it cannot confirm bookings, payments, or availability.

Configuration: `BOS_ENABLE_LIVE_RAG=1`, optional `OLLAMA_BASE_URL`, `OLLAMA_EMBED_MODEL`, `OLLAMA_LLM_MODEL`, and `OLLAMA_EMBED_DIMENSIONS=768`.

The embedding migration is aligned to Ollama's 768-dimensional `nomic-embed-text` output. The security-definer similarity expression explicitly qualifies the pgvector cosine-distance operator so it works with an empty search path.
