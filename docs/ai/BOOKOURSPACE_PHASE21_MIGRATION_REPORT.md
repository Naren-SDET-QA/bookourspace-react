# Phase 21 — Migration Report

The complete manifest was applied to the disposable local PostgreSQL container through its Docker-local socket:

- Baseline: applied.
- Manifest migrations: 93/93 applied.
- Ledger rows: 94 including baseline.
- Public tables observed: 94.
- PostgreSQL: 17.6.
- `vector` extension: present.
- `ai_listing_embeddings`: present with `vector(768)`.
- Indexes on AI table: 3, including HNSW vector and GIN keyword indexes.
- `search_ai_listing_embeddings`: present as `SECURITY DEFINER`.
- Pending AI migration: applied successfully.

The repository manifest independently passed its baseline-plus-93 verification before application. No hosted migration was executed.
