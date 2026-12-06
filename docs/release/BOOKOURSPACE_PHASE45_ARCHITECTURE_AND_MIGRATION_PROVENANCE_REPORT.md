# BookOurSpace Phase 45 — Architecture and Migration Provenance Report

Date: 2026-11-29

## Executive result

Both Phase 44 blockers now have technically supported next-step paths, but neither is authorized for implementation in this phase. Production remains **NO-GO**.

- Session revocation: the current production mechanism is process-local. A PostgreSQL-backed revocation ledger is the only supported option found in this checkout, but it requires an approved schema/RLS/grant contract and implementation authorization.
- Migration provenance: both unlisted migrations are tracked and were introduced together by commit `c8957a4`, but the pinned manifest/checksum inventory predates them. Existing manifest entries and checksums are internally consistent; the verifier fails because the directory has two additional files. No re-pin was performed.

## Checkout and Git evidence

- Repository: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Remote: `origin https://github.com/Naren-SDET-QA/bookourspace-react.git`
- Worktree: heavily dirty with pre-existing modifications and untracked files; preserved unchanged.
- No hosted commands, destructive Git commands, migration writes, manifest writes, or source/test changes were performed.

The Phase 43 report and tracker are present. The referenced Phase 39 report and `tests/role-access-matrix.e2e.test.mjs` were not found in this checkout or the inspected local worktree search paths.

## Session architecture

### Current flow

1. The server signs an application HMAC token containing user identity, role, issue time and expiry.
2. Request verification validates the token shape, signature, role and expiry.
3. In production, revoked signatures are checked only in the module-level `REVOKED_SESSION_SIGNATURES` set.
4. Production logout inserts the signature only into that in-memory set.
5. The JSON `revokedTokens` compatibility store is used only outside production and is explicitly excluded from production verification.
6. The server already has a shared PostgreSQL pool abstraction and transaction helpers for application data, but no existing table/RPC represents application-token revocations.
7. `auth.sessions` is referenced by the account-closure SQL routine to revoke Supabase refresh sessions. It is not compatible with arbitrary application HMAC signatures and must not be repurposed without an authoritative design.

### Multi-instance implication

Instance A can reject a logged-out token while instance B, with a separate process-local set, can still accept the same cryptographically valid token. This is the exact unresolved cross-instance gap. Local single-process logout tests do not establish multi-instance behavior.

## Supported implementation options

### Option 1 — PostgreSQL-backed revocation ledger (recommended)

Add a narrowly scoped server-only table or RPC-backed ledger keyed by a hash of the token signature, with `revoked_at`, `expires_at`, and an index/unique key. Logout would insert idempotently; verification would perform a read-only lookup and fail closed when the production database is unavailable. A bounded cleanup job/query would remove rows after expiry. Two independently started Express instances would share the same pool target in the disposable harness.

Security: durable cross-instance invalidation, no raw token persistence, explicit fail-closed behavior. Scope: new schema/RLS/grants or server-only RPC, server wiring, cleanup, and HTTP integration tests. Dependencies: owner approval for schema and privilege design, local disposable migration/test fixture, and production migration/release approval. Risk: a database outage affects authenticated traffic; retention and indexing must be bounded.

### Option 2 — Already-supported shared persistent store

No compatible alternative was found. The repository has PostgreSQL as its durable application store, but no Redis, external cache, session service, or existing revocation abstraction is configured or implemented. Introducing one would expand infrastructure scope and require new credentials/deployment decisions.

Security: potentially sound only with an approved managed store and fail-closed semantics. Scope and dependencies: new infrastructure, configuration, credentials and operational ownership. Status: not available for this checkout.

### Option 3 — Retain process-local revocation with explicit blocker

Keep current behavior unchanged and formally block production multi-instance deployment. Security: logout is effective only on the instance that received it; another instance may accept the token until expiry. Scope: documentation and deployment guard only. Status: safe for preserving current behavior, not acceptable for production readiness.

### Recommendation

Approve Option 1, but only after the owner approves the table/RPC contract, role grants/RLS boundary, hash/retention design, outage behavior, cleanup ownership, and a two-instance disposable test plan. No implementation is authorized by Phase 45.

## Migration provenance

| File | Version | Git status | Introduction evidence | Manifest | Checksum |
|---|---:|---|---|---|---|
| `supabase/migrations/20261127155114_revoke_api_role_truncate.sql` | `20261127155114` | tracked, clean relative to HEAD | commit `c8957a4` (`Harden DEV API-role privileges and security contracts`) | absent from 82-entry manifest | current SHA-256 `06ebf21722df355d218b5080478025a7381fa868fce6ddb73e4fc25a681aa717`; no pinned manifest value |
| `supabase/migrations/20261127170000_business_backfill_review_server_only.sql` | `20261127170000` | tracked, clean relative to HEAD | commit `c8957a4` (`Harden DEV API-role privileges and security contracts`) | absent from 82-entry manifest | current SHA-256 `0801082075e2952b1049fbe15d337ea2c6bddcfa76a43adda4b52470935a9e4e`; no pinned manifest value |

Both files are present in commit `c8957a4`; their introduction commit also contains the manifest files, but the manifest remains at 82 entries. No duplicate migration versions were found. No manifest entry is missing a file. No existing pinned migration checksum differs from its corresponding file; the reported checksum drift is caused by the manifest/checksum inventory not covering the two additional files.

The generator scans every `.sql` file in `supabase/migrations` and therefore does not intentionally exclude these files. It reports the discrepancy because the checked-in manifest and checksum inventory are stale relative to the directory.

## Safe reconciliation path

Do not run `--write` yet. First obtain owner approval identifying whether both migrations belong to the canonical release history. Then:

1. Review their SQL purpose and dependency order.
2. Confirm the migration history owner accepts both versions and the business-backfill approval boundary.
3. Re-pin the manifest/checksum inventory with a review note under the repository write lock.
4. Run the verifier, disposable migration chain, and relevant privilege tests.
5. Independently compare the approved manifest to the intended hosted migration ledger before any hosted operation.

If either file is not approved for the canonical history, the correct action is a separately approved repository-history decision—not deletion, renaming, or checksum manipulation in this phase.

## Local checks executed

```text
node supabase/tests/migration_manifest.mjs
```

Result: exit 1, reporting count `82 -> 84`, the two added files above, and checksum inventory drift caused by that coverage difference.

```text
npx tsx --test tests/google-oauth-auth-contract.test.mjs tests/authentication-security.test.mjs tests/movies-inventory-privacy.test.mjs
```

Result: **32 passed, 0 failed**.

```text
npm run lint
npm run build
```

Both passed. Build emitted only the existing chunk-size advisory.

Phase 44’s disposable PostgreSQL validation remains reproducible evidence and was not rerun because it was already completed against the same unchanged checkout; it passed all recorded local database suites.

## Required approvals and remaining blockers

- Durable session-revocation schema/RPC, grants/RLS, retention and outage policy.
- Two-instance HTTP integration-test authorization and disposable fixture design.
- Migration-history owner decision for both exact unlisted migrations.
- Permission to update the manifest/checksum inventory after review.
- Hosted migration-ledger comparison, hosted verification, backup/PITR restore evidence, billing approval and production release approval.
- LOGIN incident remains exactly `POSSIBLE WRITE — UNRESOLVED`.

## Validation hygiene

`git diff --check`, trailing-whitespace scan and secret-leak scan passed. No application, test, SQL, migration or manifest file was modified.

## Production verdict

**NO-GO.** Phase 45 establishes a supported PostgreSQL design path and exact migration provenance, but implementation and manifest reconciliation remain approval-gated.
