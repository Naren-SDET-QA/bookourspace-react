# Phase 17 RLS Report

## Static application-policy evidence

The repository migrations define owner-scoped listing/media predicates, published public-media visibility, private profile/document buckets, and service-role-only AI embeddings. The AI migration filters active listings and revokes table/RPC access from browser roles.

`tests/phase17-policy-contract.test.mjs` passed 2/2 policy-contract checks. The earlier local Supabase run also returned HTTP 401 for anonymous access to the embeddings table.

## Status: INCOMPLETE

The complete application migration set was not applied to the temporary stack, so live User A/B listing, conversation, private-record, RPC, and profile-policy assertions were not executed. No policies were weakened.
