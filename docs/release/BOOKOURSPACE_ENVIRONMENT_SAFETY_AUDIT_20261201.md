# BookOurSpace — Environment Safety and Platform Inventory

**Evidence date:** 2026-12-01 (local repository inspection and disposable-local evidence only)

**Classification supplied for this review:** shared Development/Production configuration; internal-only; no live customer data reported. This is an owner-provided classification, not independently verified hosted metadata.

**Project reference in repository:** `obkfgxjzlscungkhbyvq`, region `ap-south-1` per repository documentation.
**Disposition:** **LOCAL SAFETY EVIDENCE: PASS; HOSTED ENVIRONMENT: NOT VERIFIED; OVERALL: NO-GO for hosted change or production-readiness assertion.**

## 1. Executive summary

The repository contains safeguards for disposable local database/Auth/Storage testing, a production Supabase project guard, and a Cloud Run build-only pipeline with an explicit production-project substitution. Local automated evidence summarized below is positive. However, the owner’s shared-project classification conflicts with repository documents and runtime guard assumptions that treat `obkfgxjzlscungkhbyvq` as development-only and require a distinct dedicated production reference. No guard was weakened and no hosted operation was attempted to resolve the discrepancy.

Hosted role and grant state, migration ledger, current Auth/RLS/Storage state, backup/PITR and restore capability, Cloud Run/IAM revisions, secret metadata, and deployment targets are not verified by this audit. Historical reports in the repository are not current hosted evidence. The reported prior Supabase CLI possible-write incident remains unresolved; linked CLI database operations remain out of scope.

## 2. Scope and method

Reviewed repository configuration and documentation for Supabase environment selection, local test safety, CI/CD, Cloud Run, React/Capacitor targets, and available Flutter references. Relied on recorded local test outputs and reports from the current workstream. No credentials or secret payloads were read or printed. No live project was contacted, and no hosted query, migration, role/Auth/Storage change, deployment, backup operation, or cloud resource mutation was performed.

This is not a penetration test, hosted configuration attestation, production release approval, or proof of the absence of customer data.

## 3. Classification conflict and project-selection gate

- Repository README states that `obkfgxjzlscungkhbyvq` in Mumbai is shared by Development and Production (`README.md`, lines 26–29).
- `.env.example` describes the same reference as a development template and says production requires an explicit dedicated project reference (`.env.example`, lines 10–25).
- `src/server/supabaseProductionGuard.ts` treats that reference as development and requires `BOS_PRODUCTION_SUPABASE_PROJECT_ID` to identify a non-development project for production.
- The owner-provided shared-environment classification and no-live-customer-data statement are not sufficient to safely reconcile these contradictory controls.

**Required gate:** owner/security architecture decision confirming the authoritative project boundary and intended production topology, followed by a reviewed code/docs/config alignment change and local tests. Until then, do not use the shared reference as a basis to bypass the production guard or to claim the dedicated-production precondition is satisfied.

## 4. Environment and delivery inventory

| Area | Local evidence | Assessment / gap |
|---|---|---|
| Local database tests | `supabase/tests/lib/local_safety.sh` clears inherited hosted selectors/credentials without printing values, forces local identifiers and loopback targets; safety-contract suite passed. | Local test boundary has positive evidence. This is not proof of hosted isolation. |
| Local Auth/RLS | `run_local_auth_isolation.sh` passed 20 assertions using an isolated temporary local project and synthetic users. | Storage is explicitly outside this suite (`NOT_TESTED`); a separate local Storage suite passed. |
| Local Storage | `run_local_storage_isolation.sh` passed 16 assertions for private document/profile-media isolation and public-media behavior. | Local synthetic evidence only; no hosted bucket metadata or object inspection. |
| Application/PostgreSQL | Disposable PostgreSQL 17.11 suite passed: functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1; no double booking. | Strong local regression evidence, not hosted schema parity. |
| Session revocation | Two-instance local test passed; revocations were durable across repositories and raw signatures were not stored. | Hosted migration/application state remains unverified. |
| Advertisement persistence | Local test passed; local Supabase disabled and no implicit linked project selected. | Hosted apply is unauthorized/unperformed. |
| Pending migrations | Static SHA/transaction/role/private-schema/manifest checks passed; both migrations applied in disposable PostgreSQL 17.11 per local suite. | Hosted migration ledger and provider role compatibility were not verified. Do not apply. |
| CI | `.github/workflows/ci.yml` runs tests, local Supabase safety checks, lint/build, secret scanning, credential-path checks, and isolated PostgreSQL E2E. No hosted migration/deploy step was identified in the reviewed workflow. | CI settings, repository secrets, branch protections, and actual run artifacts were not inspected. |
| Cloud Build | `deploy/cloudrun/cloudbuild.yaml` enforces an explicit production project substitution and production-ref guard; creates an image only. | Build config is not evidence of a deployed revision or current IAM. |
| Cloud Run | `deploy/cloudrun/service.yaml` defaults to private IAM; references secrets through Secret Manager; demo/payment flags are disabled and durable session revocation is configured. | Template values do not prove deployed state. Public invoker binding is separately gated. No Cloud Run metadata was verified. |
| React web | Vite/React application; package scripts include tests, lint, and build. | Local source inventory only. |
| Android/iOS | Capacitor app id `com.bookourspace.app`, web assets from `dist`; Android Gradle project and iOS Xcode project exist. Android release minification is disabled in `android/app/build.gradle`. Flutter/Dart and Xcode tools are available; system Gradle is absent and `android/gradlew` exists but is not executable. | No native build was run. Release artifacts, signatures, distribution and deployed configuration are unverified. |
| Flutter | No `pubspec.yaml` or Dart source was found in this repository. Flutter and Dart executables are available on this host. Documentation references a separate Flutter repository and candidate project ids. | Canonical Flutter repository, current branch/source, release configuration, project ownership and parity are unresolved. Do not infer Flutter readiness from React. |

## 5. Test evidence ledger

Recorded local results available for this review:

- PostgreSQL 17.11 local application/regression suite: **PASS** with counts above.
- Two-instance session-revocation integration: **PASS, 1/1**.
- Advertisement persistence integration: **PASS, 1/1**.
- Local Auth isolation: **PASS, 20 assertions**.
- Local Storage isolation: **PASS, 16 assertions**.
- Local safety contract: **PASS** (hosted DB variables cleared, hosted/non-loopback endpoints rejected, loopback accepted, local identifiers forced, project selector unset).
- Pending-production-migration static validator: **PASS**; hosted execution was not authorized or performed.
- Production Supabase separation focused tests: **PASS, 11/11**.

These results are scoped to local disposable environments. They do not establish live hosted role, migration, RLS, Auth, Storage, backup, or Cloud Run state.

## 6. Unverified hosted evidence and release blockers

1. Reconcile the shared-project statement with the production guard and `.env.example`; decide the authoritative topology before changing controls.
2. Resolve the historical CLI login-role possible-write incident through approved provider support/evidence. Do not run linked migration-list/database CLI commands or attempt cleanup; keep `cli_login_postgres` `NOLOGIN` as recorded and do not recreate it.
3. Obtain a demonstrably read-only, approved evidence path for hosted role/membership/grants, migration ledger, Auth settings, RLS/policies, Storage buckets/policies, and deployment metadata. Historical reports are not a substitute.
4. Verify backup freshness and PITR configuration, and agree an owner-approved restore drill. The prior reports conflict in age/scope and are not a current backup attestation.
5. Verify Cloud Run service/revision, invoker/IAM bindings, service account, Secret Manager references and CI settings without exposing secret values.
6. Identify the canonical Flutter repository and establish platform parity and deployment ownership.
7. Validate provider compatibility of `bookourspace_ads_server` membership/grants against actual hosted roles before any migration decision.

## 7. Explicitly not performed

No hosted SQL or management API request; no linked Supabase CLI operation; no migration apply; no role creation, grant, revocation, login change or cleanup; no credential rotation or retrieval; no Auth/Storage mutation; no backup/restore/PITR change; no Cloud Run deployment or public access change; no payment action; no Flutter repository mutation; no Git reset, clean, stash, commit or push.

## 8. Decision

**Local test safety and evidence: PASS. Hosted environment safety: UNVERIFIED. Production readiness: NO-GO.** Continue only with local synthetic testing and documentation until the project-boundary contradiction, CLI incident, and required hosted evidence are resolved through explicitly approved safe procedures.
