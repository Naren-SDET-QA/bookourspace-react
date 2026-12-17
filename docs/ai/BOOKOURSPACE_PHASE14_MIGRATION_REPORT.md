# Phase 14 Migration Report

The reviewed migration remains at `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql` and was not applied to hosted production or a Supabase stack.

Previously verified standalone disposable PostgreSQL evidence covers the 768-dimensional vector, pgvector 0.8.1, HNSW/GIN indexes, service-role-only grants, security-definer RPC, active-listing filter, and draft exclusion. A complete local Supabase reapplication, rollback, and Supabase-role/RLS verification is blocked by Docker unavailability.

No production migration package or hosted schema was changed.
