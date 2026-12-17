# Phase 12 AI Migration Review

## Migration

`docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql`

## Review findings

- Table is additive, keyed by `listing_id`, and cascades with the listing.
- `vector(768)` matches Ollama `nomic-embed-text`.
- Content hash, model, dimensions, indexed/updated timestamps, and tsvector are present.
- HNSW cosine and GIN indexes are declared.
- RLS is enabled; table reads and RPC execution are revoked from `public`, `anon`, and `authenticated`, and granted to `service_role`.
- RPC is `SECURITY DEFINER`, sets `search_path = ''`, explicitly qualifies the pgvector cosine operator, filters `l.status = 'active'`, and supports section/city filters.
- RPC result count is bounded to 50 and source references are derived from listing IDs.

## Approval checklist

- [ ] Supabase/PostgreSQL owner confirms pgvector extension policy and version compatibility.
- [ ] Security owner reviews service-role-only indexing/RPC access and SECURITY DEFINER behavior.
- [ ] Data owner confirms listing payload fields used for city, area, price and source references.
- [ ] Release owner approves additive migration, index build impact, rollback/disable procedure, and re-indexing plan.
- [ ] Staging migration and RLS/RPC checks pass before production approval.

The migration was not applied to production or moved into the production package.
