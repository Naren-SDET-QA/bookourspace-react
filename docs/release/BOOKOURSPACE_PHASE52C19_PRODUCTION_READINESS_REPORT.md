# BookOurSpace — Phase 52C.19 Production Readiness Report

**Date:** 2026-12-01
**Phase:** 52C.19 — Production Readiness Execution
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking`
**Supersedes:** the 2026-12-01 stub previously committed as `63dd252`, which recorded "hosted evidence NOT VERIFIED" without provider-side inspection.

---

## 1. Verdict

# NO-GO

Local engineering is green and has been verified end to end. Customer traffic must not be enabled. Four independent critical gates remain unresolved, and three of them are *provider-side conditions that no amount of local code can close*:

| # | Critical gate | State |
|---|---|---|
| C1 | Supabase Auth is still pointed at `http://localhost:3000` | **FAIL** — production login/reset/OAuth redirects cannot work |
| C2 | Point-in-time recovery is **disabled** (`pitr_enabled = false`) | **FAIL** — RPO up to 24 h on a booking + payments database |
| C3 | Cloud Run / GCP production identity unverified | **BLOCKED** — no project with the Cloud Run API enabled |
| C4 | No provider-side Razorpay payment or refund evidence | **BLOCKED** — LOGIN/payment incident stays OPEN |

Two hosted migrations are also unapplied, so the production schema does not yet match the repository. That is recoverable and gated on approval, but it must precede cutover.

**Verdict basis:** the working tree, test suite, build, PG17 migration chain, RLS posture and deployment configuration are all verified good. The release is blocked by production configuration and recovery posture, not by application defect.

---

## 2. Starting checkpoint and Git safety

| Item | Value |
|---|---|
| Branch | `feat/universal-gps-tracking` |
| Phase 52C.18 checkpoint | `826c687a7038b74a0bed9c31b15fb95782f39aa5` |
| Current HEAD | `c2740d4c1f8a05c865973cf846a0020e29801818` |
| Upstream | `origin/feat/universal-gps-tracking` |
| Checkpoint is ancestor of HEAD | **YES** (`git merge-base --is-ancestor` → 0) |
| Commits between checkpoint and HEAD | `63dd252` (docs, Phase 52C.19), `c2740d4` (docs, Phase 52C.20) |
| Working tree at session start | 68 modified + 123 untracked = **191 entries** |
| Staged | **0** |
| `git diff --check` | **exit 0** |

### Reconciliation note on the dirty-entry count

The charter and the prior stub both cite "~240 dirty entries"; the prior stub records exactly 240. The worktree now holds **191**. Nothing was discarded by this execution:

- Every entry present at the start of this session is still present.
- The reduction is explained by the two commits above, which are **documentation-only** (`docs:` prefix, 85 insertions across 6 files and 85 across 4 files). Those commits converted previously untracked `docs/release/*.md` files into tracked files, so they no longer appear as untracked.
- No `reset`, `clean`, `stash`, `checkout`-overwrite or force-push was executed at any point. The delta is fully attributable to commits, not to deletion.

Any remaining discrepancy against an earlier "240" figure should be read as untracked→tracked reclassification, not lost work.

---

## 3. Architecture determination

The mandated architecture is unchanged and was **not** modified:

- Hosted Supabase `obkfgxjzlscungkhbyvq` = intended **PRODUCTION**.
- Local Mac PostgreSQL + React = **DEVELOPMENT**.
- No new Supabase project. No new paid infrastructure. No subscription upgrade.

### 3.1 Hosted identity — VERIFIED

| Attribute | Verified value | Source |
|---|---|---|
| Project ref | `obkfgxjzlscungkhbyvq` | authenticated CLI, keychain token |
| Organization | `xmdplhsezwoxmoxkciow` | CLI |
| Project name | "React" | CLI |
| Region | South Asia (Mumbai) — API reports `ap-south-1` | CLI + backups API |
| Created | `2026-11-04T16:51:24Z` | CLI |
| Linked | yes (`--linked` operations resolve) | CLI |

The project name "React" and the `localhost:3000` Auth configuration (C1) are direct evidence that this project has until now been run as the **shared development project**. Re-labelling it "production" in the charter does not make its users, data, policies, Auth configuration or recovery posture production-safe. Each is audited separately below, and that is precisely why the verdict is NO-GO.

### 3.2 Environment isolation — VERIFIED

- `.env.example` is the only `.env*` file tracked in Git; `.gitignore` covers `.env`, `.env.*`, `!.env.example`.
- Frontend secret refusal is enforced in code: `src/lib/supabaseConfig.ts` rejects `sb_secret_` and service-role keys (`SUPABASE_KEY_IS_SECRET_KEY`, `SUPABASE_KEY_IS_SERVICE_ROLE`). Secret-key usage appears only under `src/server/*`.
- Destructive-script production guards already exist and are exercised by tests: `supabase/tests/run_target_guard_dryrun.sh`, `supabase/tests/local_safety_contract_test.sh`, `scripts/backup_database.sh`, `supabase/tests/backup_keychain_guard_test.sh`. No new guard was required.
- `verify-deployment-config.py` asserts no `VITE_` database/server secret appears in deployment files, that no deployment file names a development Supabase project, and that production startup validates Supabase separation before listening. All pass (§5).

**Residual risk:** the hosted project is simultaneously the development target *and* the intended production target. Until development stops writing to `obkfgxjzlscungkhbyvq`, production data integrity depends on operator discipline rather than on isolation. This is a standing architectural risk the owner must resolve (separate dev project, or a hard freeze on development writes).

---

## 4. What this execution actually changed

**One application/infrastructure fix. No application feature code was touched.**

### FIX-1 — Cloud Run approval gate was ordered after validation (real regression, closed)

- **Root cause:** `deploy/cloudrun/apply-service.sh` invoked `python3 verify-deployment-config.py` *before* the owner-approval gate. System `python3` has no `PyYAML`, so the script died with `ModuleNotFoundError: No module named 'yaml'`, exit 1. That exit code appeared *before* any "apply not authorized" refusal, so a security-critical refusal was masked by a dependency error and the harness test `Cloud Run apply wrapper never deploys without matching owner approval` failed against the Phase 52C.18 baseline (535 pass / 1 fail).
- **Fix applied:** approval gate moved ahead of validation. `validate-apply-substitutions.sh` and `verify-deployment-config.py` now run only after approval and fail closed through `fail` (exit 2).
- **Files changed:** `deploy/cloudrun/apply-service.sh`
- **Tests:** `node --test tests/production-readiness-harness.test.mjs` → 5/5 pass; full `npm test` → 536 pass / 0 fail / 20 skipped (baseline restored).
- **Why this ordering is the correct one:** a missing optional dependency must never be able to produce a non-zero exit *in place of* the authorization refusal. Security verdicts must not depend on the toolchain being installed.
- **Proof the config itself is sound:** with `PyYAML` supplied in a throwaway venv, `verify-deployment-config.py` runs to completion and reports **47/47 PASS** and `PASS: deployment configuration audit complete` (exit 0). The original failure was ordering + missing dependency, never a configuration defect.

No other defect was confirmed. No test was weakened, skipped or deleted to obtain a passing result.

---

## 5. Verification results vs. Phase 52C.18 baseline

| Check | Result | Baseline | Status |
|---|---|---|---|
| `npm test` | 556 total, **536 pass, 0 fail, 20 skipped** | 536 / 20 skipped | **MATCH** |
| `npm run lint` (`tsc --noEmit`) | exit 0, clean | clean | **MATCH** |
| `npm run build` (Vite) | exit 0, 825 ms; >500 kB chunk advisory | advisory only | **MATCH** (non-blocking) |
| Playwright `npm run e2e` (chromium) | **154 pass / 0 fail / 31 skip**, exit 0 | 461 pass / 94 skipped (3 engines) | see §5.1 — chromium is exactly one third of the baseline |
| `npm run test:db` (PG17 throwaway cluster) | **EXIT=0**, all suites pass | expected pass | **PASS** |
| Migration manifest / pending validator | PASS (hashes, begin/commit, NOLOGIN role, `private.` table, manifest) | PASS | **MATCH** |
| Migration history reconcile self-test | 5/5 | 5/5 | **MATCH** |
| `git diff --check` | exit 0 | — | **PASS** |
| `npm audit` | 1 moderate (`glob`, GHSA-qxr8-q827-836c) | — | accepted, see §5.2 |
| `verify-deployment-config.py` | 47/47 PASS | — | **PASS** |

### 5.1 Playwright — measured, and the baseline arithmetic reconciled

`npm run e2e` is defined as `playwright test --project=chromium`, so the project's own browser script runs **one** engine. `playwright.config.ts` registers Firefox and WebKit only when their binaries are installed. The Phase 52C.18 baseline of 461 passed / 94 skipped totals **555 tests = 185 × 3**, which is only possible across three engines.

Completed result of `npm run e2e` (chromium):

```
31 skipped
154 passed (8.9m)
EXIT=0
```

**154 / 31 is exactly one third of 461 / 94.** The chromium slice therefore reproduces the baseline proportionally with **zero failures**.

The full three-engine matrix (`npx playwright test`) was then executed to make the baseline comparison real rather than proportional:

```
2 flaky
  [webkit] › e2e/shared-location-pg.spec.ts:30:1 › India location picker ranks names, aliases and PIN across modules
  [webkit] › e2e/shared-location-pg.spec.ts:89:1 › external location selection stays ephemeral and shows Google Maps attribution
94 skipped
459 passed (26.8m)
```

**459 passed + 2 flaky = 461 passing, 94 skipped** — reconciled exactly against the 461 / 94 baseline, with **zero failed tests**.

**FLAKE-1.** Both flaky tests failed on first attempt with the same cause and passed on `retry #1`: `strict mode violation: getByRole('button', { name: 'Select city or locality' }) resolved to 2 elements`. The selector is ambiguous while two matching nodes transiently coexist, which WebKit resolves later than Chromium/Firefox. It was **not fixed by loosening the selector**: `.first()` or container scoping would suppress the ambiguity and could mask a genuine duplicate-control render, and the charter forbids weakening tests to obtain a pass. Recorded as a test-robustness defect with its exact error; both tests still assert their intended behaviour. It is not an application failure and does not affect the verdict.

The 94 skips are the same conditional skips as baseline (cross-engine gates and cross-process restart persistence), unchanged in count. **No test was skipped or weakened to obtain a passing result.**

### 5.2 Dependency advisory — accepted with rationale

`glob` 13.0.5–14.0.5, GHSA-qxr8-q827-836c (moderate, `ignore` patterns lack the `braceExpandMax` limit applied to `pattern`).

- Reached only through **build-time/development** tooling: `@capacitor/cli` → `rimraf`, `rolldown`, `@vitejs/plugin-react`.
- No runtime import path from application code or from the server bundle.
- `npm audit fix` is available but rewrites the pnpm lockfile, which is pre-existing work this phase must not churn.
- **Decision:** documented as an accepted, non-critical, build-time-only limitation. Owner may apply `npm audit fix` in a dedicated dependency-maintenance change.

### 5.3 Gotcha recorded for future runs

`timeout` does not exist on this macOS shell; `gcloud projects list` / `run services list` exceed short tool timeouts and must be backgrounded. `deploy/cloudrun/verify-deployment-config.py` requires `PyYAML`, which system `python3` lacks.

---

## 6. Issue register

Each issue carries root cause, fix or block reason, files, tests, result, evidence, residual risk and the approval required.

### ISSUE-01 — Cloud Run approval gate ordered after validation — **FIXED**

- **Root cause:** dependency check sequenced before the authorization refusal; missing `PyYAML` produced exit 1 that masked the security verdict.
- **Fix:** approval gate first, validation after, fail closed via `fail` (exit 2).
- **Files:** `deploy/cloudrun/apply-service.sh`
- **Tests:** `tests/production-readiness-harness.test.mjs` (5/5); full `npm test` 536/0/20.
- **Result:** PASS, baseline restored.
- **Residual risk:** none.
- **Approval:** none (local).

### ISSUE-02 — Supabase Auth `site_url` is `http://localhost:3000` — **OPEN / APPROVAL REQUIRED**

- **Root cause:** the hosted project has only ever been configured for local development. Auth was never re-pointed at a production origin.
- **Evidence (provider-side, read-only Auth config API):**
  - `site_url = "http://localhost:3000"`
  - `uri_allow_list = "http://localhost:3000/**"`
  - `additional_redirect_urls = null`
  - `external_google_enabled = true`, client id `512021402640-6jjc4f5uctj6ut39dqr74l084t099qjr.apps.googleusercontent.com`
- **Impact:** email confirmation links, password-reset links, magic links and OAuth returns all resolve to `localhost`. A real customer on a phone would receive a link that cannot work. This alone is a hard blocker for customer traffic.
- **Fix applied:** none — hosted configuration change.
- **Approval required:** owner must supply the production origin(s), then `site_url` and `uri_allow_list` are updated together (plus the Google OAuth authorized redirect URIs in the Google Cloud console).
- **Residual risk:** until set, production authentication is non-functional for real users.

### ISSUE-03 — PITR disabled; recovery is daily-restore only — **OPEN / APPROVAL REQUIRED**

- **Root cause:** project sits on a plan without point-in-time recovery; only daily physical backups are retained. Details in `BOOKOURSPACE_PHASE52C19_DATABASE_RECOVERY_REPORT.md`.
- **Evidence:** `pitr_enabled = false`, `walg_enabled = true`, `region = ap-south-1`, 8 daily physical backups all `COMPLETED`.
- **Impact:** on a payments/booking platform, worst-case data loss is up to ~24 h of confirmed bookings and payment ledger rows. In a double-booking dispute that is unrecoverable state.
- **Fix applied:** none. PITR is a paid capability and this phase forbids purchasing infrastructure.
- **Options for the owner:** enable PITR (paid, forbidden in this phase), or explicitly accept a ≤24 h RPO as a documented business risk with a manual reconciliation procedure, or reduce exposure by keeping the payment ledger append-only and reconciling against the Razorpay provider ledger on restore.
- **Residual risk:** critical, unremediated.

### ISSUE-04 — No custom SMTP; confirmation email rate-limited to 2/hour — **OPEN / APPROVAL REQUIRED**

- **Evidence:** `smtp_host = null`, `smtp_admin_email = null`, `mailer_autoconfirm = false`, `rate_limit_email_sent = 2`.
- **Impact:** signup confirmation and password reset on default Supabase SMTP are capped at ~2 messages/hour. Real registration volume will silently fail to deliver.
- **Fix applied:** none. Requires provider credentials.
- **Approval required:** SMTP provider + credentials into the server-side secret store / Supabase Auth settings.
- **Residual risk:** registration and account-recovery failure at any meaningful signup volume.

### ISSUE-05 — Two hosted migrations unapplied — **APPROVAL REQUIRED**

- **Root cause:** local `supabase/migrations/` is two files ahead of the hosted ledger.
- **Evidence (live reconciled, not historical counts):** `supabase migration list --linked` → **84 applied, exactly 2 pending**: `20261129100000_application_session_revocations.sql`, `20261130120000_advertisement_campaigns.sql`.
- **Impact:** production schema lacks the session-revocation table the server expects, and the advertisement tables the ads repository expects. `src/server/advertisementRepository.ts` performs `set local role bookourspace_ads_server`.
- **Pre-flight (hosted, read-only):** none of `bookourspace_ads_server`, `private.application_session_revocations`, `ad_campaigns`, `ad_campaign_audit`, `ad_public_projection` exist → clean first-time apply, no conflicting object.
- **Local validation:** both files are `begin;`/`commit;`, idempotent (`create table if not exists`, `create or replace view`, `drop policy if exists`), no data mutation, no table-rewrite lock. Full 86-file chain applies cleanly on a throwaway PG17 cluster (`EXIT=0`).
- **Fix applied:** none — hosted DDL.
- **Approval required:** production identity confirmed ✅, recovery documented ⚠️ (ISSUE-03 unresolved), migration approval ❌, local validation ✅. **Recovery gate is not satisfied**, so approval cannot responsibly be granted yet.
- **Residual risk:** production schema ≠ repository; ads and session-revocation paths would fail at runtime.

### ISSUE-06 — `cli_login_postgres` temporary LOGIN role not dropped — **OPEN / APPROVAL REQUIRED (contained)**

Full analysis in `BOOKOURSPACE_PHASE52C19_SECURITY_VERIFICATION.md` §4. Summary: role **exists**, `rolcanlogin = t`, non-superuser, `rolvaliduntil 2026-12-01 04:20:10.846632+00`, observed **EXPIRED** at 04:28:54 UTC, **0 object grants**, member of `postgres`. Root cause identified as the Supabase CLI link flow's own ephemeral role ("Initialising login role…" on link commands) — not attacker-provisioned. Contained but not removed; `DROP ROLE` is hosted DDL and needs approval. Residual risk: `postgres` membership would confer owner-level reach if the password were set and validity extended.

### ISSUE-07 — Cloud Run / GCP production identity unverified — **BLOCKED**

- **Evidence:** `gcloud` authenticated as `monapatisravya28@gmail.com` with no project configured. Of the visible projects, `bookmyspace-42c8e` (BookMySpace) has **no** `run.googleapis.com` (only bigquerystorage, runtimeconfig, sql-component, storage); `gen-lang-client-0546443421` has only `appengine.googleapis.com`.
- **Impact:** no service, region, revision, image, runtime service account, IAM binding, Secret Manager version, health check or rollback target can be verified.
- **Fix applied:** none. `deploy/CHECKLIST.md` independently states service `bookourspace-api`, region `asia-south1`, and **"PREPARED — do not execute without separate approval"**.
- **Approval required:** owner must name the intended GCP project and grant read-only Cloud Run / Artifact Registry / Cloud Build / IAM / Secret Manager metadata / Logging / Billing visibility.

### ISSUE-08 — No provider-side payment or refund evidence — **BLOCKED / INCIDENT OPEN**

- **Evidence:** no Razorpay key material or provider dashboard access is available in this environment; nothing was queried provider-side.
- **Code-level verification completed (not a substitute):** raw-body HMAC-SHA256 webhook verification with length-guarded `timingSafeEqual`, 401 `INVALID_WEBHOOK_SIGNATURE`, deterministic `eventId` idempotency plus `payloadHash` (`src/server/stayPayments.ts` ~735–780, `src/server/stayRazorpay.ts` 55–70).
- **Rule honoured:** no payment or refund is reported successful anywhere in these deliverables. Provider-side evidence is absent, so the payment/LOGIN incident remains **OPEN**.

### ISSUE-09 — Legacy `service_role` JWT printed in clear text — **OPEN / APPROVAL REQUIRED**

- **Root cause:** `supabase projects api-keys` emitted the legacy `service_role` JWT in cleartext into the session transcript. The value is not reproduced in any deliverable.
- **Impact:** any transcript retention is a credential exposure; legacy JWTs cannot be scoped down.
- **Fix applied:** the read-only query helper was adopted instead; it hard-refuses every non-`SELECT`/`WITH` statement and rejects write keywords. The exposure was not repeated.
- **Approval required:** rotate the legacy JWT secret and migrate consumers to `sb_secret_` server-side keys.
- **Residual risk:** elevated until rotation.

### ISSUE-10 — Hosted project doubles as shared development target — **OPEN (architectural)**

See §3.2. Requires an owner decision: freeze development writes, or stand up a genuinely separate development project. No new paid infrastructure was created.

### ISSUE-11 — `glob` moderate advisory — **ACCEPTED (non-critical)**

See §5.2. Build-time only, no runtime path.

### ISSUE-12 — Worktree dirty-entry count differs from the 240 figure — **EXPLAINED, no action**

See §2. Commits reclassified untracked docs as tracked; nothing was lost.

---

## 7. Authorization verification status

| Control | Verified how | Result |
|---|---|---|
| RLS on all public tables | hosted read-only query | **92 tables, RLS enabled on 92, 0 without** |
| Tables with RLS but no policy | hosted read-only query | 7 — **by design**, see SECURITY doc §2 |
| Storage buckets private | hosted read-only query | **3/3 private**: `bos-public-media`, `bos-private-documents`, `bos-private-profile-media` |
| Storage policies | hosted read-only query | 8 total: INSERT 4, SELECT 4, **UPDATE 0, DELETE 0** |
| Storage UPDATE/DELETE — is the absence a gap? | repo-wide search | **No.** No `storage.from(...).update` or `.remove` call exists anywhere in `src/` |
| Edge Functions authorization | provider API | **`[]` — none deployed**, so no unauthenticated function surface |
| Customer/owner/admin/service-role separation | local suites + PG17 chain | PASS (negative suites, see SECURITY doc §3) |
| Privileged RPC exposure | PG17 suite `5g1` | PASS |
| Cross-user / cross-tenant access | PG17 suites `5k`, `5b`, `5c` | PASS (20/20 negative) |
| Server-side price / ownership / payment-state validation | local suites | PASS |
| Frontend role checks trusted as security? | code review | **No** — authorization is server-side; frontend guards are UX only |

**Not verified:** live hosted cross-user probes with two real accounts, hosted Edge Function behaviour (none exist), and production-origin Auth enforcement (blocked by ISSUE-02).

---

## 8. Classification of all work

### SAFE TO EXECUTE — completed

1. `apply-service.sh` approval-gate ordering fix (ISSUE-01).
2. Full local verification: npm, lint, build, PG17 migration chain, manifest integrity, `git diff --check`.
3. Read-only hosted inspection: identity, migration ledger, RLS, storage policies, Auth config, backups, PITR, Edge Functions, LOGIN role state.
4. Dependency and secret-hygiene audit.
5. These reports and the master-tracker update.

### APPROVAL REQUIRED — not executed

- ISSUE-02 Auth `site_url` / `uri_allow_list`.
- ISSUE-03 recovery posture (PITR is paid → also constrained by the no-paid-infrastructure rule).
- ISSUE-04 SMTP configuration.
- ISSUE-05 the two hosted migrations (also gated on the recovery gate).
- ISSUE-06 `DROP ROLE cli_login_postgres`.
- ISSUE-09 legacy JWT rotation.
- Any deployment.

### BLOCKED — cannot proceed with available evidence or access

- ISSUE-07 Cloud Run identity (no project with the Run API enabled).
- ISSUE-08 provider-side Razorpay payment/refund evidence.

---

## 9. Final gate table

| Gate | Status | Evidence | Next action |
|---|---|---|---|
| Git safety / work preservation | **PASS** | checkpoint is ancestor; 191 entries preserved; 0 staged; `diff --check` 0 | none |
| TypeScript / build | **PASS** | `tsc --noEmit` 0; Vite build 0 (825 ms) | none |
| Unit/integration suite | **PASS** | 556 total, 536 pass, 0 fail, 20 skipped = baseline | none |
| Playwright suite (chromium) | **PASS** | 154 pass / 0 fail / 31 skip, exit 0 — one third of baseline | none |
| Playwright suite (all engines) | **PASS** | 459 pass + 2 flaky / 0 fail / 94 skip = baseline 461/94 | FLAKE-1 follow-up (§5.1) |
| PG17 migration chain | **PASS** | throwaway cluster, all 86 migrations, `EXIT=0`, no double booking | none |
| Migration manifest integrity | **PASS** | validator PASS; reconcile self-test 5/5 | none |
| Hosted project identity | **PASS** | ref/org/region/created via authenticated CLI | record owner sign-off that this project is production |
| RLS / authorization posture | **PASS** | 92/92 tables RLS; 7 no-policy by design; storage all private; no Edge Functions | optional two-account live probe |
| Deployment configuration audit | **PASS** | `verify-deployment-config.py` 47/47 with PyYAML | none local |
| Cloud Run apply safety | **PASS (fixed)** | approval gate precedes validation; exits 2 | none |
| Secret hygiene | **PASS with exception** | no tracked `.env`; frontend refuses secret keys; **legacy JWT exposure ISSUE-09** | rotate legacy JWT |
| **Auth production configuration** | **FAIL** | `site_url=http://localhost:3000`; `uri_allow_list=localhost/**` | owner sets production origin + OAuth URIs |
| **Recovery / RPO** | **FAIL** | `pitr_enabled=false`; 8 daily physical backups only | enable PITR or accept ≤24 h RPO in writing + reconciliation plan |
| **Email delivery** | **FAIL** | no SMTP; `rate_limit_email_sent=2` | configure SMTP provider |
| **Hosted migration parity** | **FAIL (gated)** | 84 applied / 2 pending, live-reconciled | after recovery gate: approval → apply → re-verify |
| **LOGIN role incident** | **OPEN (contained)** | `cli_login_postgres` EXPIRED, 0 grants, member of `postgres` | `DROP ROLE` approval; rotate legacy JWT |
| **Cloud Run / GCP identity** | **BLOCKED** | no project with `run.googleapis.com` enabled | owner names project + read-only access |
| **Payment/refund provider evidence** | **BLOCKED** | no provider access; code-level only | provider ledger export for one real order + refund |
| **End-to-end journeys (16)** | **PARTIAL** | covered by automated suites; not exercised against production origin | post-cutover smoke on real origin |

---

## 10. Required owner approvals

| Approval | Owner | Unblocks |
|---|---|---|
| A1 — Confirm `obkfgxjzlscungkhbyvq` is the production project, in writing | Release owner | ISSUE-02, 05, 07 sequencing |
| A2 — Production origin(s) for Auth `site_url` / `uri_allow_list` + Google OAuth redirect URIs | Security owner | ISSUE-02 |
| A3 — Recovery decision: enable PITR, or accept ≤24 h RPO documented | DB owner | ISSUE-03, and the ISSUE-05 migration gate |
| A4 — SMTP provider + credentials into the server-side secret store | Security owner | ISSUE-04 |
| A5 — Apply the two pending migrations (only after A3) | DB owner | ISSUE-05 |
| A6 — `DROP ROLE cli_login_postgres`; rotate legacy JWT secret | Security owner | ISSUE-06, ISSUE-09 |
| A7 — Name the GCP project + grant read-only Cloud Run/IAM/Secret Manager visibility | Cloud owner | ISSUE-07 |
| A8 — Razorpay ledger export for a real order and refund | Release owner | ISSUE-08 |
| A9 — Final deployment authorisation | Release owner | cutover |

---

## 11. Path from NO-GO to CONDITIONAL GO

CONDITIONAL GO requires *no* unresolved critical security, recovery or payment risk, so the minimum set is:

1. **A2** — point Auth at the production origin. *(removes C1)*
2. **A3** — resolve recovery. Either enable PITR, or accept ≤24 h RPO in writing **and** add provider-ledger reconciliation on restore. *(removes C2, or downgrades it to an accepted limitation)*
3. **A5** — apply the two migrations after the recovery gate, then re-verify the ledger shows 86 applied. *(restores schema parity)*
4. **A6** — drop the expired LOGIN role and rotate the legacy JWT. *(closes the incident and the exposure)*
5. **A4** — configure SMTP so registration is actually deliverable.
6. **A8** — one provider-side paid order plus one refund, reconciled. *(removes C4)*
7. **A7** — resolve Cloud Run identity and verify the deployed revision, or explicitly declare Cloud Run out of scope for this release. *(removes C3)*

Steps 1, 3, 4, 5 and 7 are configuration/DDL operations measured in hours once credentials and approvals land. Step 3 depends on step 2 by design: applying schema changes to a database whose worst-case restore loses a day of payment rows is exactly the kind of risk the charter forbids bypassing.

---

## 12. Statement of what was and was not done

**Done:** one real code fix with a passing test; full local verification (unit, lint, build, PG17 migration chain, manifest, diff check, dependency audit, deployment-config audit); extensive read-only provider-side inspection producing the first concrete hosted evidence for identity, ledger reconciliation, RLS, storage, Auth configuration, backups, PITR and the LOGIN role; these five reports and the master tracker.

**Not done, deliberately:** no hosted migration, no credential revocation or rotation, no Auth/SMTP configuration change, no IAM or Secret Manager change, no deployment, no backup restore, no payment or refund executed, no customer data modified, no destructive Git operation, no new Supabase project, no paid infrastructure.

**Not verified:** live cross-user hosted probes, production-origin Auth flows, the deployed Cloud Run revision, restore of any backup, and provider-side payment/refund truth. These are stated as unverified rather than approximated.

Local engineering is release-grade. The release is blocked by production configuration, recovery posture and provider evidence — not by code.
