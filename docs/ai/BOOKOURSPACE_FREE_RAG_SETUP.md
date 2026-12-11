# Free Local RAG Setup

Prerequisites: Homebrew, PostgreSQL 17, Node.js, and Ollama. Docker is not required.

```bash
brew install postgresql@17 pgvector ollama
ollama serve
ollama pull nomic-embed-text
ollama pull qwen2.5:3b
```

The Homebrew pgvector bottle may target newer PostgreSQL versions. For PostgreSQL 17, compile pgvector v0.8.1 against `/opt/homebrew/opt/postgresql@17/bin/pg_config`, then install it with the same PG_CONFIG. Apply `supabase/migrations/20261211000000_ai_listing_embeddings.sql` only to a disposable local database. Do not use the linked production Supabase project.
