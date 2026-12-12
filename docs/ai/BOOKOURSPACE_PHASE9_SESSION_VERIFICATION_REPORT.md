# Phase 9 Session Verification Report (updated by Phase 8 execution)

## Local evidence

- AI route: missing token → 401; malformed token → 401; expired token → 401.
- Valid customer token + RAG disabled → 503 `LIVE_RAG_DISABLED` (auth passed).
- Logout the same token → 200; reuse after logout → 401
  `AUTHENTICATION_REQUIRED`.
- Cross-subject conversation ID reuse → 403 `CONVERSATION_FORBIDDEN`, no state
  leak.
- AI route runs after the shared revocation middleware and checks the profile
  is `active`.

## Still open

No real Supabase hosted access token, hosted revocation ledger, account-switch
test, proxy/CSRF/WAF behavior or deployed RLS execution. These require the
approved staging environment.
