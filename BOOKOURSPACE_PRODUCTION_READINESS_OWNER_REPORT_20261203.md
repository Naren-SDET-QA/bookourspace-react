# BookOurSpace Production Readiness Owner Report

Date: 2026-12-03  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `f44fcfce727923a69c3eb18db70ae178aa6d6ed8` (ahead of origin by 2)  
Working tree: preserved. No commit, push, reset, stash, or discard.

## Final verdict

**NO-GO for production** — production environment is **NOT CREATED / DEFERRED BY OWNER** (2026-12-03). `obkfgxjzlscungkhbyvq` is **DEVELOPMENT ONLY**. This is not an unidentified existing production target. Canonical record: `BOOKOURSPACE_ENVIRONMENT_CLASSIFICATION_20261203.md`.

Local disposable-database and application gates that were executed here passed after one comment-only correction. Hosted identity, schema, credentials, recovery, live OAuth, live payments, SMS, push, and signed store builds remain unverified or owner-gated. GCP, Cloud Run, Google Cloud IAM, and GCP Secret Manager are **NOT APPLICABLE — NOT USED** for this project. Connecting MCP does **not** make `obkfgxjzlscungkhbyvq` production.

## 1. Grok Supabase MCP

Grok CLI: `grok 1.0.97` at `/Users/aa/.local/bin/grok`.  
`grok mcp list` was empty before this work.

Configured **user-level only** (`~/.grok/config.toml`), no duplicate, unrelated keys left in place:

```
[mcp_servers.supabase]
url = "https://mcp.supabase.com/mcp?project_ref=obkfgxjzlscungkhbyvq&features=docs,account,database,debugging,development,functions,branching,feedback,notebooks"
enabled = true
```

`grok mcp doctor supabase`: server starts; **handshake fails with Auth required**.  
Official login was started with `grok mcp login supabase` (browser OAuth + loopback callback). It was not completed in this session and the waiting process was stopped so a half-open OAuth listener would not remain.

**Owner action:** in a terminal on this Mac, run `grok mcp login supabase`, complete the official browser flow, then `grok mcp doctor supabase`. Do not paste access tokens into chat. Treat the MCP project as **unclassified hosted access**, not production, until identity is proven.

MCP was not used for SQL, migrations, or writes.

## 2. Supabase Agent Skills

Installed globally for Grok (`npx skills add supabase/agent-skills -g -a grok -y --skill '*'`):

- `~/.grok/skills/supabase`
- `~/.grok/skills/supabase-postgres-best-practices`

No skill script or hosted migration was executed.

## 3. Environment identity (owner 2026-12-03)

`obkfgxjzlscungkhbyvq` is **DEVELOPMENT ONLY**. Production is **NOT CREATED / DEFERRED**. The guard still lists this ref (plus legacy/retired refs) in `DEVELOPMENT_SUPABASE_PROJECT_REFS`. Leave `BOS_PRODUCTION_SUPABASE_PROJECT_ID` unset until a dedicated production project exists.

Hosting/deployment provider: **NOT VERIFIED**. Repository evidence confirms Supabase for database/Auth/Storage, but does not establish an active web/API hosting provider or deployed production revision. Owner must identify the actual hosting provider before hosting-specific gates can be assessed. GCP, Cloud Run, Google Cloud IAM, and GCP Secret Manager are **NOT APPLICABLE — NOT USED** and must not be created or configured.

SMS and Push: no owner `INCLUDE` or `DEFER` was received in this session. Treat both as **OPEN — DEFER until the owner replies INCLUDE or DEFER**.

## 4. Files changed here

| Path | Change |
| --- | --- |
| `~/.grok/config.toml` | Added `[mcp_servers.supabase]` only |
| `~/.grok/skills/supabase` | Skill copy |
| `~/.grok/skills/supabase-postgres-best-practices` | Skill copy |
| `deploy/env.production.example` | Comment: listings DSN is dedicated production pooler, never a development DSN or Vite variable. The development project ref is **not** written in this file (the separation test forbids it). |

Concurrent dirty/untracked files, including other agents’ reports, were left untouched.

## 5. Tests and builds executed this session

Do not treat earlier sessions as this run.

| Check | Command | Result |
| --- | --- | --- |
| Location search disposable PG | `LC_ALL=C bash supabase/tests/run_location_search_validation.sh` | **PASS** — exit 0. PostgreSQL 17.11 throwaway cluster. TAP: tests 1, pass 1, skipped 0. Catalog rows=94; client table/RPC denied; cached API p95 1.59 ms. Cluster removed by harness. |
| Unit/integration disposable PG | `LC_ALL=C npm test` | First complete run: **602 tests, 600 passed, 1 failed, 1 skipped**, exit 1. Failure: `tests/production-supabase-separation.test.mjs` — comment in `deploy/env.production.example` named the development project ref. Comment corrected. |
| Affected suite after fix | `tsx --test tests/production-supabase-separation.test.mjs` | **PASS** — 11 passed, 0 failed. Full `npm test` was not repeated after this comment-only fix. |
| Search-path contract | `tsx --test tests/search-path-security.test.mjs` | **PASS** — 1 passed (source contract for `20261201000000`; no hosted apply). |
| Cloud Run static audit | `python3 deploy/cloudrun/verify-deployment-config.py` | **NOT APPLICABLE — NOT USED** — repository artifact only; no Cloud Run deployment is in scope. |
| High npm audit | `npm audit --audit-level=high --omit=dev` | **PASS** — 0 vulnerabilities. |
| Hosted Google OAuth live | — | **NOT RUN** |
| Hosted migrations / SQL | — | **NOT RUN** |
| GCP/Cloud Run deployment | — | **NOT APPLICABLE — NOT USED** |
| Android/iOS signed release | — | **NOT RUN** |
| SMS / Push live | — | **NOT RUN** (await INCLUDE/DEFER) |

The Node skip remains the intentional PostgreSQL-only provider-approval case in the database-free preview server.

The repository contains legacy Cloud Run planning files, but they are not an active deployment path for this project and are excluded from readiness gates. No provider-specific health or rollback claim is made until the actual hosting provider is owner-confirmed.

## 6. Integration checks (the two prepared disposable PostgreSQL runs)

Previously syntax-checked but not executed: the location-search throwaway cluster, and a full disposable `npm test` after later local edits.

Both were run against **fresh loopback clusters** in unique `/tmp` directories. Cleanup is marker-guarded (`bos-location-search.*`, unit-suite disposable cluster). Shared `55440` / `bookourspace_dev` and hosted URLs were not used.

## 7. Production blockers requiring owner action

1. Complete `grok mcp login supabase` if hosted **development** read-only inspection is wanted. The MCP project is development, not production.
2. **Done:** `obkfgxjzlscungkhbyvq` is development-only. Production project creation is deferred to launch. Do not set `BOS_PRODUCTION_SUPABASE_PROJECT_ID` now.
3. Identify and owner-confirm the actual web/API hosting provider; assess only that provider's deployment, secrets, health, IAM, and rollback controls. GCP/Cloud Run/IAM/Secret Manager are not applicable.
4. Hosted schema/ledger parity, RLS, grants, `search_path`, Storage, Edge Functions — read-only first, then per-action approval. Do not `supabase db push`. Keep `cli_login_postgres` NOLOGIN; do not run CLI 2.117.0 `dump --dry-run` against the linked project.
5. Credential rotation (DB password, service role, HMAC) after consumer inventory.
6. Backup/PITR with a new encrypted dump and a decryptable restore rehearsal.
7. Live Google OAuth, Razorpay webhook secrets, maps, **SMS INCLUDE/DEFER**, **Push INCLUDE/DEFER**.
8. Android/iOS release signing and store packages.
9. Dirty worktree integration review (200+ paths). No blanket commit.

## 8. Rollback / recovery

- MCP: `grok mcp remove supabase` (user scope) removes only that server.
- Skills: `npx skills remove supabase supabase-postgres-best-practices -g -y`.
- `deploy/env.production.example` comment can be reverted independently; it does not change runtime.
- Hosted state was not mutated; there is nothing hosted to roll back from this session.
- Local tests used throwaway clusters that the harnesses delete.

## 9. GO / NO-GO

| Surface | Verdict |
| --- | --- |
| Local application testing (`dev:local`, disposable suites) | **GO** (prior Fast Track + this session’s location-search and unit evidence) |
| Hosted development project `obkfgxjzlscungkhbyvq` | **NO-GO** for writes; identity is development in this tree |
| Production release | **NO-GO** |

Mandatory production gates without verified evidence: dedicated production Supabase ref, actual hosting-provider identity and deployment evidence, hosted schema/RLS, credentials, PITR, live OAuth/payments, SMS/Push decisions, signed native release. GCP/Cloud Run/IAM/Secret Manager are not gates because they are not used.

## 10. Continuation (same day, after context compaction)

HEAD is still `f44fcfce727923a69c3eb18db70ae178aa6d6ed8` on `feat/universal-gps-tracking`, ahead 2, dirty worktree preserved. No commit, push, reset, stash, or discard. Protected Codex reports were not edited.

### MCP and skills (rechecked)

- `~/.grok/config.toml` still has a single `[mcp_servers.supabase]` HTTP URL for project `obkfgxjzlscungkhbyvq` with the requested feature set. No duplicate. Unrelated keys left in place.
- `grok mcp doctor supabase`: server starts; handshake still **Auth required**. Official `grok mcp login supabase` was **not** re-started (a half-open loopback OAuth listener would not help until the owner completes the browser flow).
- Skills still present: `~/.grok/skills/supabase`, `~/.grok/skills/supabase-postgres-best-practices`.
- MCP was not used for SQL or writes. Connecting MCP still does **not** make this project production.

### Local checks executed in this continuation (not a repeat of the full 602-test suite)

| Check | Result |
| --- | --- |
| `npx tsx --test tests/production-readiness-harness.test.mjs` | **PASS** — 5/5 |
| `bash supabase/tests/lib/run_local_safe.sh bash supabase/tests/local_safety_contract_test.sh` | **PASS** — 6/6 |
| `bash scripts/prevent-credential-commit.sh` (no staged files) | **PASS** — env secret scan clean |
| `gitleaks detect --source . --no-banner --redact --log-opts='--max-count=1'` | **PASS** — 1 commit scanned, no leaks |
| Super Admin audit honesty tests | **PASS** — 4/4 (`tests/super-admin-session-store-independence.test.mjs`) |
| `npx tsx --test tests/production-supabase-separation.test.mjs` | **PASS** — 11/11 after SMS/push template comments |

### Defect fixed here

The Super Admin overview and `/api/super-admin/audit-logs/verify` reported `chainValid: true` with zero records, and the console labeled that **VERIFIED**. That is now an explicit empty ledger (`chainStatus: 'empty'`, `chainValid: false`). Overview also survives a missing JSON compatibility store (`storeAvailable: false`) instead of throwing. The console shows **NO RECORDS** and does not toast a passing HMAC check.

SMS and push stay unconfigured. Template comments record owner **INCLUDE/DEFER** as still required. `POST /api/sms/send` remains fail-closed.

### Hosting/provider scope correction

GCP, Cloud Run, Google Cloud IAM, and GCP Secret Manager are **NOT APPLICABLE — NOT USED**. No GCP project, Cloud Run service, IAM binding, or Secret Manager configuration was created or changed. The repository confirms Supabase as the database/Auth/Storage provider, but an active web/API hosting provider and production deployment revision still require owner-confirmed evidence.

### Still NO-GO for production

Owner still must: complete `grok mcp login supabase`; identify the actual hosting provider and production deployment; confirm whether `obkfgxjzlscungkhbyvq` stays development; reply SMS and Push `INCLUDE` or `DEFER`; authorize hosted schema/credentials/PITR/OAuth/payments/native signing separately.

---

## Addendum — 2026-12-03 19:55 IST (supersedes the classification lines above)

Owner decision recorded this turn and now enforced in code:

- **Local PostgreSQL + local app environment = DEVELOPMENT.**
- **`obkfgxjzlscungkhbyvq` = intended PRODUCTION backend** (currently no production data).
- No second Supabase project is created; GCP / Cloud Run remains out of scope.
- **SMS = DEFER**, **Push = DEFER** (disabled; `POST /api/sms/send` stays fail-closed).

### New provider evidence (read-only)

`supabase projects list` exited 0 and returned exactly one accessible project:

| LINKED | ORG ID | REFERENCE ID | NAME | REGION | CREATED |
|---|---|---|---|---|---|
| ● | `xmdplhsezwoxmoxkciow` | `obkfgxjzlscungkhbyvq` | React | South Asia (Mumbai) | 2026-11-04 16:51:24 UTC |

That is authoritative provider evidence of *which* project is accessible; the owner's statement is authoritative for its *role* (production). The earlier "confirm whether it stays development" line above is superseded.

### Code and test state

- `src/server/supabaseProductionGuard.ts` no longer lists this ref as development; production still requires an explicit `BOS_PRODUCTION_SUPABASE_PROJECT_ID` and refuses a same-process development designation of the same ref (automated guard, no longer manual review).
- Full local suite: `npm test` → **exit 0**, **609 tests, 608 passed, 0 failed, 1 skipped**, 47.2 s, disposable loopback cluster.
- Migration manifest: **PASS** — baseline + **88** migrations, unique versions, sha256 match (includes the new `20261203050000_gate_public_stay_quote_and_calendar.sql`).
- Recovery preflight fails closed without credentials: `bash supabase/recovery/logical_recovery_preflight.sh` → exit **2**, `BLOCKED: BOS_RECOVERY_PROJECT_REF must match the approved production project.` No connection is attempted before validation, and no secret is printed.

### Remaining blocker (single)

A least-privilege **read-only PostgreSQL role** for `obkfgxjzlscungkhbyvq`, with its session-pooler endpoint metadata, trusted CA path, and owner-only `PGPASSFILE`. Without it, Priority 2 (backup + PG17 restore rehearsal), Priority 3 (CLI role incident evidence), and Priority 4 (hosted RPC/RLS inventory) cannot proceed. The remediation plan with exact change/risk/rollback/success criteria per step is in `BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md`.

---

## Addendum 2 — 2026-12-03 20:15 IST — executed local remediation

Hosted read-only access is **still not provisioned** (no `BOS_RECOVERY_*`, no passfile, no CA). Local remediation continued and produced a verified fix plus the exact production baseline to diff against.

### New migration (authored, verified locally)

`supabase/migrations/20261203120000_pin_business_helper_search_paths.sql` — pins `search_path = ''` on `public.can_access_business_module` and `public.business_publicly_available`. Both bodies fully qualify every relation, and both are evaluated **inside RLS policies as the querying role**, so their `anon`/`authenticated` EXECUTE grants must stay; revoking them would silently unreadable anon-visible rows. `CREATE OR REPLACE` preserves existing ACLs: no grant widened or narrowed, only the search path tightened.

### Verification method (real, not asserted)

A disposable PostgreSQL 17 cluster was built from the repo's own Supabase stubs, the baseline, and **all 89 migrations**; the read-only assessment SQL then ran against it.

| Evidence | Result |
|---|---|
| Migrations applied locally | 89 / 89, 0 failures |
| `pg_trgm`/`btree_gist`/`pgcrypto` | present; `pg_trgm` installed in `public` (unchanged, flagged) |
| SECURITY DEFINER functions (effective grants) | **143** total |
| anon-executable | **12** (matches the audit figure) |
| authenticated-executable | **64** (matches the audit figure) |
| anon-executable with empty `search_path` | **12 / 12** after the migration (was 10; the two helpers used `search_path=public`) |
| RLS-enabled tables | 96 modelled, all with RLS on |
| RLS-enabled with zero policies | **7** — `account_closure_audit`, `business_backfill_review`, `india_locations`, `media_asset_publication_audit`, `service_delivery_otps`, `user_access_audit_events`, `venue_payment_events` (intentional for server-only audit/OTP tables; adding policies would widen access) |

### Test and manifest state after the change

- `npm test` → **exit 0**, 609 tests, **608 passed**, 0 failed, 1 skipped, 47.5 s.
- `node supabase/tests/migration_manifest.mjs` → PASS, baseline + **89** migrations, unique versions, sha256 match (regenerated with `--write`).
- The three previously pending hosted versions remain `20261129100000`, `20261130120000`, `20261201000000`; the new file is a **fourth** candidate for the hosted sequence and is not applied anywhere.

### Still blocked (unchanged)

Read-only production role, pooler endpoint metadata, CA, and owner-only passfile. Without them: ledger parity, catalog diff, hosted RPC/RLS inventory, backup, and PG17 restore rehearsal cannot run. The `cli_login_postgres` incident remains unverified for the same reason.

---

## Addendum 3 — 2026-12-04 00:20 IST — CREDENTIAL INCIDENT (read this first)

Owner-supplied terminal evidence shows `supabase db dump --dry-run --project-ref obkfgxjzlscungkhbyvq` produced **`Initialising login role...`**, `DRY RUN`, and `Dumping schemas from remote database...` output. The owner also reported password-bearing output for `cli_login_postgres`; the value is not reproduced here.

- The password is **not** reproduced in any repository file. Its current validity and exposure to an unauthorized party are **not verified**.
- `rolcanlogin=false` and the supplied non-privileged role flags were verified at the time of the owner's SQL query, but later login-role initialization output means current hosted role state cannot be assumed from that earlier query.
- The `DRY RUN` label alone does not prove the run was harmless or read-only. No unauthorized access has been established, and the password must not be described as confirmed compromised or exposed to an unauthorized party.
- The owner cancelled `supabase logout` (`context canceled`), so local logout was not completed. Token revocation was not performed by owner decision. Password rotation/removal and Supabase Support confirmation remain unverified.
- Full assessment: `docs/recovery/BOOKOURSPACE_READ_ONLY_BACKUP_RECOVERY_CAPABILITY_ASSESSMENT.md`.

The incident remains **OPEN / UNVERIFIED**. Backup creation and restore rehearsal are both **NO-GO** pending the approvals and evidence listed there.

---

## Addendum 4 — 2026-12-04 00:52 IST — release readiness matrix (executed evidence)

Baseline: branch `feat/universal-gps-tracking`, HEAD `f44fcfc`, worktree **402 entries (308 untracked / 94 modified), 0 staged**. No reset, clean, stash, checkout, stage, commit, or push.

| Gate | Status | Evidence |
|---|---|---|
| Security and authorization (local) | **PASS** | `npm test` → 619 tests, 618 passed, 0 failed, 1 skipped, exit 0; includes authorization-negative, advertisement-security, search-path, RLS-contract suites |
| Supabase schema + migration manifest | **PASS (local)** | `node supabase/tests/migration_manifest.mjs` → baseline + **89** migrations, unique versions, sha256 match, exit 0 |
| Migration ledger parity | **BLOCKED** | No approved read-only DB access in this environment; nothing queried |
| Booking / inventory integrity | **PASS (local)** | Full suite covers venue/booking concurrency, idempotency, overlap and restart cases |
| Payment / refund integrity | **PASS (local)** | Razorpay signature, webhook dedupe, amount and refund guards covered by suite |
| Live payment/provider verification | **BLOCKED** | Requires provider console evidence; no provider call made |
| React production build | **PASS** | `npm run build` exit 0 (2.44 s); >500 kB chunk warning is informational |
| Secret scanning | **PASS** | `node scripts/check-client-bundle-secrets.mjs` → 221 artifacts clean; `bash supabase/tests/check_env_secrets.sh` → PASS |
| CLI workflow guard | **PASS** | `node scripts/guard-supabase-cli.mjs --scan` exit 0; `tests/cli-dump-guard.test.mjs` 10/10 |
| TypeScript + repository guards | **PASS** | `npm run lint` (`tsc --noEmit` + guard scan) exit 0; `tests/repo-script-integrity.test.mjs` 7/7 |
| Whitespace / diff hygiene | **PASS** | `git diff --check` exit 0 |
| Development / production separation | **PASS (local)** | `tests/production-supabase-separation.test.mjs` 13/13; production guard requires explicit production ref |
| Flutter release build | **BLOCKED / NOT IN REPO** | `flutter` binary present but no `pubspec.yaml` anywhere in this repository; no Flutter app to build here |
| CI pipeline execution | **UNKNOWN** | Workflow files exist (`.github/workflows/ci.yml`); no CI run evidence available locally |
| GCP / Cloud Run deployment | **BLOCKED (out of scope)** | `deploy/cloudrun/*` present; owner excluded GCP/Cloud Run from current scope; nothing deployed or altered |
| Backup and restore | **BLOCKED** | Incident open; no read-only role, no artifact, no restore rehearsal |
| Monitoring, alerting, rollback | **UNKNOWN** | Rollback prose exists in deploy docs; no monitoring configuration in the repository |
| Legal / privacy / operational sign-off | **UNKNOWN** | Documents exist; no owner acceptance on record |

**Verdict: NO-GO.** All locally executable gates pass; every remaining gate is owner/provider-dependent (hosted DB evidence, backup/restore, incident closure, provider verification, deployment, monitoring sign-off). No gate was upgraded without evidence.

**Proposed but not executed production operations:** create `bos_recovery_readonly`; read-only ledger/catalog/RPC inventory; rotate `cli_login_postgres`; apply `20261129100000`, `20261130120000`, `20261201000000`, and the new `20261203120000` individually after a verified restore point; logical backup + PG17 restore rehearsal; deploy/rollback.

**Incident status: OPEN / UNVERIFIED.**
