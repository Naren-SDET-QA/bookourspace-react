# BookOurSpace Phase 49 — Durable PostgreSQL Session Revocation

Date: 2026-11-29  
Scope: read-only architecture/design audit of `/Users/aa/Downloads/bookourspace-react`

## Executive summary

**PRODUCTION NO-GO.** The checkout does not implement durable PostgreSQL-backed application-session revocation. HMAC session verification is cryptographically sound locally, but production logout currently records a signature only in a process-local `Set`; a second Express instance and a restart do not share that state. No application, migration, manifest, test, tracker, hosted Supabase, role, grant, RLS policy, deployment, or production resource was changed in Phase 49.

The safe design is a server-only PostgreSQL revocation ledger accessed through a narrowly scoped server abstraction. Implementation is **not approved by the available evidence** because production schema ownership, grant/RLS shape, retention, cleanup authority, and outage semantics are not owner-approved. This report therefore records the design and approval boundary only; it does not guess or create a production migration.

The LOGIN incident remains exactly **`POSSIBLE WRITE — UNRESOLVED`**.

## Checkout identity and preserved dirty state

Baseline was recorded before inspection:

| Item | Result |
|---|---|
| Git root | `/Users/aa/Downloads/bookourspace-react` |
| Branch | `feat/universal-gps-tracking` |
| HEAD | `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0` |
| Existing modified tracked entries | 43 |
| Existing untracked entries | 38 |
| Existing non-ignored dirty/untracked total | **81** |
| Existing ignored entries observed | 42 |
| Phase 48 report | Present: `docs/release/BOOKOURSPACE_PHASE48_SECURITY_ARCHITECTURE_RECONCILIATION.md` |
| Existing trackers | `BOOKOURSPACE_MULTI_AGENT_COMPLETION_TRACKER.md`, `BOOKOURSPACE_REACT_COMPLETION_TRACKER.md` |

The 81 pre-existing entries were preserved byte-for-byte as far as this task was concerned. This new report is the only new entry from Phase 49; after report creation the expected non-ignored total is 82 (43 modified tracked, 39 untracked). No reset, clean, stash, checkout, rebase, cherry-pick, overwrite, delete, commit, push, deploy, linked Supabase CLI command, or copy from `bookourspace-aistudio` was performed.

## Current architecture

### Session creation, verification, expiry, and logout

- `server.ts` signs a JSON claims payload with HMAC-SHA256 using the domain-separated `SESSION_TOKEN_V2` key. The token is `<base64url payload>.<64-hex signature>`.
- Claims include user identity, role, issue time, and expiry. Verification rejects missing/malformed tokens, invalid HMACs, invalid claims, future issue times beyond the tolerance, and expired tokens.
- In production, verification checks `REVOKED_SESSION_SIGNATURES`, a module-local `Set<string>` in `server.ts`.
- In non-production, verification reads `store.revokedTokens` from the compatibility JSON store.
- Logout accepts the token header and records its signature. Production adds it to the process-local set; non-production writes the JSON compatibility store.
- Logout is currently idempotent in the response path, but production persistence is neither shared across instances nor restart durable.
- A valid token is not inserted into any revocation store during verification. The current code also does not prevent a forged/expired/malformed token from being considered by the logout handler before a durable ledger exists; the proposed implementation must do so.

### PostgreSQL pool and transaction architecture

- `src/server/postgresPool.ts` owns the validated shared `pg.Pool` selected by `BOS_LISTINGS_DATABASE_URL`.
- Remote targets require the existing production persistence policy and TLS handling; loopback is reserved for local/test use.
- Startup checks connectivity and required relations/columns, retries only bounded transient failures, and fails closed on unavailable or outdated PostgreSQL.
- Repository transactions acquire a pooled client, use transaction-local role switching (`anon`, `authenticated`, or narrowly server-authorized `service_role`), propagate `request.jwt.claim.sub`, `request.jwt.claim.role`, and `request.jwt.claims`, then release the client.
- Existing production routes reject unavailable required persistence with controlled 503 responses. Production JSON compatibility fallback is explicitly disabled.

### RLS, grants, and service-role boundary

The migration set contains extensive RLS, explicit revokes, narrowly scoped grants, private functions, and server-only `service_role` operations. Local source inspection confirms the pattern, but hosted catalog state, deployed grants, and migration parity are not verified. No hosted role or grant was inspected or changed.

## Proposed design (not implemented)

### Ledger shape

The owner-approved local/production migration should define a private, append-only ledger equivalent to:

```sql
private.application_session_revocations (
  token_signature_hash bytea primary key,
  revoked_at timestamptz not null,
  expires_at timestamptz not null,
  check (expires_at > revoked_at)
)
```

The hash must be a server-side cryptographic digest of the verified HMAC signature (for example SHA-256 over the 64-hex signature with a separately documented domain label). Raw session tokens and raw signatures must never be stored. `expires_at` is copied from the verified session claims and is bounded by the application’s maximum session lifetime.

### Access abstraction

The preferred abstraction is a private table with server-only access through one narrowly scoped, parameterized RPC or an equivalent server repository method. The public table must not be directly readable or writable by `anon` or `authenticated`. If an RPC is selected, it must accept only the hashed signature plus timestamps after server-side validation, return no ledger rows, and have explicit `EXECUTE` grants only to the server identity. A direct server transaction is acceptable only if its role/grant ownership and pool role switching are explicitly approved.

### Required behavior

- Verification must be asynchronous and fail closed: valid HMAC plus non-expiry is insufficient until the ledger lookup succeeds and finds no active row.
- Logout must first cryptographically validate the token, claims, and expiry. Invalid, expired, malformed, or forged input must return the existing safe logout behavior without creating a row.
- Insertion must be idempotent via the signature-hash primary key or an equivalent `INSERT ... ON CONFLICT DO NOTHING` contract.
- Cleanup must be bounded (for example, a small fixed batch ordered by `expires_at`) and delete only rows with `expires_at <= now()`. Cleanup failure must not weaken verification or logout safety.
- PostgreSQL outage, timeout, permission error, missing schema, or ambiguous result must reject protected-session verification and fail logout closed according to an owner-approved HTTP/error contract. No JSON, memory, cache, or process-local fallback is permitted in production.
- Unrelated valid sessions must continue to verify because the key is the token-signature hash, not the user ID.

### Retention and outage decisions requiring owner approval

The following are intentionally unresolved rather than guessed:

1. Canonical schema owner: `private` versus another existing schema.
2. Direct server table access versus narrowly scoped RPC, and the exact server database identity.
3. Production migration ordering, rollback, and manifest/checksum updates.
4. Exact `anon`, `authenticated`, `service_role`, and server-role grants/RLS posture.
5. Maximum retention and cleanup batch/trigger/schedule policy.
6. Exact fail-closed status/body for verification and logout during outage.
7. Whether existing session TTL is authoritative or must be shortened before ledger rollout.
8. Whether deployment is atomic so all instances switch to the asynchronous shared-store verifier together.

Until these are approved, no production-shaped migration or application implementation is safe to add.

## Implementation changes

None. The task’s local-only authorization does not resolve the missing owner decisions above, and no disposable schema/test setup was created because doing so would establish unapproved production contracts and would require modifying additional files. The existing process-local revocation behavior remains unchanged.

## Test and command evidence

### Commands executed in Phase 49

```text
git rev-parse --show-toplevel
/Users/aa/Downloads/bookourspace-react

git branch --show-current
feat/universal-gps-tracking

git rev-parse HEAD
6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0

git status --porcelain=v1
43 modified tracked entries; 38 untracked entries

git status --short | awk ...
tracked_changed=43 untracked=38 total=81
```

Read-only inspection covered Phase 48, both trackers, `server.ts`, `src/server/postgresPool.ts`, repository transaction modules, relevant migrations, and session/security tests. No PostgreSQL instance was started or connected to in Phase 49.

### Evidence classification

| Evidence class | Phase 49 result |
|---|---|
| Local unit/static tests | Not rerun; prior Phase 48 report records 42 passing local authorization/security checks. |
| Local API tests | Not rerun; prior Phase 48 report records passing local API/security tests. |
| Disposable PostgreSQL tests | **Not executed in Phase 49**; durable ledger is not implemented. |
| Browser E2E | Not executed in Phase 49; no cross-instance browser proof exists. |
| Hosted verification | **Not performed and not authorized.** |
| Production verification | **Not performed.** |

The required two-instance, restart, outage, cleanup, and concurrent-logout tests therefore have no Phase 49 pass evidence. Local evidence must not be represented as hosted or production verification.

## Unresolved risks

- Production logout remains instance-local and is lost on restart.
- Making verification asynchronous touches the shared auth guard and every protected route; partial rollout could create inconsistent behavior across instances.
- Hosted migration history, RLS, grants, deployed secrets, pooler behavior, and service-role boundaries remain unverified.
- The unresolved LOGIN incident may affect confidence in any hosted role/grant assumption; it is unchanged.
- Cleanup scheduling and ledger growth are unowned until retention is approved.

## Rollback considerations

No implementation was made, so no rollback was required. For a future approved rollout, rollback must be an owner-reviewed deployment/migration plan: preserve the ledger rows, stop cleanup, keep the fail-closed behavior explicit, and do not silently revert to JSON or process-local revocation. A schema rollback must not drop the ledger while any deployed instance can query it.

## Production-readiness verdict

**PRODUCTION NO-GO.** Durable PostgreSQL revocation, hosted verification, production verification, and the LOGIN incident resolution are not established. The incident status remains exactly **`POSSIBLE WRITE — UNRESOLVED`**.
