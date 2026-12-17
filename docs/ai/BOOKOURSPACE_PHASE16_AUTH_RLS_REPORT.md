# Phase 16 Auth and RLS Report

## Local evidence

- Two disposable local account signups: HTTP 200 each.
- Login for A and B: HTTP 200 each with access sessions.
- Refresh-token request: HTTP 200.
- Logout: HTTP 204.
- Reuse of logged-out access token: HTTP 403.
- Malformed JWT at local Auth user endpoint: HTTP 403.
- Expired locally signed JWT: HTTP 403.
- Anonymous REST read of protected embeddings table: HTTP 401.

## Limitations

Profile blocked/inactive-account behavior, private conversation RLS, and complete cross-user application-record checks were not executed because repository application migrations were not bulk-applied to the temporary stack. No production accounts or sessions were used.
