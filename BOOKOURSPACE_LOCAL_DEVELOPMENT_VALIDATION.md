# BookOurSpace local development validation record

## Scope and safety

Requested validation is local-only. No Supabase/cloud query, hosted login, migration, production data operation, deployment, release, or credential change was performed. The project reference configured in ignored env files is `obkfgxjzlscungkhbyvq`; its development/production role is unresolved. The server guard currently classifies it as development. Treat hosted writes as prohibited pending authoritative clarification.

Existing Git changes were present before this work. Review only this task's added documentation separately; preserve all pre-existing staged, unstaged, and untracked content.

## Environment and configuration findings

- React + TypeScript + Vite frontend; Express hosts Vite middleware in dev. Default server port is 3000.
- Capacitor Android/iOS retained, app id `com.bookourspace.app`, `webDir=dist`; Android scheme `https`, iOS scheme `capacitor`.
- `.env` and `.env.local` exist locally and are ignored. Both target the same Supabase reference; no secret values are reproduced here. Note: `npm run supabase:preflight` reads `.env.local` directly but prints no key value and makes no network request.
- `.env.example` uses public-key placeholders and contains server-side placeholder variables. Never copy real server secrets to Vite/client environment.
- Native backend calls require explicit `VITE_NATIVE_API_ORIGIN`; the API backend is not Supabase. Native CORS uses `BOS_NATIVE_APP_ORIGINS`.
- `npm run dev:local` is not a no-side-effect preview: it provisions local PostgreSQL, applies local migrations, seeds local demo/location data and E2E fixtures, and enables demo booking.
- `npm test` runs tests using an isolated disposable PostgreSQL cluster when available and removes hosted project/host markers from its child environment.
- Repository changes made during this setup, both deliberately minimal:
  - `vite.config.ts` sets `envDir: false` when `BOS_DISABLE_ENV_FILE_LOADING=1`, so the isolated preview does not leak `.env`/`.env.local` values to the browser through Vite's own env loader. With the variable unset, behavior is unchanged.
  - `package.json` `cap:android:debug` now ends with `cd android && bash ./gradlew assembleDebug`. The repository tracks `android/gradlew` as mode `100644`, so `./gradlew` fails with `Permission denied`; the tracked mode was left untouched and the wrapper is invoked through the shell instead.

## Commands to run / results

Results below are from commands executed during this setup. Re-run of any check is noted in its row.

| Check | Command | Result |
|---|---|---|
| Offline Supabase configuration preflight | `npm run supabase:preflight` | **PASS** — format valid for `obkfgxjzlscungkhbyvq`; no network or cloud operation; key ownership remains unverified |
| TypeScript | `npm run lint` | **PASS** — `tsc --noEmit` (re-run after both repo edits, exit 0) |
| Unit suite | `npm test` | **PASS** — 597 tests; 596 passed, 0 failed, 1 skipped; runner provisions and tears down disposable PostgreSQL. Not re-run after the two edits, which touch neither test harness nor test-discovered modules |
| Production React/Vite build | `npm run build` | **PASS** — Vite build completed in ~1.3 s, exit 0; warning remains that a minified chunk (`index-*.js`, ~514 kB) exceeds 500 kB. Informational only; no impact demonstrated |
| Client bundle secret scan | `node scripts/check-client-bundle-secrets.mjs` | **PASS** — 221 browser artifacts scanned after the final build; no privileged credential pattern found |
| Environment secret scan | `bash supabase/tests/check_env_secrets.sh` | **PASS** — no plaintext database URI/password detected in `.env` and `.env.local` |
| Vite isolation, flag enabled | `resolveConfig` + `server.transformRequest('/src/lib/supabaseClient.ts')` with `BOS_DISABLE_ENV_FILE_LOADING=1` | **PASS** — resolved `envDir=false`, zero client `VITE_*` keys, no project ref or `supabase.co` in the dev transform |
| Vite isolation, flag unset (default control) | same probe without the flag | **PASS** — resolved `envDir` = repository root, 8 client `VITE_*` keys, project ref present. Confirms default behavior is unchanged and that the leak the guard closes is real |
| Isolated web smoke check | `env -i PATH="$PATH" HOME="$HOME" BOS_DISABLE_ENV_FILE_LOADING=1 PORT=3012 npm run dev`, then HTTP GET `/`, an unknown `/api/*` route, and `/src/lib/supabaseClient.ts` | **PASS** — server logged live Supabase disabled; `/` returned 200, unknown API returned fail-closed 503, transformed module contained neither the project ref nor `supabase.co`; server stopped afterward |
| Android debug build | `npm run cap:android:debug` | **PASS** — exit 0; builds, syncs, and compiles (`BUILD SUCCESSFUL`, 275 tasks); APK at `android/app/build/outputs/apk/debug/app-debug.apk` |
| iOS Simulator debug build | `npm run cap:ios:debug` | **PASS** — `xcodebuild` simulator target completed (`BUILD SUCCEEDED`) |

Do not run broad E2E suites or hosted-auth/payment tests unless their configuration and target are independently proven local/disposable. Do not run database migration-apply scripts against Supabase.

## Local startup commands

Recommended isolated web preview, which avoids loading dotenv files for the server process:

```bash
BOS_DISABLE_ENV_FILE_LOADING=1 npm run dev
```

Visit `http://localhost:3000`; stop with Ctrl-C. Ensure no hosted Supabase/database variables are inherited from the shell. The standard `npm run dev` loads `.env.local` then `.env` (process variables take precedence) and can activate hosted integrations; treat that mode as read-only until the project role and intended operations are clarified.

Optional local fixtures only, after reviewing the script and wanting a persistent disposable local PostgreSQL catalog:

```bash
npm run dev:local
```

This performs local schema/migration and fixture writes; the cluster persists in `.local/stays-db`. It is not a production validation flow.

## Native build availability / outputs

Native build commands are listed above. They build `dist`, synchronize native projects, and compile Android/iOS debug targets. Available locally: Xcode with the iOS 26.5 SDK, and the Android SDK at `android/local.properties` → `~/Library/Android/sdk` (compile/target SDK 36, min SDK 24). The verified debug outputs are `android/app/build/outputs/apk/debug/app-debug.apk` and the iOS Simulator build in Xcode DerivedData. Do not use these commands to make release artifacts. Review `git status` before and after because generated sync/build outputs may change, and do not clean/reset existing files.

## Commit-safety checkpoint

The worktree carried ~415 pre-existing entries when this setup started and 416 once a concurrent Codex session added reports; the count is therefore not a fixed assertion. The writer is attributed and the exact path list is pinned in [Worktree integrity snapshot](#worktree-integrity-snapshot-2026-12-03-0420-ist). No blanket staging or history operation is safe.

1. Confirm only the two intended code edits are yours and inspect them line by line:

   ```bash
   git diff -- package.json vite.config.ts
   git status --porcelain | grep -v '^??' | wc -l   # tracked modifications only
   ```

   Expected: `package.json` differs only in the `cap:android:debug` line (plus your pre-existing edits to that file, which this work did not touch), and `vite.config.ts` differs only by the four-line `envDir` addition.

2. Confirm `android/gradlew` still has its original tracked mode and no mode change is staged: `git ls-files -s android/gradlew` must print `100644`.
3. Confirm generated outputs stayed ignored: `dist/`, `android/app/build/`, and `ios/` build products must not appear in `git status`.
4. Stage explicitly by path — never `git add -A`, `git add .`, `git commit -a`, `git stash`, `git reset`, `git clean`, or `git checkout -- .`:

   ```bash
   git add package.json vite.config.ts
   git add BOOKOURSPACE_LOCAL_DEVELOPMENT_SETUP.md BOOKOURSPACE_LOCAL_DEVELOPMENT_VALIDATION.md \
           BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md BOOKOURSPACE_PRODUCTION_DATA_SAFETY_RULES.md
   ```

5. Confirm no secret material is staged (`git diff --cached | grep -Ei 'sb_secret|service_role|password='` should be empty) and that `.env`, `.env.local`, and native build outputs remain untracked-and-ignored.

This checkpoint records procedure only; nothing in this session was staged, committed, or pushed.

## The four companion documents

All four live at the repository root and are untracked (`??`) until you stage them:

| Document | Purpose |
|---|---|
| `BOOKOURSPACE_LOCAL_DEVELOPMENT_SETUP.md` | Install, configure, and start the app locally; native build commands |
| `BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md` | How the local app is wired to the configured hosted project, and what remains unverifiable offline |
| `BOOKOURSPACE_PRODUCTION_DATA_SAFETY_RULES.md` | Boundaries that keep hosted data and credentials untouched |
| `BOOKOURSPACE_LOCAL_DEVELOPMENT_VALIDATION.md` | This file: commands run, results, commit-safety checkpoint |

## Production identity gate

**Current decision:** Local PostgreSQL is development. The existing `obkfgxjzlscungkhbyvq` project is the intended production backend and contains no production data per owner. GCP and Cloud Run are deferred. SMS and push remain disabled until needed. No additional projects or paid resources are planned.

Grok MCP OAuth is a tool-access blocker for that client. Local work continues without further login retries. Historical environment and MCP findings below retain their original context.

## Worktree integrity snapshot (2026-12-03 04:20 IST)

`git status --porcelain` reported **416 entries: 335 untracked + 81 modified, 0 staged**. Nothing was staged, committed, stashed, reset, or cleaned by this work.

- HEAD is `feat/universal-gps-tracking`, **ahead 2** of origin. Both commits were authored by another actor during this session (`7cd0ae9` 03:37:31, `f44fcfc` 03:57:52); this work made no commit.
- `git diff --cached` is empty; `git stash list` shows only pre-existing stashes.
- `android/gradlew` is still `100644 23d15a93…`; `package.json` still carries exactly one `bash ./gradlew assembleDebug` occurrence and `vite.config.ts` one `envDir` line.
- The four documents in this record were hashed at 04:17 and re-hashed at 04:20 with identical MD5 values, so no concurrent writer altered them.

### Concurrent writer, attributed

A **Codex desktop session** is editing this checkout in parallel: thread `01a238d5-57d5-77f3-a092-62f6b465e427` ("Fix BookOurSpace readiness blockers"), last activity 04:19:21, catalogue cwd `/Users/aa/Documents/ChatGPT/react`. Read-only queries of `~/.codex/thread_history_1.sqlite` show 4 items referencing each of `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md` and `BOOKOURSPACE_COMPLETE_PRODUCTION_READINESS_REPORT.md`, and its `fileChange` items wrote exactly these seven reports:

`BOOKOURSPACE_ALL_PENDING_ISSUES_CLOSURE.md`, `BOOKOURSPACE_COMPLETE_PRODUCTION_READINESS_REPORT.md`, `BOOKOURSPACE_FINAL_PRODUCTION_BLOCKER_CLOSURE.md`, `BOOKOURSPACE_LIVE_PRODUCTION_VERIFICATION.md`, `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md`, `BOOKOURSPACE_SUPABASE_ACCESS_AND_EDGE_FUNCTION_CLOSURE.md`, `BOOKOURSPACE_TAR_DEPENDENCY_REMEDIATION.md`.

That thread references `vite.config.ts` and `gradlew` only inside `commandExecution` items (reads), not file changes, so the two code edits in this record remain this work's. Its reports also describe hosted read-only `gcloud` and Supabase CLI activity performed outside this session; that activity is not covered by this record and must not be attributed to it.

**Consequence:** those seven reports remain owned by their author. Do not stage, edit, revert, or rely on them without that owner's review, and re-check their mtimes immediately before any staging.

### Path-scoped staging plan (prepared, not executed)

Only these six paths belong to this work; everything else stays untouched:

```
package.json
vite.config.ts
BOOKOURSPACE_LOCAL_DEVELOPMENT_SETUP.md
BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md
BOOKOURSPACE_PRODUCTION_DATA_SAFETY_RULES.md
BOOKOURSPACE_LOCAL_DEVELOPMENT_VALIDATION.md
```

Sequence, if and when staging is explicitly requested:

```bash
git diff -- package.json vite.config.ts                  # only the two intended edits
git ls-files -s android/gradlew                          # must print 100644
git add -- package.json vite.config.ts \
        BOOKOURSPACE_LOCAL_DEVELOPMENT_SETUP.md \
        BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md \
        BOOKOURSPACE_PRODUCTION_DATA_SAFETY_RULES.md \
        BOOKOURSPACE_LOCAL_DEVELOPMENT_VALIDATION.md
git diff --cached --stat                                 # exactly 6 paths, no others
git diff --cached | grep -Ei 'sb_secret|service_role|password='   # must be empty
git status --porcelain | grep -c '^??'                   # concurrent reports still untracked
```

Excluded on purpose: the seven Codex-authored reports, every other pre-existing modification, `.env`, `.env.local`, `dist/`, `android/app/build/`, and all Xcode derived data.

## Harness validation corrections (2026-12-03 09:14 IST)

Two shell scripts were changed in this checkout by another actor today. Both were syntax-checked read-only, separately, without starting PostgreSQL or executing any test:

| Command | Exit | Meaning |
|---|---|---|
| `bash -n deploy/native/build-production.sh` | 0 | parses clean |
| `bash -n supabase/tests/run_location_search_validation.sh` | 0 | parses clean |

**Wrapper fix is now consistent.** Both remaining call sites invoke Gradle through the shell — `package.json:39` and `deploy/native/build-production.sh:105` — and no bare `./gradlew` remains in any tracked script or JSON. `android/gradlew` is still `100644`.

**Maps test-name filter, verified statically.** `supabase/tests/run_location_search_validation.sh` selects one test with `--test-reporter=tap --test-name-pattern="^${TEST_TITLE}$"` and fails unless the TAP stream contains exactly `ok 1 - <title>`, `# tests 1`, `# pass 1`, `# skipped 0`. Evaluated against the file's four registered `test()` names, the anchored pattern matches **exactly one** — the intended PostgreSQL-backed case — and the title contains no regex metacharacters and no TAP-escapable characters, so the compared line is byte-exact.

Node 26.7.0 source evidence (`internal/test_runner`) confirms no silent skip: name-filtered tests take `filteredRun()`, which replaces the reporter with a no-op, and `countCompletedTest()` is only reached from `report()`; filtered tests therefore never increment `tests`/`skipped` and never claim a `testNumber`. Only the selected test can produce `ok 1`, `# tests 1`, `# pass 1`, `# skipped 0`. Any deviation — zero matches, a skipped test, extra tests, or non-TAP output — trips the awk guard, and `set -euo pipefail` makes that the script's exit code. The test's own `skip:` option is false because the script exports `BOS_LOCATION_TEST_DATABASE_URL` immediately before invoking it.

Runtime confirmation still requires the disposable loopback run and is not performed here.

## Local remediation pass (2026-12-03 09:18 IST)

Two local defects were fixed without touching hosted services, and no PostgreSQL cluster was started.

**Documentation defect — `docs/supabase-dev-setup.md`** (tracked, otherwise unmodified, last authored 2026-11-09). It asserted the repo has 6 migrations and no `.env`/`.env.local`, and that the development target is unconfigured. All three are false today: 87 migrations exist, both env files exist and select `obkfgxjzlscungkhbyvq`, and offline preflight passes for it. A banner now marks the historical sections, states the verified facts, warns against re-running the "create a new project" steps on a configured checkout, and points at the current local guides; the false rows in §1, the "only project visible" claim in §2, and the "unknown and unconfigured" claim in §5 were corrected in place.

**Regression guard — `tests/repo-script-integrity.test.mjs`** (new, database-free). It locks in the defect class fixed earlier this session: `android/gradlew` is tracked `100644`, so a bare `./gradlew` fails with `Permission denied`. The test asserts that every shell script parses (`bash -n`), that every `./gradlew` occurrence in `package.json`, `scripts/`, `deploy/`, `supabase/tests/`, and `.github/workflows/` is invoked as `bash ./gradlew`, that both known Gradle entry points keep that form, that `package.json` script paths exist, and that the Maps harness keeps its fail-closed TAP guard whose title matches exactly one registered test.

| Command | Exit | Result |
|---|---|---|
| `./node_modules/.bin/tsx --test tests/repo-script-integrity.test.mjs` | 0 | 5 tests, 5 passed, 0 failed, 0 skipped, 486 ms |
| `npm run lint` | 0 | `tsc --noEmit` clean |
| `npm run build` | 0 | built in 1.30 s; 500 kB chunk warning unchanged, informational |
| `bash -n` sweep over 73 scripts | 0 | 0 failures |
| `node --check` sweep over 155 `.mjs` | 0 | 0 failures |
| `npm run audit:duplicates` | 0 | no shadowed route; 2 unimported server modules reported (pre-existing, not removed) |
| `npm ls tar --all` | 0 | `tar@8.0.2 overridden` — lockfile carries 8.0.2, outside the advisory ranges; a live `npm audit` re-run was not performed |

The full `npm test` suite was deliberately not re-run: it provisions a disposable loopback PostgreSQL cluster, which requires the explicit scope approval still outstanding.

## MCP and agent-skills status (2026-12-03 09:27 IST)

**Supabase MCP already existed — nothing was added, so no duplicate entry exists.** `~/.grok/config.toml` carries `[mcp_servers.supabase]` with `url = "https://mcp.supabase.com/mcp?project_ref=obkfgxjzlscungkhbyvq&features=docs,account,database,debugging,development,functions,branching,feedback,notebooks"` and `enabled = true`; `grok mcp list` (exit 0) prints exactly that one server.

`grok mcp doctor supabase` exits **1**: the server starts (0.7 s) and the handshake fails with `AuthRequired`. Registration and process start are therefore proven; **connectivity is not**. The remaining step is interactive OAuth, which only the owner can complete (`grok mcp login supabase`). No token was read or printed, and no MCP tool was called.

`supabase/agent-skills` was absent from `~/.agents/skills` (15 skills) and from the Grok and Claude skill trees. It was cloned to a temporary directory (upstream commit `c9be0e9`, dated 2026-10-02), inspected, and its two skills were installed at user level: `supabase` and `supabase-postgres-best-practices` — 17 skills now. Nothing from the repository was executed, and the skill's suggestion to fetch `https://supabase.com/changelog.md` was not followed.

Security guidance taken from that skill and applied as a read-only check of `supabase/migrations/`:

| Check | Result |
|---|---|
| `user_metadata` used in authorization | none found |
| `UPDATE` policy missing `WITH CHECK` | 0 (all `FOR UPDATE` policies carry it) |
| Views without `security_invoker` | `public_provider_profiles` uses `security_invoker = true`; `public.ad_public_projection` omits it but is granted only to `bookourspace_ads_server`, not to `anon`/`authenticated`, and filters to published rows — guidance deviation, not an anonymous exposure |
| `auth.role()` (deprecated) | 4 occurrences, all `= 'service_role'` / `<> 'service_role'`, not the anonymous-sign-in trap (`= 'authenticated'`); advisory only |
| Table with RLS disabled | `ad_campaigns` has RLS enabled with a server-only policy |

No schema or migration file was changed: correcting these would require a new approved migration and a re-verified manifest/ledger, which is owner-gated.

## Loopback confirmation and MCP re-check (2026-12-03 09:33 IST)

**Maps harness — runtime confirmed, owner-approved single-command scope.** `bash supabase/tests/run_location_search_validation.sh` exited **0** against PostgreSQL 17.11 on a fresh loopback cluster. The TAP stream carried exactly the four lines the guard requires:

```
ok 1 - PostgreSQL-backed location API is paged, cacheable, private at table level, and fast on cache hits
# tests 1
# pass 1
# skipped 0
```

That converts the earlier static analysis into executed evidence: the name filter selects exactly one case, it runs rather than skips, and no extra test is counted. The fixture SQL also printed `PASS` for the 94-row catalog, client table/RPC denial, service access, normalized uniqueness, prefix+alias search, district filter, and three access indexes; benchmark p95 1.04 ms over 60 cached samples. Cleanup was ownership-checked: **0** leftover `bos-location-search.*` directories and no stray `postgres` process.

**Cleanup hardening — session-revocation harness.** `supabase/tests/run_session_revocation_two_instance.sh` wrote a `.owned` marker but its `cleanup()` deleted `$TMP_ROOT` without re-checking it. The function now verifies the marker content and parent directory, and refuses with `Refusing cleanup:` on mismatch, matching the other two harnesses. `bash -n` exit 0.

**Two regression guards added** to `tests/repo-script-integrity.test.mjs`: (1) every scratch harness must compare its ownership marker before deleting, (2) the unit runner must strip hosted markers, force a local client target, and mark its database disposable. Suite now **7 tests, 7 passed, 0 failed, 0 skipped** in 456 ms, exit 0.

**MCP re-check — still unauthenticated.** After the owner reported completing `grok mcp login supabase`, `grok mcp doctor supabase` still exits **1** with `AuthRequired`, and `grok mcp list-tools supabase` exits **1** with "MCP 'supabase' requires authentication. Please run: grok mcp login supabase." `~/.grok/auth.json` mtime remains **04:16:24**, far older than the login attempt, and no MCP/OAuth token file exists under `~/.grok`. The login did not persist in this profile, so no MCP tool can be used as an evidence path yet.


## Two approved loopback checks, 2026-12-03 IST

- `bash supabase/tests/run_session_revocation_two_instance.sh` on PostgreSQL 17.11 exited **0**. One passed, zero failed, zero skipped. Revocation written through one pool was visible to the other. Repeating the revocation left one unexpired row storing the hash without the raw signature.
- `LC_ALL=C LANG=C bash supabase/tests/run_location_search_validation.sh` on PostgreSQL 17.11 exited **0**. One passed, zero failed, zero skipped. Fixture SQL verified all 94 rows, client table and RPC denial, service access, normalized uniqueness, prefix and alias search, district filtering and three access indexes. The filtered API test reported p95 **1.90 ms** over 60 cached requests and payloads of **2,760 bytes raw / 753 bytes gzip**. Earlier attempts exited 1 during PostgreSQL startup with an unset locale. The successful run used the C locale.
- The harnesses used separate temporary clusters bound to `127.0.0.1`. After removing the test-generated Node/tsx caches, the scratch directory and process check exited **0**, with no test PostgreSQL process or scratch directory left.

These results apply to the local checks at HEAD `f44fcfce727923a69c3eb18db70ae178aa6d6ed8`. Production identity and hosted verification remain separate gates.

## Owner decision and release-candidate scope

The owner confirmed that `obkfgxjzlscungkhbyvq` is development only and contains no production data. Production infrastructure is deferred, including a separate paid Supabase project. Earlier production identity findings remain historical evidence. Active Cloud Run discovery is no longer a release-candidate prerequisite.

- **Development readiness — local baseline verified, hosted development security closure pending.** Preserve the recorded loopback and Tier 2 results. Revalidate only affected checks when code changes. The CLI login-role incident and legacy service-role JWT exposure remain development security issues. The reported expired role with elevated membership and the later rejected login do not establish current cleanup. Credential rotation and retirement remain unverified. With scoped approval, inspect current role state and redacted consumer metadata, then reconcile the development ledger and schema, RLS, grants, RPCs and Storage policies. Prepare separate change plans for any role change, migration or credential rotation.
- **Future production launch readiness — deferred by owner.** Keep launch integrations fail-closed and use mocks for local validation. Review production infrastructure, recovery, provider credentials and release verification when the owner resumes launch work.

## Approved development security inspection, 2026-12-03

Target `obkfgxjzlscungkhbyvq` only. Supabase MCP `execute_sql` used `BEGIN READ ONLY`, catalog SELECTs and `ROLLBACK`. At 04:14:46 UTC the server confirmed read-only mode. The `pg_roles`, `pg_auth_members` and `pg_shdepend` query found `cli_login_postgres` with NOLOGIN, NOINHERIT, no superuser, BYPASSRLS, CREATEROLE or CREATEDB, expiration 2026-12-02 22:31:06.595317 UTC, and zero direct ACL dependencies. Membership in `postgres` remains, with SET allowed, ADMIN and INHERIT false. Login is disabled and the validity timestamp has passed. Membership remains an open incident finding. No login or role switch was attempted.

Supabase MCP `list_migrations` returned 85 rows. The local 87-entry manifest matched 84 by version and name. No duplicates or name mismatches. The additional hosted entry was baseline `00000000000000`. Local versions `20261129100000`, `20261130120000` and `20261201000000` remain absent. Catalog checks using `pg_class`, `pg_policies`, `table_privileges`, `pg_proc`, and `to_regclass` confirmed the revocation and campaign tables are absent. RLS is enabled on 92/92 public, 1/1 private and 10/10 Storage tables. Only the private table has forced RLS. There are 175 public policies, eight Storage object policies, 703 visible table-grant entries for anon/authenticated/service_role, and 12 public SECURITY DEFINER functions executable by anon. Counts establish deployed inventory. SQL-body parity, the five search-path changes' deployed effects, and per-policy and per-RPC authorization remain unverified.

Credential inventory used `rg -l 'SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY' src server.ts deploy .github supabase scripts`. The server, OAuth check script, and local Realtime harness reference the variables. Cloud Run YAML and the production environment example describe expected configuration. Scanning and validation references are not evidence of credential consumption. Deployed consumers, active key versions and rotation remain unverified. No credential values were retrieved.

### Separate approval requests

- **Role remediation:** For development only, ask Supabase Support to confirm which managed workflow owns the residual `postgres` membership and whether its removal is supported. Then request approval for the exact membership removal or supported cleanup, with CLI impact documented. Capture the current membership options for recovery planning, and require a fresh catalog read to prove the elevated membership is gone. Any restoration would require separate approval.
- **Credential rotation:** For development only, request redacted active-consumer and version metadata first. Then seek separate approval to migrate confirmed consumers to scoped server-only replacement credentials and invalidate the exposed legacy credential via the provider-supported procedure. Account for any legacy anon keys or sessions affected by JWT changes. Verify consumer health, replacement use and retirement. Roll forward with fresh credentials if needed, keeping the exposed credential retired.

## Release-candidate harness fix

The Maps runner now sets `LC_ALL=C LANG=C` internally. Previously the approved run failed during PostgreSQL 17 startup on macOS without a caller-supplied locale. Running the changed script via `env -i` without locale variables against a new loopback PostgreSQL 17.11 cluster exited 0. The catalog SQL assertions passed for all 94 rows and the selected API case recorded 1 pass, 0 failures, 0 skips, with cached p95 1.01 ms over 60 requests. The scratch cluster and test cache were removed. `node --test tests/repo-script-integrity.test.mjs` exited 0 with 7 passes, 0 failures, 0 skips. Shell syntax and `git diff --check` also exited 0. Application suites and builds were reused from prior evidence because the change affects only the validation harness.

## Production classification correction (2026-12-03 10:02 IST)

Owner decision applied: local PostgreSQL is development; `obkfgxjzlscungkhbyvq` is the intended production backend; SMS and Push stay disabled; no GCP/Cloud Run work.

The code contradicted that decision, so the guard was corrected rather than left as documentation debt:

| File | Change |
|---|---|
| `src/server/supabaseProductionGuard.ts` | Removed `obkfgxjzlscungkhbyvq` from `DEVELOPMENT_SUPABASE_PROJECT_REFS` (legacy refs remain) and rewrote the header to the owner decision. Production still requires an explicit `BOS_PRODUCTION_SUPABASE_PROJECT_ID`, still refuses disagreement, and still refuses a same-process development designation. |
| `.env.example` | Development database designation is now `local`; the production declaration is documented; the browser-preview allowlist is labelled preview-only. |
| `deploy/env.production.example` | Headings now name the existing project as the production backend instead of "dedicated" project language. Placeholders and Cloud Run substitution are untouched. |
| `tests/production-supabase-separation.test.mjs` | Development fixture moved to the legacy ref; added positive coverage that the existing project is a valid explicit production target and negative coverage that it is refused when also designated for development. |

| Command | Exit | Result |
|---|---|---|
| `./node_modules/.bin/tsx --test tests/production-supabase-separation.test.mjs` | 0 | 13 tests, 13 passed, 0 failed, 0 skipped |
| `./node_modules/.bin/tsx --test tests/repo-script-integrity.test.mjs` | 0 | 7 tests, 7 passed, 0 failed, 0 skipped |
| `npm run lint` | 0 | `tsc --noEmit` clean |
| `npm run build` | 0 | built in 1.53 s; 500 kB chunk warning informational |
| `npm run supabase:preflight` | 0 | PASS for `obkfgxjzlscungkhbyvq`; still offline, key value not shown |

Not run: `npm test` and the remaining loopback harnesses — no approval, and no PostgreSQL was started.

Conflict to resolve by its owner: `BOOKOURSPACE_ENVIRONMENT_CLASSIFICATION_20261203.md`, written by the concurrent session, still states the project is development-only. It is not one of the seven protected reports, but it is their file, so it was left untouched.


## Latest owner direction and remaining P0/P1 execution sequence

The latest owner decision supersedes the previous environment designation. Local PostgreSQL is development. Project `obkfgxjzlscungkhbyvq` is the intended production backend and has no production data per the owner. GCP and Cloud Run are out of scope. Keep local HMAC fixtures confined to loopback development. They exercise application session handling. Real identity and direct database authorization require Supabase Auth JWTs, verified server identity and RLS checks. Keep live providers disabled pending approved launch configuration.

Local fix: the production startup guard now rejects a configured malformed, non-Supabase, non-HTTPS or non-origin Supabase URL instead of silently ignoring it. Validation errors name the variable without copying its value. The focused production-target suite passed 14 tests with zero failures or skips, and `git diff --check` passed.

1. **P0 credential exposure.** For this ref, obtain redacted active consumer/version metadata and identify affected legacy anon keys and sessions. Approve provider-supported replacement of confirmed server consumers, then invalidate the exposed legacy key. Impact is interrupted Auth or API access if consumers are missed. Keep replacement credentials server-only and recover by rolling forward with fresh credentials. Confirm consumer health and old credential invalidation without disclosing its value.
2. **P0 CLI role.** Obtain Support confirmation for removing the residual `postgres` membership from `cli_login_postgres`. Approve that exact change only after confirming no supported workflow depends on it. Capture current attributes and grant options before the change. Verify the role stays NOLOGIN and the elevated membership is absent afterward. Restoration of access requires separate approval.
3. **P1 migration and security closure.** Obtain an approved read-only refresh of the ledger and exact schema effects, plus a verified recovery point and restore procedure. If still missing, rehearse and then request approval to apply only `20261129100000`, `20261130120000`, `20261201000000` in that order. Verify the three ledger rows, revocation and ad tables, forced RLS and expected grants, ads role membership and all five search paths. Capture previous function settings. For rollback, preserve revocation and audit rows, disable dependent app features if needed, and review any restoration of function settings separately. Validate booking, cancellation, payments, admin, and Storage/RPC role boundaries with fixtures in an isolated test environment before any live rollout.
4. **P1 release acceptance.** Confirm the required provider scope, redacted launch configuration and signed release prerequisites. Reuse recorded build and provider-mock baselines where unchanged.

## Current hosted approval gates

First obtain a supported authenticated read-only path scoped to `obkfgxjzlscungkhbyvq`. Refresh the ledger, schema and function definitions, RLS and Storage predicates, grants, 12 previously observed anon-executable SECURITY DEFINER RPCs, role membership, and redacted credential consumer metadata. Capture backup timestamp, coverage, retention and a verified recovery procedure before requesting writes. Review each RPC's intended caller and effective EXECUTE grants before proposing individual changes. A count alone does not justify blanket revocation.

| Separate write approval | Change and risk | Recovery and success criteria |
|---|---|---|
| `20261129100000` | Install the private session revocation table, forced RLS, policy and service grants. A partial deployment can disrupt logout or revocation checks. | Keep existing revocation records. Verify the exact schema, denied client grants and durable cross-instance revocation before enabling dependent behavior. |
| `20261130120000` | Install ad campaign, audit and projection objects and required NOLOGIN role privileges. Verify role creation authority and ensure runtime principal matches the grant. | Disable ads if rollback is needed and preserve audit data. Verify tables, sequence, projection, policies and least privilege. |
| `20261201000000` | Pin search paths for five confirmed helper signatures. Existing unqualified references must work with the new paths. | Capture previous function settings and verify runner atomicity. Require all five updated settings, unchanged bodies and grants, and passing dependent checks. Restore a setting only with separate approval. |
| RPC grants | Propose exact signature and revoke only after proving current access exceeds the intended caller contract. | Capture existing ACLs. Verify denied and allowed roles in disposable tests. Restore an essential grant only after reviewing the exposure. |
| CLI role membership | Use the Support-confirmed procedure to remove the residual postgres membership. Confirm tooling impact first. | Record current membership options. Verify NOLOGIN and removal. Any access restoration requires separate approval. |
| Legacy credential | Inventory consumers, replace verified server-side references, then invalidate the exposed legacy credential. Legacy anon and session impact must be accounted for. | Recover with fresh credentials. Verify service health and retirement without copying secrets. |

Local native release fix: malformed API origins containing user info or query data now fail without echoing the supplied value. Two synthetic probes exited 2 as intended. Shell syntax, the script-integrity suite (7 passed, 0 failed, 0 skipped), and diff validation exited 0. Maps and session tests were reused.

## Production credential consumer inventory, 2026-12-03 04:32 UTC

Target `obkfgxjzlscungkhbyvq`. Authenticated Supabase MCP `list_edge_functions` returned an empty list. Supabase CLI 2.117.0 `secrets list --project-ref obkfgxjzlscungkhbyvq -o json` exited 0. Its metadata output was filtered to counts and allowlisted fields before display. One listed secret, zero credential-name matches, no values or digests retained. The custom secret listing does not establish whether legacy runtime defaults are enabled or whether a secret with another name contains a legacy credential.

| Candidate | Evidence and status | Version, usage and compatibility |
|---|---|---|
| Supabase Edge Functions | Verified zero deployed functions at inspection time. | No deployed consumer identified. |
| Node media validation and account closure | `server.ts` prefers `SUPABASE_SECRET_KEY` with legacy fallback. Deployed presence is unverified. | No active version or last use available. Both HTTP adapters handle opaque replacement keys via apikey without sending them as Bearer JWTs. |
| Cloud Run | Template points at a server secret reference. Historical deployment discovery does not establish a serving deployment. | No resolved secret version or usage. Runtime verification remains out of scope. |
| OAuth check and local Realtime harness | OAuth occurrence is a scanner pattern. Local test scaffolding has role-key references and a local safety scrub. | Neither proves hosted consumer activity. No hosted version or use established. |
| External jobs, CI, mobile/web legacy anon clients and other services | No authoritative consumer inventory supplied. | Unknown. Include legacy anon dependents in impact review if the provider disables both legacy API keys together. |

Exact retirement scope remains unverified. Obtain redacted API key enabled status and identifiers, last-used metadata where available, and resolved consumer secret versions from owners. Unattributed traffic or missing last-used metadata cannot prove zero usage.

**Separate approvals:** approve server-only replacement provisioning and named consumer cutover first. Smoke-test media and closure authorization and required client flows without displaying secrets. Then approve exact legacy API key deactivation after consumer coverage is complete. New keys can coexist with legacy keys, so cut over before deactivation. If a consumer fails, pause deactivation and repair or replace its configuration. After deactivation, recover with fresh credentials and keep the exposed key retired. Verify consumer health, legacy key rejection by an authorized operator and no remaining legacy consumers. Any JWT signing-key rotation is a separate change with a session impact review.

## API key metadata access follow-up

For `obkfgxjzlscungkhbyvq`, the documented Management API `GET /v1/projects/{ref}/api-keys/legacy` returns a project-wide boolean for the legacy anon and service_role keys and requires `api_gateway_keys_read` (OAuth `secrets:read`). The connected tools do not expose this operation, and no Management API token was present in the process environment. CLI help documents a reveal flag for new secret keys, but does not guarantee omission of legacy JWT values for this installed CLI. The key-list command was therefore not run.

Legacy enabled status and key identity, new secret-key identities and active status, backing secret-store versions, last use and deployment bindings remain unverified. The previous Edge Function inventory and the media-validation and account-closure candidates were reused. Missing metadata does not establish disabled or unused status.

Next action is read-only: provide project-scoped metadata access with `api_gateway_keys_read` and without secret-value read permission through an approved provisioned connection, or have the owner report the legacy toggle and redacted key records from Settings → API Keys without revealing keys. For usage and bindings absent from Dashboard metadata, request provider-supported evidence from Supabase Support and redacted version/binding metadata from the consumer owner. No rotation or deactivation is approved by this checkpoint.

## Data API RPC exposure reconciliation

Read-only Supabase MCP catalog query against `obkfgxjzlscungkhbyvq` used `pg_proc`, `pg_namespace`, `has_function_privilege` and effective `PUBLIC` ACL expansion. It found 112 non-trigger public functions executable by anon or authenticated. Of these, 51 were executable by anon, 112 by authenticated, and 39 had PUBLIC EXECUTE. There were 64 SECURITY DEFINER functions, 12 executable by anon and none with PUBLIC EXECUTE. This database catalog includes extension helpers and overloads. It does not establish the exact 40-route PostgREST inventory, current exposed schema configuration, or automatic table exposure setting.

Anonymous SECURITY DEFINER signatures: `business_publicly_available(uuid)`, `can_access_business_module(uuid,text[])`, `class_batch_availability(uuid)`, `provider_contact_details(text)`, `service_listing_profile(text)`, `service_listing_slots(text,date,date)`, `stay_availability(uuid,date,date)`, `stay_listing_is_publicly_bookable(text)`, `stay_night_calendar(text,date,date)`, `stay_price_quote(uuid,date,date,integer)`, `venue_public_calendar(text,timestamp with time zone,timestamp with time zone)`, `venue_quote(text,timestamp with time zone,timestamp with time zone,text,integer,text[])`.

The business availability helpers are referenced by RLS policies in `20261112030000_business_ownership_phase3_rls.sql`. Keep anonymous EXECUTE pending negative and positive policy coverage. `provider_contact_details(text)` is called from `src/lib/stayDiscoveryData.ts` and the local definition limits results to active listings with owner consent, enabled contact and verified channels. Do not remove the caller's access on the basis of SECURITY DEFINER alone. The existing `supabase/tests/authenticated_rpc_security_audit_test.sql` supplies the baseline for server-only RPC grants and role-bound tests. Catalog metadata establishes caller eligibility, not authorization inside each body.

Required read-only inputs for the exact change plan: redacted current PostgREST RPC route inventory with overloads, Data API exposure settings, and the canonical Flutter source path or an owner-confirmed exclusion. Reconcile definitions and policy dependencies against the existing migration audit before classifying unmatched entries as unused. No confirmed unsafe grant with a verified caller impact and rollback was identified in this pass, so no grant SQL or new regression claims were recorded. For any confirmed finding, capture the existing ACL, propose the signature-specific change, and require disposable positive caller tests plus anonymous and non-admin denial tests before separate hosted approval.

## Targeted deployed RPC body review

On the intended production ref `obkfgxjzlscungkhbyvq`, Supabase MCP ran a read-only transaction against only the named anonymous candidates and selected admin/refund/dispute RPCs. It selected exact signatures, `pg_get_functiondef`, `proconfig`, and effective EXECUTE for anon, authenticated, service_role and PUBLIC. All 12 previously listed anonymous signatures remain definers with anon EXECUTE. No thirteenth signature appears in the supplied catalog or the targeted results. The source and scope of the reported 13 need the original signature list to reconcile. The connector did not expose the Dashboard's 40 selected entries, which remain unverified.

- Public discovery, contact, availability and venue functions use explicit search paths. Contact returns consented and verified channels only on active listings with contact enabled. Public calendar and availability functions expose inventory aggregates or busy windows. The business helpers use `search_path=public`, qualify their relations and are used by RLS. Preserve these grants pending caller and policy tests.
- Confirmed deployed finding: `public.stay_price_quote(uuid,date,date,integer)` is an anonymous definer with empty search_path, and its pricing query filters only room type UUID. It does not require an active room, property or public-bookable listing. `public.stay_night_calendar(text,date,date)` checks an active property and listing, but does not use the canonical public-bookability check. Keep public quote and calendar grants. Propose signature-specific body fixes that reuse the canonical availability gate, preserving the public return contract. Rehearse with approved and unpublished/ineligible fixtures. Require published quote and calendar success, denial for inactive room or ineligible listing as applicable, and preserved authorized owner/admin behavior where supported. Save previous definitions and ACLs for rollback. An ACL revoke would break legitimate public use and is not proposed.
- Reviewed PG refund approval, fee waiver, adjustments, booking overview, and dispute review/resolution bodies check `auth.uid()` and active admin role. Venue dispute resolution and category mutation also check active admin authorization. Dispute-open functions are party-scoped paths, not blanket admin-only operations. PG refund/dispute bodies establish admin checks, but the additional Super Admin financial control depends on trigger coverage, which this body read did not verify.

No hosted definitions, grants or settings changed. No tests ran. Obtain the redacted exact Dashboard selections and original 13-signature evidence before final ACL recommendations. Separately review the local quote/calendar hardening and regression plan before any hosted body change.

## Stay quote and calendar authorization fix

A read-only Supabase MCP transaction on `obkfgxjzlscungkhbyvq` captured the exact deployed definitions, postgres ownership and ACLs for both functions. EXECUTE was granted to postgres, anon, authenticated and service_role, with no PUBLIC grant. The local migration `20261203050000_gate_public_stay_quote_and_calendar.sql` uses CREATE OR REPLACE and leaves both ACLs, security modes and search paths unchanged. Quotes require an active room, an active property and canonical public bookability. Calendars retain active property and listing checks and require the same canonical gate. An ineligible quote returns no rows. An ineligible calendar retains the LISTING_NOT_FOUND error contract. Rollback SQL under `supabase/rollback` restores the captured definitions while retaining the same ACLs.

Disposable PostgreSQL applied baseline plus all 88 migrations. `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/stay_owner_approval_test.sql` exited 0. The fixture passed anonymous published quote and calendar checks, inactive room and property checks, and suspended-owner checks, along with the existing unpublished checkout and approval checks. Rollback and reapply completed and ACL comparison passed. Scratch cleanup was verified. Manifest validation and `git diff --check` exited 0. Hosted write approval remains pending. Review the exact migration, pre-change definitions, recovery evidence and post-apply ACL and caller verification before applying to the named project.

## Approved stay RPC deployment preflight

The linked ref matched `obkfgxjzlscungkhbyvq`. Manifest verification passed for all 88 local migrations. The forward/rollback diff showed only the intended eligibility predicates and comments. Read-only Supabase MCP ledger inspection returned 85 rows and confirmed `20261203050000` is absent. Read-only catalog inspection confirmed that each deployed body exactly matches the captured rollback definition. Both remain owned by postgres, SECURITY DEFINER with empty search_path, and EXECUTE for postgres, anon, authenticated and service_role only. The canonical helper signature exists.

**Stopped before apply at the owner's recovery gate.** The available recovery report records eight completed daily physical backups and PITR disabled, and explicitly records that restoration was unverified. No current verified recovery point and restore evidence was available for this deployment. The exact migration remains unapplied. No post-apply checks or production smoke tests ran. Obtain project-scoped recovery evidence for a usable backup and its restore procedure before resuming the approved single migration. The SQL rollback covers these function bodies and retains their ACLs.

## Production recovery prerequisite for stay RPC deployment, 2026-12-03

Authenticated Supabase CLI 3.4.0 `supabase backups list --project-ref obkfgxjzlscungkhbyvq -o json` with redacted metadata filtering exited 0. The CLI confirmed React, the expected production ref, and region ap-south-1. WAL-G is enabled and PITR is disabled. Eight available physical backup entries were COMPLETED. The newest listed candidate was **2026-12-03 02:38:56.335 UTC** and the oldest was **2026-11-26 02:39:02.740 UTC**. Entries gave insertion timestamp, physical-backup indicator and status. They did not give expiry or guaranteed future retention. COMPLETED establishes that the provider recorded a backup, not successful restoration.

**RECOVERY NOT VERIFIED.** Supabase documents provider-managed daily restore through Database → Backups. Physical backups are not downloadable for local restoration. No approved, existing isolated hosted destination with support for restoring this specific physical snapshot was verified. Production restore was excluded. The existing local drill uses pg_restore on a logical dump and can validate a separate recovery artifact, not this managed physical backup. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups)

No-cost alternative: approve and provision a supported read-only PostgreSQL connection without the temporary CLI login role. Agree artifact scope and handling, then stream an encrypted logical snapshot with verified TLS, restore only to a fresh loopback cluster, and compare schema, grants, function definitions, ledger and approved data assertions. Verify restore exit status, capture duration, and explicitly account for Auth, roles and Storage object coverage. Clean up only owned scratch resources. Record that the resulting evidence applies to the logical artifact. A provider-assisted rehearsal of the physical snapshot instead requires confirmation of an existing isolated destination and its restore capability. No restore, settings change, migration or paid operation occurred. The stay RPC deployment remains pending.

## Logical recovery artifact preflight

**BLOCKED.** PostgreSQL 17.11 `pg_dump` and `pg_restore` are installed. The macOS Keychain metadata lookup for `bos-production-backup` exited 0 without requesting its value. That establishes a Keychain entry only. Its target, privileges and TLS settings were not verified. The existing backup script passes a credential-bearing URL to `psql` and `pg_dump` as a process argument, so it was not used under the current credential-handling requirement. The supported connector's SQL access is not a libpq connection for a consistent pg_dump snapshot.

Process inspection found four PostgreSQL processes, including one with a test-cluster name. A process name does not prove ownership or availability for a restore. No existing disposable loopback restore destination was supplied or verified as dedicated to this task. No connection, backup, or restore was attempted. To proceed, identify and authorize an existing isolated loopback destination and provision a supported project-scoped read-only libpq connection with verified TLS. Use a protected password file and non-secret connection metadata, and scope the logical snapshot to definitions, dependency schema, ACLs and migration ledger. Verify restored objects and roles before recording recovery. Physical backups, PITR, Storage object content, and any omitted application data remain outside this proof. The approved stay RPC migration remains pending.

## Logical recovery connection and destination checks

**BLOCKED.** A metadata-only `security find-generic-password -s bos-production-backup` lookup showed a generic service entry, an account label and no description. The metadata did not establish the PostgreSQL host, target project, role, or TLS mode. The password payload was not requested. No libpq session or role verification was attempted. Require independently supplied nonsecret connection metadata for `obkfgxjzlscungkhbyvq`, a supported read-only role, and a trusted CA with `sslmode=verify-full`. Once provisioned, verify project mapping and run a catalog-only `BEGIN READ ONLY` transaction checking session/current user, role attributes, transaction mode and TLS before any dump.

The existing `supabase/tests/backup_production_readonly.sh` passes the Keychain URL to libpq tools as a process argument. The report-only edit boundary leaves the script unchanged. Proposed patch: require a vetted, password-free libpq service configuration, hand off credentials through an owner-only temporary `PGPASSFILE` under a private directory with umask 077, disable tracing before obtaining credentials, reject connection strings containing passwords, avoid verbose credential diagnostics, and remove only invocation-owned temporary files on exit. Validate with a synthetic credential and process-argument/log checks before real use.

PostgreSQL process inspection detected four processes, one named like a scratch cluster. The name does not prove ownership, host, port, database or disposability. Require the authorized owner to identify an exact existing loopback PG17 host, port and database, with an ownership marker and confirmation it can be used for restoration. No destination connection, dump or restore occurred. Once both prerequisites pass, request separate confirmation before creating or restoring the artifact. Stay RPC migration remains pending.

## Backup credential hardening

The production backup script disables tracing before credential handling, rebuilds a password-free DSN from validated host, user, port and database, forces `verify-full`, and writes the password via stdin to a temporary mode-600 libpq password file. It removes that file on exit and on handled interrupts. Source dump diagnostics are suppressed rather than persisted. `bash -n supabase/tests/backup_production_readonly.sh`, `bash supabase/tests/backup_keychain_guard_test.sh` and `git diff --check` exited 0. The guard regression used synthetic Keychain data and Bash tracing, checked output for leakage and verified password-file cleanup. No database client connection occurred.

Nonsecret repository configuration identifies direct `db.obkfgxjzlscungkhbyvq.supabase.co:5432/postgres` as role `postgres` and the session pooler `aws-0-ap-south-1.pooler.supabase.com:5432/postgres` as `postgres.obkfgxjzlscungkhbyvq`. Its older TLS default is require, overridden by verify-full in the hardened production script. These are configured candidates. Keychain metadata did not confirm the stored endpoint, effective role, or CA trust. Neither configured username proves a scoped read-only role. No authorized disposable restore instance was identified. The stock rehearsal also restores to its own cluster without ownership replay. Exact ownership and ACL verification require a separately scoped restore plan.

**BLOCKED:** provide authoritative nonsecret source details for a supported read-only connection and verified CA, plus the exact owner-authorized existing disposable loopback destination. Verify both before seeking separate backup and restore approval. No secret was read, and no backup, restore or hosted action ran.

## Stay RPC recovery execution gate

Local preflight at HEAD `f44fcfc` found pg_dump 17.11 and Supabase CLI 2.117.0. No libpq service or passfile was provisioned in the process environment or standard user paths checked. `PGSSLROOTCERT`, `BOS_PRODUCTION_DATABASE_URL`, `BOS_BACKUP_RESTORE_TARGET` and `BOS_TEST_DATABASE_DISPOSABLE` were unset. The repository direct endpoint matches `obkfgxjzlscungkhbyvq`, but specifies role `postgres` and does not establish an authorized read-only connection. No approved exact restore destination was available. The existing encrypted backup pipeline explicitly uses `--no-owner --no-privileges` and restores with `--no-owner`, so its archive alone cannot demonstrate ownership and ACL recovery.

**Irreducible gate:** Provide project-scoped logical recovery evidence demonstrating the captured definitions, dependencies, owners, EXECUTE ACLs and migration ledger on an isolated target. To generate it here, provision a supported verified-TLS read-only libpq connection via an owner-protected passfile and authorize an exact disposable loopback PostgreSQL 17 destination, with an ACL-preserving dump/restore procedure. No credentials were retrieved, no SQL or restore ran, and no migration was applied by this checkpoint. The last verified hosted ledger showed `20261203050000` absent. Resume with the single approved migration only after recovery passes.

## Disposable restore target preflight

PostgreSQL 17.11 `initdb` and `pg_ctl` were available. Created a new user-owned mode-700 temporary directory with no pre-existing data directory, selected an available loopback port with a socket bind, initialized PG17, and verified the running instance via `pg_ctl status` on its own PGDATA. The listener was bound to 127.0.0.1:52783 with host authentication set to reject during preflight. Stopped the cluster, removed its owned scratch directory and verified removal. A fresh disposable cluster can be recreated for the approved rehearsal. No database restore or backup ran.

The sole remaining external prerequisite is a supported read-only libpq connection for `obkfgxjzlscungkhbyvq`, with independently confirmed endpoint and role, trusted CA and protected passfile provisioning. The generic Keychain metadata does not identify these properties. No libpq service, passfile or CA override was provisioned in the environment checked. No secret was read and no remote connection was attempted. After source verification, obtain separate confirmation for backup and restore, then verify owners, ACLs, bodies, dependencies and ledger before considering recovery complete. The production migration remains pending.

## Read-only recovery connection gate recheck

At HEAD `f44fcfc` with 433 worktree status entries, local Supabase CLI reported 2.117.0 and the Keychain metadata lookup exited 0. Environment presence checks found no libpq service, endpoint/role variables, CA override, passfile or backup URL. The configured/default service file, CA file and passfile were absent. The repository still names the direct and session-pooler endpoints on port 5432 for the approved project, with postgres-based usernames rather than a confirmed read-only identity. The backup script forces verify-full, but its ordinary archive/restore flags omit ownership or privileges and do not meet this rehearsal's parity requirement. `git diff --check` exited 0.

**Gate blocked:** No supported, verified read-only connection profile was provisioned. Supply the owner-approved endpoint, port, database and existing read-only role, plus the local trusted CA path and owner-only passfile path. No secret reads, connection, SQL, backup, restore or apply occurred. Prior disposable PG17 evidence still applies. The approved stay RPC migration remains pending.

## Evidence limitation

An offline preflight cannot establish the project's cloud role, prove a publishable key's ownership, read remote schema/policies, or confirm hosted OAuth redirects. This work intentionally makes no claim that production Supabase connectivity or production readiness is validated.

## Current remediation recheck — 2026-12-03

This section supersedes stale command results above where they conflict with the current worktree and live read-only evidence. Existing dirty changes were preserved; no Git staging, commit, push, destructive reset, credential read, hosted write, role change, migration apply, backup, or restore occurred.

| Check | Current result |
|---|---|
| Repository state | **PASS** — re-inventoried; worktree remains heavily dirty with unrelated tracked and untracked changes preserved |
| Hosted project metadata | **PASS (read-only)** — `obkfgxjzlscungkhbyvq`, `ACTIVE_HEALTHY`, PostgreSQL 17.11.0.011, `ap-south-1` |
| Hosted migration ledger | **PASS (read-only)** — ledger reachable through the approved connector; `20261203050000` is absent |
| Hosted public schema inventory | **PASS (read-only)** — public tables and RLS inventory returned; no Edge Functions are registered through the connector |
| Local TypeScript | **PASS** — `npm run lint` |
| Local unit suite | **PASS with one pre-existing/stale assertion fixed** — initial run 607 passed, 1 failed, 1 skipped; updated harness rerun 5/5 for the affected production-readiness checks; the full suite should be rerun before release sign-off |
| Production build | **PASS** — `npm run build`; informational warning remains for the 514 kB minified chunk |
| Backup guard suite | **PASS** — `bash supabase/tests/backup_guards_test.sh`, 5/5; no hosted connection attempted |
| Recovery target | **BLOCKED** — no approved existing read-only role/connection details or trusted CA/passfile were available; owner must provision or identify them |
| Disposable restore | **NOT RUN** — requires explicit confirmation after the read-only connection gate passes |
| Stay RPC migration | **NOT APPLIED** — recovery gate intentionally failed closed; hosted ledger confirms it is absent |

The local test contract was corrected so the Cloud Run validator test treats the existing Mumbai project as the intended production project and tests the retired development reference for rejection. The backup guard test now matches the shared guard's fail-closed recovery-identity behavior. Both changes are regression-test-only and do not alter production infrastructure.

### Required external action before resuming

Provide or approve an existing least-privilege read-only PostgreSQL role for `obkfgxjzlscungkhbyvq`, its supported session-pooler/direct endpoint metadata, trusted CA path, and owner-only passfile setup. Do not send the password or any credential-bearing URL in chat. Then explicitly confirm the logical backup and restore rehearsal. Only after a verified PG17 restore with schema, data, ownership, ACL, function/search_path, ledger and recovery-integrity checks may the already-approved stay RPC migration be applied.
