# BookOurSpace Phase 30 — Architecture Decisions

## Approved owner decisions

1. **Backend architecture — APPROVED:** Node.js/Express is the canonical application backend. Supabase provides PostgreSQL, Auth, and Storage. Supabase Edge Functions are not required by the current architecture.
2. **Storage deletion — APPROVED:** Option A. Application-level Storage deletion is prohibited. No deletion endpoints or user-facing deletion actions may be introduced without a new owner decision.

Repository evidence supports these decisions: `server.ts` and `src/server/*` own the application routes, and no required Supabase Edge Function source or active caller was identified. Storage has upload/download flows, but no application deletion caller or user-facing delete workflow. Existing denial policies remain unchanged.
