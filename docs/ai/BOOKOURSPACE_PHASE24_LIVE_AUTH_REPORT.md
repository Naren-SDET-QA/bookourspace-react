# Phase 24 — Live Auth Report

## PASS

The actual Node server was started on loopback port 3012 against local PostgreSQL and local Supabase Auth.

- Local session issuance: HTTP 200.
- `/api/auth/me` with valid server session: HTTP 200.
- Missing AI authorization: HTTP 401.
- Malformed AI authorization: HTTP 401.
- Authenticated AI request: HTTP 200 with grounded result.
- Logout: HTTP 200.
- Reuse after logout: `/api/auth/me` HTTP 401.

The server derives identity from its signed session claims. Client body identity was not used. A suspended profile initially surfaced as HTTP 503 due to an error mapping defect; that defect was fixed to return `AUTH_PROFILE_INACTIVE`/403. The 40-test authentication/security suite passed after the fix.
