# BookOurSpace — Supabase Auth Frontend Migration Plan

Status: owner review required; no live cutover performed.

## Safe migration sequence

1. Confirm the production Supabase project and Auth provider configuration.
2. Keep existing users and `profiles.id = auth.users.id`; do not create replacement accounts.
3. In a feature-flagged build, use the existing Supabase client session access token for API `Authorization: Bearer` headers.
4. Keep the legacy `bos_session_token_v1` path as a read-only compatibility fallback until all required routes accept Supabase JWTs and session revocation is verified.
5. On `SIGNED_OUT`, clear both client representations and device-token ownership through the existing authenticated removal path.
6. Validate customer, provider, admin and super-admin roles from server-side `profiles`/RLS; never trust local role state.
7. Run negative cross-user tests before enabling the flag for any cohort.
8. After a successful observation window, disable legacy login issuance and remove legacy fallback in a separately approved change.

## Invariants

- Existing `auth.users`, profile IDs, role values and account status remain unchanged.
- Access tokens are never persisted in application-owned tables or sent to Cloudflare Pages secrets.
- API mutations require Supabase JWT verification and existing RPC/RLS authorization.
- Refresh, expiry, logout and account switching must invalidate the prior subject before the next subject is used.
- No migration, user mutation or hosted Auth setting change is part of this plan.

## Owner gates

- Production project/ref and Auth provider confirmation.
- Approved rollout flag and rollback owner.
- Approved disposable accounts for every role.
- Evidence for refresh, expiry, logout, account switch, RLS denial and legacy-token fallback behavior.
