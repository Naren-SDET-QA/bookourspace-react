# Phase 15 Local Supabase Report

## Executed evidence

- Local `/auth/v1/health`: HTTP 200.
- Local `/rest/v1/`: HTTP 200.
- Local database: PostgreSQL 17.6 in the Supabase container, pgvector 0.8.2.
- Database, Kong, Auth and Storage containers reported healthy.
- Two disposable local signup requests returned HTTP 200.
- Anonymous REST read of `ai_listing_embeddings` returned HTTP 401.
- The AI migration was applied, the embedding table dropped in the disposable database, and the migration reapplied successfully.

Generated local keys were not printed or persisted. No environment file was overwritten. No production project was contacted.

## Limitation

The standalone project was initialized in `/tmp` and is not connected to the repository's hosted project link. Existing repository migrations were not bulk-applied; only the reviewed AI migration and minimal disposable listings table were used.
