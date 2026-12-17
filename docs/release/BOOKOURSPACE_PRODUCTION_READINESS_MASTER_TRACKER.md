# BookOurSpace — Production Readiness Master Tracker

Scope: continuous production-readiness execution for the React full-stack application.
Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking`
Baseline HEAD: `5180c1eff85cf42133d0b0c12f896845dd159ff7` (2026-12-15 refresh)
Tracker file: `docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MASTER_TRACKER.md`
Last evidence refresh: **2026-12-15 post-audit implementation refresh**

Status vocabulary:
- NOT_STARTED
- IN_PROGRESS
- BLOCKED_OWNER_APPROVAL
- BLOCKED_EXTERNAL_DEPENDENCY
- FAILED
- PASSED_LOCAL
- PASSED_HOSTED
- VERIFIED_PRODUCTION

Status rules:
- PASSED_HOSTED and VERIFIED_PRODUCTION are used only with actual corresponding evidence.
- A report existing is not, by itself, evidence that the underlying task has been implemented or verified in this repository state.
- Modified or untracked files are preserved unless an explicit owner-authorized cleanup is recorded.

Standing posture:
- Production: **NOT PRODUCTION READY** (NO-GO)
- LOGIN incident: **POSSIBLE WRITE — UNRESOLVED** (production target now owner-declared; incident evidence still not re-queried)
- India location importer: frozen
- Phase 52B owner decisions: 16/16 approved for local design alignment; hosted and production actions remain separately gated
- Hosted Supabase `obkfgxjzlscungkhbyvq`: **OWNER-DECLARED PRODUCTION** (2026-12-15 architecture correction); hosted verification remains blocked
- Local Mac: **DEVELOPMENT**; local processes must not use production credentials or perform production writes

## 1. Repository baseline (verified 2026-12-15)

| Item | Verified value | Notes |
| --- | --- | --- |
| Repository path | `/Users/aa/Downloads/bookourspace-react` | Separate from `/Users/aa/Projects/bookourspace-aistudio` and sibling `/Users/aa/Projects/bookourspace-final` |
| Branch | `feat/universal-gps-tracking` | Matches expected baseline |
| HEAD | `5180c1eff85cf42133d0b0c12f896845dd159ff7` | Current HEAD; no reset, clean, checkout, merge, commit, or push performed |
| Modified tracked files | 67 | Exact list preserved in recovery snapshot `status.txt` |
| Untracked entries | 179 | Exact list and SHA-256 inventory preserved in recovery snapshot |
| Total porcelain | 246 | Preserved |
| Recovery snapshot | `/Users/aa/.codex/audits/bookourspace/2026-12-15-recovery` | Git bundle, tracked diff, index diff, status, worktrees, stashes, untracked manifest and checksums |
| Separate authorized worktrees | present | Aistudio and bookourspace-final must not be treated as this baseline; do not kill PID 15391 on 4547 |

## 2. Documentation baseline

| Document | Location | Status |
| --- | --- | --- |
| Phase 52B.4 owner decision register | `docs/release/BOOKOURSPACE_PHASE52B4_OWNER_DECISION_REGISTER.md` | present; 16/16 |
| Phase 52B.6 owner decision responses | `docs/release/BOOKOURSPACE_PHASE52B6_OWNER_DECISION_RESPONSES.md` | present |
| Phase 52B.9 final blocked decisions | `docs/release/BOOKOURSPACE_PHASE52B9_FINAL_BLOCKED_DECISIONS.md` | present (historical “52C not implemented” superseded) |
| Phase 52B.9 verification 2026-11-30 | `docs/release/BOOKOURSPACE_PHASE52B9_VERIFICATION_20261130.md` | present |
| Phase 52C advertisement implementation report | `docs/release/BOOKOURSPACE_PHASE52C_ADVERTISEMENT_IMPLEMENTATION_REPORT.md` | present |
| Phase 52C local implementation verification report | `docs/release/BOOKOURSPACE_PHASE52C_LOCAL_IMPLEMENTATION_VERIFICATION_REPORT.md` | present |
| Phase 52C local verification evidence | `docs/release/BOOKOURSPACE_PHASE52C_LOCAL_VERIFICATION_EVIDENCE.md` | present; `:3000` results not reused after kill |
| Continuation evidence 2026-11-30 | `docs/release/BOOKOURSPACE_PRODUCTION_READINESS_CONTINUATION_20261130.md` | **this refresh** |
| Hosted migration execution plan | `docs/release/BOOKOURSPACE_HOSTED_MIGRATION_EXECUTION_PLAN.md` | written, **NOT AUTHORIZED** |
| Backup/PITR execution plan | `docs/release/BOOKOURSPACE_BACKUP_PITR_EXECUTION_PLAN.md` | written, **NOT AUTHORIZED** |
| LOGIN/rotation status 2026-11-30 | `docs/security/LOGIN_AND_CREDENTIAL_ROTATION_STATUS_20261130.md` | investigation only |
| Production credential rotation runbook | `docs/security/PRODUCTION_CREDENTIAL_ROTATION_RUNBOOK.md` | PLANNING ONLY; 2026-11-30 stamp: Mumbai is development, not shared prod |
| Production readiness master audit 2026-11-30 | `docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MASTER_AUDIT_20261130.md` | present |
| Owner hosted write authorization 2026-11-30 | `docs/release/BOOKOURSPACE_OWNER_HOSTED_WRITE_AUTHORIZATION_20261130.md` | packet source; reassessment withholds all six actions |
| Hosted production authorization reassessment | `docs/release/BOOKOURSPACE_HOSTED_PRODUCTION_AUTHORIZATION_REASSESSMENT.md` | present |

## 3. Task register

### T-01 — Repository identity and baseline protection
- Priority: Critical
- Status: PASSED_LOCAL
- Files: this tracker; git worktree inventory
- Evidence: current baseline is branch `feat/universal-gps-tracking`, HEAD `5180c1eff85cf42133d0b0c12f896845dd159ff7`, 67 modified / 179 untracked / 246 porcelain at the 2026-12-15 snapshot; Aistudio and bookourspace-final treated as separate
- Outstanding dependencies: none for local alignment
- Owner authorization required: no
- Next action: keep this baseline; do not merge, reset, clean, or switch branches

### T-01A — Post-audit recovery snapshot
- Priority: Critical
- Status: PASSED_LOCAL
- Evidence: `repository.bundle` contains all refs; `working-tree.patch` preserves tracked changes; `untracked-files.txt` and `untracked-sha256.txt` preserve the untracked inventory; `SHA256SUMS` verifies the snapshot artifacts.
- Verification date: 2026-12-15
- Outstanding dependencies: the Git bundle contains tracked history only; untracked content remains in the original working tree and is protected by the manifest/checksum inventory.
- Owner authorization required: no

### T-02 — Phase 52B owner-decision integrity
- Priority: High
- Status: PASSED_LOCAL
- Files: Phase 52B.4 / 52B.6 / 52B.9 / 52B.9 verification
- Evidence: 16/16 approved, including Decision 6 campaign-only Super Admin, 7 no clicks/impressions/conversions, 8 no click tracking, 11 strict `expectedRevision` 409
- Outstanding dependencies: none for local alignment
- Owner authorization required: no for reading; yes for incident-status or hosted actions
- Next action: keep the 16-decision rules active

### T-03 — Advertisement local implementation
- Priority: High
- Status: PASSED_LOCAL
- Files: `supabase/migrations/20261130120000_advertisement_campaigns.sql`, `src/server/advertisementValidation.ts`, `advertisementRepository.ts`, `advertisementApi.ts`, `src/lib/advertisementClient.ts`, `AdminDashboard.tsx`, `LiveSponsoredAdsStrip.tsx`, advertisement tests and e2e
- Evidence: disposable PostgreSQL persistence **PASS**; Super Admin restore API archive→archived, restore→draft, stale **409**; ordinary-admin restore **403**; Chromium restore UI **PASS** on isolated 47547; fail-closed **PASS**
- Outstanding dependencies: hosted role/tables unverified; hosted migration not applied
- Owner authorization required: yes for hosted apply and production enablement
- Next action: wait for dedicated production identity + authorized apply; do not treat Mumbai as production

### T-04 — Session revocation local implementation
- Priority: High
- Status: PASSED_LOCAL
- Files: `supabase/migrations/20261129100000_application_session_revocations.sql`, `src/server/sessionRevocationRepository.ts`, `supabase/tests/run_session_revocation_two_instance.sh`
- Evidence: two-instance repository **PASS** (re-run this conversation). Durable attach only if `IS_PRODUCTION_RUNTIME` or `BOS_DURABLE_SESSION_REVOCATION===1`
- Outstanding dependencies: hosted table unapplied; production HTTP two-instance restart **UNVERIFIED**
- Owner authorization required: yes for hosted migration and production behavior
- Next action: keep local implementation; do not claim hosted revocation

### T-05 — Migration manifest and checksum consistency
- Priority: High
- Status: PASSED_LOCAL
- Files: `supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256`, `supabase/migrations/`
- Evidence: `bash supabase/install_mumbai_migrations.sh --plan` **PASS** — baseline + **86** files, history 87, sha256 match. Pending hosted (last snapshot): `20261129100000`, `20261130120000`
- Outstanding dependencies: hosted ledger not re-compared this continuation
- Owner authorization required: no for local reconciliation; yes for apply or history rewrite
- Next action: authorized read-only hosted compare before any apply

### T-06 — TypeScript and lint gate
- Priority: High
- Status: PASSED_LOCAL
- Files: project TypeScript source
- Evidence: `npm run lint` (`tsc --noEmit`) **PASS** exit 0 on the current working tree after Playwright port 47547
- Outstanding dependencies: none
- Owner authorization required: no
- Next action: re-run after further source edits

### T-07 — Full npm test suite
- Priority: High
- Status: PASSED_LOCAL
- Files: `tests/`, `supabase/tests/`
- Evidence: `npm test` **541** total, **521** passed, **0** failed, **20** skipped. Focused payment/auth/production-guard/Razorpay: **53 / 52 / 0 / 1 skip**
- Outstanding dependencies: skipped venue-concurrency and admin-listing-approval tests need PostgreSQL (covered by `run_local_validation.sh`)
- Owner authorization required: no
- Next action: keep skip set documented; do not count skips as pass

### T-08 — Vite production build
- Priority: High
- Status: PASSED_LOCAL
- Files: `src/`, `public/`, `server.ts`
- Evidence: `npm run build` **PASS**, `✓ built in 1.08s`, chunk-size advisory only
- Outstanding dependencies: none
- Owner authorization required: no
- Next action: none until source changes

### T-09 — Advertisement fail-closed browser evidence
- Priority: High
- Status: PASSED_LOCAL
- Files: `e2e/advertisement-fail-closed.spec.ts`, `playwright.config.ts`
- Evidence: included in Chromium suite on isolated **47547**; spec allows `GET /api/ads` 200 or 503; homepage shell remains up. Prior 4547 collision and killed `:3000` results are not counted
- Outstanding dependencies: none for local
- Owner authorization required: no
- Next action: none until ads API changes

### T-10 — Full browser E2E regression
- Priority: High
- Status: PASSED_LOCAL
- Files: `e2e/*.spec.ts`, Playwright config default port **47547**
- Evidence: `npx playwright test --project=chromium --reporter=list` **153 passed, 30 skipped, 0 failed** (~9.3m). Includes stays payments, booking QR, ads restore, homepage page-errors. Firefox/WebKit not claimed in this run
- Outstanding dependencies: skipped environment-gated specs (`stays-real`, `_stay2_cloud_smoke`, `venue-booking*`, services restart, AI Studio safe-image)
- Owner authorization required: no for local Chromium
- Next action: production E2E only after a live production URL exists

### T-11 — LOGIN incident resolution
- Priority: Critical
- Status: BLOCKED_OWNER_APPROVAL
- Files: `docs/security/OVERLAPPING_LOGIN_ROLE_INCIDENT_OUTCOME_20261130.md`, `docs/security/LOGIN_AND_CREDENTIAL_ROTATION_STATUS_20261130.md`
- Evidence: this continuation **did not** re-query hosted catalog. Incident remains **POSSIBLE WRITE — UNRESOLVED**. Historical notes: `cli_login_postgres` present, LOGIN true, validity timestamp expired, membership of `postgres`, 0 table grants, **not dropped**
- Outstanding dependencies: owner yes for verification query, DROP, and rotation
- Owner authorization required: yes, per action
- Next action: do not DROP/NOLOGIN; do not use CLI v2.117.0 against the linked project

### T-12 — Credential containment and rotation
- Priority: Critical
- Status: BLOCKED_OWNER_APPROVAL
- Files: `.env`, `.env.local`, `docs/security/PRODUCTION_CREDENTIAL_ROTATION_RUNBOOK.md`
- Evidence: runbook **PLANNING ONLY**. 2026-11-30 stamp: Mumbai is development-only; shared Dev+Prod sentence is stale. Gate L leak **OPEN**. No password/consumer-secret rotation, Keychain rewrite, or Secret Manager update
- Outstanding dependencies: dedicated production project; owner strategy A vs B; consumer inventory
- Owner authorization required: yes
- Next action: keep secrets out of the repository; execute nothing from the runbook

### T-13 — Hosted migration readiness
- Priority: High
- Status: BLOCKED_OWNER_APPROVAL
- Files: pending SQL + `docs/release/BOOKOURSPACE_HOSTED_MIGRATION_EXECUTION_PLAN.md`
- Evidence: plan written, **not executed**. Last hosted snapshot (prior session, development): 85 history rows through `20261127170000`; two files absent. Skip-backup forbidden. Mumbai apply would still be **development**, not production
- Outstanding dependencies: backup/PITR; LOGIN cleanup decision; explicit `--apply` yes; production project for production
- Owner authorization required: yes
- Next action: do not `--apply` or `supabase db push`

### T-14 — Production Supabase project identity
- Priority: Critical
- Status: READY — WAITING FOR APPROVAL
- Files: `src/server/supabaseProductionGuard.ts`, `deploy/cloudrun/cloudbuild.yaml`, `deploy/cloudrun/service.yaml`
- Evidence: owner declaration on 2026-12-15 identifies hosted project `obkfgxjzlscungkhbyvq` (ap-south-1/Mumbai) as production. `deploy/env.production.example` references the same ref. No secret values were read or printed.
- Outstanding dependencies: reconcile `src/server/supabaseProductionGuard.ts` and the production build substitution with the owner-declared production topology; verify the serving runtime and hosted database through approved read-only evidence.
- Owner authorization required: yes
- Next action: owner-approved configuration reconciliation and read-only hosted verification; do not change credentials or hosted settings

### T-15 — Backup, restore, and PITR evidence
- Priority: Critical
- Status: BLOCKED_OWNER_APPROVAL
- Files: `docs/release/BOOKOURSPACE_BACKUP_PITR_EXECUTION_PLAN.md`; local drill harness
- Evidence: local throwaway drill **PASS** (dump sha256 `5a9991fc…dc7b0b`, catalog match, RLS 94/94). Hosted dump/PITR **not executed**. Historical Mumbai encrypted dumps are **development** snapshots
- Outstanding dependencies: owner yes per dump, restore rehearsal, and dashboard PITR evidence
- Owner authorization required: yes
- Next action: do not take hosted backups from this tracker

### T-16 — Cloud Run production deployment
- Priority: Critical
- Status: BLOCKED_OWNER_APPROVAL
- Files: `deploy/cloudrun/*`
- Evidence: `python3 deploy/cloudrun/verify-deployment-config.py` **PASS** (static). Live service **UNVERIFIED**. `gcloud` project **(unset)**. `APP_URL` remains `${APP_URL}`. cloudbuild is build-only. No deploy
- Outstanding dependencies: GCP project, production Supabase ref, secrets, image build, deploy yes, post-deploy smoke
- Owner authorization required: yes
- Next action: do not `gcloud run deploy`

### T-17 — Payment and email sandbox integration
- Priority: Medium
- Status: BLOCKED_EXTERNAL_DEPENDENCY
- Files: `src/server/stayPayments.ts`, Razorpay webhook routes, Chromium stays payment specs
- Evidence: local payment unit + Chromium stays capture/refund/Razorpay HMAC **PASS**. Production Razorpay live keys/webhooks **UNVERIFIED**. Email: `GUEST_EMAIL_MISMATCH` only; no nodemailer/Resend/SendGrid production path found — transactional email **UNVERIFIED**
- Outstanding dependencies: provider sandbox/live credentials; email provider; hosted environment
- Owner authorization required: yes for real-money or production mail
- Next action: keep Direct UPI, Pay After Service, and Razorpay; do not run live charges

### T-18 — Legal copy and account-deletion web resource
- Priority: Medium
- Status: BLOCKED_EXTERNAL_DEPENDENCY
- Files: `src/components/ProfileScreen.tsx`; Play/App Store requirements
- Evidence: in-app copy still “being prepared for publication”. External account-deletion web page still missing (`RB-04`)
- Outstanding dependencies: approved legal text; hosted deletion URL
- Owner authorization required: yes for publishing legal commitments
- Next action: product/legal packet; no invented policy text

### T-19 — Hosted RLS and two-account isolation verification
- Priority: Critical
- Status: BLOCKED_OWNER_APPROVAL
- Files: RLS policies; ads/session migrations
- Evidence: local validation RLS 94/94; restored-dump privacy assertions **PASS**. Last hosted snapshot: public RLS 92/92 with ads/session tables **absent**. Two-account hosted isolation **UNVERIFIED**
- Outstanding dependencies: hosted read-only access; target identity; synthetic accounts
- Owner authorization required: yes
- Next action: read-only packet only; no grant/policy writes

### T-20 — Master verdict and release readiness posture
- Priority: Critical
- Status: BLOCKED_OWNER_APPROVAL
- Files: this tracker; continuation evidence
- Evidence: local gates T-01..T-10 **PASSED_LOCAL**. Hosted/production T-11..T-19 remain blocked. No production E2E
- Outstanding dependencies: T-11 through T-19
- Owner authorization required: yes for any GO
- Next action: **NOT PRODUCTION READY** until LOGIN closure, rotation, backup/PITR, hosted schema/security, Cloud Run, providers, and production E2E exist

## 4A. Post-audit implementation refresh — 2026-12-15

### Repository reconciliation

| Repository | Current local state | Reconciliation result |
| --- | --- | --- |
| `bookourspace-react` | `5180c1e`, `feat/universal-gps-tracking`, 67 modified / 179 untracked | Canonical working tree preserved; no blind merge performed |
| `bookourspace-final` | separate React checkout, independently dirty | Candidate source/tests retained for contract-level comparison only |
| `bookourspace-aistudio-final` | clean React checkout | Historical/reference implementation; no whole-repository selection |
| `bookourspace-movies-upi` | clean-ish React feature branch | Movies/UPI candidate; requires API/schema review before adoption |

Remote React, Flutter, and Android/Flutter branches remain unmerged. No remote branch was assumed superior based only on recency.

### Super Admin and local implementation status

- `AdminDashboard.tsx` already lazy-loads and mounts `SuperAdminControlHub` under the `governance` section; no second control center was created.
- Existing Super Admin actions require server-issued authorization headers and mandatory audit reasons. Hosted persistence, hosted authorization, and hosted rollback remain unverified.
- Current local production build includes `SuperAdminControlHub`, `UniversalLiveBuilder`, `LiveAdminPageEditor`, CMS/media, database, integrations, reports, themes, and provider/admin workspaces.

### Fresh local evidence

| Check | Result | Verification |
| --- | --- | --- |
| Recovery snapshot | PASS | `/Users/aa/.codex/audits/bookourspace/2026-12-15-recovery` |
| `npm run lint` | PASS | TypeScript, ESLint, Supabase CLI guard; 2026-12-15 |
| `npm run build` | PASS | 3,138 modules; Vite build 6.60s; large-chunk advisory remains |
| iOS scheme discovery | PASS | `xcodebuild -list` exposes `App` and `AppUITests` schemes |
| iOS simulator build | PASS | `xcodebuild -project ios/App/App.xcodeproj -scheme App ... build`; `BUILD SUCCEEDED` |
| Android physical-device/provider delivery | NOT VERIFIED | Firebase and device evidence still absent |
| Hosted production gates | BLOCKED | No hosted writes or deployment authorized |

The prior report’s “missing iOS App scheme” finding is superseded by the current source state and fresh simulator build. Physical-device and release-signing evidence are still required.

### Remaining owner decisions

- Dedicated production Supabase/runtime identity.
- Authorized LOGIN incident investigation and remediation decision.
- Hosted backup/PITR and isolated restore rehearsal.
- Hosted migration-ledger/RLS/Storage/role reconciliation.
- Razorpay, OAuth, email, maps, Firebase, and APNs provider configuration.
- Android/iOS signing, physical-device testing, and production deployment authorization.

## 4B. Final blocker closure evidence refresh — 2026-12-15

Timestamp: 2026-12-15, Asia/Kolkata. Read-only checks only; no hosted writes, migration applies, credential changes, deployments, commits, or pushes.

| Gate | Procedure/evidence | Actual result | Status | Remaining owner decision |
| --- | --- | --- | --- | --- |
| Supabase identity | `supabase projects list` with refs redacted in output | Only linked project `React`, ref ending `...byvq`, region `ap-south-1`, `ACTIVE_HEALTHY`; no separate production project exposed | **BLOCKED** | Name/provision an authoritative production project and serving runtime |
| Linked target safety | `supabase status` | Linked ref is `obkfgxjzlscungkhbyvq`; local Docker inspection unavailable; no production designation proven | **PASS_LOCAL / NOT PROD EVIDENCE** | Confirm target role through approved owner evidence |
| Hosted migration ledger | `npm run migration:preflight` | Correctly refused because no explicit loopback target was supplied; hosted targets are refused by design | **UNVERIFIED** | Provide approved read-only hosted ledger evidence |
| Migration checksums | `supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256` SHA-256 captured | Local package present; no hosted comparison possible | **PASSED_LOCAL / HOSTED BLOCKED** | Approve a read-only hosted comparison |
| Hosted RLS/grants/Storage/RPCs | No production target or approved query channel available | Not queried; no PASS inferred | **BLOCKED** | Provide approved read-only database evidence and synthetic-account test authority |
| LOGIN-role incident | Existing incident records plus no authoritative production target | Not resolved; no DROP/NOLOGIN/role mutation attempted | **BLOCKED** | Owner/provider response and explicitly approved read-only catalog query |
| Credential rotation/session revocation | Safe env-name inventory only; values not printed | Rotation not performed; local revocation evidence remains local only | **BLOCKED** | Name production consumers and authorize rotation/revocation verification |
| Backup/PITR | Existing local disposable drill evidence | No hosted backup/PITR/recovery point queried | **BLOCKED** | Authorize provider dashboard/read-only evidence and disposable restore rehearsal |
| Razorpay/OAuth/Maps | `npm run preflight:providers` | Razorpay `NOT_CONFIGURED`; Google OAuth `NOT_CONFIGURED`; Maps `NOT_CONFIGURED`; transactional email `PASS` only | **BLOCKED** | Supply protected provider configuration and sandbox evidence |
| Release workflow | `npm run release:readiness` | 12 checks passed; GitHub release environment check blocked outside approved CI | **BLOCKED** | Approve CI-context verification and signing evidence |

### Final readiness verdicts

| Surface | Verdict | Evidence boundary |
| --- | --- | --- |
| Web | **STAGING-READY / PRODUCTION BLOCKED** | Local lint/build and prior browser evidence; no production origin or production E2E |
| Backend | **LOCAL VERIFIED / HOSTED BLOCKED** | Local contracts and tests; runtime identity and hosted behavior unverified |
| Database/security | **NO-GO** | No authoritative production ledger, RLS, grants, Storage, RPC, role, or recovery evidence |
| Payments | **NO-GO** | Razorpay is not configured in the current local preflight; live/sandbox provider evidence absent |
| Super Admin | **LOCAL INTEGRATION PRESENT / HOSTED BLOCKED** | Mounted in `AdminDashboard`; hosted persistence, authorization, audit, publish and rollback unverified |
| Android | **LOCAL BUILD-READY / RELEASE BLOCKED** | Local configuration/contracts; signing, Firebase, physical device and push delivery unverified |
| iOS | **SIMULATOR BUILD PASS / RELEASE BLOCKED** | Current `App` scheme simulator build succeeded; signing, archive, device and APNs evidence absent |
| Overall production | **NO-GO** | Critical owner/provider evidence remains unavailable |

## 4C. Remaining-blocker execution refresh — 2026-12-15

The authorized local execution pass is complete. No production mutations, hosted migrations, live charges, deployments, commits, pushes, migration-file edits, or checksum edits were performed.

| Area | Procedure | Result | Classification |
| --- | --- | --- | --- |
| Environment separation | `python3 deploy/cloudrun/verify-deployment-config.py` | All static deployment, production-project substitution, secret-reference, demo-disable, non-root, health, and startup-guard checks passed | **FIXED AND TESTED locally** |
| Environment variable contract | `python3 deploy/cloudrun/verify-env-names.py` | 25/25 required names present; no unsafe Vite secret names; values not displayed | **FIXED AND TESTED locally** |
| Admin authorization | `npx tsx --test tests/admin-authorization.test.mjs tests/admin-command-contract.test.mjs` | 3/3 passed | **FIXED AND TESTED locally** |
| Live Edit authority | `npx tsx --test tests/live-edit-authority.test.mjs` | 12 authority/ownership/fail-closed checks passed | **FIXED AND TESTED locally** |
| Razorpay contract safety | `npx tsx --test tests/pg-razorpay-ready.test.mjs` plus existing payment contracts | Razorpay orders require webhook secret; existing signature, idempotency, amount-binding and refund contracts remain local-only | **IMPLEMENTED; provider verification blocked** |
| Production fail-closed behavior | `npx tsx --test tests/production-fail-closed.test.mjs` | 3/3 passed; production refuses missing/development/mismatched project identity and unavailable PostgreSQL | **FIXED AND TESTED locally** |
| Session revocation | `npx tsx --test tests/session-revocation-two-instance.test.mjs` | 6 passed, 1 skipped because disposable two-instance database was not attached | **LOCAL PASS; hosted verification blocked** |
| Native API and release contracts | `npx tsx --test tests/native-api-transport.test.mjs tests/native-release-config.test.mjs` | Native origin/auth transport and release configuration checks passed | **FIXED AND TESTED locally** |
| Push/PWA contracts | `npx tsx --test tests/push-backend-contract.test.mjs tests/pwa-contract.test.mjs` | Authenticated device ownership, admin delivery fail-closed, RLS contract, and PWA same-origin cache checks passed | **FIXED AND TESTED locally** |
| Native provider readiness | `node scripts/validate-native-provider-config.mjs` | Android package and local association pass; Firebase config and hosted AASA blocked | **BLOCKED_EXTERNAL_PROVIDER** |
| Native API origin | `node scripts/validate-native-api-origin.mjs` | Empty origin correctly fails closed | **BLOCKED_OWNER_CONFIGURATION** |
| Provider configuration | `npm run preflight:providers` | Razorpay, Google OAuth, Maps not configured; transactional email local preflight pass | **BLOCKED_EXTERNAL_PROVIDER** |

### Test-harness note

An initial direct-Node focused run produced extensionless-TypeScript import errors and PostgreSQL startup failures. These were harness/environment failures, not accepted product results. The affected contract tests were rerun with `tsx`; the applicable contract suites passed. Server/payment tests that require PostgreSQL remain unverified unless a disposable database is attached.

### Remaining genuine blockers

1. Authoritative production Supabase identity and read-only hosted ledger/RLS/Storage/RPC/role evidence.
2. Historical `cli_login_postgres` incident closure and approved credential/session-rotation evidence.
3. Production backup/PITR evidence and disposable restore rehearsal.
4. Razorpay sandbox/provider identity, webhook delivery, refund and reconciliation evidence.
5. Google OAuth, Maps, transactional email/SMS, Firebase and APNs configuration/delivery.
6. Android signing and physical-device verification.
7. iOS signing/archive, APNs and physical-device verification.
8. Production runtime deployment identity, monitoring, rollback and production smoke tests.

## 4. Evidence register (this conversation)

Recorded:
- TypeScript: `tsc --noEmit` exit 0 (current tree)
- npm test: 541 / 521 / 0 / 20
- Focused payment/auth/guard: 53 / 52 / 0 / 1
- Vite build: exit 0, chunk-size advisory
- Manifest: baseline + 86, sha256 match
- Local validation: ALL CHECKS PASSED (contact=25)
- Ads persistence PASS; session two-instance PASS
- Local backup drill PASS; hosted PITR BLOCKED
- Chromium: 153 passed / 30 skipped / 0 failed on 47547
- Cloud Run YAML static PASS; live UNVERIFIED; GCP project unset
- Migration and backup/PITR **plans written, not executed**

Not evidence:
- Killed `:3000` full-stack or watcher
- Prior Playwright on occupied 4547
- Hosted or production claims without an authorized operation this continuation
- Stale FINAL_GO_NO_GO counts (82 migrations / older HEAD)

## 5. Authorizations required

No hosted write, migration, credential, role, RLS, backup, restore, PITR, or production deployment action is authorized by this tracker. Each such action needs its own explicit owner approval packet.

## 6. Next actions (owner-gated)

1. Name or provision a dedicated production Supabase project (not `obkfgxjzlscungkhbyvq`).
2. Authorize LOGIN catalog re-query and, separately, `DROP ROLE cli_login_postgres` plus credential rotation on the correct project.
3. Authorize hosted backup-only, isolated restore, then dashboard PITR evidence.
4. Authorize Mumbai **development** apply of the two pending files only after backup; production apply only on the dedicated ref.
5. Authorize Cloud Run GCP project, substitutions, image build, and deploy; then production E2E.
6. Supply transactional email and published legal/account-deletion resources.

## 7. Master verdict

**NOT PRODUCTION READY.**

Local application, tests, Chromium E2E, migration package, and Cloud Run **YAML** are ready enough to stop local-gate work. Production identity, LOGIN, rotation, hosted backup/PITR, hosted schema, live Cloud Run, email, legal publishing, hosted RLS isolation, and production E2E are open. **CONDITIONALLY READY** is refused while those remain unresolved.

## 8. External dependency closure register — 2026-12-15

No new external credentials, provider connections, production database authority, or release secrets were available in this execution context. No production mutation was attempted.

| Dependency | Required owner/provider input | Current classification |
| --- | --- | --- |
| Production Supabase | Owner-declared ref is `obkfgxjzlscungkhbyvq`; serving-runtime identity and approved read-only database access still required | **READY — WAITING FOR APPROVAL** |
| Hosted migrations | Read-only migration ledger export/catalog evidence for the authoritative project | **BLOCKED_OWNER_INPUT** |
| Hosted security | Read-only evidence for RLS, grants, Storage policies, SECURITY DEFINER RPCs, Edge Function auth, and role membership | **BLOCKED_OWNER_INPUT** |
| LOGIN incident | Supabase/provider incident response confirming lifecycle/history and an owner-approved remediation decision | **BLOCKED_OWNER_INPUT** |
| Credential rotation | Secret-consumer inventory, approved rotation window, replacement secret versions, and post-rotation verification authority | **BLOCKED_OWNER_INPUT** |
| Backup/PITR | Provider backup/PITR dashboard evidence, latest recovery point, retention/RPO/RTO, and disposable restore target | **BLOCKED_OWNER_INPUT** |
| Razorpay | Sandbox account, key/webhook configuration through protected secret storage, test booking, refund and reconciliation access | **BLOCKED_EXTERNAL_PROVIDER** |
| Google OAuth/Maps | Approved client/callback origin, Maps key restrictions, Terms/Privacy URLs, and test account | **BLOCKED_EXTERNAL_PROVIDER** |
| Email/SMS | Approved provider, sender/domain verification, protected credentials, test recipient, and delivery-log access | **BLOCKED_EXTERNAL_PROVIDER** |
| Firebase/APNs | Firebase config for Android, Apple Team ID/APNs key/profile, approved signing identities, and device-test access | **BLOCKED_EXTERNAL_PROVIDER** |
| Production API origin/AASA | Approved HTTPS production origin and Apple Team ID for hosted AASA | **BLOCKED_OWNER_INPUT** |
| Android/iOS release | Protected signing credentials, CI environment approval, physical devices, and release archive authority | **BLOCKED_OWNER_INPUT** |
| Production operations | Runtime identity, monitoring/alert destinations, rollback revision, incident owner, and smoke-test authorization | **BLOCKED_OWNER_INPUT** |

### Separate readiness verdicts

| Surface | Verdict |
| --- | --- |
| Web | **STAGING-READY / PRODUCTION BLOCKED** |
| Backend | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Database/security | **NO-GO** |
| Payments | **NO-GO** |
| Super Admin | **LOCAL INTEGRATION PRESENT / HOSTED UNVERIFIED** |
| Android | **LOCAL CONTRACTS PASS / RELEASE BLOCKED** |
| iOS | **SIMULATOR BUILD PASS / RELEASE BLOCKED** |
| Overall production | **NO-GO** |

## 16. Development environment activation attempt — 2026-12-15

### Read-only project check

Command: `supabase projects list` with project identifiers redacted from captured output.

Result: the authenticated account exposes only the existing `React` project in `ap-south-1`, which is the owner-declared production project `obkfgxjzlscungkhbyvq`. No separate development project was provisioned or available. The local Supabase stack is also unavailable because Docker is not running.

### Configuration decision

- `.env` and `.env.local` remain unchanged and still contain the production ref; they are not activated as development configuration.
- `.env.example` remains the safe loopback template.
- The recovery copy remains preserved at `/Users/aa/.codex/audits/bookourspace/2026-12-15-env-recovery` with restricted permissions.
- No production project was linked, modified, migrated, or queried for application data.
- No development credentials were invented or substituted.

### Status

| Gate | Status | Required unblocker |
| --- | --- | --- |
| Separate development project | **BLOCKED — OWNER INPUT** | Provision or designate an approved non-production project with organization, region, billing, and protected development public credentials |
| Local loopback development | **BLOCKED — LOCAL INFRASTRUCTURE** | Start an approved local Supabase stack with Docker |
| `.env.local` activation | **NOT PERFORMED — FAIL-CLOSED** | Use only confirmed loopback or approved non-production target |
| Auth/Storage/Edge/RLS/migrations | **NOT EXECUTED** | Confirm development target and authorize development-only setup |
| Production safety | **PRESERVED** | Production configuration and data were not changed |

Overall production remains **NO-GO**.

## 17. Local Supabase activation attempt — 2026-12-15

### Infrastructure

- Docker Desktop was installed at `/Applications/Docker.app` and was started successfully.
- Docker daemon health: **PASS**; Docker engine `29.9.2`, 64 GiB host memory, approximately 73 GiB disk free.
- Supabase CLI: `2.117.0`; newer CLI availability was reported but no upgrade was performed.
- `supabase/config.toml` was initialized locally because it was absent. It is untracked and targets only the local project name `bookourspace-react`.
- Ports were isolated to `58421` API, `58422` database, `58423` Studio, and `58424` local SMTP because an unrelated existing container occupied `54322`. No unrelated container was stopped or changed.

### Local startup result

`supabase start --workdir /Users/aa/Downloads/bookourspace-react` successfully pulled local Supabase images and reached the local PostgreSQL migration phase. Startup then stopped safely at:

`20261101000002_marketplace_modules_and_stay_inventory.sql` → `public.is_admin()` does not exist (`SQLSTATE 42883`).

The function is defined later in `20261104190000_active_admin_authorization.sql`, so the canonical migration sequence has a local dependency/order defect. Migrations were not edited, reordered, skipped, or applied to production. No local stack remains running after the failed startup.

### Activation classification

| Gate | Status | Required next action |
| --- | --- | --- |
| Docker Desktop/daemon | **COMPLETE — VERIFIED** | None |
| Local Supabase config | **IMPLEMENTED BUT NOT VERIFIED** | Resolve migration dependency through owner-approved local-only remediation; do not alter migration bytes without approval |
| Local PostgreSQL/Auth/Storage/Edge Functions | **BLOCKED — MIGRATION FAILURE** | Correct the migration dependency/order through an approved local development path, then restart and validate services |
| `.env.local` loopback configuration | **NOT ACTIVATED** | Configure only after the local stack completes successfully and generated local public values are available |
| Production isolation | **PRESERVED** | No hosted project was linked or modified; production templates and recovery copies remain unchanged |

No production writes, hosted migrations, credentials, production data, deployments, commits, or pushes were performed.

## 18. Local migration dependency forensic result — 2026-12-15

### Failing migration and preservation

- Failing file: `supabase/migrations/20261101000002_marketplace_modules_and_stay_inventory.sql`
- Original SHA-256: `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430`
- Recovery copy: `/Users/aa/.codex/audits/bookourspace/2026-12-15-migration-forensics/20261101000002_marketplace_modules_and_stay_inventory.sql.original`
- Manifest/checksum currently records the same hash; no migration or checksum was changed.

### Function provenance and semantics

The failing migration creates RLS policies that call `public.is_admin()` at multiple points, beginning with the `platform_module_flags` write policy. The only canonical migration definition is:

`supabase/migrations/20261104190000_active_admin_authorization.sql`

It defines the exact signature `public.is_admin() returns boolean`, `language sql`, `stable`, `security definer`, `set search_path = ''`, and checks `profiles.id = auth.uid()`, `role = 'admin'`, and `account_status = 'active'`. It revokes execution from `public` and `anon`, and grants execution to `authenticated` and `service_role`.

The earlier `supabase/schema_and_rls.sql` contains a historical baseline definition with `set search_path = public` and no active-account predicate; it is not a migration and must not be used as a permissive bootstrap substitute. The later migration intentionally hardens that semantics for suspended/blocked administrators.

### Dependency conclusion

The migration chain has a forward dependency: `20261101000002` references `public.is_admin()` before `20261104190000` creates it. The local fresh-database failure is deterministic and genuine. The safe correction is not to invent a weaker function or manually preload schema; it requires an owner-approved migration provenance decision, such as correcting the historical migration/order with a complete checksum/hosted-ledger impact review or introducing an explicitly approved prerequisite that preserves the later active-admin semantics.

### Production impact and approval gate

Local reports establish that the affected files are in the canonical migration package and checksum ledger, but the current tracker does not contain authoritative production ledger evidence proving whether these versions were applied to the owner-declared production project. Therefore:

- No production migration was attempted.
- No historical migration was modified.
- No checksum was rewritten.
- No production ledger state was inferred from local files.
- Any correction requires explicit owner approval after a read-only production ledger comparison and checksum/deployment-impact review.

### Current status

| Gate | Status |
| --- | --- |
| Forensic investigation | **COMPLETE — VERIFIED** |
| Original bytes/checksum preservation | **COMPLETE — VERIFIED** |
| Local fresh migration chain | **FAILED — REMEDIATION REQUIRED** |
| Migration correction | **BLOCKED — OWNER APPROVAL** |
| Production migration parity | **BLOCKED — READ-ONLY HOSTED EVIDENCE** |
| Production safety | **PRESERVED** |

The local Supabase stack was stopped by the CLI after the migration failure; no production resources were touched.

## 19. Complete production-readiness execution hold — 2026-12-15

The principal-engineer execution brief was processed against the current tracker and migration-forensics evidence. No additional local implementation was applied because the only current hard blocker changes migration history/provenance.

### Decision hold

The safe correction options are:

1. Modify the historical `20261101000002` migration, which would change its checksum and could invalidate an already-applied production ledger; or
2. Add an earlier prerequisite migration defining the canonical active-admin predicate, which could create ordering/history divergence if production has already applied later versions.

Neither option is safe to execute without an authoritative read-only production migration ledger comparison and explicit owner approval for the exact migration/checksum strategy. A permissive bootstrap function, migration skip, manual mark-applied operation, or blind reorder is prohibited.

### Current release-candidate status

| Gate | Status | Evidence |
| --- | --- | --- |
| Migration forensic preservation | **COMPLETE — VERIFIED** | Original bytes and SHA-256 preserved in migration-forensics recovery directory |
| Fresh local migration chain | **FAILED — REMEDIATION REQUIRED** | Local Supabase stopped at missing `public.is_admin()` dependency |
| Production migration history | **BLOCKED — READ-ONLY EVIDENCE REQUIRED** | No authoritative ledger comparison available |
| Migration correction | **BLOCKED — OWNER APPROVAL** | Exact historical-vs-prerequisite strategy must be approved |
| Production environment safety | **PRESERVED** | No hosted access, writes, credentials, migrations, settings, deployment, commit, or push |
| Application local implementation | **COMPLETE — PRIOR VERIFIED EVIDENCE** | No unrelated test/build rerun performed |

### Exact owner decision required

Provide an approved read-only production ledger export for versions `20261101000002` and `20261104190000`, including applied status, filenames, and checksums. Then explicitly approve one of:

- historical migration correction with checksum/deployment impact accepted and a documented production rollout strategy; or
- a new dependency-preserving migration strategy whose ordering and hosted compatibility are demonstrated without rewriting applied history.

Until that decision and evidence exist, the complete local migration chain cannot be honestly declared passing and overall production remains **NO-GO**.

## 9. Owner-input preparation and safe verification runbook — 2026-12-15

Prepared only; no production service, provider, secret, migration, deployment, or live-payment operation was executed.

### Supabase, migrations, security, and LOGIN incident

Owner inputs required:

- Owner-declared production ref `obkfgxjzlscungkhbyvq`, organization/region, serving runtime identity, and confirmation that local development cannot target production data or credentials.
- Approved read-only database/API channel for migration ledger, schemas, RLS, grants, Storage policies, RPCs, SECURITY DEFINER search paths, Edge Function auth, and role membership.
- Provider incident response for `cli_login_postgres`, including lifecycle/history, authentication/write evidence, and an approved remediation decision.
- Secret-consumer inventory, approved rotation window, replacement secret version identifiers, and post-rotation verification authority.

Prepared read-only metadata command:

```sh
supabase projects list
```

After the owner confirms the target, compare the ledger against local files without changing them:

```sh
cd /Users/aa/Downloads/bookourspace-react
find supabase/migrations -maxdepth 1 -type f -print | sort
shasum -a 256 supabase/migrations.sha256 supabase/MIGRATION_MANIFEST.json
```

Classify every migration as matching, hosted-missing, duplicate, out-of-order, checksum-mismatch, or local-only. Do not run `db push`, migration apply, `DROP`, `ALTER`, `GRANT`, `REVOKE`, `SET ROLE`, or credential mutation from this tracker.

### Backup, PITR, and restore

Owner inputs required: backup schedule, retention, PITR state, latest recovery point, RPO/RTO, database/Storage coverage, and an approved disposable restore target.

Prepared procedure: capture redacted recovery-point evidence; restore to the isolated target; record start/end and duration; validate migration catalog, critical schema, representative fixtures, RLS, Storage policies, and application compatibility; record the actual outcome. Never experiment against production recovery data.

### Razorpay and external providers

Owner inputs required: sandbox account identity, protected key/webhook secret names, webhook URL, test booking, refund target, reconciliation access, OAuth callback/origin, Maps restrictions and legal URLs, verified email/SMS sender, Firebase project, Apple Team ID/APNs profile/key, and test accounts/devices.

Prepared sandbox sequence: create a server-priced order; complete sandbox payment; verify signed webhook; replay event for idempotency; reject forged signature, wrong amount, wrong booking, and duplicate settlement; issue sandbox refund; reconcile provider records with application audit records. Record only redacted IDs, timestamps, statuses, and totals. Live transactions remain disabled.

### Android/iOS and operations

Owner inputs required: protected signing credentials, CI environment approval, physical devices, production HTTPS API origin, Apple Team ID for AASA, monitoring destinations, rollback revision, and production smoke-test authorization.

Prepared device procedure: verify package/bundle, signing identity, Firebase/APNs, deep links, auth persistence, location, camera/gallery upload, booking, sandbox payment, logout/session revocation, push registration/tap, and cold start on physical devices. Record device/OS, build digest, timestamp, and result. Simulator evidence is not device evidence.

Prepared deployment procedure: run static guards; build with the confirmed production substitution; verify development refs are rejected; deploy only after approval; verify health, HTTPS, auth callback, API origin, Storage upload, booking read path, monitoring alerts, revision digest, and rollback target. Production smoke tests remain prohibited until the identity, provider, recovery, and deployment gates are approved.

### Independent local work assessment

No independent implementation gap remains safely actionable without external inputs. The session-revocation skip requires disposable PostgreSQL and must not be replaced by a mock. Firebase/APNs, production API origin/AASA, signing, provider credentials, hosted database evidence, and physical-device testing are owner/provider dependencies.

## 10. Production activation readiness — owner action register

The repository already contains reusable guarded procedures for the remaining gates. No duplicate automation was added. The commands below are prepared for execution only after the corresponding owner input and approval are recorded.

| Gate | Owner must provide | Existing safe procedure | Closure evidence |
| --- | --- | --- | --- |
| Production identity | Confirmed production Supabase ref/org/region/runtime | `supabase projects list`; `python3 deploy/cloudrun/verify-deployment-config.py` | Redacted project metadata and serving-runtime identity |
| Read-only database security | Approved read-only channel and synthetic accounts | `supabase/tests/run_hosted_rls_two_account.sh`; `supabase/tests/run_security_advisor_audit.sh` | Timestamped RLS, grants, Storage, RPC, Edge Function, and role results |
| Migration provenance | Approved read-only ledger access | `supabase/tests/migration_history_reconcile.mjs`; `supabase/tests/compare_migration_history.sh` | Per-file matching/missing/duplicate/order/checksum classification |
| LOGIN incident | Provider incident response and remediation decision | Approved read-only catalog/audit query; existing `docs/security/` runbooks | Role state, membership, auth/write history, closure decision |
| Backup/PITR | Dashboard access and disposable restore target | `supabase/tests/backup_production_readonly.sh`; `supabase/tests/run_backup_recovery_drill.sh` | Recovery point, retention, restore duration, validation, outcome |
| Razorpay | Sandbox account, protected key names, webhook, test booking | Existing Razorpay webhook/refund contract suites | Redacted order/event/refund IDs, replay idempotency, reconciliation |
| OAuth/Maps | Client/callback origin, Maps restrictions, legal URLs, test account | `scripts/check-google-oauth.mjs`; provider preflight | Callback success/rejection, restriction evidence, no secrets |
| Email/SMS | Provider/sender/domain verification and test recipient | `scripts/provider-config-preflight.mjs` | Provider message IDs, delivery status, error handling |
| Firebase/APNs | Firebase config, Team ID/profile/key, physical devices | `scripts/validate-native-provider-config.mjs` | Registration, delivery, tap/background results |
| Android release | Protected keystore/CI approval and Play track | `tests/android-release-workflow.test.mjs`; `scripts/check-release-readiness.mjs` | Signed artifact digest, certificate fingerprint, device results |
| iOS release | Team ID, provisioning profile, CI signing | `xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release archive` after approval | Archive/export and device results |
| API origin/AASA | Approved HTTPS origin and Apple Team ID | `scripts/validate-native-api-origin.mjs`; native provider validator | HTTPS origin, hosted AASA, deep-link auth evidence |
| Hosting/rollback | Runtime identity, CI reviewers, monitoring, rollback revision | `deploy/cloudrun/CUTOVER_AND_ROLLBACK.md`; `deploy/POST_DEPLOY.md` | Revision digest, health, alert, rollback validation |
| Production smoke | All critical gates and deployment approval | Guarded `scripts/phase5-production-smoke.mjs` | Production URL, smoke results, monitoring/rollback evidence |

### Ordered owner action list

1. Confirm the dedicated production Supabase/runtime identity.
2. Provide read-only database access and close migration, security, and LOGIN evidence.
3. Provide backup/PITR evidence and authorize an isolated restore rehearsal.
4. Provide Razorpay sandbox/provider access and execute payment lifecycle evidence.
5. Provide OAuth, Maps, email/SMS, Firebase, and APNs configuration/access.
6. Provide API origin, AASA, Android/iOS signing inputs, CI approvals, and physical devices.
7. Provide monitoring/rollback destinations and deployment approval.
8. Run the guarded production smoke harness only after steps 1–7 pass independently.

### Current activation decision

No independent local work remains. Existing guarded procedures are mapped and production activation is **READY — WAITING FOR APPROVAL** for owner-input collection only. Production remains **NO-GO** until all critical evidence gates are independently verified.

## 11. Activation attempt status — 2026-12-15

The activation directive was reviewed, but no new owner-input artifact or target-specific approval was present in the tracker or execution context. Consequently, the sequence stopped before external operations.

- Production target: **not confirmed for this activation**.
- Read-only database channel: **not supplied**.
- Provider configurations/accounts: **not supplied**.
- Recovery target and PITR evidence: **not supplied**.
- Signing credentials, physical devices, monitoring destinations, and deployment approval: **not supplied**.
- Production writes, migrations, credential changes, live transactions, deployments, commits, and pushes: **none performed**.

Status remains **READY — WAITING FOR APPROVAL** for activation preparation and **NO-GO** for production.

## 12. Owner-declared environment architecture correction — 2026-12-15

Owner-declared topology:

- Hosted Supabase project `obkfgxjzlscungkhbyvq` is **PRODUCTION**.
- The local Mac and local processes are **DEVELOPMENT**.
- No second production project is to be created.
- The local environment must never use production credentials or perform production writes.

Non-secret configuration reconciliation:

- `deploy/env.production.example` identifies `obkfgxjzlscungkhbyvq` as the production project and derives the production Supabase URLs from that ref.
- Cloud Run configuration accepts the production ref through deploy-time substitution and does not hard-code a different project.
- `.env` and `.env.local` currently contain `obkfgxjzlscungkhbyvq` in local configuration variables. This means the local Mac is development-mode by execution context but is pointed at the owner-declared production Supabase ref; it is **not safe to claim development-only data-plane separation** until the owner-approved local configuration is corrected.
- `src/server/supabaseProductionGuard.ts` still contains the historical classification that treats `obkfgxjzlscungkhbyvq` as a development reference. This conflicts with the owner declaration and blocks production builds/runtime verification until reconciled under explicit approval.

Historical evidence preserved:

- 2026-11-30 through earlier tracker entries classified `obkfgxjzlscungkhbyvq` as development based on prior environment/architecture evidence.
- 2026-12-15 owner declaration supersedes that classification for architecture decisions.
- Historical reports remain unchanged; this tracker records the supersession and does not retroactively convert prior hosted verification into production evidence.

Current status:

- Production project identity: **OWNER-DECLARED / HOSTED VERIFICATION BLOCKED**.
- Local development-only target: **NOT VERIFIED; configuration mismatch identified**.
- Production guard/config reconciliation: **BLOCKED — OWNER APPROVAL REQUIRED**.
- Hosted database, security, backup, provider, and deployment evidence: **BLOCKED**.

No credentials, environment files, migrations, guard code, hosted settings, or production data were changed.

## 13. P0 environment separation remediation — 2026-12-15

### Configuration findings

- Present env files: `.env`, `.env.local`, `.env.example`; no `.env.development` or `.env.production` file exists in the canonical checkout.
- `.env.example` correctly describes loopback development (`http://127.0.0.1:54321`, project ID `local`).
- `.env` and `.env.local` currently reference the owner-declared production ref `obkfgxjzlscungkhbyvq`. They are not safe development data-plane targets.
- `deploy/env.production.example` correctly references `obkfgxjzlscungkhbyvq` as production.
- Capacitor native API transport already fails closed when `VITE_NATIVE_API_ORIGIN` is absent and rejects Supabase as the native API origin.
- No secrets were read or printed.

### Development target determination

Priority 1, local Supabase loopback: **UNAVAILABLE**. `supabase status` could not inspect the local stack because Docker is not running; no local `.supabase` stack/configuration was available.

Priority 2, approved hosted development project: **NONE IDENTIFIED**. The only configured/owner-confirmed hosted ref is the production project `obkfgxjzlscungkhbyvq`.

Result: local development must **fail closed** until an approved loopback stack or explicitly approved development project is supplied. Production must never be used as a development fallback.

### Guard and verification status

- `src/lib/supabaseConfig.ts` already rejects the production ref in local mode with `LOCAL_SUPABASE_PRODUCTION_TARGET_REJECTED`.
- The same resolver supports loopback local Supabase and requires explicit project identity/configuration; no weakening was made.
- `src/server/supabaseProductionGuard.ts` preserves production protections and the owner-declared production reference is already represented in the shared client configuration.
- Existing focused isolation coverage includes `tests/local-supabase-isolation.test.mjs`, `tests/supabase-config.test.mjs`, and `tests/production-supabase-separation.test.mjs`; prior passing evidence remains valid and was not rerun.

### Remediation status

| Gate | Status | Exact unblocker |
| --- | --- | --- |
| Production configuration | **PRESERVED** | Keep production templates pointed at `obkfgxjzlscungkhbyvq`; no credential changes required here |
| Local development target | **FAILED — REMEDIATION REQUIRED** | Start an approved local Supabase stack or provide an explicitly approved non-production project ref and public development key through protected local configuration |
| Local-to-production isolation | **BLOCKED** | Remove production ref from local env files only after an approved development target exists; do not overwrite current user files without explicit authorization |
| Production guard | **COMPLETE — VERIFIED LOCALLY** | Existing local-mode rejection and production target protections remain active |
| Hosted database/security/backup/providers | **BLOCKED — OWNER INPUT** | Separate hosted evidence and provider approvals remain required |

No environment files, credentials, migrations, hosted settings, production data, commits, or pushes were changed. Completion is **not claimed** because an approved development target is unavailable.

## 15. Local environment separation remediation — 2026-12-15

### Safe recovery

Created a local permission-restricted recovery copy before considering configuration changes:

`/Users/aa/.codex/audits/bookourspace/2026-12-15-env-recovery`

The directory is mode `700`; copied `.env`, `.env.local`, and `.env.example` files are mode `600`. Secret values were not displayed or entered into this tracker.

### Precedence and references

Vite precedence is: mode-specific files first, then local overrides, then general files. For development, `.env.development.local` would override `.env.development`, which would override `.env.local`, which would override `.env`; the canonical checkout currently has only `.env`, `.env.local`, and `.env.example`.

Non-secret findings:

- `.env` and `.env.local` both reference production Supabase `obkfgxjzlscungkhbyvq` through `VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, and the development alias.
- `.env.example` uses loopback `http://127.0.0.1:54321` and project ID `local`.
- No `.env.development` or `.env.production` file exists.
- Production deployment templates remain pointed at the owner-declared production project.
- The existing browser resolver rejects the production ref in local mode, so the current local configuration fails closed rather than silently connecting.
- The existing Capacitor transport requires an explicit API origin and rejects Supabase as the native API origin.

### Development target result

`supabase status` could not inspect a local stack because Docker is unavailable; no `.supabase` stack/configuration was available. No separate approved development project exists. Therefore `.env.local` and `.env` were intentionally left unchanged and local development remains **FAIL-CLOSED**, not redirected to production.

### Static verification

- Existing production/local guards remain active.
- Existing isolation tests cover production rejection, loopback support, unknown/missing targets, and browser secret hygiene; prior passing evidence remains valid and unrelated suites were not repeated.
- Existing production build artifacts contain no configured production URL injected from the current Vite build; the resolver remains fail-closed when Vite variables are absent. The production project constant is policy metadata, not a runtime credential or configured client target.

### Final classification

| Item | Status |
| --- | --- |
| Environment recovery copy | **COMPLETE — VERIFIED** |
| Vite precedence documented | **COMPLETE — VERIFIED** |
| Production templates preserved | **COMPLETE — VERIFIED** |
| Local development target | **BLOCKED — OWNER INPUT** |
| `.env.local` correction | **NOT PERFORMED — SAFE FAIL-CLOSED** |
| Local-to-production isolation | **IMPLEMENTED BUT NOT VERIFIED** until a development target is available |
| Overall production | **NO-GO** |

## 14. Final remediation status — 2026-12-15

| Workstream | Classification | Evidence / exact remaining input |
| --- | --- | --- |
| Development Supabase target | **BLOCKED BY OWNER INPUT** | No local stack is available and no approved non-production hosted project exists. Owner must authorize project creation or provide an existing approved non-production ref, region, organization/billing approval, and protected development public credentials. |
| Local `.env` / `.env.local` isolation | **IMPLEMENTED BUT NOT VERIFIED** | Existing resolver rejects production in local mode, but current local files still reference the production ref. An approved development target is required before safely replacing local target values. |
| Production templates | **FIXED AND VERIFIED locally** | Production env template and Cloud Run substitution contract reference the owner-declared production project. |
| Migration reconciliation | **READY FOR APPROVAL** | Local manifest/checksum and guarded comparison procedures exist; development target and approved read-only/maintenance window are required for execution. Production apply remains separately gated. |
| Database/security | **BLOCKED BY OWNER INPUT** | Hosted RLS, grants, Storage, RPC, role, and LOGIN evidence require approved target and read-only access. |
| Backup/PITR | **BLOCKED BY OWNER INPUT** | Requires provider dashboard evidence and an approved disposable restore target. |
| Payments/providers | **BLOCKED BY EXTERNAL PROVIDER** | Razorpay, OAuth, Maps, email/SMS, Firebase, and APNs accounts/configuration are unavailable. |
| Web/backend/Super Admin | **FIXED AND VERIFIED locally / HOSTED UNVERIFIED** | Existing local evidence remains valid; production behavior requires hosted identity and provider evidence. |
| Android/iOS | **BLOCKED BY OWNER INPUT / EXTERNAL PROVIDER** | Signing assets, Firebase/APNs, API origin/AASA, physical devices, and release approvals are missing. |
| Operations/deployment | **READY FOR APPROVAL** | Static deployment and rollback procedures exist; runtime identity, monitoring, CI approvals, deployment approval, and production smoke authorization are missing. |

### Exact owner unlock request

Provide either:

1. Explicit authorization to create a separate non-production Supabase project, including organization, region, project name, billing approval, and permitted development configuration; or
2. An existing approved non-production Supabase project reference and protected development public credentials.

Also provide, when available, the approved read-only production database channel, LOGIN incident response, backup/PITR evidence, Razorpay sandbox access, external-provider configuration, signing/release approvals, physical devices, and monitoring/deployment approvals.

No project was created, no environment file was overwritten, and no production or development data, credentials, migrations, hosted settings, deployments, commits, or pushes were changed.

### Final verdicts

| Surface | Verdict |
| --- | --- |
| Web | **STAGING-READY / PRODUCTION BLOCKED** |
| Backend | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Database/Security | **NO-GO** |
| Payments | **NO-GO** |
| Super Admin | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Android | **RELEASE BLOCKED** |
| iOS | **SIMULATOR-VERIFIED / RELEASE BLOCKED** |
| Overall Production | **NO-GO** |

## 35. Free-first communication architecture — 2026-12-15

### Implemented

- Preserved OpenStreetMap/location discovery, server-side external geocoding fallback, GPS and existing venue workflows. No paid mapping provider or duplicate map integration was added.
- Preserved the existing Resend integration and extended its lifecycle templates/retry/idempotency behavior from the prior section.
- Added reusable `normalizeWhatsAppPhone()` and `buildWhatsAppLink()` helpers. They normalize Indian/international numbers, encode messages, return `null` for invalid owner recipients, and never send/open WhatsApp automatically. Existing support fallback behavior remains unchanged.
- Added `src/server/notificationService.ts` as the single channel coordinator for existing in-app notification persistence callbacks, Resend email and explicit WhatsApp draft links. It uses event idempotency keys, isolates channel failures and does not create tables or automatically send WhatsApp messages.
- Reused the existing `public.notifications` schema/RLS and server notification infrastructure; no migration or hosted database change was made.

### Focused evidence

- WhatsApp/location/provider contact tests: **27/27 PASS, 1 skipped database-backed location test**.
- Transactional email tests: **11/11 PASS**.
- Notification service tests: **2/2 PASS**.
- Existing OpenStreetMap/GPS regression coverage passed; no paid Maps dependency was introduced.

### Remaining scope

- Real Resend delivery still requires provider credentials/sender-domain evidence.
- In-app event wiring into every production booking transition requires hosted/database execution evidence; the shared coordinator and existing authorized notification infrastructure are ready.
- No paid SMS, WhatsApp Business API, Google Maps, new AI API or client-side secret was added.
- Production remains **NO-GO** until hosted/provider/mobile/deployment gates are independently verified.

## 34. Google Maps, Google OAuth and Resend integration pass — 2026-12-15

### Implementation

- Preserved the existing Google Maps/Places path (`GOOGLE_MAPS_PLACES_API_KEY`, server `/api/locations` routes, GPS/native location flows). No duplicate Maps provider or OpenStreetMap replacement was introduced.
- Preserved existing Google OAuth/Supabase Auth flow. Required names are `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `VITE_GOOGLE_CLIENT_ID`; the client secret must remain server/provider configuration only. Required callback origin is the approved HTTPS app origin with `/auth/callback` (and the configured Supabase Auth provider callback URL). Exact production origin remains owner-supplied.
- Extended the existing server-only `src/server/transactionalEmail.ts` Resend integration with templates for registration verification, password reset, booking confirmation/cancellation, payment confirmation, refund, provider booking, admin notification and account closure.
- Added bounded transient retry handling and Resend `Idempotency-Key` support. API keys remain server-side via `RESEND_API_KEY`; sender/reply configuration uses `BOS_TRANSACTIONAL_EMAIL_FROM` and provider selection `BOS_TRANSACTIONAL_EMAIL_PROVIDER=resend`.
- No credentials, deployment configuration or hosted provider settings were changed.

### Verification

- `tests/provider-config-preflight.test.mjs`, `tests/google-oauth-auth-contract.test.mjs`, `tests/native-location.test.mjs` and `tests/browser-geolocation.test.mjs`: **36/36 PASS**.
- `tests/transactional-email.test.mjs`: **11/11 PASS**, including all lifecycle templates, fail-closed configuration, retry behavior, idempotency header, attachment validation and credential non-disclosure.
- No real Resend delivery was executed because no API key/sender approval was supplied. No OAuth sign-in was claimed because owner credentials and callback configuration remain pending.

### Remaining provider gates

| Gate | Status | Required owner action |
| --- | --- | --- |
| Google Maps | **LOCAL VERIFIED / HOSTED CONFIG UNVERIFIED** | Confirm Google Cloud API restrictions, billing account and approved production domains/apps |
| Google OAuth | **BLOCKED — OWNER CONFIGURATION** | Configure OAuth client, Supabase provider, approved HTTPS callback and authorized origins; then run sign-in smoke |
| Resend | **BLOCKED — OWNER CONFIGURATION** | Verify sender domain/reply-to, store `RESEND_API_KEY` in approved secret manager, configure provider and execute test delivery |

Overall production remains **NO-GO** until provider delivery and production configuration evidence are independently verified.

## 33. P0 LOGIN remediation execution hold — 2026-12-15

The requested remediation was not executed. The existing owner approval register contains conditional decisions but still marks execution prerequisites as pending; no operation-specific approval reference, maintenance window, verified recovery point, rollback authority, or secret-manager credential-rotation authorization was supplied with this execution request.

Required before any production mutation:

1. Approved change/reference covering both role alterations and exact membership revocations.
2. Named maintenance window and recovery point.
3. Explicit authorization for session termination and role deletion, if reached.
4. Authorized secret-manager rotation procedure and application dependency owner.
5. Rollback authority and post-change verification owner.

No `ALTER ROLE`, `REVOKE`, `pg_terminate_backend`, credential rotation, `DROP ROLE`, migration, deployment, commit or push was executed. Incident remains **OPEN — FAILED / REMEDIATION REQUIRED** and production remains **NO-GO**.

## 32. P0 LOGIN-role incident read-only closure investigation — 2026-12-15

### Actual read-only evidence

- `bos_recovery_readonly`: `LOGIN=true`, `INHERIT=false`, `SUPERUSER=false`, `CREATEROLE=false`, `CREATEDB=false`, `REPLICATION=false`, `BYPASSRLS=false`, no expiry.
- `cli_login_postgres`: `LOGIN=false`, `INHERIT=false`, `SUPERUSER=false`, `CREATEROLE=false`, `CREATEDB=false`, `REPLICATION=false`, `BYPASSRLS=false`, expiry `2026-12-15T05:39:11.16975+00:00`.
- Direct membership orientation from `pg_auth_members`: `postgres` is a member of `bos_recovery_readonly` (two duplicate membership rows observed); `cli_login_postgres` is a member of `postgres`.
- Neither role owns database objects or functions.
- No active sessions for either role were present in `pg_stat_activity` at collection time; query text was not read.
- `bos_recovery_readonly` has SELECT privileges across Auth metadata tables, public application tables and Storage tables. No routine privileges were returned.
- Database-level checks: both roles have CONNECT and TEMP, not CREATE. No secret values were queried.

### Risk determination

- `bos_recovery_readonly` is not genuinely least-privilege despite its name: it is login-capable and can read sensitive Auth tables (`auth.users`, identities, sessions, refresh tokens and related metadata) plus broad application/Storage data. RLS does not constrain a role with direct table SELECT in the same way as client roles.
- No direct privilege-escalation attributes or owned objects were found for `bos_recovery_readonly`.
- `cli_login_postgres` is currently non-login and expired, but its membership in `postgres` is a latent escalation path if LOGIN is re-enabled or credentials are restored.
- Incident status: **OPEN — CONTAINMENT REQUIRED**.

### Exact remediation plan — not executed

After separate operation-specific approval and a verified recovery point:

```sql
begin;
alter role bos_recovery_readonly nologin;
alter role cli_login_postgres nologin;
revoke bos_recovery_readonly from postgres;
revoke postgres from cli_login_postgres;
commit;
```

Then, in a separate approved session-control operation, terminate any sessions discovered for either role:

```sql
select pg_terminate_backend(pid)
from pg_stat_activity
where usename in ('bos_recovery_readonly', 'cli_login_postgres')
  and pid <> pg_backend_pid();
```

Credential rotation is a provider/secret-manager operation, not included in the SQL above. It must rotate any credentials or connection strings that referenced either role, revoke old sessions/tokens, and verify application health. Role deletion is a final separate operation only after ownership, dependency and credential-consumer checks return empty:

```sql
drop role bos_recovery_readonly;
drop role cli_login_postgres;
```

No role alteration, membership revoke, session termination, credential rotation or deletion was executed. Owner approval must name the exact operations, recovery point, maintenance window and rollback authority.

Status: **FAILED — REMEDIATION REQUIRED**. Production remains **NO-GO** until containment and credential/session remediation are independently evidenced.

## 31. Authorized read-only production Supabase verification — 2026-12-15

### Target identity

- Project: `obkfgxjzlscungkhbyvq`.
- Region: `ap-south-1`.
- Provider status: `ACTIVE_HEALTHY`.
- Database: PostgreSQL 17.11.0.011 / engine 17.
- Read-only channel used: Supabase SQL metadata execution; no DDL, DML, migration, credential, deployment or provider mutation executed.

### Migration ledger

- Hosted ledger contains `00000000000000` named `bookourspace_baseline`, with statement reference `supabase/schema_and_rls.sql`.
- Hosted ledger contains `20261101000002` and `20261104190000` as applied, along with the subsequent numbered history returned by the read-only query.
- This is authoritative evidence that production has a baseline ledger entry; it does not authorize any ledger rewrite or local migration-file change.

### Security evidence

- Public relation count with RLS enabled: `94`.
- Public relations without RLS: `0`.
- Storage buckets: `3`; Storage policies: `8`.
- Production `public.is_admin()` is `SECURITY DEFINER`, `STABLE`, `search_path=""`; prior owner evidence confirms the active-admin predicate and ACL. No function definition text or secrets were exported.
- Edge Function inventory returned `0` deployed functions. Any API authorization relying on Edge Functions therefore requires separate hosted-runtime evidence.

### LOGIN-role incident finding

- `bos_recovery_readonly`: `rolcanlogin=true`, `rolvaliduntil=null`; it is a member of `postgres` and remains present in role membership evidence. This is **NOT CLOSED**.
- `cli_login_postgres`: `rolcanlogin=false`, expiry `2026-12-15T05:39:11.16975+00:00`; it remains present but is currently non-login/expired. Historical cleanup disposition is still not independently evidenced.
- The read-only query revealed membership/privilege state only. No `REVOKE`, `ALTER ROLE`, drop, credential rotation or session revocation was executed.

### Recovery/provider gaps

- Backup availability, PITR status, retention and recovery window are not exposed by the authorized database metadata channel; no PASS is claimed.
- Razorpay, OAuth, Maps, email, SMS, Firebase/APNs and physical-device evidence were not supplied by this channel; local contracts remain separate evidence only.

### Gate decision

| Gate | Result |
| --- | --- |
| Production identity | **COMPLETE — VERIFIED READ-ONLY** |
| Migration ledger identity/history | **COMPLETE — VERIFIED READ-ONLY** |
| RLS coverage | **COMPLETE — VERIFIED READ-ONLY** |
| `is_admin()` security properties | **COMPLETE — VERIFIED READ-ONLY** |
| Storage policy inventory | **COMPLETE — VERIFIED READ-ONLY** |
| Edge Functions | **BLOCKED — NONE DEPLOYED / RUNTIME EVIDENCE REQUIRED** |
| LOGIN-role incident closure | **FAILED — REMEDIATION REQUIRED** |
| Backup/PITR/restore | **BLOCKED — PROVIDER EVIDENCE REQUIRED** |
| Overall production | **NO-GO** |

Required next authorization: a separate, explicit mutation approval naming the exact role cleanup, credential/session remediation scope and rollback window. No production mutation was performed under the read-only authorization.

## 30. Zero-pending production closure attempt — 2026-12-15

No new production evidence or operation-specific execution authorization was present in the current execution context. Existing approval records are conditional and explicitly state that hosted authorization, fresh evidence, recovery rehearsal, provider access or deployment prerequisites remain pending; they were not treated as execution permission.

| Gate | Locally actionable state | Actual remaining requirement | Responsible owner |
| --- | --- | --- | --- |
| Hosted Supabase security | Query pack and fail-closed preflight exist | Execute `readonly_security_evidence.sql` through an approved read-only production channel; capture identity, ledger, RLS, grants, roles, functions, Storage and Edge Function evidence | Supabase/DBA owner |
| LOGIN incident/session remediation | Procedures and guards exist | Supply incident disposition, role membership/privilege/expiry evidence, authorized cleanup result, credential rotation and session-revocation evidence | Security/Supabase owner |
| Backup/PITR/recovery | Isolated restore tooling exists | Supply completed backup, recovery point/window, RPO/RTO and approved disposable restore result | DBA/recovery owner |
| Razorpay | Local contract/sandbox harnesses exist | Provide sandbox credentials through protected channel, execute signed lifecycle/refund/reconciliation tests, then separately approve live activation | Payments owner |
| OAuth/Maps/email/SMS/push | Local provider guards and contracts verified | Configure provider dashboards and provide actual callback/delivery evidence using owner-approved test recipients/devices | Provider owners |
| Android/iOS | Local release configuration and simulator evidence retained | Provide signing assets, Firebase/APNs, physical devices, API origin/AASA and store-release approval | Mobile/release owners |
| Deployment/operations | Static preflight, monitoring and rollback procedures exist | Confirm production origin/DNS/HTTPS, CI approvals, monitoring destination, rollback authority and smoke-test approval | Operations/release owner |

No new local defect was identified without repeating completed bootstrap or passing suites. Historical migration files, checksums, dirty worktree and recovery snapshots remain preserved. No production writes, migrations, credential changes, deployments, commits or pushes occurred.

Final verdicts remain: Web **STAGING-READY / PRODUCTION BLOCKED**; Backend **LOCAL VERIFIED / HOSTED UNVERIFIED**; Database/Security **NO-GO**; Payments **NO-GO**; Super Admin **LOCAL VERIFIED / HOSTED UNVERIFIED**; Android **RELEASE BLOCKED**; iOS **RELEASE BLOCKED**; Overall Production **NO-GO**.

## 29. Final production gate closure review — 2026-12-15

- Development bootstrap was not modified or retested. Existing verified evidence remains authoritative.
- Current worktree remains preserved with 251 changed/untracked paths; both protected historical migrations remain byte-identical to their recorded checksums.
- No new owner-authorized hosted evidence, provider evidence, physical-device evidence, credential-rotation approval or deployment approval was supplied in this phase.

### Gate status

| Gate | Verdict | Actual evidence / exact blocker |
| --- | --- | --- |
| Hosted Supabase identity, migration ledger and security | **NO-GO** | Read-only query pack exists at `supabase/tests/readonly_security_evidence.sql`; no authorized production result for RLS, grants, roles, Storage, RPCs, Edge Functions or LOGIN incident was supplied |
| LOGIN-role incident and session remediation | **NO-GO** | Requires owner-authorized incident timeline, role cleanup, credential rotation and session-revocation evidence |
| Backup/PITR and restore | **NO-GO** | Isolated restore procedure exists at `scripts/verify_backup_restore.sh`; no provider backup/PITR evidence or actual approved restore result supplied |
| Razorpay lifecycle | **NO-GO** | Local contract evidence remains valid; sandbox order/webhook/idempotency/refund/reconciliation evidence is unavailable |
| OAuth, Maps, email, SMS and push | **NO-GO** | Provider configuration and actual delivery evidence unavailable |
| Android | **RELEASE BLOCKED** | Signing, Firebase, physical-device smoke and store evidence unavailable |
| iOS | **RELEASE BLOCKED** | Signing/archive, APNs, physical-device smoke and store evidence unavailable |
| Web/backend/Super Admin | **LOCAL VERIFIED / HOSTED UNVERIFIED** | Existing local evidence retained; production smoke authorization and hosted runtime evidence unavailable |
| Deployment/operations | **READY — WAITING FOR APPROVAL** | Static preflight/rollback procedures exist; monitoring destination, CI approval, deployment authorization and rollback rehearsal unavailable |

### Final verdicts

| Surface | Verdict |
| --- | --- |
| Web | **STAGING-READY / PRODUCTION BLOCKED** |
| Backend | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Database/Security | **NO-GO** |
| Payments | **NO-GO** |
| Super Admin | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Android | **RELEASE BLOCKED** |
| iOS | **SIMULATOR-VERIFIED / RELEASE BLOCKED** |
| Overall Production | **NO-GO** |

No production writes, migrations, credential changes, deployments, commits or pushes occurred.

## 28. Development bootstrap finalized — 2026-12-15

### Artifact

- Added `scripts/dev-bootstrap.mjs` — **DEVELOPMENT ONLY**.
- Source: `supabase/schema_and_rls.sql`.
- Source SHA-256: `f37bdbcaf1870a05fe8f45acbf2ec17f0cc99162cd7e60270d5f8d5fabe412c2`.
- Bootstrap artifact SHA-256: `e2b6ba154e53f64a8c9053c47d0b92f0a58318b8478aa68cb6a56a793a5c53d3`.
- The wrapper verifies the source checksum, rejects all non-loopback hosts, applies the source baseline, normalizes canonical `public.is_admin()`, and never runs numbered migrations or hosted operations.

Invocation:

```sh
node scripts/dev-bootstrap.mjs \
  --db-url postgresql://postgres@127.0.0.1:<isolated-port>/postgres
supabase db push --local --workdir /Users/aa/Downloads/bookourspace-react
```

The wrapper must be used only against a disposable/local PostgreSQL endpoint. It does not modify production deployment configuration.

### Trigger idempotency analysis

- `20261107183158_india_location_catalog_search.sql` uses the exact non-idempotent statement `CREATE TRIGGER trg_india_location_search_document ...` without `DROP TRIGGER` or `IF NOT EXISTS`.
- Re-running that historical SQL manually fails with `trigger "trg_india_location_search_document" for relation "india_locations" already exists`.
- Normal Supabase ledger-controlled execution applies the migration once and is not affected; the failure is from manual rerun, not first-install execution.
- The development bootstrap does not rerun numbered migrations, so it does not need to mask or alter this historical behavior.
- No canonical historical migration was modified.

### Verification evidence

- Bootstrap on isolated PostgreSQL `58432`: **PASS**; baseline reapplied, canonical function normalized, numbered migrations not executed.
- Non-loopback/hosted-shaped target rejection: **PASS**; exits 3 with `DEVELOPMENT ONLY` loopback block.
- Full numbered chain after baseline + normalization: **PASS** through `20261215124000`.
- Canonical function: `SECURITY DEFINER`, `STABLE`, `search_path=""`; `anon` execute false; `authenticated` and `service_role` execute true.
- RLS: `profiles` and `listings` enabled; 196 public policies observed.
- Manual second pass of all numbered SQL: **EXPECTED FAILURE** at the trigger migration above; this is not a ledger-controlled migration failure.
- Production-history simulation: existing applied versions remain a non-prefix/out-of-order history for any earlier bootstrap migration; bootstrap is never included in production reconciliation.

### Recovery and compatibility

- Re-running the bootstrap itself completed successfully on the populated disposable database without duplicate-object failure or data loss.
- Interrupted bootstrap recovery is safe by rerunning the wrapper against the same disposable database, then continuing numbered migrations through the CLI ledger; no production history is changed.
- Original migration files and checksums remain preserved in the recovery archive and canonical checkout.

Status: development bootstrap **COMPLETE — VERIFIED LOCALLY**. Historical migration idempotency is documented, not changed. Hosted database/security, recovery, providers, device release and production deployment gates remain external blockers; overall production remains **NO-GO**.

## 27. Final baseline architecture validation — 2026-12-15

### `schema_and_rls.sql` provenance

- Current file: 1,074 lines / 39,246 bytes; SHA-256 `f37bdbcaf1870a05fe8f45acbf2ec17f0cc99162cd7e60270d5f8d5fabe412c2`.
- Git history shows it originated in the initial application repository and was amended through 2026-11-09. It is a cumulative/current application schema-and-policy script, not a clean immutable first migration: it contains repeated policy/function replacements and later additions such as `account_status`, notifications, movie support and media-related objects.
- It is therefore not safe to treat the file blindly as a new production baseline without normalization and approval.

### Supabase CLI behavior — isolated disposable proof

- Supabase CLI: `2.117.0`.
- A temporary project with `db.migrations.schema_paths = ["./schema.sql"]` was started on isolated PostgreSQL port `58432`.
- `schema.sql` created `public.baseline_probe`; the numbered migration inserted into that table.
- `supabase db reset --local --no-seed --yes` ran the numbered migration first and failed with `relation "public.baseline_probe" does not exist`.
- `supabase migration list --local` then showed the numbered migration as applied after the partial reset state.
- Conclusion: in this CLI/version, `schema_paths` is not a supported pre-numbered migration execution mechanism. It must not be used as the baseline activation plan.

### Viable strategy comparison

| Strategy | Fresh install | Production-history simulation | Result |
| --- | --- | --- | --- |
| A. Proper initial baseline migration before historical files | Technically viable only as a new migration universe/rebaseline; requires a complete normalized baseline and new version identity | Existing production history sees the earlier baseline as pending/out-of-order | **Not compatible with current production ledger** |
| B. Controlled fresh-install migration set with explicit rebaseline | Viable if fresh installs use a separately versioned baseline and documented post-baseline migrations | Production remains on its existing ledger; no automatic reconciliation between streams | **Viable with explicit release/versioning approval** |
| C. Separately maintained development bootstrap | Proven viable locally: load `schema_and_rls.sql` into a disposable DB, normalize canonical `is_admin()`, then run numbered migrations | Production history is untouched; bootstrap is never submitted to `supabase db push` against production | **Recommended for immediate development isolation** |

### Actual disposable results for Strategy C

- Applied `supabase/schema_and_rls.sql` to isolated PostgreSQL `58432`: **PASS**.
- Verified baseline objects `profiles`, `listings`, `bookings`, and `is_admin()`: **PASS**.
- Applied canonical `is_admin()` normalization (empty search path, active-admin predicate, ACL): **PASS**.
- Applied every numbered migration from zero through `20261215124000`: **PASS**; all migration files completed.
- Verified after the chain: `is_admin()` is `SECURITY DEFINER`, `STABLE`, `search_path=""`; `anon` execute `false`; `authenticated` and `service_role` execute `true`; `profiles` and `listings` RLS enabled; 196 public policies present.
- Second full-chain idempotency pass: **FAILED** at `20261107183158_india_location_catalog_search.sql`, where trigger `trg_india_location_search_document` already exists. This is a genuine migration idempotency defect requiring a future approved local migration fix; no fix was applied in this validation.

### Production-history simulation

- Empty history reconciliation: clean, next migration `20261101000002`.
- Simulated history containing `20261101000002` and `20261104190000`: **DRIFT**, with `20261104190000` out of order and `20261101000003` pending. This confirms the current reconciliation guard correctly rejects a non-prefix production history; no production migration was attempted.

### Recommended architecture and approval boundary

Recommend Strategy C now: a separately maintained development bootstrap wrapper that is explicitly local/disposable, loads the cumulative schema, normalizes the canonical authorization function, then applies numbered migrations. Do not wire it into production CLI history or `schema_paths`.

Before implementation, owner approval is required for: the bootstrap wrapper location/content, its checksum/version identity, the rule that it is never pushed to production, and remediation of the discovered trigger idempotency defect. Strategy B remains the longer-term clean release architecture if fresh-install reproducibility must be represented in the canonical migration stream.

Status: **BLOCKED — BOOTSTRAP ARTIFACT AND IDEMPOTENCY REMEDIATION APPROVAL REQUIRED**. Production remains **NO-GO**.

## 26. Controlled fresh-install baseline proposal — 2026-12-15

### Provenance and root cause

- `supabase/schema_and_rls.sql` is the pre-numbered application schema source. It defines the Auth-linked `public.profiles` table, `public.listings`, `public.bookings`, related marketplace tables, RLS policies, `handle_new_user()` and the historical `is_admin()` helper.
- The numbered migration directory begins at `20261101000002`; it does not contain the foundational table creation for `profiles`, `listings` or `bookings`.
- `supabase/config.toml` currently has `db.migrations.schema_paths = []`, so the CLI fresh database does not load `schema_and_rls.sql` before numbered migrations.
- `20261101000002` requires `auth.users`, `public.listings`, `public.bookings`, and `public.is_admin()` before its policies and foreign keys can compile. Later migrations additionally require profile columns such as `account_status`, `verified`, `city`, and provider/booking/payment base tables.

### Proposed controlled baseline

For fresh/local installs only, the proposed baseline is the existing `supabase/schema_and_rls.sql` treated as a versioned pre-migration schema input, followed by the existing numbered migrations in timestamp order. The baseline must be normalized before activation to:

1. retain Supabase-managed `auth.users` and extensions;
2. create the complete base tables and foreign keys already defined by `schema_and_rls.sql`;
3. establish `profiles` RLS and the signup trigger;
4. establish the canonical `public.is_admin()` contract before marketplace policies: `returns boolean`, `language sql`, `stable`, `security definer`, `set search_path = ''`, active-admin predicate, revoke from `public`/`anon`, grant to `authenticated`/`service_role`;
5. remove or reconcile any duplicate baseline definitions so later migrations use `create or replace`/policy replacement intentionally;
6. record the baseline identity and checksum separately from the hosted migration ledger.

No baseline file, schema path, production ledger or migration history was changed in this preparation phase.

### Dependency graph

```text
Supabase-managed auth.users + roles/extensions
                 |
                 v
schema_and_rls baseline: profiles + listings + bookings + related base tables
                 |
                 v
canonical is_admin() + profile RLS/grants + signup trigger
                 |
                 v
20261101000002 marketplace flags/contact/stay inventory
                 |
                 v
20261101000003 onward numbered migrations in timestamp order
                 |
                 v
20261104190000 canonical active-admin reassertion (same signature/ACL)
```

### Actual evidence

- Static provenance checks: baseline file, `profiles`, `listings`, `bookings`, signup trigger and historical helper all found; `schema_paths=[]` confirmed.
- Historical migration hashes remain unchanged: `20261101000002` = `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430`; `20261104190000` = `6f56be88d5d59673187e11274f805b6900d69e55abc688def8e07933cf819754`.
- The disposable chain currently fails before baseline loading with the known missing `public.is_admin()`/foundational-schema dependency. A complete zero-to-latest run is not claimed.
- Existing production simulation remains safe only as a ledger model: both affected versions are already applied and an independent earlier prerequisite would be out-of-order drift.

### Rollback and approval boundary

- Rollback for fresh installs is disposable database removal/recreation; no production rollback is implied.
- Production continues using its existing applied ledger and verified function state. No production baseline or migration rewrite is proposed under this approval.
- Exact approval required before implementation: approve the normalized baseline contents, its checksum/version identity, enabling the local CLI schema path or equivalent fresh-install mechanism, and the rule that it is never applied to or reconciled into the production ledger.

Status: **BLOCKED — BASELINE CONTENT AND VERSIONING APPROVAL REQUIRED**. Independent hosted gates remain unchanged and overall production remains **NO-GO**.

## 25. Approved Option A execution result — 2026-12-15

### Attempted local correction

- Owner approval for controlled historical correction was received for fresh/local use only.
- The exact canonical `public.is_admin()` definition and ACL bootstrap was inserted temporarily before the first caller in `20261101000002`.
- Disposable `supabase start` reached that definition and failed because `public.profiles` does not exist at that point in the fresh migration sequence (`SQLSTATE 42P01`).
- No alternate implementation was substituted: changing the language/body to dynamic SQL or inventing a profile table would not preserve the verified canonical contract and would introduce unapproved schema semantics.

### Preservation result

- The temporary local patch was removed.
- `20261101000002` is byte-identical to the recovery archive; SHA-256 remains `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430`.
- `20261104190000` remains unchanged; SHA-256 remains `6f56be88d5d59673187e11274f805b6900d69e55abc688def8e07933cf819754`.
- No production migration, hosted write, credential change, deployment, commit or push occurred.

### Compatibility decision

Option A cannot be safely completed as an exact function bootstrap at `20261101000002` because the fresh migration chain lacks its required `public.profiles` prerequisite. The migration sequence also depends on a broader baseline represented outside the numbered migration chain (`supabase/schema_and_rls.sql`).

Safest next strategy: owner-approved fresh-install baseline/rebaseline that creates `profiles`, `auth` dependencies and the canonical function before marketplace policies, while leaving production ledger/history untouched. A historical edit alone is insufficient and is therefore **NOT RECOMMENDED**.

Status: **BLOCKED — BASELINE/SCHEMA STRATEGY APPROVAL REQUIRED**. The original migration files remain frozen and production remains **NO-GO**.

## 24. Migration recovery and final compatibility — 2026-12-15

### Docker/local recovery evidence

- Docker daemon: **AVAILABLE**, client/server `29.9.2`.
- The expected repository container `supabase_db_bookourspace-react` was absent, while the dedicated local Supabase volume remained present. No volumes or existing containers were deleted or reset.
- `supabase start --workdir /Users/aa/Downloads/bookourspace-react` recreated startup state and reached migration execution, then stopped safely at the known dependency:

  `ERROR: function public.is_admin() does not exist (SQLSTATE 42883)`

  at policy creation in `20261101000002_marketplace_modules_and_stay_inventory.sql`.
- After failure, no project container remained running. Production was not accessed.

### Strategy evaluation

| Strategy | Fresh install | Already-migrated production | Rollback/provenance | Decision |
| --- | --- | --- | --- | --- |
| A. Edit `20261101000002` to bootstrap canonical `is_admin()` | Can make a fresh chain work if `profiles` and `auth.uid()` prerequisites already exist | Changes historical bytes/checksum of an applied migration; production ledger compatibility is not established | Requires explicit historical checksum approval and a documented rollback/rebaseline | **Not applied; approval required** |
| B. Fresh-install baseline/schema snapshot | Fresh installs use a known snapshot and can retain a separate post-baseline migration stream | Does not alter production history, but requires an explicit baseline/versioning policy and new-install provenance | Rollback is a baseline/release procedure, not a normal migration rollback | **Viable only with owner-approved rebaseline** |
| C. Add an earlier prerequisite migration | Works only when applied before `20261101000002` in a fresh sequence | With both later versions already applied, reconciliation detects out-of-order drift; unsafe to push as-is | Preserves historical files but creates sequence divergence | **Rejected for production** |

### Actual compatibility result

- Frozen migration hashes remain unchanged:
  - `20261101000002...`: `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430`
  - `20261104190000...`: `6f56be88d5d59673187e11274f805b6900d69e55abc688def8e07933cf819754`
- Simulated applied history `[20261101000002, 20261104190000]` plus an earlier pending prerequisite produced `outOfOrder` drift in `migration_history_reconcile.mjs`.
- `supabase migration list --local` and `supabase db push --local --dry-run` were retried after Docker recovery but could not proceed because the stack stops while applying `20261101000002`; no migration was skipped or manually marked applied.
- A complete fresh chain, RLS/grants/function authorization test, and local migration idempotency test remain **BLOCKED** by the same dependency. No successful result is claimed.

### Recommended executable plan

1. Obtain explicit approval for either historical migration correction (Strategy A) or a documented fresh-install rebaseline (Strategy B).
2. If Strategy A is approved, capture pre-change bytes/checksums, apply the exact canonical function bootstrap before the first caller, rebuild only disposable local databases, run the full chain twice, verify RLS/grants/ownership/authorization, and produce a new checksum/rollback package.
3. If Strategy B is approved, freeze the production ledger as-is, create a versioned baseline for fresh installs, and document that production continues from its existing applied history.
4. Do not apply Strategy C to production.

Migration gate: **BLOCKED — OWNER APPROVAL REQUIRED**. Overall production remains **NO-GO**.

## 23. Owner-provided migration evidence and compatibility decision — 2026-12-15

### Evidence received

- Owner-provided production evidence states migration versions `20261101000002` and `20261104190000` are applied.
- The production `public.is_admin()` function matches the canonical local semantics: `SECURITY DEFINER`, `STABLE`, empty `search_path`, active-admin predicate, `PUBLIC`/`anon` revoked, and `authenticated`/`service_role` granted.
- Historical migration files remain unchanged. Current SHA-256 values are:
  - `20261101000002_marketplace_modules_and_stay_inventory.sql`: `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430`
  - `20261104190000_active_admin_authorization.sql`: `6f56be88d5d59673187e11274f805b6900d69e55abc688def8e07933cf819754`

### Proposed fresh-database prerequisite

The dependency-preserving design is an additive migration whose filename sorts before `20261101000002`, containing the exact canonical definition:

```sql
begin;
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles profile
    where profile.id = (select auth.uid())
      and profile.role = 'admin'
      and profile.account_status = 'active'
  );
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
comment on function public.is_admin() is
  'True only for an authenticated profile with role=admin and account_status=active.';
commit;
```

This preserves the verified signature, ownership semantics, grants and restrictions. The proposed migration must be reviewed for the prerequisite `public.profiles` availability before inclusion in a fresh migration sequence.

### Compatibility result

The existing reconciliation logic was exercised with a simulated remote history containing the two already-applied versions and a new earlier prerequisite. Result: **DRIFT / OUT-OF-ORDER**; the prerequisite is pending while both later versions are already applied. Therefore an additive earlier migration is safe only for a fresh database or a coordinated re-baselined development sequence; it must not be pushed against production history as-is.

Supabase CLI 2.117.0 probes were attempted only against the local target:

- `supabase status --workdir ...`: **BLOCKED**, local container absent; CLI reported the configured linked ref as `obkfgxjzlscungkhbyvq` but no hosted operation was performed.
- `supabase migration list --local`: **BLOCKED**, PostgreSQL unavailable at local port `58422`.
- `supabase db push --local --dry-run`: **BLOCKED**, PostgreSQL unavailable at local port `58422`; no migration ran.

Consequently, actual disposable CLI `migration list`/`db push` behavior and a complete fresh-chain execution remain unverified until Docker/local Supabase is available. No production migration, hosted write, credential change, deployment, commit or push occurred.

### Recommended correction

**Do not apply the additive prerequisite to production.** Keep the two applied historical migrations unchanged. For fresh databases, add the prerequisite only after confirming its dependencies and only through an approved migration-sequence change. For production parity, use the already-verified production function state and resolve migration provenance through the owner-approved ledger strategy; do not rewrite or backfill the production ledger without explicit approval.

Database migration gate remains **BLOCKED — LOCAL INFRASTRUCTURE / OWNER APPROVAL**. Overall production remains **NO-GO**.

## 22. Four-blocker remediation tooling — 2026-12-15

### Implemented local tooling

- Added `scripts/production-evidence-preflight.mjs`, a fail-closed release gate requiring explicit, secret-free, owner-supplied evidence for production identity, migration ledger, hosted security, LOGIN incident remediation, recovery, payments, providers, Android, iOS, and operations.
- Added `supabase/tests/readonly_security_evidence.sql`, a read-only query pack for schemas, RLS, policies, grants, role membership, privileged functions, and Storage policies. It performs no writes and must only be run through an authorized channel against the confirmed production project.
- Added the package command `npm run release:evidence-preflight`.
- Existing `supabase/tests/migration_history_reconcile.mjs` and `scripts/verify_backup_restore.sh` were reused; no duplicate migration or restore implementation was created.

### Local verification

- `node --check scripts/production-evidence-preflight.mjs`: PASS.
- Missing evidence artifact invocation: correctly **BLOCKED** with exit code 2; no implicit target or evidence was accepted.
- `node supabase/tests/migration_history_reconcile.mjs --self-test`: PASS, all reconciliation cases passed.
- No hosted SQL, production database, provider, backup, migration, deployment, credential, commit, or push operation was performed.

### Remaining gates

- Fresh local migration chain remains blocked by the already-documented `public.is_admin()` dependency; protected migration files remain frozen with their recorded checksums.
- Hosted security, migration ledger, LOGIN incident, backup/PITR, payment/provider, physical-device, and deployment gates remain **BLOCKED — EVIDENCE / APPROVAL REQUIRED**.
- No production GO claim is made. Overall production remains **NO-GO**.

## 20. Independent remediation continuation — 2026-12-15

### Migration freeze and scope

- The two affected migration files were not modified and remain byte-identical to the preserved forensic copy.
- `20261101000002_marketplace_modules_and_stay_inventory.sql` SHA-256: `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430`.
- `20261104190000_active_admin_authorization.sql` SHA-256: `6f56be88d5d59673187e11274f805b6900d69e55abc688def8e07933cf819754`.
- No production target, hosted database, credentials, migration ledger, deployment, commit, or push was accessed or changed during this continuation.

### Independent local evidence

The following suites were executed independently of the blocked fresh-migration chain. All assertions passed:

| Area | Evidence | Result |
| --- | --- | --- |
| P0 contracts and production identity boundary | `tests/p0-blocker-closure.test.mjs` | 3/3 PASS |
| Authorization negative paths | `tests/authorization-negative-gaps.test.mjs` | 8/8 PASS |
| Super Admin mutation contracts | `tests/admin-user-mutation-contract.test.mjs` | 3/3 PASS |
| Booking command boundary/idempotency | `tests/booking-command-contract.test.mjs` | 2/2 PASS |
| Payment ledger contract | `tests/legacy-payment-ledger-contract.test.mjs` | 4/4 PASS |
| Frontend/Edge API contracts | `tests/frontend-edge-api-integration.test.mjs` via `npx tsx --test` | 7/7 PASS |
| Native provider configuration | `tests/native-provider-config.test.mjs` via `npx tsx --test` | 2/2 PASS |
| Native push contract | `tests/native-push-contract.test.mjs` via `npx tsx --test` | 2/2 PASS |
| PWA contract | `tests/pwa-contract.test.mjs` via `npx tsx --test` | 2/2 PASS |
| AI/RAG phase contract | `tests/ai-rag-phase4.test.mjs` via `npx tsx --test` | 4/4 PASS |

The initial plain-Node invocation of the frontend/Edge test was a runner mismatch (`ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX`); the repository-compatible TypeScript-aware runner passed the full suite. These are static/contract or mocked tests unless explicitly marked as database integration; they do not establish hosted database, provider, payment, or physical-device evidence.

### Updated status

- Independent React, authorization, booking, payment-contract, Super Admin, PWA, AI/RAG, and native-contract checks: **COMPLETE — VERIFIED LOCALLY**.
- Migration-dependent database chain and database integration gates: **BLOCKED — EXISTING MIGRATION DEPENDENCY**.
- Hosted database/security, backup/PITR, live provider configuration, physical-device release, deployment, and production smoke gates: **BLOCKED — EXTERNAL EVIDENCE / APPROVAL**.
- No additional locally actionable failure was identified in this continuation; no application or migration patch was warranted.
- Overall production remains **NO-GO**.

## 21. Final production-readiness closure review — 2026-12-15

- Reviewed the final closure mandate against the current tracker and preserved worktree.
- No new production access, owner approval, provider credentials, database evidence, device evidence, or deployment authorization was supplied.
- Protected migration files remain frozen and unchanged; current worktree count is 249 changed/untracked paths, preserved without reset, clean, stash, checkout, commit, push, or deployment.
- Previously passing independent local evidence in Section 20 is accepted as the current evidence; completed suites were not repeated.
- No additional safe local defect was identified from the supplied mandate. No application, configuration, migration, or production change was warranted.

### Closure matrix

| Gate | Status | Exact remaining requirement | Owner / provider |
| --- | --- | --- | --- |
| Migration ledger and dependency resolution | **BLOCKED — OWNER INPUT** | Authoritative read-only production ledger/checksum evidence and explicit correction strategy approval | Product/database owner |
| Hosted database and security | **BLOCKED — OWNER INPUT** | Read-only production identity, RLS, grants, Storage, RPC, role and LOGIN-incident evidence | Database/Supabase owner |
| Backup/PITR and restore | **BLOCKED — OWNER INPUT** | Provider recovery evidence plus approved disposable restore rehearsal | Supabase owner |
| Payments and external providers | **BLOCKED — EXTERNAL PROVIDER** | Razorpay sandbox evidence; OAuth/Maps/email/SMS/Firebase/APNs configuration and delivery evidence | Provider owners |
| Web/backend/Super Admin | **COMPLETE — VERIFIED LOCALLY; HOSTED UNVERIFIED** | Hosted evidence and approved production smoke authorization | Release owner |
| Android | **BLOCKED — OWNER INPUT / EXTERNAL PROVIDER** | Signing, Firebase, API origin, physical-device smoke and release approval | Android/release owner |
| iOS | **BLOCKED — OWNER INPUT / EXTERNAL PROVIDER** | Signing/archive, APNs, AASA, physical-device smoke and release approval | iOS/release owner |
| Deployment/operations | **READY — WAITING FOR APPROVAL** | Monitoring destination, CI approval, deployment authorization and rollback approval | Operations owner |

### Final verdicts

| Surface | Verdict |
| --- | --- |
| Web | **STAGING-READY / PRODUCTION BLOCKED** |
| Backend | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Database/Security | **NO-GO** |
| Payments | **NO-GO** |
| Super Admin | **LOCAL VERIFIED / HOSTED UNVERIFIED** |
| Android | **RELEASE BLOCKED** |
| iOS | **SIMULATOR-VERIFIED / RELEASE BLOCKED** |
| Overall Production | **NO-GO** |
## 36. Customer/provider module experience isolation — local implementation evidence (2026-12-15)

Status: COMPLETE — VERIFIED locally; hosted authorization remains subject to the existing production evidence gates.

- Reused the existing Super Admin `platform_module_flags`, customer-owned `user_module_configs`, and server-derived `business_module_access` / `business_member_access` architecture. No duplicate control center or migration was created.
- Added `src/modules/moduleExperiencePermissions.ts` with fail-closed customer visibility resolution: effective visibility is the intersection of the authoritative global module flag and the customer preference. A customer preference can hide an enabled module, but cannot enable a globally disabled or unknown module.
- Added explicit provider allow-list helpers for canonical business categories and a Super Admin-only assignment predicate. Provider category scope continues to be re-derived by the existing server middleware from authenticated identity, approved business/module rows, and member scope; request-body role/category values are not trusted.
- Existing provider route middleware remains the enforcement boundary for `/api/provider`, services, stays, movies, PG, venue bookings and related provider routes. It rejects missing, suspended, unapproved, mismatched or unauthorized business context before route handlers execute. Existing listing ownership and tenant checks remain in place.
- Focused verification: `npx tsx --test tests/module-experience-permissions.test.mjs tests/business-ownership.test.mjs tests/customer-module-access.test.mjs tests/module-gate-and-inventory.test.mjs` — 28/28 passed, 0 failed, 0 skipped.
- Negative cases covered: customer preference cannot elevate a disabled module; missing/unknown flags deny; provider category allow-list denies cross-category access and empty assignments; provider self-assignment predicate denies non-Super-Admin actors; existing business middleware/API tests continue to pass.
- Production status unchanged: hosted RLS, role membership, Storage/Edge Function evidence and any production mutation remain governed by the existing owner-approval gates. No production writes, migrations, credential changes, deployment, commit or push performed.
## 37. Agentic RAG notification policy integration — local evidence (2026-12-15)

Status: PASSED_LOCAL — policy integration complete; real Resend/hosted RLS/provider delivery remains externally blocked.

- Extended the existing `src/server/notificationService.ts`; no second notification system was created.
- Added deterministic `planNotificationChannels()` enforcing consent and per-channel preferences. AI/RAG callers can request a plan but cannot elevate permissions or bypass authorization.
- Added `planAgentBookingNotification()` adapter in `src/server/ai/multiAgentRag.ts`. The adapter deliberately delegates channel authorization to the notification policy boundary; retrieved booking context cannot directly send email or WhatsApp.
- In-app and email dispatch are policy-gated. WhatsApp remains a non-sending draft link only; the service never opens or sends it automatically and preserves the existing click-to-chat UX.
- Existing idempotency and channel-failure isolation remain intact.
- Focused verification: `npx tsx --test tests/notification-service.test.mjs tests/transactional-email.test.mjs tests/whatsapp-links.test.mjs tests/ai-rag-phase4.test.mjs` — 21/21 passed, 0 failed.
- Remaining production evidence: owner-authorized Resend delivery, hosted notification RLS/authorization, duplicate booking-event verification against hosted/disposable database, and physical Android/iOS click-to-chat checks.
## 38. Production verification checkpoint 1 — read-only evidence (2026-12-15)

Checkpoint timestamp: **2026-12-15T17:11:47.819827Z**. Target: hosted Supabase project `obkfgxjzlscungkhbyvq`. No SQL mutation, role change, credential operation, migration, deployment or restore was executed.

### Checkpoint results

| Check | Result | Evidence |
|---|---|---|
| Production Supabase identity and health | **PASS** | Supabase project metadata returned ref `obkfgxjzlscungkhbyvq`, region `ap-south-1`, status `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.011`, created `2026-11-04T16:51:24.841025Z`. Read-only SQL observed database `postgres` and PostgreSQL 17.11 at the checkpoint timestamp. |
| `bos_recovery_readonly` / `cli_login_postgres` forensic verification | **FAIL — SECURITY REMEDIATION REQUIRED** | `bos_recovery_readonly`: LOGIN=true, INHERIT=false, SUPERUSER/CREATEROLE/CREATEDB/REPLICATION/BYPASSRLS=false, no expiry; broad non-grantable SELECT on Auth, public and Storage tables; no owned objects or routines. `cli_login_postgres`: LOGIN=false, expired `2026-12-15T05:39:11.16975+00:00`, privileged attributes false, no owned objects/routines. Membership evidence: `postgres` is a member of `bos_recovery_readonly` twice (one row with admin option true and one false); `cli_login_postgres` is a member of `postgres`. Active sessions for both roles: none. |
| Backup/PITR and safe restore | **BLOCKED — PROVIDER EVIDENCE REQUIRED** | The available read-only database channel returned no authoritative backup schedule, retention, PITR state or recovery-point evidence. No safe isolated production restore test has been completed in this checkpoint. Existing local/throwaway drill evidence is not production evidence. |

### Required approvals and decisions

- For the LOGIN incident: operation-specific approval is still required for disabling LOGIN, revoking the exact memberships, terminating sessions if they appear, rotating credentials through the approved secret manager, and separately deleting obsolete roles. The current evidence shows no sessions, but does not authorize changes.
- For recovery: Supabase/provider owner must supply redacted backup/PITR dashboard evidence, latest recoverable point, retention window, RPO/RTO, coverage, and an approved disposable restore target/window. Restore execution remains separately authorized.
- No production readiness or incident closure is claimed.

Recommended next safe action: preserve this read-only evidence, obtain the owner-approved LOGIN change packet and provider backup/PITR evidence, then perform independent post-change verification and a disposable restore rehearsal under separate approvals.
## 39. LOGIN incident remediation preparation — current read-only evidence (2026-12-15)

Observed at **2026-12-15T17:42:32.862258Z** against production project `obkfgxjzlscungkhbyvq`. The first forensic query referenced the unavailable `information_schema.schema_privileges` relation and failed before returning data; it was corrected and rerun. No mutation was executed.

### Confirmed membership graph

`pg_auth_members` direction is `member -> parent role`:

| Member | Parent role | Admin option | Meaning |
|---|---|---:|---|
| `postgres` | `bos_recovery_readonly` | false | `postgres` inherits membership in the recovery role; unexpected and unnecessary. |
| `postgres` | `bos_recovery_readonly` | true | Duplicate membership row with grant option; this is the higher-risk duplicate. |
| `cli_login_postgres` | `postgres` | false | The obsolete role is a member of the administrative role; currently LOGIN=false and expired, but latent escalation risk if re-enabled. |

`bos_recovery_readonly` remains `LOGIN=true`, `INHERIT=false`, with no expiry and no superuser/CREATEROLE/CREATEDB/replication/BYPASSRLS attributes. It has broad non-grantable SELECT privileges across Auth metadata, public application data and Storage metadata. It owns no relations or routines. `cli_login_postgres` is `LOGIN=false`, expired, owns no relations or routines. `postgres` is LOGIN-enabled, INHERIT-enabled, CREATEROLE/CREATEDB/replication/BYPASSRLS-enabled and owns the platform routines/objects as expected for the hosted administrative role. No active sessions were observed for the affected roles in this query.

### Proposed SQL — NOT EXECUTED

Run only after a named maintenance window, verified recovery point, dependency review and operation-specific approval:

```sql
begin;

-- Before/after evidence must be captured outside this transaction.
alter role bos_recovery_readonly no login;
alter role cli_login_postgres no login;

-- Correct the confirmed membership directions.
revoke bos_recovery_readonly from postgres;
revoke postgres from cli_login_postgres;

commit;
```

Impact: disables password/session authentication for both named roles and removes both confirmed memberships. It does not delete roles or alter application tables. Dependency: confirm no approved recovery job still requires the recovery role, and confirm `cli_login_postgres` is obsolete. Rollback, only if separately authorized: re-grant the exact membership with the recorded grantor/admin option and restore LOGIN only through the approved secret-manager/recovery procedure; do not restore credentials from this report.

If active sessions appear during execution, terminate only sessions belonging to the affected role after separate approval:

```sql
select pg_terminate_backend(pid)
from pg_stat_activity
where usename in ('bos_recovery_readonly', 'cli_login_postgres')
  and pid <> pg_backend_pid();
```

This statement is also **NOT EXECUTED**. Credential rotation must occur in the approved secret manager, followed by session revocation and a secret-free dependency check. Do not print or place credential values in SQL, logs or the tracker.

### Grant correction proposal

The broad SELECT grant set for `bos_recovery_readonly` is not least privilege and includes sensitive Auth metadata. Do not issue a blanket revoke until the approved recovery query set is identified. The safe review sequence is:

```sql
select grantee, table_schema, table_name, privilege_type, is_grantable
from information_schema.role_table_grants
where grantee = 'bos_recovery_readonly'
order by table_schema, table_name, privilege_type;
```

After owner approval of an explicit allow-list, revoke each non-required object explicitly, for example:

```sql
revoke all privileges on table auth.users, auth.identities, auth.sessions,
  auth.refresh_tokens from bos_recovery_readonly;
```

The example is **NOT EXECUTED** and must be expanded only from the approved allow-list; the role’s current recovery dependency is not yet established.

### Required owner approvals

1. Incident/change reference, maintenance window, verified backup/recovery point and rollback authority.
2. Approval to disable LOGIN on both roles.
3. Approval to revoke `bos_recovery_readonly FROM postgres` and `postgres FROM cli_login_postgres`.
4. Approval to terminate sessions if any are found.
5. Secret-manager credential rotation authorization and post-rotation dependency owner.
6. Explicit grant allow-list and approval for any privilege revocation. Role deletion remains deferred.

### Recovery status

No authoritative backup/PITR schedule, retention, latest recovery point or isolated restore outcome was available through the current read-only SQL channel. Existing local/throwaway drill evidence is not production evidence. The recovery owner must provide redacted provider evidence and authorize a disposable restore rehearsal before this incident is remediated.

Status: **BLOCKED — OWNER REVIEW / RECOVERY EVIDENCE REQUIRED**. Recommended next safe action: owner review of this exact membership graph and proposed SQL, followed by a separately approved change packet; no remediation is authorized by this tracker entry.
## 40. Provider-owned demo data enablement — local verification (2026-12-16)

Status: **PASSED_LOCAL / HOSTED VERIFICATION PENDING**.

- Reviewed and reused the existing `businesses`, `business_members`, `business_member_access`, `business_module_access`, `listings`, `media_assets`, Super Admin and live-edit authorization paths. No duplicate control center or migration was created.
- Existing server middleware derives business context from the authenticated session, selected business membership, business approval/enabled state, module approval/enabled state, route-module compatibility and member module scope. Provider listing writes additionally require listing ownership/business coherence; customer sessions are rejected from provider listing APIs.
- Existing listing mutation validation protects owner/business identity and moderation fields from provider request-body changes. Super Admin governance remains separately authorized by database-backed active Super Admin checks.
- Existing media flow uses owner-prefixed Storage paths, owner-scoped metadata insertion, quarantined processing, server-side byte validation and published-media moderation. Existing hotel media reorder is owner/listing scoped; no client delete policy exists by design.
- Focused verification executed: `npx tsx --test tests/business-ownership.test.mjs tests/provider-listings-postgres.integration.test.mjs tests/media-validation-api.test.mjs tests/media-upload-persistence.test.mjs tests/authorization-negative-gaps.test.mjs` — 23 passed, 0 failed, 1 skipped. The skipped test is the real local PostgreSQL provider-listing integration because the disposable database target was unavailable; it is not converted to PASS.
- Negative coverage passed for customer escalation, business/resource ownership, server-verified provider context, protected audit history, media owner/checksum scoping, invalid/finalization failures and service-key handling.
- Remaining gap: authenticated cross-provider demo-listing and non-hotel media lifecycle must be exercised against disposable PostgreSQL/Supabase with Provider A/B fixtures. No production SQL or hosted writes are authorized. Production remains **NO-GO** until hosted RLS/Storage evidence and authenticated cross-provider evidence exist.
## 41. Complete remaining-work execution checkpoint — 2026-12-16

The current tracker and preserved worktree were reviewed. Previously passing local suites were not repeated. The fail-closed release preflight was invoked with no evidence artifact:

`npm run release:evidence-preflight` → exit code **2**, usage response requiring `--evidence <secret-free.json>`.

This confirms the production gate does not infer or fabricate missing hosted/provider evidence. No new local defect was identified that could be safely fixed without either repeating completed work or changing protected production/migration architecture.

Current hard blockers remain:

- LOGIN-role incident: operation-specific owner approval, recovery point and post-change verification.
- Backup/PITR: provider evidence and isolated restore rehearsal.
- Resend domain/delivery: owner-controlled DNS/account verification and inbox evidence.
- Provider A/B authenticated fixtures: approved test identities and disposable database or hosted test authorization.
- Android/iOS: signing configuration and physical-device evidence.
- Production deployment/payment/provider gates: explicit release approvals and real external evidence.

Verdict remains **NO-GO**. No production SQL, migrations, role changes, credential operations, deployment, commit or push occurred.
## 42. Route coverage baseline correction and closure checkpoint — 2026-12-16

The supplied baseline of 112 verified / 169 pending / 39.0% is stale and was not used as release evidence. The authoritative local generator was run once:

`node scripts/generate-no-gcp-edge-coverage.mjs` → **287 mapped, 219 locally implemented/in-map, 62 unresolved, 6 intentionally disabled Movies V1, 0 hosted verified**.

The 62 unresolved routes are classified by the existing artifact as:

- 44 requiring server-authoritative Edge Function/RPC implementation.
- 17 requiring Supabase Edge Function/RPC or Pages-compatible implementation.
- 1 requiring Supabase/RPC or authenticated Pages-compatible read.

These are not safely closable by marking route registrations complete or by adding unreviewed duplicate handlers. Several depend on hosted RPC/Edge deployment, authenticated database/RLS evidence, production provider configuration or explicit launch-scope decisions. Movies V1 remains intentionally disabled and is excluded from defect closure.

Current evidence-based route status: **219 local / 62 unresolved / 6 intentionally disabled / 0 hosted**. This is not 100% production readiness. The route generator itself does not prove RLS, cross-tenant authorization, hosted deployment or physical-device behavior.

No migrations, hosted writes, deployments, credentials, commits or pushes were performed. Production remains **NO-GO** until the 62 routes are either implemented and independently tested in approved scope or formally excluded, then hosted authorization and release evidence are collected.
## 43. Unresolved-route dependency closure register — 2026-12-16

Authoritative artifact: `docs/release/evidence/no-gcp/edge-rpc-coverage.json`, regenerated 2026-12-16. The unresolved count is **62**, not 169. The root cause for these entries is deployment/authority classification: many already have Express implementations, but do not yet have an approved Pages/Edge/RPC implementation plus authenticated database and hosted evidence. Route existence is not completion.

### 44 routes — server-authoritative Edge Function/RPC required

Ads: `POST /api/admin/ads/:id/archive`, `GET /api/admin/ads/:id/audit`, `POST /api/admin/ads/:id/pause`, `POST /api/admin/ads/:id/publish`, `POST /api/admin/ads/:id/restore`, `PATCH /api/admin/ads/:id`, `GET /api/admin/ads`, `POST /api/admin/ads`.

Login branding: `POST /api/admin/login-branding/publish`, `POST /api/admin/login-branding/restore`, `POST /api/admin/login-branding/upload`, `GET /api/admin/login-branding`, `PUT /api/admin/login-branding`.

Auth/session: `POST /api/auth/google/authenticate`, `GET /api/auth/google/url`, `POST /api/auth/local-dev/session`, `POST /api/auth/phone/authenticate`, `POST /api/auth/phone/local/request`, `POST /api/auth/phone/local/verify`, `PATCH /api/auth/phone/profile`, `POST /api/auth/session`, `POST /api/auth/super-admin/session`.

Bookings/payments/notifications: `POST /api/bookings/cancellation-quote`, `POST /api/notifications/send`, `POST /api/payments/create-intent`, `POST /api/payments/razorpay/create-order`, `GET /api/payments/razorpay/history`, `GET /api/payments/razorpay/order-status/:orderId`, `POST /api/payments/razorpay/verify`, `POST /api/payments/razorpay/webhook`, `POST /api/payments/verify-upi`, `POST /api/payments/webhook-settle`, `POST /api/payments/webhook`, `POST /api/services/bookings`.

Admin/isolation/database: `GET /api/isolation/admin-summary`, `GET /api/isolation/bookings`, `GET /api/admin/movies/records`, `GET /api/super-admin/audit-logs/verify`, `POST /api/super-admin/bookings/action`, `POST /api/super-admin/database/backup-snapshot`, `POST /api/super-admin/database/dry-run-migration`, `POST /api/super-admin/database/rollback-snapshot`, `POST /api/super-admin/retention/execute`.

Provider: `DELETE /api/provider/pg/listings/:listingId/blocks/:blockId`.

Required closure for every entry in this group: approved Edge/RPC design or explicit retained-Express launch decision; authenticated role/tenant/ownership tests against disposable PostgreSQL; negative tests for unauthenticated, wrong role, wrong owner, suspended/revoked actor and stale session; Pages/Edge build validation where selected; then approved hosted verification. None is marked complete by this register.

### 17 routes — Supabase Edge Function/RPC or Pages-compatible implementation required

`GET /api/ads`; `POST /api/ai/quick-book`; `GET /api/billing/records`; `POST /api/billing/run-cycle`; `POST /api/dev/demo-session`; `POST /api/locations/external/autocomplete`; `POST /api/locations/external/resolve`; `POST /api/media/finalize`; `POST /api/movies/screens/:screenId/owner`; `PUT /api/movies/screens`; `PUT /api/movies/showtimes/:screenId`; `POST /api/movies/showtimes/sync`; `GET /api/movies/showtimes`; `PATCH /api/movies/support/:ticketId`; `POST /api/movies/support`; `POST /api/passes/verify`; `POST /api/sms/send`.

Required closure: dependency-specific implementation, authenticated database/RLS tests where state changes, Pages-compatible build and secret-boundary validation, then hosted verification. Movies V1 routes remain intentionally disabled and are not re-enabled by this register.

### 1 route — authenticated Pages-compatible read

`GET /api/login-branding` (`src/server/loginBrandingApi.ts`). Required closure: authenticated read boundary, no secret leakage, Pages-compatible build and hosted response evidence.

### Current decision

No unresolved route was promoted to verified in this pass. The 62-route register is now explicit about root dependency and evidence requirements. Existing Resend templates, PDF receipts, invoices, attachments, downloads and history were not modified. Production remains **NO-GO** pending route-specific authenticated evidence, hosted verification and the independent P0 security/recovery/payment/release gates.
