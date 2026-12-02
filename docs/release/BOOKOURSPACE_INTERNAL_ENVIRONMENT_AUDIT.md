# BookOurSpace — Internal Environment Safety and Remediation Audit

**Evidence date:** 2026-12-01
**Repository:** `/Users/aa/Downloads/bookourspace-react`, branch `feat/universal-gps-tracking`, HEAD `c2740d4`
**Supabase project reference:** `obkfgxjzlscungkhbyvq` (organisation `xmdplhsezwoxmoxkciow`, region `ap-south-1`, PostgreSQL 17.11)
**Supplied classification:** SHARED DEVELOPMENT / PRODUCTION CONFIGURATION — INTERNAL ONLY — NO LIVE CUSTOMER DATA REPORTED
**Disposition:** **LOCAL EVIDENCE: PASS. HOSTED ENVIRONMENT: PARTIALLY OBSERVED (READ-ONLY), NOT REMEDIATED. PRODUCTION READINESS: NO-GO.** The security incident remains **OPEN**.

## 0. Rules honoured in this audit

- No `git reset`, `clean`, `stash`, overwrite, commit or push. All pre-existing dirty and untracked work was left in place.
- No second Supabase project was created.
- No credential, JWT or password value was read, printed, logged or written to any file in this audit.
- No hosted SQL write, migration apply, role/grant change, Auth setting change or Storage policy change was performed.
- No credential rotation and no deployment was performed.
- `cli_login_postgres` was left `NOLOGIN`; no `supabase` CLI command that can re-provision a login role was invoked.
- No RLS policy, storage policy or authorization check was weakened; all code and test changes made are recorded in §5.
- No public access was enabled.

All hosted statements below come from read-only `SELECT`/`WITH` queries and read-only management reads. Anything not read is recorded as unverified rather than inferred.

## 1. Phase 1 — Environment inventory

Every React, CI/CD, GCP and local surface that references the project was enumerated. No Flutter/Dart source (`pubspec.yaml`, `*.dart`) exists in this repository, and no `supabase/config.toml` is present.

| Surface | Project reference | Notes |
|---|---|---|
| `.env.local` | development project | Local-only, git-ignored. Enables demo data and the `BOS_LOCAL_DEV_AUTH` local role switcher. |
| `.env` | development project | Local-only, git-ignored. Demo fixture flag disabled. |
| `.env.example` (tracked) | template only | Documents the split between shared and dedicated production projects; contains placeholder text only. |
| `src/lib/supabaseConfig.ts` | runtime | Fails closed: no project is selected implicitly when live Supabase is unconfigured. |
| `src/server/supabaseProductionGuard.ts` | runtime | Denies the shared project ref when `NODE_ENV=production`; requires a distinct `BOS_PRODUCTION_SUPABASE_PROJECT_ID`. |
| `server.ts` (`/api/auth/local-dev/*` gates) | runtime | Role-switching endpoints return 404 when `NODE_ENV=production` or the local-dev flag is unset. |
| `.github/workflows/ci.yml` | none | The only workflow. Runs tests, local Supabase safety suites, lint/build, secret scanning and isolated PostgreSQL E2E. No project ref, no deploy, no hosted migration step. |
| `deploy/cloudrun/cloudbuild.yaml` | build-only | Substitutes an explicit production project and fails the build on the development reference. Produces an image only. |
| `deploy/cloudrun/service.yaml` | deployment template | Reads every sensitive value through Secret Manager `secretKeyRef`; no inline secret values. |
| `Dockerfile` / `.dockerignore` | build | Only public `VITE_*` values are accepted as build args; `.env*` files are excluded from the image context. |
| `android/`, `ios/` (Capacitor) | bundled assets | Ship the same web bundle; no separate backend credential store. |

**Are development and production configurations distinguishable?** Partially. They are distinguishable by control (`supabaseProductionGuard`, `.env.example`, the Cloud Build substitution and the fail-closed client config), not by data: the same project reference is documented as shared between Development and Production. A single reference cannot be both a development target and a production target safely, and the repository guard contradicts the shared classification.

**Is any public deployment or registration path enabled?** No public deployment path exists in the repository. There is no deploy job in CI, and Cloud Build emits only an image. Public registration is also absent by construction: `src/lib/supabaseClient.ts` throws on email sign-in, sign-up and OTP, leaving Google OAuth as the only entry, and no `resetPasswordForEmail` call exists. Hosted Auth is configured with `site_url=http://localhost:3000`, `uri_allow_list=http://localhost:3000/**`, `mailer_autoconfirm=false` and `smtp_host=null`, so verification mail cannot be delivered from the hosted project.

**Can a production build accidentally use development credentials?** Not silently. `.dockerignore` excludes `.env*`; the Dockerfile accepts only public Vite variables; Cloud Build fails on the development reference; the runtime guard denies the shared ref under `NODE_ENV=production`; and the client config fails closed. A production build without an explicit dedicated project therefore fails rather than degrading to development.

**Hard-coded project references.** The reference appears in 35 tracked non-Markdown files and 71 Markdown files. The runtime-relevant ones are the guard deny-list, `.env.example`, deployment templates, verification scripts and local test helpers. None of these carry a credential; all carry only the public project identifier.

## 2. Phase 2 — Security incident (status: OPEN)

### 2.1 Role state, read-only

Re-verified this session with a read-only catalog query:

| Role | `rolcanlogin` | `rolsuper` | memberships in | members of | owned relations |
|---|---|---|---|---|---|
| `cli_login_postgres` | `false` | `false` | 1 (`postgres`) | 0 | 0 |
| `anon` | `false` | `false` | 0 | 3 | 0 |
| `authenticated` | `false` | `false` | 0 | 3 | 0 |
| `service_role` | `false` | `false` | 0 | 3 | 0 |

`cli_login_postgres.rolvaliduntil` has moved forward to `2026-12-01 04:47:01+00`, which shows the Supabase CLI link flow re-provisioned the role rather than dropping it. The incident is therefore **not remediated** and stays OPEN. No revocation was attempted; membership was only observed.

### 2.2 Service-key consumers, by variable name and file

| Variable name | File and location |
|---|---|
| `SUPABASE_SECRET_KEY` \|\| `SUPABASE_SERVICE_ROLE_KEY` | `server.ts:1998` and `server.ts:2004` — `serverSecretKey` into `registerMediaValidationApi` and `registerAccountClosureApi` |
| `serverSecretKey` (accepts legacy service-role bearer) | `src/server/mediaValidationApi.ts:39` |
| `serverSecretKey` | `src/server/accountClosureApi.ts` |
| `SUPABASE_SECRET_KEY` | `deploy/cloudrun/service.yaml:90` (Secret Manager `secretKeyRef`) |
| `SUPABASE_SECRET_KEY` | `deploy/env.production.example:39` (placeholder) |
| `SUPABASE_SECRET_KEY` | `deploy/cloudrun/verify-deployment-config.py:46` |
| `SUPABASE_SERVICE_ROLE_KEY` (secret-exposure pattern) | `scripts/check-google-oauth.mjs:126` |
| `BOS_SUPABASE_SERVICE_ROLE_KEY` | `supabase/tests/run_local_supabase_realtime_e2e.sh:131`, `tests/realtime-local-supabase.e2e.mjs:23` |

In addition, database access inside `src/server/*Repository.ts` runs as `SET LOCAL ROLE service_role` inside explicit transactions rather than holding the key in the browser.

### 2.3 Coordinated rotation and verification plan (approval-gated, not executed)

1. **Freeze.** Confirm no deploy or migration is in flight; record the current revision of every consumer above.
2. **Issue the replacement** in the owner's secret store only. Never write the value into the repository, a `VITE_*` variable, `.env.example`, a log or a ticket.
3. **Roll out atomically** to the upload/account-closure paths and to any operator tooling that uses the key, then restart the service so no instance holds the old value.
4. **Disable the legacy path.** Remove the `SUPABASE_SERVICE_ROLE_KEY` fallback in `server.ts` once the new variable is proven, so a stale legacy JWT can never be accepted.
5. **Revoke the old key** only after the new value is confirmed live on every consumer.
6. **Verify**: media validation and account closure succeed; a request bearing the retired key is rejected; no `dist/` asset or client bundle contains the key; secret scanning stays clean.
7. **Close the incident** only when the rotation is verified *and* the `cli_login_postgres` re-provisioning cause is confirmed fixed. Until then the status remains **OPEN**.

## 3. Phase 3 — Database recovery and migrations

### 3.1 Backup evidence (read-only)

- Physical backups enabled (`walg_enabled=true`); 8 completed backups; latest `2026-12-01T02:38:55Z`.
- PITR is **disabled**.
- No restore drill was executed. Restore capability is therefore **unproven**; a scheduled owner-approved restore into a disposable target is a release blocker, not an audit finding.

### 3.2 Migration ledger reconciliation

- `supabase_migrations.schema_migrations` holds **85** applied rows; the newest is `20261127170000`.
- The repository contains **86** migration files, so exactly two are pending.
- Neither `20261129100000_application_session_revocations.sql` nor `20261130120000_advertisement_campaigns.sql` is applied on the hosted project, and the advertisement objects are absent there.
- An earlier note recorded 84 applied migrations. The current read is 85; the discrepancy is recorded rather than reconciled by assumption, and the ledger should be re-read before any future apply window.

### 3.3 Local PostgreSQL 17.11 validation (throwaway cluster, port 55417)

Both migrations applied in ledger order on a disposable cluster with stubbed roles and `auth` functions:

| Migration | Apply | Re-run | Notes |
|---|---|---|---|
| `20261129100000_application_session_revocations.sql` | OK | **fails**: `policy ... already exists` | Creates `private.application_session_revocations` with `FORCE ROW LEVEL SECURITY`, a server-only policy, and revokes `anon`/`authenticated`. **Not idempotent.** |
| `20261130120000_advertisement_campaigns.sql` | OK | OK (NOTICE only) | Creates `ad_campaigns`, `ad_campaign_audit`, view `ad_public_projection`, `NOLOGIN` role `bookourspace_ads_server`, with `FORCE RLS`. Idempotent. |

Post-apply role behaviour on the ad tables: `anon` and `authenticated` denied on all three objects; `bookourspace_ads_server` reads campaign and projection rows; `service_role` denied on `ad_campaigns`; all four roles `rolcanlogin=false`.

**No hosted migration was applied.** Applying `20261129100000` twice in one window would fail, so the apply procedure must treat it as single-shot.

### 3.4 Local double-apply guard (added after this audit)

The migration is single-shot and must not be edited to make it idempotent (that would rewrite an applied migration). The guard therefore lives in `scripts/migration-apply-preflight.mjs` and runs against a **loopback** target only — a disposable cluster or a local restore of the hosted snapshot, never the hosted project.

```bash
# refuses a target that already has the objects, or a second attempt in the same window
npm run migration:preflight -- \
  --target postgresql://postgres@127.0.0.1:5432/bookourspace_test \
  --migration supabase/migrations/20261129100000_application_session_revocations.sql

# everything after a version, for a full apply window
npm run migration:preflight -- --target <loopback url> --since 20261130120000
```

It refuses in four ways, before anything is applied:

| Guard | Refusal |
| --- | --- |
| Non-loopback target | `DRY_RUN_REMOTE_REFUSED` (reused from `scripts/migration-dry-run.mjs`) |
| Working-tree sha256 differs from the manifest pin | `PREFLIGHT_CHECKSUM_MISMATCH` |
| Objects already present on the target | `DOUBLE_APPLY_REFUSED: … already applied` |
| Same version already attempted in the live window (12 h TTL) | `DOUBLE_APPLY_REFUSED: … already attempted` |

Probes are non-destructive: a first apply runs inside `BEGIN; … ROLLBACK;` to detect an already-applied target, and a second probe applies the file **twice in one transaction** with `ROLLBACK`, which reproduces the real `policy … already exists` error without persisting anything. A clean double apply classifies the file `idempotent`; a collision classifies it `single-shot` and the run still passes (single-shot is expected — the window is what must not repeat). Any other probe failure is reported as `PREFLIGHT_PROBE_FAILED`, so an unrelated breakage is never mistaken for safety.

Exit codes: `0` cleared, `2` refused (`DOUBLE_APPLY_REFUSED`), `1` error or bad arguments. Window claims are written to `os.tmpdir()/bos-migration-apply-window.json` (override with `--state`), keyed by target `host:port/database` + version; `--new-window` starts a fresh window after an attempt is confirmed not to have committed.

Regression coverage: `tests/migration-apply-preflight.test.mjs` (remote target refused, drifted bytes refused, `single-shot` vs `idempotent` classification, same-window refusal, and refusal after a real commit on the staged database).

The guard is also wired into the hosted apply path, so a future window cannot skip it: `supabase/install_mumbai_migrations.sh --apply` requires `BOS_MIGRATION_PREFLIGHT_TARGET` (the loopback restore replica) and re-runs the preflight per pending file immediately before that file's first hosted statement, stopping the sequence on refusal; `supabase/install_production_migrations.sh` requires the same target for `--apply` and runs it over the pending list. Neither installer has a skip flag. `docs/release/BOOKOURSPACE_HOSTED_MIGRATION_EXECUTION_PLAN.md` lists it as a blocking precondition and apply-sequence step.

## 4. Phase 4 — Authentication and authorization (local only)

No hosted Auth setting was changed. Evidence is local: unit/integration suites plus Playwright Chromium journeys against a disposable local app and database.

| Area | Result | Evidence |
|---|---|---|
| Sign-in entry points (Google-only) | PASS | `e2e/auth-entrypoints.spec.ts` — 15 journeys, including "new registration cannot select a privileged role" and OAuth redirect/popup paths |
| Signup / login / logout | PASS | Unit suite (`tests/authentication-security.test.mjs`, `tests/auth-session-race.test.mjs`); Google-only entry, no email signup path exists |
| Password reset | **NOT APPLICABLE** | `resetPasswordForEmail` is absent and email/OTP auth throws by design; hosted `smtp_host=null` also prevents delivery. There is no reset surface to test. |
| Session expiry and revocation | PASS | Two-instance local revocation suite; `e2e/auth-role-and-session.spec.ts` role/session boundaries |
| Customer / Owner / Admin / Super Admin permissions | PASS | `e2e/local-dev-roles.spec.ts` (4 roles exposed), role matrix unit tests |
| Negative authorization | PASS | `tests/authorization-negative-gaps.test.mjs`; "a customer session cannot open the Super Admin console" |
| RLS denial | PASS | `npm run test:db` RLS assertions on the disposable cluster; 92 public tables all RLS-enabled |
| Private storage access | PASS | Local storage isolation suite (16 assertions); 3 private buckets, 8 policies (4 INSERT, 4 SELECT) |

Two findings worth recording rather than "fixing":

- Seven RLS-enabled tables have zero policies by design (`REVOKE ALL`), including `india_locations`, which the server reads through `service_role` in `src/server/locationSearchApi.ts`.
- No storage `UPDATE`/`DELETE` policy exists because `src/` performs no `storage.from().update()` or `.remove()` call. This is a design consequence, not an open policy gap.

## 5. Phase 5 — Internal application regression, and the two defects fixed

| Area | Result | Evidence |
|---|---|---|
| Listings and media | PASS | `universal-media-manager`, `safe-image-rendering` (SVG sanitisation, responsive variants, GIF/PNG fidelity) |
| Search and discovery | PASS | `stays-filters` (8 journeys: typed parameters, draft/demo exclusion, reload persistence, empty state, map plots only published coordinates, 390px layout) |
| Booking and inventory | PASS | `stays-booking`, `stays-host`, `stays-onboarding` — server-authoritative pricing, concurrent holds, no double booking, survives API restart |
| Offline payment safeguards | PASS | "unpaid confirm is refused", "unconfigured online payment stays disabled (no fake success)" |
| Payment verification | PASS | `stays-payments` — unsigned/tampered/failed events never confirm; refund is provider-confirmed and idempotent; Razorpay settles only on a signed webhook |
| Admin marketplace operations | PASS | Venue approval, dispute resolution, archival/restore, audited resolution |
| Unauthorized access | PASS | "unauthenticated and foreign access is rejected", "host workspace is owner-only", "customers cannot list host inventory" |

### Defects fixed (test-side only, no application code changed)

1. `e2e/advertisement-restore.spec.ts` signed in with the `admin` role while `archive`/`restore` require `super_admin` (`src/server/advertisementRepository.ts:241`), so a correct **403** failed the test. Fixed by requesting the `super_admin` session; the Admin denial itself is unchanged and still enforced.
2. `e2e/local-dev-roles.spec.ts` waited for the literal text `BookOurSpace Super Admin Console`, which the app never renders (it renders "Enterprise Super Admin Console" / "Super Admin Console Module"). Fixed the locator. The paired negative test — a customer session must **not** see the console — was not loosened.

No authorization, RLS, storage or payment logic was modified. Every check re-run after these edits passed.

### Checks actually run

| Check | Command | Result |
|---|---|---|
| Type check | `npm run lint` | exit 0 |
| Production build | `npm run build` | exit 0 |
| Unit/integration suite | `npm test` | 593 tests: 592 pass, 1 skipped, 0 fail |
| Database/RLS suite | `npm run test:db` | exit 0, 20 pass (includes the no-double-booking case) |
| Full Playwright Chromium journey suite | `npx playwright test --project=chromium` | **157 passed, 31 skipped, 0 failed** (9.0 min) |
| Taskless static rules | `./.taskless/bin/cli.mjs check` | **NOT RUN** — `.taskless/` absent from this checkout |

The Playwright run used `BOS_PLAYWRIGHT_PORT=47891` because port 47547 is held by an unrelated process on this host (`PID 40343`, not started by this audit). No process was killed and the repository `playwright.config.ts` was not modified.

## 6. Phase 6 — Summary, limitations, decision

### Verified this audit

- Local test suites, lint and production build (see §4–§5 and the accompanying security report section).
- Read-only hosted role state, migration ledger, backup list, Auth configuration, table/RLS/storage-policy posture.
- Both pending migrations on a disposable PostgreSQL 17.11 cluster.
- Double-apply preflight (`npm run migration:preflight`) and its regression test on the same disposable cluster: single-shot vs idempotent classification, same-window refusal, and refusal after a real commit.

### Not verified / blocked

- **Restore capability**: PITR disabled and no restore drill was run.
- **`cli_login_postgres` incident**: still OPEN; the role is re-provisioned rather than dropped by the CLI link flow.
- **Cloud Run deployment state**: no GCP project with Cloud Run enabled was reachable (`bookmyspace-42c8e` lacks `run.googleapis.com`); IAM, revisions and public invoker bindings are unverified.
- **Payments against a real provider**: no Razorpay account/provider evidence; all payment evidence is local and signed-webhook based.
- **Auth email delivery**: no SMTP configured and autoconfirm disabled, so verification delivery cannot be exercised on the hosted project.
- **Taskless static rules**: `./.taskless/bin/cli.mjs check` could not run — `.taskless/` does not exist in this checkout. Reported as a limitation, not a pass.
- **Flutter**: no Flutter source in this repository.

### Decision

**NO-GO for hosted change or a production-readiness claim.** The local application is in good shape and internally testable. Before any hosted change: reconcile the shared-project classification with the production guard, close the role incident through an approved path, prove a restore drill, and apply the two migrations through a single-shot approved window (idempotency caveat in §3.3, enforced locally by the guard in §3.4).
