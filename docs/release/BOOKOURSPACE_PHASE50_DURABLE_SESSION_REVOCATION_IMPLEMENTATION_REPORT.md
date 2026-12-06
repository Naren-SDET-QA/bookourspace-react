# BookOurSpace Phase 50 — Durable PostgreSQL Session Revocation Implementation

Date: 2026-11-29  
Scope: approved local implementation and disposable PostgreSQL verification in `/Users/aa/Downloads/bookourspace-react`

## Verdict

**PRODUCTION NO-GO.** Phase 50 implemented the approved local PostgreSQL revocation boundary, but complete two-instance Express/restart evidence and all hosted/production evidence are not established. The LOGIN incident remains exactly **`POSSIBLE WRITE — UNRESOLVED`**.

## Approval record

The owner confirmed “yes go ahead” after the Phase 49 approval gate. This was treated as approval for the Phase 49 proposed defaults:

1. A private PostgreSQL ledger owned by the application/database migration boundary.
2. A server-only repository abstraction using the existing PostgreSQL pool and `service_role` transaction-local switching.
3. No direct `anon` or `authenticated` access; only the server role may use the ledger, with RLS policy coverage.
4. Bounded expired-row cleanup, fail-closed verification/logout on database errors, idempotent revocation, and no JSON/process-local production fallback.

These approvals authorize local/disposable implementation only. They do not authorize hosted Supabase access, linked CLI commands, production deployment, role inspection, or production migration application.

## Checkout identity and preserved state

Baseline was captured before implementation:

| Item | Result |
|---|---|
| Git root | `/Users/aa/Downloads/bookourspace-react` |
| Branch | `feat/universal-gps-tracking` |
| HEAD | `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0` |
| Existing modified tracked entries | 43 |
| Existing untracked entries | 38 |
| Existing dirty/untracked total | **81** |
| Phase 49 report | Present before implementation |
| Phase 50 report | Absent before implementation; created by this phase |

All existing entries were preserved. Required changes were limited to the server revocation integration, its repository, one new migration, the existing local migration manifest/checksum inventory, and this report. No reset, clean, stash, checkout, rebase, cherry-pick, unrelated deletion, commit, push, deploy, hosted Supabase operation, linked Supabase CLI command, or `bookourspace-aistudio` copy was performed.

## Implementation

### New server repository

Added `src/server/sessionRevocationRepository.ts`:

- Hashes the HMAC signature with a domain-separated SHA-256 digest.
- Never stores raw tokens or raw signatures.
- Uses the existing pool, transaction boundaries, `SET LOCAL ROLE service_role`, and a private search path.
- Provides lookup, idempotent revoke, and bounded cleanup methods.
- Propagates database failures to the caller rather than falling back.

### New migration

Added `supabase/migrations/20261129100000_application_session_revocations.sql`:

- Creates `private.application_session_revocations`.
- Stores `token_signature_hash`, `revoked_at`, and `expires_at`.
- Uses a primary key for logical idempotency.
- Enables and forces RLS.
- Revokes table access from `public`, `anon`, `authenticated`, and the default `service_role` grant, then grants only the required server-role access and a server-only RLS policy.
- Does not create or alter LOGIN roles.

The local manifest/checksum inventory was refreshed and verified. No hosted migration was applied.

### Express integration

In production, after JSON parsing and before application routes:

- Valid cryptographically signed, unexpired tokens are checked against PostgreSQL before route handlers run.
- A revoked token receives `401 UNAUTHORIZED_SESSION`.
- A revocation-store error receives `503 SESSION_REVOCATION_UNAVAILABLE`.
- Logout is excluded from the lookup middleware so repeated logout remains idempotent.
- Logout validates the HMAC and expiry before inserting the hashed signature.
- Invalid, malformed, forged, or expired tokens do not create ledger rows.
- Logout uses `ON CONFLICT DO NOTHING` and starts bounded best-effort cleanup.
- Production has no JSON or process-local fallback for revocation.

## Schema, RLS, grants, retention, and outage behavior

| Concern | Local implementation |
|---|---|
| Raw token storage | None; only domain-separated SHA-256 signature hash |
| Identity key | `token_signature_hash` primary key |
| Expiry | `expires_at` copied only from a verified token |
| Revocation time | `revoked_at` server-generated |
| Client roles | No direct table access for `anon` or `authenticated` |
| Server role | `service_role` schema/table grant plus RLS policy |
| Cleanup | Maximum 100 rows per invocation; only `expires_at <= now()` |
| Outage | Valid-session verification and logout fail closed with 503 |
| Fallback | None in production; no JSON or process-local lookup |

The exact hosted grants, role membership, migration history, and production behavior remain unverified.

## Commands and results

```text
git rev-parse --show-toplevel
/Users/aa/Downloads/bookourspace-react

git branch --show-current
feat/universal-gps-tracking

git rev-parse HEAD
6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0

git status --porcelain=v1
43 modified tracked entries; 38 untracked entries; total 81 before implementation

npx tsc --noEmit
PASS

node supabase/tests/migration_manifest.mjs --write
manifest written: 85 migrations + baseline; checksum inventory refreshed

node supabase/tests/migration_manifest.mjs
PASS manifest verified: baseline + 85 migrations, unique versions, sha256 match

git diff --check
PASS
```

## Test evidence classification

### Disposable PostgreSQL tests — executed

Against a uniquely named loopback database, created and dropped for this phase:

- Migration applied successfully.
- Repeated insertion of the same hash produced `idempotent_rows=1`.
- Unauthorized disposable role read was denied.
- Unauthorized disposable role insert was denied.
- Migration and access contract passed.
- A repository probe against an unavailable loopback port produced `outage_fail_closed=PASS`.

### Local unit/static tests — executed

- TypeScript compilation passed.
- Migration manifest and checksum validation passed.
- Diff whitespace validation passed.

### Local API tests — not complete

The application’s production startup requires the checkout’s full disposable schema and repository set. The available local server was not started as two independent production Express instances for this phase, so no API result is claimed for cross-instance behavior.

### Browser E2E — not executed

No browser E2E was run for this phase.

### Hosted verification — not performed

Hosted Supabase was not contacted. Hosted migration history, RLS, grants, pooler behavior, and deployed secrets remain unknown.

### Production verification — not performed

No deployment or production request was made.

## Required evidence not yet established

The following required tests remain open and must be run against the fully provisioned disposable application schema before any release decision:

- Valid session accepted by two independent Express instances.
- Logout on instance A rejected by instance B.
- Rejection survives instance B restart.
- Expired/malformed/forged tokens create no rows.
- Unrelated valid sessions remain accepted through both instances.
- Cleanup removes only expired rows.
- Concurrent logout creates one logical revocation.
- End-to-end database outage behavior through HTTP.
- Proof that production code cannot use JSON or process-local fallback.

## Rollback considerations

No hosted rollback was performed. A future rollback must be deployment-coordinated: keep the ledger while any instance can query it, stop cleanup before schema removal, and never fall back silently to JSON or process-local revocation. The local migration can be excluded from a disposable database by recreating that database; no hosted migration rollback is authorized by this report.

## Unresolved risks

- Full two-instance and restart evidence is missing.
- The server’s existing synchronous route-level verifier remains alongside the new async middleware; the middleware ordering must remain invariant.
- Hosted role membership, grants, RLS, migration parity, and deployment configuration are unverified.
- The LOGIN incident remains **`POSSIBLE WRITE — UNRESOLVED`**.

## Final production-readiness verdict

**PRODUCTION NO-GO.** Local implementation and limited disposable PostgreSQL contract evidence pass. Hosted and production evidence do not exist, and the complete two-instance/restart API proof remains open.
