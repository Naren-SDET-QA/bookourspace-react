# BookOurSpace Phase 5 — OAuth Test Evidence

## Local/mock evidence

**LOCAL TEST ONLY:** browser tests cover Google authorize URL construction, popup fallback to full-page redirect, callback return routing, guest protection, role-boundary behavior and synthetic verified OAuth results. Native tests cover strict callback URL parsing and error/code handling. Source guards fail closed for missing, mismatched or secret Supabase keys.

Session and authorization tests cover signed local sessions, protected routes, unauthorized access and session revocation contracts. These local HMAC/synthetic sessions are not hosted Google sessions.

## Missing real-provider evidence

- Successful Google login against the approved Supabase project.
- Invalid/cancelled/expired OAuth callback against the provider.
- Real session persistence across reload and logout.
- Real session revocation/invalidation after logout or account closure.
- Provider-console callback and allowed-origin audit.
- Authorized QA account and role provisioning evidence.

## Safe verification plan

Owner supplies a non-production QA account and confirms exact origin/callback settings. Run one approved login, callback, reload, logout and protected-route-negative journey. Capture timestamps/statuses only; never capture tokens, cookies or secrets. Stop on redirect mismatch or unexpected role elevation.

Classification: local coverage **VERIFIED as local test only**; real-provider evidence **BLOCKED**.

