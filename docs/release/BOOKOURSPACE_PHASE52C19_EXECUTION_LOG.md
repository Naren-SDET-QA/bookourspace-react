# BookOurSpace — Phase 52C.19 Execution Log

**Date:** 2026-12-01
**Executor role:** Senior Release Engineer / Supabase Security Engineer / Backend Engineer / QA Automation Lead
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking`
**Verdict:** **NO-GO** (see `BOOKOURSPACE_PHASE52C19_PRODUCTION_READINESS_REPORT.md`)

> **This document supersedes the version committed in `63dd252`.** That version was written before measurement and asserted `verify-deployment-config.py` had passed while `PyYAML` was in fact absent (the script could not have run), reported "240 dirty entries" without reconciling the untracked/tracked reclassification, and marked hosted evidence "NOT VERIFIED" for items this phase subsequently verified against the provider. Each row below is either a measured result or an explicitly labelled non-result.

---

## 1. Git reconciliation — SAFE, nothing lost

| Item | Result |
|---|---|
| Branch | `feat/universal-gps-tracking` |
| HEAD at start | `c2740d4c1f8a05c865973cf846a0020e29801818` |
| Charter checkpoint `826c687a` | **ancestor of HEAD** — not lost, not diverged |
| Commits since checkpoint | 2, docs-only: `63dd252` (52C.19 charter docs), `c2740d4` (52C.20 docs) |
| Worktree at start | 191 entries — 68 modified, 123 untracked, **0 staged** |
| `git diff --check` | **exit 0** |

**"Approximately 240 dirty entries" explained:** untracked-to-tracked reclassification between phases changed how the same files are counted; 68 + 123 = 191 is the live figure, and the delta is a counting artefact, not lost work. Nothing was deleted.

**Commands deliberately not used:** `reset`, `clean`, `stash`, `checkout --`, `push --force`. No destructive Git operation was executed at any point.

**Commits made this phase:** none. All changes remain uncommitted working-tree edits so pre-existing dirty work stays separable, exactly as the charter requires.

---

## 2. Operations executed

| # | Operation | Class | Result |
|---|---|---|---|
| 1 | Git status / HEAD / ancestry reconciliation | SAFE | **PASS** |
| 2 | `npm run lint` (`tsc --noEmit`) | SAFE | **PASS** — exit 0 |
| 3 | `npm test` (baseline confirmation) | SAFE | **PASS** — 556 total, 536 pass, 0 fail, 20 skipped |
| 4 | `npm run build` (Vite production) | SAFE | **PASS** — exit 0, 825 ms |
| 5 | `npm run test:db` (throwaway PG17, all 86 migrations) | SAFE | **PASS** — `EXIT=0` |
| 6 | `verify-deployment-config.py` under PyYAML venv | SAFE | **PASS** — 47/47, exit 0 |
| 7 | `npm audit` | SAFE | 1 moderate (`glob`, build-time only) |
| 8 | `npm run e2e` (chromium project) | SAFE | **154 passed / 31 skipped / 0 failed**, exit 0 |
| 9 | `npx playwright test` (all three engines) | SAFE | **see §3.3** |
| 10 | `git diff --check` | SAFE | **PASS** — exit 0 |
| 11 | Hosted identity via authenticated CLI | SAFE (read) | **DONE** |
| 12 | Live migration ledger reconciliation | SAFE (read) | **DONE** — 84 applied / 2 pending |
| 13 | Hosted pre-flight for pending migrations | SAFE (read) | **DONE** — 0 of 5 objects exist |
| 14 | Auth config, Edge Functions, backups via management API | SAFE (read) | **DONE** |
| 15 | RLS / storage / role / grant inspection (`SELECT`-only helper) | SAFE (read) | **DONE** |
| 16 | Hosted migration apply | APPROVAL REQUIRED | **NOT EXECUTED** |
| 17 | `DROP ROLE cli_login_postgres` | APPROVAL REQUIRED | **NOT EXECUTED** |
| 18 | Legacy `service_role` JWT rotation | APPROVAL REQUIRED | **NOT EXECUTED** |
| 19 | Auth `site_url` / SMTP reconfiguration | APPROVAL REQUIRED | **NOT EXECUTED** |
| 20 | Cloud Run deploy | BLOCKED + APPROVAL | **NOT ATTEMPTED** |
| 21 | Restore / PITR drill | BLOCKED (destructive/paid) | **NOT ATTEMPTED** |
| 22 | Razorpay provider-side payment verification | BLOCKED (no access) | **NOT PERFORMED** |

---

## 3. Measured results

### 3.1 Unit / integration — exactly at baseline

```
npm test
total 556 · pass 536 · fail 0 · skipped 20
```

Matches the Phase 52C.18 baseline of 536 / 20 with **zero failures and zero regressions**.

The 20 skips are pre-existing and conditional: the suite skips work that needs a live hosted database or provider credentials. They are unchanged in count from baseline, so no test was newly skipped or disabled.

### 3.2 TypeScript and build

```
npm run lint   → exit 0
npm run build  → exit 0 (825 ms)
```

Build emits the known advisory: a chunk exceeds 500 kB after minification. Advisory only — previously documented, no failure.

### 3.3 Browser E2E — full matrix

`npm run e2e` is defined as `playwright test --project=chromium`, so the project's own script runs **one** engine. `playwright.config.ts` registers Firefox and WebKit only when their binaries exist, and all three are installed on this machine. The Phase 52C.18 baseline of 461 passed / 94 skipped = **555 tests = 185 × 3**, confirming the baseline was a three-engine run.

| Invocation | Tests scheduled | Passed | Failed | Skipped | Exit |
|---|---|---|---|---|---|
| `npm run e2e` (chromium only) | 185 | **154** | **0** | 31 | 0 |
| `npx playwright test` (chromium + firefox + webkit) | 555 | **459** + **2 flaky** | **0** | **94** | 26.8 m, no `failed` line |

```
2 flaky
  [webkit] › e2e/shared-location-pg.spec.ts:30:1 › India location picker ranks names, aliases and PIN across modules
  [webkit] › e2e/shared-location-pg.spec.ts:89:1 › external location selection stays ephemeral and shows Google Maps attribution
94 skipped
459 passed (26.8m)
```

**Reconciled exactly against the Phase 52C.18 baseline:** 459 passed + 2 flaky-passed-on-retry = **461 passing**, and **94 skipped** — identical to 461 / 94. **Zero failed, zero regressions.**

#### FLAKE-1 — two WebKit tests failed once and passed on retry

Both failed for the same reason, then passed on `retry #1`:

```
Error: locator.click: strict mode violation: getByRole('button',
  { name: 'Select city or locality' }) resolved to 2 elements
```

- **What it is:** the selector is ambiguous — two elements match the accessible name. Playwright's strict mode refuses to guess, so the click throws. On retry, the duplicate has unmounted/been replaced and the single match succeeds.
- **Why it is WebKit-only and timing-bound:** the two matching nodes coexist only during a transient render state, which Chromium and Firefox resolve before the locator resolves.
- **Not fixed here, deliberately.** The available remedies are all either test-weakening or unverified: `.first()` / `.nth()` would suppress the ambiguity and could mask a genuine duplicate-button render; scoping to a container would do the same. The charter forbids weakening tests to obtain a passing result, and a selector change could not be validated without repeated full-matrix runs. It is recorded as a test-robustness defect with its exact error, and both tests still assert their intended behaviour and pass.
- **Impact on the release decision:** none — this is not an application failure. A WebKit-only flake that passes on retry is not evidence of a production defect, and it does not change the NO-GO verdict, which rests on hosted configuration and recovery evidence.
- **Recommended follow-up:** confirm whether two `Select city or locality` buttons can genuinely coexist in the DOM (an accessibility/duplicate-control defect) before deciding between a UI fix and a selector fix.

### 3.4 PostgreSQL 17 migration validation — PASS

```
npm run test:db
ALL CHECKS PASSED
functional=64  contact=25  app_config=14  rural=10  profile_privacy=10
super_admin=12  bootstrap=6  media=20  concurrency=1  no double booking
Node suites: 1 + 14 + 1 + 20 passing
EXIT=0
```

A throwaway PostgreSQL 17 cluster was created in a temp directory and **all 86 migrations applied in filename order**, then every suite ran against the resulting schema. This is the executable proof that the two pending migrations are safe — not a static check.

Concurrency proof (the double-booking guard):

```
session A: exit=0 units_held=2
session B: exit=3 SEAT_TAKEN_BY_ANOTHER_GUEST
units holding two blocking allocations: 0 (must be 0)
blocking allocations for those dates:   2 (must be 2)
```

### 3.5 Deployment configuration audit — PASS (after fixing a false pass)

The `63dd252` log claimed this audit passed. It could not have: the system `python3` has no `PyYAML`, so the script raises `ModuleNotFoundError: No module named 'yaml'`. A venv at `/tmp/bos-venv` was created to install it, and the audit then genuinely ran:

```
47 PASS · 0 FAIL
PASS: deployment configuration audit complete
exit 0
```

This also exposed the real severity of ISSUE-07 (see §4).

### 3.6 Dependency audit

```
npm audit → 1 moderate
glob 13.0.5–14.0.5 · GHSA-qxr8-q827-836c
paths: @capacitor/cli → rimraf → glob; rolldown → glob; @vitejs/plugin-react → glob
```

**Accepted, not fixed.** Every path is build-time tooling; `glob` is not reachable from the shipped bundle, so the advisory has no runtime exposure. Forcing a resolution would churn the pnpm lockfile for a non-exploitable build-time package. Recorded as a residual, low-severity risk.

### 3.7 Secret scanning

| Check | Result |
|---|---|
| `.env*` files tracked in Git | only `.env.example` (placeholders) |
| `.env` / `.env.*` ignored | **yes**, with `!.env.example` |
| Server secrets in any `VITE_` variable | **none** — asserted by audit and by `supabaseConfig.ts` guards |
| Env file copied into container image | **no** |
| Inline secrets in deployment files | **none** — 3 Secret Manager references |
| `git diff --check` | **exit 0** — no whitespace/conflict artefacts |

---

## 4. Fix applied this phase

### FIX-1 — Cloud Run apply wrapper could fail for the wrong reason before refusing

**File:** `deploy/cloudrun/apply-service.sh`
**Class:** SAFE TO EXECUTE

- **Root cause:** the wrapper ran `python3 verify-deployment-config.py` *before* the owner-approval gate. On this machine that script aborts on missing `PyYAML` and exits 1. So an "apply not authorized" invocation exited non-zero because a dependency was missing, not because it refused. The security refusal was unreachable and untestable.
- **Why it is a real defect:** under CI, exit 1 from a missing Python module is indistinguishable from an authorised failure. A gate that cannot be reached cannot be proven, and `tests/production-readiness-harness.test.mjs` was already failing on exactly this.
- **Fix:** the approval gate now runs first; `validate-apply-substitutions.sh` and `verify-deployment-config.py` execute only after approval and fail closed through `fail` (exit 2).
- **Verification:** harness `5/5` pass, including *"Cloud Run apply wrapper never deploys without matching owner approval"*. Full suite restored to 536 pass / 0 fail / 20 skipped. No other behaviour changed.

**Not fixed — and why:** no hosted change was made. Every hosted remediation found this phase (Auth origin, SMTP, PITR, two migrations, role drop, JWT rotation) is APPROVAL REQUIRED by the charter's own classification and would alter production state. Each is documented with its exact approval in the production readiness report.

---

## 5. Provider-side evidence gathered (read-only)

All reads used an authenticated CLI session plus a write-refusing helper. **No hosted mutation occurred.**

| Evidence | Value |
|---|---|
| Supabase org / ref | `xmdplhsezwoxmoxkciow` / `obkfgxjzlscungkhbyvq` |
| Project name / region / created | "React" / `ap-south-1` / `2026-11-04T16:51:24Z` |
| Migration ledger | 84 applied, **exactly 2 pending** |
| Pending migrations | `20261129100000_application_session_revocations.sql`, `20261130120000_advertisement_campaigns.sql` |
| Public tables / RLS | 92 / **92 enabled** (0 without) |
| Tables with RLS but no policy | 7 — audited as intentional (§2 of the security report) |
| Storage buckets | 3, **all private** |
| Storage policies | 8 (INSERT 4, SELECT 4; UPDATE 0, DELETE 0 — no callers) |
| Edge Functions | **`[]`** — none deployed |
| Auth `site_url` | **`http://localhost:3000`** |
| Auth `uri_allow_list` | `http://localhost:3000/**` |
| Auth `additional_redirect_urls` | `null` |
| Google OAuth | enabled, client `512021402640-…` |
| `mailer_autoconfirm` / `smtp_host` | `false` / **`null`** |
| `rate_limit_email_sent` | 2 / hour |
| `jwt_exp` / captcha | 3600 / disabled |
| `walg_enabled` / **`pitr_enabled`** | `true` / **`false`** |
| Backups | **8 daily physical, all `COMPLETED`**, latest `2026-12-01T02:38:55Z`, back to `2026-11-24` |
| `auth.users` / `profiles` | 8 / 8 |
| `cli_login_postgres` | LOGIN, non-superuser, `rolvaliduntil 2026-12-01 04:20:10Z`, **0 grants**, member of `postgres` |
| Role observed | **EXPIRED** at `04:28:54 UTC` |

**Note on credential handling:** `supabase projects api-keys` printed the legacy `service_role` JWT in cleartext once (ISSUE-06). The value is not reproduced in any deliverable, and the pattern was replaced with `/tmp/bos-readonly-query.sh`, which refuses anything that is not a single `SELECT`/`WITH` and rejects `insert|update|delete|drop|alter|create|grant|revoke|truncate|copy|vacuum|comment`.

---

## 6. Baseline comparison

| Suite | Phase 52C.18 baseline | Phase 52C.19 measured | Delta | Explanation |
|---|---|---|---|---|
| `npm test` pass | 536 | **536** | 0 | none needed |
| `npm test` fail | 0 | **0** | 0 | — |
| `npm test` skip | 20 | **20** | 0 | pre-existing conditional skips, unchanged |
| Playwright pass | 461 | **459 passed + 2 flaky** = **461** · 26.8 m | **0** | full matrix; matches baseline exactly |
| Playwright fail | 0 | **0** | 0 | 2 first-attempt failures in WebKit passed on retry (FLAKE-1, §3.3.1) |
| Playwright skip | 94 | **94** | **0** | identical conditional skips, unchanged |
| TypeScript | clean | **clean** | 0 | — |
| Vite build | clean | **clean** | 0 | 500 kB chunk advisory only |
| PG17 chain | pass | **pass** | 0 | `EXIT=0`, double-booking guard holds |
| `git diff --check` | clean | **clean** | 0 | — |

**No regression. No failure was hidden, no test was weakened, and no test was newly skipped.** The only suite that changed status versus the stale `63dd252` narrative is the deployment-config audit, which moved from an *impossible* pass to a *measured* 47/47 pass.

---

## 7. Issues by class

### SAFE TO EXECUTE — resolved
- **ISSUE-07** Cloud Run apply-wrapper ordering — fixed and verified (§4).

### SAFE TO EXECUTE — verified with no change needed
- 92/92 RLS; 7 no-policy tables justified; 3 private buckets; no storage update/delete callers; zero Edge Functions; frontend secret refusal; webhook HMAC + idempotency; PG17 migration safety; 47/47 config audit; `npm audit` accepted.

### APPROVAL REQUIRED — not executed
- **A1** Confirm the hosted project is production and stop development writes to it.
- **A2** Auth `site_url` / `uri_allow_list` / Google redirect URIs *(ISSUE-01 — the single hardest blocker)*.
- **A3** Recovery decision: enable PITR (paid, forbidden this phase) or accept ≤24 h RPO in writing with ledger reconciliation *(ISSUE-02)*.
- **A4** SMTP provider + credentials *(ISSUE-03)*.
- **A5** Apply the two pending migrations, after A3.
- **A6** `DROP ROLE cli_login_postgres` and rotate the legacy JWT secret *(ISSUE-05, ISSUE-06)*.
- **A7** Name the GCP project and grant read-only Cloud Run/IAM/Secret Manager visibility *(ISSUE-04)*.
- **A8** Razorpay ledger export for one real order and refund *(ISSUE-08)*.
- **A9** Final deployment authorisation and post-deploy smoke window.

### BLOCKED — provider evidence or infrastructure unavailable
- **ISSUE-04** No GCP project with `run.googleapis.com` enabled (`bookmyspace-42c8e` lacks it; `gen-lang-client-0546443421` has only App Engine). No Cloud Run service may exist; nothing to inspect.
- **ISSUE-08** No Razorpay provider-side payment or refund evidence. No payment is reported successful anywhere.
- **ISSUE-02 (partial)** Restore unproven — no drill executed, no evidence fabricated.
- Live hosted two-account authorization probe — would require account creation on the production candidate while its Auth origin is `localhost`; covered locally by `5k`/`5b`/`5c` instead.

---

## 8. Deliverables produced

| Document | Content |
|---|---|
| `BOOKOURSPACE_PHASE52C19_PRODUCTION_READINESS_REPORT.md` | Verdict, 12 sections, ISSUE-01…ISSUE-12, 18-row gate table, A1–A9, NO-GO → CONDITIONAL GO path |
| `BOOKOURSPACE_PHASE52C19_EXECUTION_LOG.md` | This document |
| `BOOKOURSPACE_PHASE52C19_SECURITY_VERIFICATION.md` | RLS, storage, Edge Functions, secrets, webhook integrity, LOGIN incident |
| `BOOKOURSPACE_PHASE52C19_DATABASE_RECOVERY_REPORT.md` | Ledger, migration review, PG17 proof, backup/PITR finding |
| `BOOKOURSPACE_PHASE52C19_DEPLOYMENT_READINESS.md` | 47/47 audit, GCP identity block, Auth/email failures, A1–A9 |
| `BOOKOURSPACE_PRODUCTION_READINESS_MASTER_AUDIT_20261130.md` | Updated with the 52C.19 outcome |

---

## 9. Final verdict

**NO-GO.**

Three independent critical classes remain open: **no working production login** (Auth pointed at `localhost`), **recovery inadequate for a payments ledger** (PITR disabled, ~24 h RPO, restore unproven), and **no verified production deployment target** (no GCP project with Cloud Run enabled). Payment success is unproven against the provider, and an exposed legacy credential plus an undropped expired login role remain unremediated.

Everything locally verifiable is green: 536/0/20 unit, Playwright **555 scheduled / 459 passed / 2 flaky / 0 failed / 94 skipped in 26.8 m** exactly matching the 461/94 baseline, full PG17 chain `EXIT=0`, TypeScript and build clean, 47/47 deployment-config, `git diff --check` clean, one real wrapper defect fixed and proven by its own harness. Not one hosted change was made, nothing was fabricated, and the dirty worktree is intact.
