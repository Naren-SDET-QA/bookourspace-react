# BookOurSpace Phase 7 AI Security Report

## Passed or implemented

- AI requests now fail with `401 AUTHENTICATION_REQUIRED` when no authenticated subject is resolved.
- Conversation state is keyed by server-resolved subject and rejects cross-subject reuse.
- Query length is bounded and retrieval threshold/result count are clamped.
- The pgvector migration uses RLS and service-role-only table/RPC grants; published status is enforced in the RPC.
- The disposable SQL run excluded draft listings.
- Listing descriptions are treated as data by the existing orchestrator; booking/payment actions are outside the AI contract.
- Source and listing fields are rendered without service credentials in the client.
- No paid/cloud AI endpoint was found under `src/server/ai` or the customer panel.

## Not production-verified

Real hosted authentication, CSRF/origin policy, route-specific rate limiting, WAF/proxy behavior, secret scanning, and cross-user tests against deployed Supabase are not available in this local workspace. These are release gates, not assumptions.
