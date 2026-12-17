# Phase 13 Local Browser / Production Backend Isolation

## Implementation

The shared Supabase resolver now accepts an explicit local-mode signal and rejects the known production project reference `obkfgxjzlscungkhbyvq` when running local Vite/Capacitor development. Rejected configuration clears the project URL and key, so the shared browser client is `null`; Auth, Storage, database, and Edge Function calls cannot initialize through that client.

Loopback Supabase is still accepted when explicitly configured. Missing local Supabase configuration remains disabled with no fallback. Production builds (`MODE=production`, `DEV=false`) retain explicit production target resolution.

No environment file, credential, hosted project, migration, or production resource was modified.

## Verification

`tests/local-supabase-isolation.test.mjs` proves local production rejection, loopback acceptance, missing-backend fail-closed behavior, production-build preservation, and a mocked network boundary with zero production calls.

This protects the browser client boundary. Local PostgreSQL/pgvector and Ollama remain independent local services.
