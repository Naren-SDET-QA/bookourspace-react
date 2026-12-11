# Phase 8 Authentication and Rate Limit Report

## Evidence

- The server resolves the existing signed session before registering the AI route and the AI route now returns `401 AUTHENTICATION_REQUIRED` when no subject is present.
- Conversation state is subject-isolated and rejects a conversation reused by another subject.
- The existing distributed PostgreSQL limiter runs before the AI route. AI POST requests now receive a dedicated budget of 30 requests per subject per 60 seconds, with HMAC-bucketed identities and no Redis dependency.
- Rate-limit unit/integration checks: 12 passed, 0 failed, including 429/Retry-After, database-failure fail-closed, independent user buckets, and AI-specific policy.

## Production boundary

No deployed session, expired-token, proxy/origin, or production RLS test was executed. The local evidence supports the implementation; it does not prove deployment configuration.
