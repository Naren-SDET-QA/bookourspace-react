# BookOurSpace Phase 17 Security Remediation Execution Report

Date: 2026-11-29
Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking` at `6c3fb05`
Remote: `origin https://github.com/Naren-SDET-QA/bookourspace-react.git`

## 1. Executive summary

Phase 17 was asked to move from auditing to remediation. It did not, because the
authorization gate does not permit it: no approval record in the project authorizes
a source, test, SQL, RLS, credential or hosted change, and this phase's own prompt
states that it is not authorization to bypass that restriction.

So the phase did the one thing that is both authorized and useful: it re-tested the
previous phases' findings against **current source evidence** rather than assuming
they were still open, and it ran the safe read-only checks the phase requires.

Outcome:

- One defect previously reported as a *design risk* is now **confirmed from source**
  and had been under-stated: production session revocation is process-local and does
  not survive a restart or reach sibling instances (`server.ts:82,1807-1811,2884`).
- The React server-side authorization controls that previous phases described are
  **present and behave as described** at the cited locations (verified, not assumed).
- No React privilege-escalation path was confirmed. That is a statement about the
  inspected surface, not proof of absence: `server.ts` is 5,919 lines and coverage
  was targeted, not exhaustive.
- **Zero source, test, SQL, migration, RLS, credential, deployment or Flutter files
  were changed.** The only artifact is this report.

Repeating the gate honestly: the reason no defect was fixed is not that no defect
exists. It is that fixing one requires an approval that has not been given. Section 8
supplies that approval as text the owner can send as-is.

Status: **locally confirmed weaknesses documented; remediation NOT authorized;
production security still unverified.** LOGIN-role incident remains
`POSSIBLE WRITE — UNRESOLVED`. Flutter authorization remains **BLOCKED**.

## 2. Confirmed vulnerabilities

### CF-1 — Production session revocation is volatile (CONFIRMED from source, P2)

Evidence:

- `server.ts:82` — `const REVOKED_SESSION_SIGNATURES = new Set<string>();`
- `server.ts:1807-1811` — in production, verification consults only that in-memory
  set (`if (REVOKED_SESSION_SIGNATURES.has(sig)) return null;`). The JSON-store
  `revokedTokens` path is development-only.
- `server.ts:2884` — logout adds the signature to the same process-local set.
- `server.ts:2292,2865` — issued sessions carry a 12-hour `expiresAt`.

Actual weakness: a signature revoked on instance A is still accepted by instance B,
and by A itself after a restart, until the token's own 12-hour expiry. "Log out" and
"revoke session" are therefore not guarantees in production; they are guarantees
scoped to one process lifetime.

Realistic attack scenario: an attacker holding a copied session token keeps using it
after the victim logs out, for up to 12 hours, whenever the request lands on another
instance or after a deploy/restart. No DB write, no privilege change and no
production access is needed.

Existing protection (why severity is P2, not P0): tokens are HMAC-signed with
timing-safe comparison and expiry checks, and privileged routes re-read
`profiles.role` / `profiles.account_status` from the database per request
(`server.ts:2656`, `2277`, `2365`, `2933`). A *demoted or suspended* user therefore
loses privileged access through the profile re-check even while the token remains
accepted. What is not guaranteed is termination of the session itself.

Recommended correction (not implemented — see §8): back revocation with shared,
durable state (database table or the platform session-revocation store) keyed by
signature with expiry pruning, and drop the process-local set in production.

### CF-2 — Flutter derives role from mutable client metadata (reported verified, out of scope here)

`BOOKOURSPACE_AUTHORITATIVE_AUTHORIZATION_CONTRACT.md` records
`lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223` reading
mutable `userMetadata` to derive roles. That is a genuine client-side trust weakness
and it contradicts contract rule 2.

This phase did **not** re-execute that finding and **did not** change Flutter code.
Four Flutter copies exist and none is established as canonical, which is the stated
blocker. Treat CF-2 as **reported-verified by Phase 10, unverified by Phase 17**,
and blocked.

### CF-3 — React server-side privilege escalation: none confirmed

Targeted inspection of the P0 surface found no caller-controlled path to raise role,
act on another owner's venue, or self-approve a listing. Table in §3 records what was
actually checked. Absence of a finding here is not evidence of absence across
`server.ts`.

## 3. Findings already resolved or locally defended (verified against current source)

| # | Claim | Current evidence (read this phase) | Verdict |
|---|---|---|---|
| 1 | Session token integrity, expiry, freshness | `server.ts:1787-1828`: two-part token, 64-hex signature, HMAC `SESSION_TOKEN_V2`, `safeTimingEqualHex`, role allow-list, `expiresAt`, `issuedAt` skew ≤60s | Present |
| 2 | Legacy admin check fails closed in production | `server.ts:1824-1829`: `hasCurrentAdminSession` returns `false` when `IS_PRODUCTION_RUNTIME` | Present |
| 3 | `/api/auth/me` re-reads authoritative profile | `server.ts:2637` route; `2656` requires role in allow-list and `account_status === 'active'` | Present |
| 4 | Admin management requires verified DB identity | `src/server/platformApi.ts:189,193` and `:498`: `role === 'admin' && scope === 'super_admin'`, then `verifySuperAdmin` | Present |
| 5 | Admin listing/provider review is admin-only | `src/server/providerListingsApi.ts:110-112,123-126,162-165`: explicit `actor.role !== 'admin'` rejection | Present |
| 6 | Listing update is owner/business scoped | `src/server/providerListingRepository.ts:1153,1159`: `FORBIDDEN_NOT_LISTING_OWNER`, `FORBIDDEN_BUSINESS_CONTEXT`; `1165+` requires super-admin for protected fields | Present |
| 7 | React does not derive role from `user_metadata` | Repo-wide grep: `user_metadata`/`app_metadata` used only for display name, avatar, bio, phone, provider label (`src/App.tsx:5949-5956`, `src/lib/supabaseClient.ts:138-160`) | Present |
| 8 | Privileged keys are server-only | `server.ts:1909-1913`: `serverSecretKey` from `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`, not `VITE_*`; `src/lib/supabaseConfig.ts` `validateKey` rejects `sb_secret_`, `service_role` and `supabase_admin` in frontend config | Present |

Items 1-8 are pre-existing defenses. Phase 17 added none of them.

## 4. Actual files changed

One file, and it is documentation:

`docs/security/BOOKOURSPACE_PHASE17_SECURITY_REMEDIATION_EXECUTION_REPORT.md`

Verified mechanically:

- `git status --porcelain` tracked modifications: 31 before this write, 31 after, identical set (snapshot diff empty).
- HEAD unchanged: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`.
- `docs/security/` remains untracked (`?? docs/security/`).

No source, test, workflow, environment, SQL, migration, RLS, credential, deployment or
Flutter file was created, modified or deleted. Nothing was staged, committed, reset or
checked out.

## 5. Fix descriptions

No fix was implemented. For each confirmed defect, this is the smallest correction and
the approval it needs.

| Defect | Smallest safe correction | Blast radius | Needs |
|---|---|---|---|
| CF-1 volatile revocation | Replace the process-local `Set` in `server.ts` with a shared, durable revocation lookup, keeping the existing fail-closed verification order | `server.ts` only, plus a storage binding | Class B approval + a durable store decision (Class D if it is a new table) |
| CF-1 interim option | Document the 12-hour bound and shorten token TTL; no behavioural change to authorization | one constant | Class B approval |
| CF-2 Flutter role trust | Derive role from server/profile state, never `userMetadata` | Flutter repository | Canonical repo + Class D approval |
| AUTH-02/03/07 coverage | Runtime route-module denial tests with injected fakes | new test files only | Class C approval |

Refusing to implement these is the correct action today: the phase prompt explicitly
says it is *not* authorization to bypass the gate, and inventing consent would defeat
the purpose of the gate.

## 6. Test evidence

Read-only checks run in this phase, with exact commands and results:

| Command | Result |
|---|---|
| `git status --porcelain` | 31 tracked modifications, all pre-existing; `docs/security/` untracked |
| `git diff --check` | exit `0`, no whitespace/conflict markers |
| Secret scan over tracked files: `git ls-files -z \| xargs -0 grep -InE "sb_secret_[A-Za-z0-9_-]{10,}\|sbp_…\|service_role…"` | 4 hits, all synthetic test fixtures (`tests/media-validation-api.test.mjs:99,110`; `tests/supabase-config.test.mjs:182,311`). No live credential. |
| JWT-literal scan: `git ls-files -z \| xargs -0 grep -InE "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}"` | no matches |
| Tracked-file set diff before/after this write | empty (no collateral change) |

These are static checks. They are **not** runtime authorization tests and say nothing
about deployed behaviour.

### Not run, and why

| Check | Reason |
|---|---|
| `npm test`, `npm run e2e`, route-module runtime harnesses | Class C; not authorized (Phase 16A NO-GO stands) |
| Any SQL, migration, RLS or grant test | Class D |
| `supabase` CLI, linked project, hosted API | Prohibited by the phase |
| Dev server / Express boot | Not needed for a documentation-only phase; would also write local JSON state |
| Flutter tests | Out of scope, no canonical repo |

No production or hosted surface was contacted. No local database or Docker service was
started.

## 7. Unresolved security issues

- Hosted migration parity, effective RLS policies, grants and function privileges: **UNKNOWN**.
- Direct `profiles.role` / `account_status` mutation resistance: unexecuted.
- Cross-venue isolation: predicates read as correct in source; never executed against a database.
- Session termination semantics: confirmed weak (CF-1).
- Service-role/RPC boundary coverage: selected paths checked, inventory incomplete.
- Account deletion: local handler subject-bound; Edge Function/Flutter path unavailable.
- LOGIN-role incident: `POSSIBLE WRITE — UNRESOLVED`, untouched.
- Coverage limit: inspection was targeted. `server.ts` (5,919 lines) and 30+ route modules were not read end to end.

## 8. Blocked changes and required approvals

Send one of these to unblock. Nothing else is needed.

**Class B — local source fix (recommended first):**

> I authorize a local, source-only security fix in `/Users/aa/Downloads/bookourspace-react` on branch `feat/universal-gps-tracking`: replace the process-local `REVOKED_SESSION_SIGNATURES` set in `server.ts` with a durable, shared revocation lookup so revoked sessions fail closed across restarts and instances. Scope is `server.ts` plus the minimum storage binding required. No SQL, migration, RLS, credential, hosted or deployment change. Preserve existing token format and verification order. Add regression coverage only if separately authorized. Do not commit.

**Class C — runtime denial tests:**

> I authorize test-only changes: add dependency-injected runtime denial tests for `src/server/platformApi.ts` and `src/server/providerListingsApi.ts`, loopback only, recording fakes, no database or service startup, no external network, no credentials. Report results; do not commit.

**Class D — database/RLS, Flutter, Edge Functions, credentials, deployment:**
still not authorized. Each needs its own approval naming the target, the environment
and the rollback.

## 9. Production and Flutter limitations

- No production, hosted Supabase, staging or deployment state was inspected or changed.
- Local source facts are not proof of deployed parity: the deployed commit, migrations, RLS and secrets are unknown.
- Flutter: four copies exist, none canonical; no Flutter file was read or changed in this phase. CF-2 is inherited evidence, not this phase's verification.
- Edge Functions: no local `supabase/functions` source found; that boundary is `UNKNOWN`/`BLOCKED`.
- The dirty working tree (31 tracked modifications) is pre-existing. Any future diff must be scoped by file to avoid attributing unrelated work to a security fix.

## 10. Remaining risks

- Session revocation is weaker than its name implies (CF-1), bounded by a 12-hour token lifetime.
- Authorization completeness across every privileged route is unproven; a route omitted from inspection could still be wrong.
- Database-enforced isolation is the real boundary and has never been executed locally in an approved scope.
- Role/status correctness depends on profile data the client cannot write today — that property is asserted by policy, not proven by a test in this phase.
- The authorization gate itself is the largest process risk: repeated NO-GO phases produce reports, not security.

## 11. Next recommended phase

Phase 18 should be the first phase that changes code, and only CF-1: one file, one
behaviour, a durable revocation lookup, fail-closed ordering preserved, and a
restart-persistence test. It is small enough to review in one sitting and it fixes a
defect confirmed from source rather than inferred.

Then Phase 19: authorized runtime denial tests (Class C). Only after those should
database/RLS verification be considered, because that is the first step that needs a
real PostgreSQL surface.

## 12. Final decision

**NO-GO for remediation under the current gate; GO for the CF-1 source fix the moment
the §8 Class B approval is given.**

No security claim in this report is a production security claim. What changed in
Phase 17 is knowledge: one weakness moved from "possible design concern" to "confirmed
in source", and the defenses previous phases described were checked instead of trusted.

LOGIN-role incident: `POSSIBLE WRITE — UNRESOLVED` (unchanged).
Flutter authorization: **BLOCKED** (unchanged).
