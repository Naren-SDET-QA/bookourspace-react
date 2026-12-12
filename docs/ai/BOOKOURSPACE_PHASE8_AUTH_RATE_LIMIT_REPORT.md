# Phase 8 — Authentication and Abuse Protection

## Scope

`POST /api/ai/multi-agent-search` and its interaction with the existing signed
session, PostgreSQL-backed rate limiter and Express middleware order.

## Changes implemented

- Authentication is now checked **before** database/live-RAG checks, so an
  anonymous caller cannot learn infrastructure state.
- The route runs **after** the shared session-revocation middleware.
- The route verifies the subject still has an **active profile**
  (`public.profiles.account_status = 'active'`) before retrieval.
- Per-subject AI rate limit: **30 requests / 60 seconds** with `Retry-After`.
- Request bounds:
  - query ≤ 800 characters (`QUERY_TOO_LONG`)
  - JSON body ≤ 16 KiB (`REQUEST_TOO_LARGE`)
  - `maxResults` clamped 1–20 (route answers use at most 3 sources)
  - filters: city/section ≤ 80 chars, capacity 0–100,000, ≤10 amenities
  - overall deadline 25 s (`AI_TIMEOUT`)
  - in-process concurrency cap 4 (`BOS_AI_MAX_CONCURRENCY`, max 16) → `AI_BUSY`
  - LLM output capped at 220 tokens
- Errors are mapped to safe codes; provider/SQL messages are never returned:
  `AUTHENTICATION_REQUIRED`, `REQUEST_TOO_LARGE`, `QUERY_REQUIRED`,
  `QUERY_TOO_LONG`, `LIVE_RAG_DISABLED`, `AI_TIMEOUT`, `AI_MODEL_UNAVAILABLE`,
  `AI_SERVICE_UNAVAILABLE`, `RETRIEVAL_UNAVAILABLE`, `AI_INVALID_RESPONSE`,
  `AI_BUSY`, `AI_SEARCH_FAILED`, `AUTH_UNAVAILABLE`.
- Prompt-injection text in listing titles is passed only as data; the system
  prompt explicitly forbids following source instructions.

## Evidence

### Token states (local dev server)

```bash
# no token
curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:3011/api/ai/multi-agent-search \
  -H 'Content-Type: application/json' -d '{"query":"wedding hall"}'
# 401

# malformed token
curl ... -H 'Authorization: Bearer invalid.token'   # 401

# expired token (signed locally with the dev HMAC, -60 s expiry)   # 401

# valid customer token, live RAG off
curl ... -H "Authorization: Bearer $TOKEN"          # 503 LIVE_RAG_DISABLED
```

### AI rate limit exhaustion

32 requests with a valid customer subject:

```text
503 x 30 (LIVE_RAG_DISABLED, accepted by the limiter)
429 x 2  (Retry-After: 31)
RateLimit-Limit: 30
```

### Unit tests

```bash
node --test tests/distributed-api-rate-limit.test.mjs
# 9 passed, 0 failed

node tests/run-unit-suite.mjs tests/ai-multi-agent-search-api.test.mjs
# 14 passed, 0 failed
```

Covered: missing/invalid subject, disabled RAG, query/body/filter bounds,
provider failure without leaking `127.0.0.1`/token text, timeout, concurrency
cap, empty retrieval, DB failure, empty LLM output, malformed embedding, recovery
on the next request, prompt-injection source, English/Telugu threshold defaults.

### Revoked session and account switching

```text
valid token → 503 LIVE_RAG_DISABLED (accepted by auth)
POST /api/auth/logout → 200
same token after logout → 401 AUTHENTICATION_REQUIRED
```

A second subject reusing the first subject's `conversationId` receives
**403 CONVERSATION_FORBIDDEN** and no conversation state.

### Recovery wiring

The shared PostgreSQL pool now handles idle-client `error` events. Before this
fix a deliberate PostgreSQL restart raised an unhandled EventEmitter error and
could terminate the API process. The recovery matrix confirms same-pool
reconnection after a disposable PostgreSQL restart.

## Not verified / blockers

- No deployed Supabase/hosted session, expired hosted JWT, revoked hosted
  ledger, proxy/CSRF/WAF or production RLS execution.
- Rate limiter is PostgreSQL-backed per instance; a true 1M-concurrent global
  budget needs an edge/Redis limiter (not in the zero-cost constraint).
- Production RLS for the AI tables is not applied; see Final Readiness.
