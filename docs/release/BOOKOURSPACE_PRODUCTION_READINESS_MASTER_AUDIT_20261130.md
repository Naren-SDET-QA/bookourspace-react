# BookOurSpace — Production Readiness Master Audit

Date: 2026-11-30
Tree: `/Users/aa/Downloads/bookourspace-react` · `feat/universal-gps-tracking`
Owner request: make the application production-ready against the Phase 52B.5 NO-GO checklist.

## Overall verdict

**NO-GO for production release.**

Local application, tests, and migration package are ready. Hosted Mumbai is close to the local chain (two pending files). The LOGIN incident is now evidenced. Production still cannot ship until the owner-controlled writes below are completed.

## Local gates (this session)

| Gate | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | PASS |
| Unit tests | **541 collected · 521 pass · 0 fail · 20 skipped** |
| Vite production build | PASS |
| Migration manifest | PASS — baseline + **86** files, sha256 match |
| Session revocation two-instance (disposable PostgreSQL) | PASS |
| Advertisement security unit/contract tests | PASS |
| Advertisement API 401/403/409/503 | PASS |
| Advertisement disposable PostgreSQL persistence | PASS |
| Chromium homepage with ads store unavailable | PASS (`e2e/advertisement-fail-closed.spec.ts`) |

## Critical checklist

### 1. LOGIN security incident — CLOSED as incident, OPEN as cleanup

Read-only catalog query confirmed `cli_login_postgres` with `rolcanlogin=true`, membership of `postgres`, **zero table grants**, and `rolvaliduntil=2026-11-29 15:08:03+00` (expired). See `docs/security/OVERLAPPING_LOGIN_ROLE_INCIDENT_OUTCOME_20261130.md`.

`DROP ROLE` was not executed.

### 2. Credential incident response — PARTIAL

Historical plaintext snapshots were moved out of the repo to:

`/Users/aa/BookOurSpace_Backups/credential-incident-quarantine-20261130/` (mode `700`)

Active gitignored `.env` / `.env.local` were left in place for local development. Database password rotation, Keychain/Secret Manager update, and Cloud Run secret version verification were **not** performed.

### 3. Production database verification — READ-ONLY SNAPSHOT

| Item | Hosted 2026-11-30 |
|---|---|
| Project | `obkfgxjzlscungkhbyvq` via session pooler |
| History rows | 85 (baseline + 84 files) through `20261127170000` |
| Local files | 86 |
| Pending apply | `20261129100000`, `20261130120000` |
| Public RLS | 92 / 92 enabled |
| Apply | **not performed** |

### 4. Durable session revocation — LOCAL PASS, HOSTED NOT APPLIED

PostgreSQL ledger and two-repository proof passed on a throwaway cluster. Production Express uses the ledger when `NODE_ENV=production` and a pool exists. Hosted migration `20261129100000` is not applied.

### 5. Backup and recovery — PARTIAL

Encrypted Mumbai dumps exist under `/Users/aa/BookOurSpace_Backups/react/` (including `20261125T153000Z-pre-migration.gpg`). PITR window and a 2026-11-30 restore rehearsal were not run in this session.

### 6. Production security audit — PARTIAL

Hosted RLS is on for all 92 public tables. `anon` / `authenticated` remain NOLOGIN. `cli_login_postgres` is expired. Hosted advertisement and session-revocation tables do not exist yet.

### 7. Production deployment — NOT DONE

No Cloud Run deploy, no native store publish, no `supabase db push`. The process still requires a **dedicated** `BOS_PRODUCTION_SUPABASE_PROJECT_ID`; Mumbai is classified as the development project in `supabaseProductionGuard.ts`.

## Advertisement module

Phase 52C local implementation used the Phase 52B recommended options:

- Dedicated `ad_campaigns` + append-only `ad_campaign_audit`
- NOLOGIN `bookourspace_ads_server` (no new LOGIN role)
- `GET /api/ads` public DTO; admin APIs with fresh profile authority
- Click tracking deferred; no fabricated metrics
- Query-only UTC expiry; restore → draft; revision conflicts
- Fail closed `503 AD_STORE_UNAVAILABLE`

Hosted apply of `20261130120000` is still gated.

## Remaining owner actions to reach GO

Exact commands: `docs/release/BOOKOURSPACE_OWNER_HOSTED_WRITE_AUTHORIZATION_20261130.md`.

1. `DROP ROLE cli_login_postgres;`
2. Rotate the Mumbai database password and every consumer secret.
3. Take a new encrypted backup; prove decrypt + isolated restore; record PITR.
4. Authorize `install_mumbai_migrations.sh --apply` for the two pending files only (do not skip backup).
5. Provision or confirm a dedicated production Supabase project (the app will not treat Mumbai as production).
6. Deploy Cloud Run with Secret Manager, then run the post-deploy smoke in `deploy/POST_DEPLOY.md`.
7. Payment sandbox, email, and hosted RLS two-account tests on the restored/staging copy.

Until those writes are authorized and evidenced, production remains **NO-GO**.

## Phase 52C.5 cross-browser stability update — 2026-11-30

Phase 52C.5 completed the local remediation. The generic local PostgreSQL browser harness now registers explicitly labelled movie fixtures; dialog focus lifecycle was repaired for WebKit; Firefox safe-image stability was demonstrated by 3/3 isolated passes; and the Vite cache-path assertion mismatch was corrected. Final Playwright result: **555 scheduled · 464 passed · 0 failed · 0 flaky · 91 skipped · 25.2 minutes** across Chromium, Firefox, and WebKit. Full npm: **552 tests · 532 pass · 0 fail · 20 skipped**. TypeScript, Vite build, and `git diff --check` passed. No hosted actions were performed. LOGIN remains **POSSIBLE WRITE — UNRESOLVED** and production remains **NO-GO**.

## Phase 52C.3 local verification update — 2026-11-30

The local browser follow-up repaired two verified defects without hosted access:

- Advertisement price-breakdown icon-only controls now have 24x24 CSS targets in both ListingCard render paths.
- The production-separation test now matches the existing design: the Cloud Run apply validator delegates the development deny list to `src/server/supabaseProductionGuard.ts` instead of duplicating development refs under `deploy/`.

Evidence:

| Check | Result |
|---|---|
| TypeScript | PASS |
| Full npm suite | **552 total · 532 pass · 0 fail · 20 skipped** |
| Affected Chromium/Firefox/WebKit browser suites | **18 / 18 passed** |
| Advertisement persistence | PASS — disposable PostgreSQL |
| Session revocation two-instance | PASS — disposable PostgreSQL |
| Vite production build | PASS; existing chunk-size advisory only |
| Seeded movie browser harness | PASS — movie 2 / 2; classes 7 / 7; venue 9 / 9; restart 1 / 1 |

The prior full multi-engine browser run remains recorded as 549 scheduled, 440 passed, 17 failed, 4 flaky, and 88 skipped. Its remaining failures were not silently reclassified: the movie failure was a missing generic-suite fixture (the dedicated seeded harness passed), while cross-engine timing/dialog and fixture issues remain open for separate stabilization. Local results do not establish hosted or production readiness. LOGIN remains **POSSIBLE WRITE — UNRESOLVED** and production remains **NO-GO**.

## Phase 52C.4 cross-browser remediation update — 2026-11-30

Complete three-engine browser run: **555 scheduled · 457 passed · 6 failed · 1 flaky · 91 skipped · 28.1 minutes**. Failures were the generic-harness movie fixture in all three engines and three WebKit dialog-focus assertions. Firefox safe-image rendering was flaky: first attempt failed at 1440px and retry passed. Firefox auth and WebKit page-load timing failures from Phase 52C.2 passed. TypeScript, full npm tests, Vite build, and `git diff --check` passed. No hosted actions were performed. LOGIN remains **POSSIBLE WRITE — UNRESOLVED** and production remains **NO-GO**.

## Phase 52C.6 release readiness consolidation update — 2026-11-30

Read-only consolidation completed at `/Users/aa/Downloads/bookourspace-react`, branch `feat/universal-gps-tracking`, HEAD `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`. Initial working-tree status contained 140 lines and was preserved. Phase 52C.5 remains the latest exact local gate evidence: Playwright **555 scheduled / 464 passed / 0 failed / 0 flaky / 91 skipped / 25.2 minutes** across Chromium, Firefox, and WebKit; npm **552 total / 532 passed / 0 failed / 20 skipped**; TypeScript, Vite build, and `git diff --check` passed. The older tracker line reporting 541/521 is stale and is not substituted for the C5 result.

Security/readiness reconciliation found no new hosted evidence. Local synthetic authorization and PostgreSQL tests do not prove hosted RLS, deployed functions, Storage, secret custody, Cloud Run revision health, or migration parity. Flutter authorization remains blocked by the unresolved trusted role source/canonical repository. The tracker’s “LOGIN closed as incident” wording is inconsistent with the standing incident status; this update preserves **POSSIBLE WRITE — UNRESOLVED**. Production remains **NO-GO** pending owner-approved credential, migration/restore, hosted authorization, deployment, Flutter-scope, and infrastructure evidence.

## Phase 52C.7 two-agent blocker closure update — 2026-11-30

Two isolated read-only reviews completed: Agent 1 covered React security/authorization; Agent 2 covered database, recovery, backend operations, and infrastructure. No hosted systems, secrets, credentials, migrations, backups, or deployments were accessed. Initial status contained 140 lines and existing work was preserved.

Fresh local validation: **npm 556 total / 536 passed / 0 failed / 20 skipped / 32.84 seconds**; TypeScript PASS; Vite build PASS with the existing chunk-size advisory; `python3 deploy/cloudrun/verify-deployment-config.py` PASS; `git diff --check` PASS. The npm count is four higher than Phase 52C.5 because concurrent local changes added four passing tests; no failures were hidden or weakened.

Agent findings classify local React authorization, session enforcement, service-role browser separation, disposable PostgreSQL/RLS, dump/restore, booking/inventory, payment/refund safety, email fail-closed behavior, legal route presence, and static Cloud Run configuration as **PASS locally**. AUTH-02 remains **PARTIALLY VERIFIED / OPEN**. Hosted migration parity, production identity, PITR, hosted RLS/Storage/functions, Edge Function authorization, LOGIN rotation/invalidation, Cloud Run deployment/secrets, payment/email delivery, legal approval, and Flutter role authority remain **BLOCKED** or **NOT VERIFIED**. LOGIN remains **POSSIBLE WRITE — UNRESOLVED** and production remains **NO-GO**.

## Phase 52C.8 production evidence closure update — 2026-11-30

Read-only evidence reconciliation completed at the expected repository/branch/HEAD. No hosted system, migration, backup, credential, IAM, Secret Manager, deployment, payment, email, or production operation was performed. The LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.

The local CLI forensic report confirms that the prior Supabase CLI v2.117.0 linked migration-list path emitted “Initialising login role...” before a binary code path calling `v1.createLoginRole` with `read_only:false`. It does not establish provider acceptance, temporary-role identity, grants, expiry, cleanup, or data modification. Provider audit evidence and owner approval remain required.

The requested “81 local migrations / 8 pending” count does not match this checkout: 86 SQL migration files exist and historical local evidence identifies two pending files, `20261129100000_application_session_revocations` and `20261130120000_advertisement_campaigns`. Current hosted ledger parity was not queried. Local restore, authorization, booking, payment, email, and static Cloud Run evidence remain local-only; hosted PITR, RLS/Storage/Edge Functions, deployed revision/secrets/IAM, production integrations, and AUTH-02 closure remain **BLOCKED** or **NOT VERIFIED**. Production remains **NO-GO**.

## Phase 52C.9 final blocker resolution update — 2026-11-30

The corrected inventory is authoritative for this checkout: **86 local migration files** and **2 historically pending versions** (`20261129100000_application_session_revocations` and `20261130120000_advertisement_campaigns`). The prompt’s 81/8 counts are recorded as a discrepancy, not treated as evidence. No migrations were executed.

The LOGIN package now separates confirmed local evidence from unknown provider state: CLI v2.117.0 reached a `createLoginRole` path with `read_only:false`, but provider acceptance, temporary role identity, grants, expiry, cleanup, and data effects remain unverified. Credential rotation and cleanup remain approval-gated. The Phase 52C.9 report adds read-only Supabase, recovery, Cloud Run, integration, AUTH-02, and approval procedures. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.10 complete production remediation update — 2026-11-30

Local React remediation and verification completed without hosted or privileged operations. Full npm: **556 total / 536 passed / 0 failed / 20 skipped**. Focused security: **64 passed / 0 failed / 0 skipped**. Pending-migration validator PASS; migration reconciliation self-test **5/5 PASS**. Full Playwright using the configured isolated webServer: **555 scheduled / 461 passed / 0 failed / 94 skipped / 26.4 minutes** across Chromium, Firefox, and WebKit. TypeScript, Vite build, static Cloud Run audit, and `git diff --check` passed. The package has no separate ESLint script; `npm run lint` runs TypeScript and passed.

The four Phase 52C.10 reports document local fixes/evidence, security closure, database/backend status, deployment readiness, owner approvals, deployment/rollback procedures, and remaining gates. LOGIN remains **POSSIBLE WRITE — UNRESOLVED**. Hosted project identity, migration parity/execution, PITR, RLS/Storage/Edge Functions, deployed Cloud Run/secrets/IAM, production integrations, and AUTH-02 sign-off remain **BLOCKED** or **NOT VERIFIED**. Production remains **NO-GO**.

## Phase 52C.11 controlled hosted verification update — 2026-11-30

Phase 52C.10 local baseline was preserved: npm **556/536/0/20**, focused security **64/64/0/0**, full Playwright **555 scheduled / 461 passed / 0 failed / 94 skipped / 26.4 minutes**, migration validator PASS, reconciliation self-test **5/5 PASS**, TypeScript/build/static Cloud Run audit/diff-check PASS.

No hosted inspection or modification was authorized or performed. LOGIN provider acceptance/lifecycle, production project identity, migration ledger/schema parity, PITR, hosted RLS/Storage/Edge Functions, deployed Cloud Run/IAM/Secret Manager, production integrations, and AUTH-02 hosted sign-off remain **BLOCKED** or **NOT VERIFIED**. Separate inspection and modification approvals are documented in the Phase 52C.11 reports. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.12 production execution update — 2026-11-30

Owner authorization was received, but execution stopped safely before any privileged operation. Local evidence identifies Mumbai `obkfgxjzlscungkhbyvq` as development; the dedicated production Supabase project is not identified, and no provider audit, recovery, Cloud Run, IAM, or Secret Manager access channel was available. No hosted operation, migration, backup/restore, credential rotation, role cleanup, deployment, or production integration action occurred.

Two isolated agent reviews found no new local React or deployment defect. Local gates remain PASS: 86-file migration package, pending validator, reconciliation self-test 5/5, focused security 64/64, Phase 52C.10 npm 556/536/0/20, Playwright 555/461/0/94, TypeScript/build/static Cloud Run audit/diff-check. AUTH-02, LOGIN, hosted migration parity, PITR, hosted RLS/Storage/Edge Functions, deployed infrastructure, and production integrations remain **BLOCKED** or **NOT VERIFIED**. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.13 blocker remediation update — 2026-11-30

Environment discovery confirmed Mumbai `obkfgxjzlscungkhbyvq` is development-only. `BOS_PRODUCTION_SUPABASE_PROJECT_ID` is unset, the production environment template retains placeholders, and no authoritative Google Cloud project/service/revision evidence is recorded. No hosted operation, migration, credential rotation, role cleanup, backup/restore, deployment, IAM change, Secret Manager change, payment, email, or customer action occurred.

Two isolated agent reviews found no new locally actionable React or deployment defect. Local evidence remains PASS, but production project identity, LOGIN provider evidence, hosted migration/schema/RLS/Storage/Edge Function parity, PITR, Cloud Run deployed state, production integrations, and AUTH-02 remain **BLOCKED** or **NOT VERIFIED**. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.17 access unblock update — 2026-12-01

Authenticated discovery confirmed the two Supabase organizations and one visible linked development project, but no production Supabase ref. gcloud lists six active projects, including two BookMySpace-named projects; project metadata listing works, while Cloud Billing is disabled/inaccessible and Cloud Run, Build, Artifact Registry, Asset, Secret Manager, IAM and detailed inventory permissions are insufficient. No API was enabled and no resource was modified.

No production candidate is independently verified. Exact missing evidence and required read-only permissions are documented in the Phase 52C.17 reports. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.16 full resource discovery update — 2026-12-01

Authenticated Supabase discovery found organizations `xmdplhsezwoxmoxkciow` (Babu) and `qecpaywxwprftaaminzf` (ap-south-1), but only one project: Mumbai `obkfgxjzlscungkhbyvq` / React / ap-south-1 / ACTIVE_HEALTHY. It is development/shared and not production. Historical refs are legacy/retired development; no production ref was found.

Authenticated gcloud discovery found six active projects, including two named BookMySpace, but Cloud Run/Cloud Build/Artifact Registry/Asset metadata was unavailable due disabled or inaccessible APIs. No production candidate, active service, revision, image, domain, service account, IAM, or Secret Manager mapping was verified. The intended template remains `bookourspace-api` in `asia-south1`; production identity is unresolved. Permission gaps and exact remediation actions are recorded in the Phase 52C.16 reports. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.15 authenticated environment discovery update — 2026-12-01

Authenticated Supabase discovery exposed one accessible linked project: `obkfgxjzlscungkhbyvq`, named `React`, organization `xmdplhsezwoxmoxkciow`, region `ap-south-1`, status ACTIVE_HEALTHY. Repository policy classifies this as development/shared Mumbai, not production. No production migration or schema query was run.

Authenticated gcloud discovery listed six active projects under the current account, but no `bookourspace-api` Cloud Run service was found in the documented/checked regions. No production Google project, active revision, image, service account, IAM, URL, or Secret Manager metadata was established. No hosted modifications occurred. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Phase 52C.14 environment configuration discovery update — 2026-12-01

Key-only environment inspection found `.env` and `.env.local` point to Mumbai `obkfgxjzlscungkhbyvq`, which is classified as development. No `.env.production` or `.env.production.local` exists. `BOS_PRODUCTION_SUPABASE_PROJECT_ID` is not set; production templates retain placeholders.

Deployment documentation consistently defines the intended Cloud Run service as `bookourspace-api` in `asia-south1`, but no concrete Google Cloud project ID, active revision, image, service account, URL, or Secret Manager version was found. No environment values, secret values, hosted systems, or deployment targets were modified. Production Supabase and Google Cloud identities remain **NOT VERIFIED**; production remains **NO-GO**.

## Phase 52C.16 full Supabase resource discovery update — 2026-12-01

Read-only authenticated Supabase discovery returned organizations `Babu` (`xmdplhsezwoxmoxkciow`) and `ap-south-1` (`qecpaywxwprftaaminzf`), with one current project in the returned inventory: `obkfgxjzlscungkhbyvq` / `React` / `ap-south-1` / `ACTIVE_HEALTHY`. Repository and historical evidence classify it as development/shared Mumbai. Stockholm `ezrxykyocgbolpaebnqx` is legacy development and `sfoizxarbljhldmkgsma` is retired; no authoritative production ref was found.

The repository contains no production project identifier; production templates remain placeholders and `BOS_PRODUCTION_SUPABASE_PROJECT_ID` is unset. The LOGIN outcome document records a non-secret development-project catalog finding for `cli_login_postgres` (expired, zero table grants, cleanup not performed), but no production provider audit evidence. The standing release incident remains **POSSIBLE WRITE — UNRESOLVED**. No hosted changes occurred. Production remains **NO-GO**; owner must provide the exact production organization/project and approved read-only metadata/audit access before any privileged operation.

## Flutter/React comparison update — 2026-12-01

Both repositories were inspected without hosted access or changes. Flutter provides stronger mobile-native integrations and committed workflow/test references for payment, offline support, notifications, QR/check-in, PDF and owner journeys. React provides broader web marketplace, CMS/live-editing, media, server-side authorization and browser-specific capabilities. No Flutter code, migration, RLS policy, credential, route architecture or provider model was copied because schema and deployment compatibility were not established. Comparison and test reports were added under the repository root. Production remains **NO-GO** pending hosted security, recovery, payment and deployment evidence.

## LOGIN role investigation update — 2026-12-01

Owner-supplied SQL confirms `cli_login_postgres` had LOGIN, was not superuser or BYPASSRLS, and had no direct table/routine grants or owned objects in the supplied checks. It was a member of `postgres` with `set_option=true`; the supplied `postgres` attributes included CREATEROLE, CREATEDB, and BYPASSRLS. This establishes an assumable privilege path but does not establish historical use, SET ROLE execution, DDL/DML, data access, cleanup, or provider acceptance of the original CLI request.

The incident remains **POSSIBLE WRITE — UNRESOLVED**. Four security investigation and owner-approval reports were added. No hosted SQL, role change, credential rotation, migration, deployment, backup, or recovery operation was performed. Production remains **NO-GO** pending provider audit evidence and owner-approved remediation.

## Phase 52C.20 identity and security blocker update — 2026-12-01

Authenticated read-only Supabase inventory confirmed owner-selected ref `obkfgxjzlscungkhbyvq`, project `React`, organization `xmdplhsezwoxmoxkciow` (Babu), region `ap-south-1`, status `ACTIVE_HEALTHY`, PostgreSQL 17.11, and linked state. This resolves project identity only. It does not establish that the shared/development project is safe for production or verify hosted schema, ledger, Auth, RLS, Storage, Edge Functions, plan, recovery, users, or data.

Repository guards intentionally reject this ref as production because it is designated development/shared and production requires a separate explicit ref. The guard was not bypassed. LOGIN remains **POSSIBLE WRITE — UNRESOLVED** because provider audit evidence for the v2.117.0 `createLoginRole(..., read_only:false)` path is unavailable. No hosted settings, data, roles, credentials, migrations, backups, IAM, secrets, or deployments were changed. Production remains **NO-GO**.

## Phase 52C.19 production readiness execution update — 2026-12-01

Superseded evidence. This section previously claimed the Cloud Run configuration audit passed and that Playwright was not rerun. Both were inaccurate: `verify-deployment-config.py` cannot pass on the system `python3` because `PyYAML` is absent, and the browser suite was in fact executed. The corrected record follows.

**Local gates measured this phase**

| Gate | Result |
|---|---|
| `npm test` | **556 total · 536 pass · 0 fail · 20 skipped** — matches Phase 52C.18 baseline exactly |
| TypeScript (`tsc --noEmit`) | PASS |
| Vite production build | PASS (825 ms; >500 kB chunk advisory only) |
| `npm run test:db` (throwaway PG17, all 86 migrations) | **PASS, `EXIT=0`** — functional 64, contact 25, app_config 14, rural 10, profile_privacy 10, super_admin 12, bootstrap 6, media 20, concurrency 1; double-booking guard holds |
| Playwright, `npm run e2e` (chromium) | **154 pass · 0 fail · 31 skip** — exactly one third of the 555-test baseline |
| Playwright, all engines (`npx playwright test`) | **459 pass + 2 flaky · 0 fail · 94 skip · 26.8 m** — reconciles exactly to the 461/94 baseline. Both flaky tests are WebKit `shared-location-pg` strict-mode selector ambiguity (`getByRole('button', { name: 'Select city or locality' })` resolved to 2 elements) and passed on retry; not fixed by loosening the selector |
| Cloud Run config audit (with PyYAML venv) | **PASS — 47/47, exit 0** (previously could not run) |
| `npm audit` | 1 moderate — `glob`, build-time only, accepted |
| `git diff --check` | PASS |

**One real defect fixed.** `deploy/cloudrun/apply-service.sh` ran the configuration audit *before* the owner-approval gate, so a missing `PyYAML` produced exit 1 from an invocation that should have refused for lack of approval — the security gate was unreachable. The gate now runs first and both validators fail closed via `fail` (exit 2). `tests/production-readiness-harness.test.mjs` (5/5) proves the wrapper never deploys without matching owner approval.

**New provider-side evidence (all read-only; no hosted mutation).** Project `obkfgxjzlscungkhbyvq` / `React` / `xmdplhsezwoxmoxkciow` / `ap-south-1`, created 2026-11-04T16:51:24Z. Migration ledger **84 applied, exactly 2 pending** (`20261129100000_application_session_revocations.sql`, `20261130120000_advertisement_campaigns.sql`); hosted pre-flight confirms none of the 5 target objects exist. **92/92 public tables have RLS enabled**; the 7 with no policy are intentional (audit/private tables plus `india_locations`, which is revoked from `anon`/`authenticated` and read only by `src/server/locationSearchApi.ts`). Storage: **3/3 buckets private**, 8 policies, no storage update/delete callers in `src/`. **Edge Functions: `[]` — none deployed.**

**Critical blockers now evidenced rather than assumed**

- **No working production login.** Auth `site_url = http://localhost:3000`, `uri_allow_list = http://localhost:3000/**`, `additional_redirect_urls = null`. A deployed revision would redirect customers to a laptop. `smtp_host = null` (default SMTP), `mailer_autoconfirm = false`, `rate_limit_email_sent = 2`.
- **Recovery inadequate for a payments ledger.** `pitr_enabled = false` (no point-in-time recovery) against 8 daily `COMPLETED` physical backups, latest `2026-12-01T02:38:55Z`. Worst-case RPO ≈ 24 h, which on restore can silently discard confirmed bookings and payment-ledger rows. No restore drill was executed; no restore evidence is claimed.
- **No verified deployment target.** No visible GCP project has `run.googleapis.com` enabled: `bookmyspace-42c8e` lacks it and `gen-lang-client-0546443421` has only App Engine. There is no Cloud Run service, revision, image, runtime service account, IAM binding, Secret Manager version, or health-check history to inspect.
- **LOGIN incident remains OPEN — CONTAINED.** `cli_login_postgres` is a LOGIN role, non-superuser, `rolvaliduntil 2026-12-01 04:20:10Z` (observed EXPIRED), **0 object grants**, member of `postgres`. Root cause identified: the Supabase CLI `migration list --linked` flow prints "Initialising login role…" and re-provisions this ephemeral role — a tool artefact, not evidence of external compromise. It was **not dropped**, so the incident is not closed.
- **Legacy `service_role` JWT exposure.** Printed once in cleartext by `supabase projects api-keys`; recorded as ISSUE-06, not reproduced in any deliverable, rotation pending owner approval. Subsequent SQL used a helper that refuses any non-`SELECT`/`WITH` statement.

The Mumbai project was not relabeled as production by this agent; that remains the owner's decision under approval A1, and the charter's own caveat applies — changing intended role does not make its existing users, data, policies or recovery production-safe. No hosted migration, credential rotation, role cleanup, backup/restore, IAM or Secret Manager change, deployment, payment, email, or customer action occurred. LOGIN remains **OPEN — CONTAINED**, payment success is unproven against the provider, and production remains **NO-GO**.

## Phase 52C.18 complete remediation update — 2026-12-01

Two isolated, read-only agent reviews completed with no confirmed locally actionable defect and no file changes. Focused application/security verification passed 41/41; TypeScript, pending-migration validation, migration-manifest integrity, Cloud Run static configuration audit, local safety contracts, deployment-script syntax checks, secret-reference scan, and `git diff --check` passed. The established Phase 52C.10 baseline remains the latest complete regression evidence: npm 556 total / 536 passed / 0 failed / 20 skipped; Playwright 555 scheduled / 461 passed / 0 failed / 94 skipped over 26.4 minutes; TypeScript and Vite build passed.

No hosted operation occurred. Production Supabase and Google Cloud identities, hosted migration/schema/RLS/Storage/Edge Function/privileged RPC parity, LOGIN provider evidence and credential authorization, PITR/backup/recovery, Cloud Run deployed revision/IAM/Secret Manager/health, and production integration evidence remain **BLOCKED** or **NOT VERIFIED**. LOGIN remains **POSSIBLE WRITE — UNRESOLVED**. Production remains **NO-GO**. Evidence is recorded in the Phase 52C.18 complete-remediation, regression, deployment, and final GO/NO-GO reports.
