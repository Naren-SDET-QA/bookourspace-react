# BookOurSpace Phase 46 — Manifest and Session Approval Report

Date: 2026-11-29

## Result

The migration manifest was safely corrected by adding exactly the two tracked migration entries identified in Phase 45. No SQL migration was modified or executed. The session revocation store was not implemented; the approval package below is prepared for owner review. Production remains **NO-GO**.

## Manifest correction

Before:

- Migration files: 84.
- Manifest entries: 82.
- Checksum inventory lines: 82.
- Duplicate versions: none.
- Missing manifest files: none.
- Unlisted files: the two migrations below.

Added exactly:

| Order | Version | File | Bytes | SHA-256 |
|---:|---|---|---:|---|
| 84 | `20261127155114` | `supabase/migrations/20261127155114_revoke_api_role_truncate.sql` | 648 | `06ebf21722df355d218b5080478025a7381fa868fce6ddb73e4fc25a681aa717` |
| 85 | `20261127170000` | `supabase/migrations/20261127170000_business_backfill_review_server_only.sql` | 517 | `0801082075e2952b1049fbe15d337ea2c6bddcfa76a43adda4b52470935a9e4e` |

After:

- Migration files: 84.
- Manifest entries: 84.
- Checksum inventory lines: 84.
- Duplicate versions: none.
- All migration files represented exactly once.
- Existing 82 entries and their pinned checksums preserved.
- Historical review note remains an 82-migration attestation; it was not rewritten to misrepresent the prior review.

The migration SQL files were inspected in full and remain byte-for-byte unchanged. Both were introduced by tracked commit `c8957a4` and are correctly ordered after `20261112060000_public_read_admin_helper_isolation`.

## Manifest verification

```text
node supabase/tests/migration_manifest.mjs
```

Result: **PASS** — `baseline + 84 migrations, unique versions, sha256 match`.

```text
node --test tests/migration-dry-run-safety.test.mjs
```

Result: **4 passed, 0 failed**. These tests only inspect/dry-run migration text and do not apply migrations.

No migration was applied by Phase 46. The disposable PostgreSQL validation was run as a pre-existing local test harness and did apply its own temporary database copy; it did not touch hosted or persistent production data.

## Session revocation approval package — not implemented

### Proposed database object

Use a server-only PostgreSQL ledger, for example `private.application_session_revocations`, with:

- `signature_hash bytea` or fixed-length lowercase hex text as the primary key; store a hash, never the raw HMAC signature.
- `revoked_at timestamptz not null default now()`.
- `expires_at timestamptz not null`.
- Optional bounded metadata such as `reason` and `issuer_instance`, subject to PII/logging review.
- Primary-key lookup on `signature_hash`.
- Index on `expires_at` for cleanup.
- Check constraint requiring `expires_at > revoked_at` and bounded maximum lifetime if compatible with token policy.

### Application flow

- Logout verifies only the token shape/signature enough to identify the signature hash; malformed, forged and expired signatures are not inserted.
- Insert is idempotent with `ON CONFLICT DO NOTHING`.
- Every production request verification performs a read-only lookup for the signature hash and rejects a matching active revocation.
- Expired revocation rows are treated as absent only after the token itself has passed normal expiry validation.
- Instance A logout and instance B verification use the same PostgreSQL pool target.
- Restarting instance B does not remove the row or restore the session.

### Roles, grants and RLS

Preferred model: keep the object in a private schema and expose only narrowly scoped server-owned functions, or use a server-only database role with table privileges that cannot be reached by anon/authenticated clients.

Required decisions:

- Whether the application’s current PostgreSQL service role may insert/read this ledger, or whether a dedicated server role/RPC is required.
- Explicitly deny anon and authenticated direct table access.
- If RLS is enabled, deny client roles and permit only the approved server path; service access must be tested for least privilege.
- No client-facing RPC should accept an arbitrary signature hash or allow enumeration.

### Cleanup and failure behavior

- Cleanup should delete only rows whose `expires_at` is safely in the past, in bounded batches, using an approved scheduled server task or maintenance operation.
- Cleanup failure must not restore access; rows remain until a later cleanup.
- Production database unavailability during verification must fail closed for protected requests with a controlled 503-style response, without JSON-store or process-local fallback.
- Logout database failure must report failure rather than claiming durable revocation.
- Diagnostics should emit bounded error codes, not signatures, tokens, headers or identity data.

### Concurrency and tests

The approved disposable harness should start two independent Express processes against one local PostgreSQL instance and test:

1. A valid session works on A and B.
2. Logout on A returns the documented success response and creates one ledger row.
3. The same session is rejected on B.
4. Restart B and confirm rejection persists.
5. A second logout is idempotent.
6. Expired, malformed and forged signatures are rejected and do not create rows.
7. An unrelated valid session remains accepted.
8. Database outage fails closed and never falls back to process memory or JSON.
9. Concurrent logout requests create one logical revocation.
10. Cleanup removes only expired rows.

## Owner approval decisions required

1. Approve PostgreSQL as the durable revocation store.
2. Approve the table/RPC name, private schema, hash representation and metadata fields.
3. Approve the role/grant/RLS model and whether a dedicated database role is needed.
4. Approve fail-closed HTTP behavior when the revocation lookup is unavailable.
5. Approve bounded cleanup ownership and retention duration.
6. Approve a local migration and test-only implementation phase; no hosted application is authorized by this report.
7. Approve the production rollout/rollback plan separately after local evidence.

## Tests executed

```text
npx tsx --test tests/google-oauth-auth-contract.test.mjs tests/authentication-security.test.mjs tests/movies-inventory-privacy.test.mjs tests/authorization-negative-gaps.test.mjs tests/runtime-authorization-route-modules.test.mjs
```

Result: **49 passed, 0 failed**.

```text
bash supabase/tests/run_local_validation.sh
```

Result: **PASS** on disposable PostgreSQL 17.11; all reported local suites passed, including profile/session cleanup, privilege boundaries, RLS, ownership isolation and concurrency.

```text
npm test
```

Result: **527 total, 509 passed, 0 failed, 18 skipped**.

```text
npm run lint
npm run build
```

Both passed; build emitted only the existing chunk-size advisory.

Hygiene checks passed:

```text
git diff --check
trailing-whitespace scan
secret-leak scan over server.ts, src, tests and e2e
```

## Files changed

- `supabase/MIGRATION_MANIFEST.json` — added the two exact records and updated the live migration count from 82 to 84; preserved the historical review attestation.
- `supabase/migrations.sha256` — added the two exact checksum lines.
- `docs/release/BOOKOURSPACE_PHASE46_MANIFEST_AND_SESSION_APPROVAL_REPORT.md` — this report.
- `docs/release/BOOKOURSPACE_REACT_COMPLETION_TRACKER.md` — Phase 46 status.

No session implementation, SQL migration, RLS policy, database role, hosted configuration, credential, Flutter file or production data was changed.

## Remaining blockers

- Durable cross-instance session revocation still requires owner approval and a separate implementation phase.
- Hosted migration-ledger comparison remains unverified.
- Backup/PITR restore evidence, billing approval, hosted RLS/grants parity and production deployment verification remain outstanding.
- LOGIN incident remains exactly `POSSIBLE WRITE — UNRESOLVED`.

## Production verdict

**NO-GO.** The local migration manifest is now internally complete and validated, but session-store implementation and all hosted/production release gates remain pending.
