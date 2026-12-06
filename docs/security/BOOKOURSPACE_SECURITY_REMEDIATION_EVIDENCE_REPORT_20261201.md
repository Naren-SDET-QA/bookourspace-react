# BookOurSpace — Security Remediation Evidence Report

**Evidence date:** 2026-12-01

**Classification supplied for this review:** shared Development/Production configuration; internal-only; no live customer data reported. This classification has not been independently verified against hosted metadata.

**Scope:** local React/server/database/security implementation and deployment configuration, plus historical repository evidence. No hosted interaction.
**Decision:** **Local evidence supports selected controls; hosted verification and production remediation remain BLOCKED / NO-GO.**

## 1. Executive summary

The current local repository and disposable test results provide positive evidence for local test isolation, authorization/RLS behavior, private Storage isolation, cross-instance session revocation, advertisement persistence, frontend secret separation, and a Cloud Run template that defaults to private invocation. These are code/configuration and synthetic-environment findings only.

The most consequential unresolved issues are: (1) the supplied shared-project classification conflicts with repository instructions and the runtime production guard; (2) a historical Supabase CLI operation may have attempted a hosted temporary LOGIN-role creation and its outcome is unverified; (3) hosted role/membership, migration, Auth/RLS/Storage, backup/PITR, Cloud Run/IAM and secret metadata are not currently verified; and (4) the canonical Flutter source is outside this repository and unresolved. No hosted remediation or configuration change is authorized by this report.

## 2. Evidence and confidence boundaries

### Direct local evidence reviewed

- Local safety harnesses clear hosted selectors and secrets without displaying their values, force local project ids and loopback endpoints, and reject hosted/non-loopback endpoints; the safety-contract test passed.
- Disposable PostgreSQL 17.11 functional chain passed with: functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, and no double booking.
- Local Auth isolation passed 20 assertions; local Storage isolation passed 16 assertions. Both used temporary local Supabase projects and synthetic data.
- Cross-instance session-revocation test passed 1/1; hashed signatures rather than raw signatures are used in the durable revocation path. Its migration defines a private table, forced RLS, and service-role-only grants.
- Advertisement persistence test passed 1/1 with local Supabase disabled and no implicit selected project. Migration defines `bookourspace_ads_server` as `NOLOGIN NOINHERIT`; it has not been applied to hosted state.
- Production Supabase separation focused tests passed 11/11. The guard is configuration-only and requires an explicit dedicated production project reference distinct from development refs.
- CI workflow includes local tests, safety checks, lint/build, secret scanning and credential-path checks; no hosted deployment/migration step was identified in the reviewed workflow.
- Cloud Run configuration template references Secret Manager by key, disables demo/payment flags, configures durable session revocation, and defaults to private IAM. Build configuration is image-build-only and gates a production project substitution.

### Historical or externally asserted evidence (not current verification)

- The CLI possible-write incident is documented in `docs/security/OVERLAPPING_LOGIN_ROLE_CLI_SAFETY_INCIDENT_REPORT.md`: an earlier linked migration-list operation emitted `Initialising login role...`; local inspection of CLI v2.117.0 indicated a call path to `createLoginRole` with `read_only:false`. The local evidence cannot prove whether the provider accepted the request, the role's identity/lifetime, or cleanup. Keep incident status **POSSIBLE WRITE — UNRESOLVED**. Do not perform more linked CLI database operations or attempt role cleanup.
- Historical role/membership reports record elevated `cli_login_postgres` state; current state is unverified. Preserve the reported NOLOGIN posture and do not invoke CLI operations that could recreate the login role.
- Earlier reports contain hosted migration, backup, Auth, RLS, and Storage claims, but those observations are dated and must not be represented as current evidence. Some historical reports disagree about database recovery state; resolve only through an approved, demonstrably read-only evidence path.

## 3. Remediation/control status

| Area | Local status | Hosted status | Required disposition |
|---|---|---|---|
| Local test target safety | **PASS** | N/A | Preserve current guard and keep tests disposable/loopback-only. |
| Project/environment identity | **CONFLICT** | **UNVERIFIED** | Resolve owner/security boundary decision first. README says the reference is shared; `.env.example` and runtime guard treat it as development-only and require dedicated production. Do not weaken the guard based only on classification. |
| React/server authorization and RLS | Local negative tests pass as recorded; server-side boundary has local evidence. | Current hosted role/policy state unverified. | Obtain approved read-only inventory and retain local negative regression tests. |
| Auth/session revocation | Two-instance revocation integration passes locally; raw signatures are not stored. | Migration ledger/table/grants and hosted Auth/session behavior unverified. | Do not apply migration; verify exact provider role compatibility before a separately approved migration decision. |
| Private Storage | Local isolation tests pass (16 assertions). | Hosted bucket and policy state unverified. | No hosted policy or object changes without approval and target verification. |
| Service-role boundary | Secret-key/service-role use is server-side by design; frontend config rejects secret/service-role keys; repository tests cover leakage paths. | Deployed bundle, runtime secret references, access policies, and key version/rotation metadata unverified. | Inspect metadata only via approved method; never retrieve or print secret values. |
| CLI role incident | Evidence preserved in historical incident report. | Provider outcome and current role/audit state unresolved. | Provider/owner incident closure via approved channel; no cleanup, role changes, linked migration CLI, or credential action. |
| Pending migrations | Static validator and full local PG17 chain pass. | Ledger, role compatibility and objects unverified; hosted apply not authorized. | Keep unapplied pending approval/recovery gates. |
| CI/CD and Cloud Run | Configuration-level controls reviewed. | Actual branch protections, secrets, deployed revision, service account, IAM/invoker and secret versions unverified. | Verify non-secret metadata through an approved read-only path; do not deploy or enable public access. |
| Backup/PITR/restore | No current direct evidence. | **UNVERIFIED**; historical reports are not current. | Obtain approved current provider metadata and owner-approved restore-drill plan before any change. |
| Flutter parity | Not present in this repo; no `pubspec.yaml`/Dart source found. | Canonical repo, deployed project, policies and parity unverified. | Owner to identify authoritative repository and project mapping; no inferred readiness. |
| Native release security | Capacitor Android/iOS project files exist; Flutter/Dart and Xcode tools are available. System Gradle is absent and `android/gradlew` is not executable. | No native build was run; release artifacts, signatures, distribution and deployed configuration unverified. | Confirm canonical source and build prerequisites before a platform build; no release claim from source presence. |

## 4. Environment boundary conflict — stop gate

The reviewed repository presents irreconcilable deployment assumptions:

1. README identifies `obkfgxjzlscungkhbyvq` as shared Development and Production.
2. `.env.example` identifies the same reference as a development configuration and says production requires a dedicated project reference.
3. `src/server/supabaseProductionGuard.ts` rejects known development refs for production and requires explicit `BOS_PRODUCTION_SUPABASE_PROJECT_ID`.

**Required:** an owner-approved architecture decision identifying the true production boundary, whether the shared project is actually production-bearing, and the intended React/Flutter relationship. Then update docs/guard/config consistently and run tests. Until that gate is met, keep the production guard unchanged, do not select or target a hosted project for remediation, and do not label the application production-ready.

## 5. Safe remediation sequence

### Phase A — preserve and reconcile (no hosted writes)

- Preserve the CLI incident report and local artifacts; obtain provider/owner confirmation through an approved incident channel.
- Keep `cli_login_postgres` non-login as previously directed; do not recreate, alter, grant, revoke, or drop roles.
- Confirm authoritative project/environment ownership and the canonical Flutter repository with the owner.
- Resolve historical report conflicts by distinguishing dated evidence from current facts; do not rerun commands that may invoke login-role initialization.

### Phase B — local-only assurance

- Keep local safety contract and disposable PG/Auth/Storage tests in CI.
- Maintain regression coverage for authorization, cross-user/tenant denial, session revocation, Storage privacy, and secret-leak prevention.
- Validate pending migrations on disposable PG17 only; retain SHA and manifest checks. Confirm role membership assumptions locally without extrapolating to provider-hosted roles.
- Verify CI and Cloud Run templates statically without running deployment or printing environment payloads.

### Phase C — approved read-only hosted evidence

Only after incident-safe access method and owner authorization are established, collect non-secret metadata for project identity, migration ledger, roles/memberships/grants, Auth settings, RLS, Storage buckets/policies, backup/PITR, Cloud Run revision/IAM/service account, CI controls and Secret Manager references. The mechanism must be demonstrably read-only and must not invoke Supabase CLI database initialization. If no safe method exists, record the specific item as unverified rather than improvising.

### Phase D — separately authorized changes

Any role/migration, Auth, Storage, backup/PITR, secret rotation, deployment, IAM or public-invoker change requires explicit target confirmation, approved change window, recovery/rollback plan, and a separate explicit authorization. This report grants none of those permissions.

## 6. Prohibited actions for this workstream

- No hosted SQL writes, migrations, role or membership changes, Auth/Storage policy changes, backups/restores, PITR toggles, secret rotation/retrieval, Cloud Run deployment, IAM/public access change, payment operation, or production project creation.
- No `supabase ... --linked` database commands or CLI operations that may initialize/recreate a temporary or persistent login role.
- No credential values in logs, reports, test output, browser bundles, or CI artifacts.
- No disabling or relaxing project guards solely to reconcile a documentation statement.
- Preserve all existing modifications and untracked files; no reset/clean/stash/commit/push as part of evidence work.

## 7. Final decision and exit criteria

**Current decision: NO-GO for hosted remediation and production-readiness sign-off.** Local disposable test evidence is positive but bounded; it does not establish current hosted security or recoverability.

Reassess only when all are complete: (1) project-boundary contradiction is resolved and controls aligned; (2) CLI possible-write incident is closed or formally dispositioned with provider/owner evidence; (3) current hosted security/recovery/deployment metadata is collected using an approved read-only method; (4) canonical Flutter source and ownership are known and parity is assessed; and (5) any proposed change has explicit separate authorization and verified rollback/recovery conditions.
