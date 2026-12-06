# BookOurSpace Phase 48 — Downloads Security & Architecture Reconciliation

Date: 2026-11-29  
Scope: read-only local audit of `/Users/aa/Downloads/bookourspace-react`

## Executive summary

Production remains **NO-GO**. The checkout contains strong local authorization and fail-closed PostgreSQL wiring, but durable cross-instance session revocation is **NOT IMPLEMENTED**, hosted migration history and production parity are **NOT TESTED**, and the security incident remains exactly **`POSSIBLE WRITE — UNRESOLVED`**.

The local migration inventory is internally reconciled: 84 migration files, 84 manifest entries, 84 checksum lines, unique versions, and matching SHA-256 values. This is local manifest consistency only; it is not hosted migration verification.

No pre-existing application, test, migration, manifest, tracker, or report file was modified. This new report was created because the target path was absent.

## Checkout identity and preserved state

| Item | Evidence |
|---|---|
| Git root | `/Users/aa/Downloads/bookourspace-react` |
| Branch | `feat/universal-gps-tracking` |
| HEAD | `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0` |
| Tracked changed entries before audit | 43 |
| Untracked entries before audit | 38 |
| Ignored entries observed | 42 (not included in the non-ignored count) |
| Non-ignored dirty/untracked entries preserved | 81 |
| Migration files | 84 |
| Manifest migration entries | 84 |
| Checksum inventory lines | 84 |
| Existing Phase 47 report | Present |
| Existing tracker | Present: `docs/release/BOOKOURSPACE_MULTI_AGENT_COMPLETION_TRACKER.md` |

The status snapshot included pre-existing edits to `server.ts`, React files, tests, migration manifest/checksum files, and many untracked reports/scripts. No cleanup, reset, stash, checkout, rebase, cherry-pick, copy, commit, push, deploy, hosted CLI, or database operation was performed.

## Authentication and role matrix

| Identity | Local implementation finding | Status |
|---|---|---|
| Guest | Public catalogue paths are active-only and contact-free; management and protected operations require a signed session. | PASS |
| Customer | Customer session and subject checks protect customer operations; customer cannot self-escalate to provider/admin. | PASS |
| Provider | Provider operations are actor-bound; provider listing access is owner/business scoped. | PASS locally |
| Admin | Admin routes re-check current authority/account state; notification sending requires a current admin session. | PASS locally |
| Super Admin | Elevated operations use verified database authority/scope; local tests cover forged scope rejection and JSON-store independence. | PASS locally / hosted NOT TESTED |
| Role changes | Current profile authority is consulted for privileged paths; role changes are protected by database RPC/policy contracts. | PASS by local contract evidence |
| `/api/auth/me` | Invalid/expired sessions fail; production profile lookup is PostgreSQL-backed and fails closed on missing/unavailable identity. | PASS locally / hosted NOT TESTED |
| Login/logout/session expiry | HMAC token signature, expiry and issue-time validation exist. Logout records revocation. | PARTIAL |
| Anonymous listing projection | JSON compatibility fallback filters active listings and removes provider contact/owner identity fields; PostgreSQL public listing path is repository-backed. | PASS locally |

## Authorization and fallback findings

The JSON compatibility path is explicitly disabled in production and routes that still depend on it fail with a controlled 503. Production startup requires the configured PostgreSQL repositories; a configured but unavailable database does not silently fall back to JSON. The local test mode can still exercise compatibility behavior, so its results must not be treated as PostgreSQL/RLS evidence.

The principal remaining architecture difference is session revocation: development/test uses the JSON store, while production uses the process-local `REVOKED_SESSION_SIGNATURES` set. PostgreSQL-backed identity and repositories do not make this revocation set durable.

## PostgreSQL, RLS, grants and identity propagation

Repositories use PostgreSQL pools, transaction-local role switching, and `request.jwt.claim.*` settings to propagate the verified actor into RLS evaluation. Service-role transitions are present for narrowly scoped server operations and are guarded by prior actor authorization in the inspected modules. The migrations contain explicit revokes, RLS policy replacement, ownership/business isolation, and service-role privilege boundaries.

| Check | Finding | Status |
|---|---|---|
| PostgreSQL repository architecture | Present for listings, bookings, venues, services, stays, payments and related modules. | PASS by source inspection |
| RLS policy/grant design | Extensive policies/revokes and actor claim propagation are present. | PASS by source inspection |
| Service-role privilege boundary | Server-only transitions exist; local negative tests cover unauthorized paths. | PARTIAL — hosted grants not verified |
| Database outage behavior | Readiness returns 503; production startup/route guards reject missing persistence; no production JSON fallback. | PASS by source inspection |
| Silent JSON fallback in production | Explicitly blocked by `assertJsonStoreAllowed` and production repository checks. | PASS |
| Local tests exercising real PostgreSQL | Prior Phase 46 report records disposable PostgreSQL evidence; Phase 48 itself did not start or connect to PostgreSQL. | PARTIAL |
| Hosted Supabase/RLS parity | Not inspected through hosted access by design. | NOT TESTED |

## Durable session revocation

Production verification checks the module-level `REVOKED_SESSION_SIGNATURES` set, and production logout adds the signature to that set. This means instance A can reject a logged-out token while instance B, with a separate process, can still accept it; restart also loses the revocation set. The local JSON revocation map is deliberately not read in production. No PostgreSQL revocation ledger, shared cache, or equivalent durable store was found.

| Requirement | Finding | Status |
|---|---|---|
| Cross-instance logout invalidation | Not shared across processes. | NOT IMPLEMENTED |
| Restart persistence | Revocations are lost on restart. | FAIL |
| Store-unavailable fail-closed behavior | No durable production revocation lookup exists to fail closed. | NOT IMPLEMENTED |
| Cleanup/retention | No durable revocation rows or cleanup process exists. | NOT IMPLEMENTED |
| Local single-process invalidation | Covered by local session/security tests. | PASS locally |

## Migration reconciliation

`node supabase/tests/migration_manifest.mjs` reported: **PASS — baseline + 84 migrations, unique versions, sha256 match**. No hosted migration history was queried.

| Reconciliation item | Result | Status |
|---|---|---|
| File count vs manifest count | 84 vs 84 | PASS |
| Duplicate versions | None found | PASS |
| Missing/extra manifest entries | None locally | PASS |
| Checksum matches | All manifest entries match current files | PASS |
| Pending migration history | Cannot determine without hosted/local history execution | NOT TESTED |
| `20261127155114_revoke_api_role_truncate.sql` | Revoke/default-privilege hardening; transaction-wrapped; no role creation. | PARTIAL — hosted application unverified |
| `20261127170000_business_backfill_review_server_only.sql` | Revokes API/service privileges on review queue; transaction-wrapped; explicitly approval-gated in comments. | BLOCKED |
| Destructive/data-mutating operations | Inventory contains many policy/privilege changes and some data operations; no migration was executed. | PARTIAL |

Migration execution safety is not proposed by this audit. No migration, linked command, role operation, or database connection was run.

## Security incident status

**`POSSIBLE WRITE — UNRESOLVED`**

The existing incident report documents that the prior passwordless linked Supabase CLI path emitted `Initialising login role...` and locally reconstructed evidence of a `createLoginRole` request with `read_only:false`. This audit preserved that status exactly and performed no hosted inspection, cleanup, credential rotation, role change, or retry.

## Tests and evidence classification

Executed during Phase 48:

```text
node supabase/tests/migration_manifest.mjs
PASS — baseline + 84 migrations, unique versions, sha256 match

npx tsx --test tests/listing-public-surface.test.mjs \
  tests/runtime-authorization-route-modules.test.mjs \
  tests/authorization-negative-gaps.test.mjs \
  tests/admin-authorization.test.mjs \
  tests/authentication-security.test.mjs \
  tests/migration-dry-run-safety.test.mjs \
  tests/super-admin-session-store-independence.test.mjs
42 passed, 0 failed, 0 skipped; exit 0
```

Evidence classification:

- Local unit/static contract tests: **executed; passed**.
- Local API handler tests: **executed; passed**.
- Disposable PostgreSQL tests: **not executed in Phase 48**; prior Phase 46 report records local disposable evidence separately.
- Browser E2E: **not executed in Phase 48**; prior Phase 47 report records a prior local browser run separately.
- Hosted verification: **not tested**.
- Production verification: **not tested**.

## Confirmed defects and unresolved risks

1. Production session revocation is process-local, so logout is not durable across instances or restarts. **FAIL.**
2. Hosted migration history, hosted RLS/grants, backup/PITR, and production deployment behavior remain unverified. **NOT TESTED.**
3. The incident may involve a hosted temporary LOGIN-role write; provider evidence is absent. **BLOCKED.**
4. Local compatibility and disposable-database results cannot establish hosted or production security parity. **PARTIAL.**
5. The business backfill migration remains explicitly approval-gated; no execution is authorized by this report. **BLOCKED.**

## Recommended remediation sequence

1. Obtain provider/owner evidence for the LOGIN incident without rerunning the triggering command.
2. Approve and implement a PostgreSQL-backed revocation ledger with least-privilege access, fail-closed outage behavior, retention, and a two-instance disposable test.
3. Obtain migration-history owner approval and independently reconcile the approved manifest against hosted history through an approved safe process.
4. Run hosted RLS/grant, migration, backup/PITR, and deployment verification only under separate authorization and change control.
5. Reassess the production gate after the above evidence is independently reviewed.

## Production-readiness verdict

**PRODUCTION NO-GO.** Local authorization and migration-manifest checks pass, but durable revocation, hosted parity, incident resolution, and production verification are not established.
