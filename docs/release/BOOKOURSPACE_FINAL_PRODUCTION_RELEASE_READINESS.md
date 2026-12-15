# BookOurSpace Final Production Release Readiness

Date: 2026-12-15 (Asia/Kolkata)  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Architecture: React + TypeScript + Capacitor + Supabase; GCP excluded

## Verdict

**BLOCKED BY EXTERNAL PREREQUISITES**

The local application is release-candidate quality, but production traffic must
remain **NO-GO**. No hosted migration, deployment, DNS change, credential
change, Pages cutover, commit or push was performed in this review.

## Current baseline

- Route registrations: 287.
- Edge routes locally implemented and verified: 219.
- Pending routes: 62.
- Movies V1 intentionally disabled: 6.
- Hosted-verified routes: 0.
- Canonical production Supabase identity in configuration/evidence:
  `obkfgxjzlscungkhbyvq` (Mumbai/ap-south-1).
- Existing owner modifications and untracked files were preserved.

## Local verification

| Check | Result |
|---|---|
| `npm run build` | Passed; Vite production build completed |
| `npm run lint` | Passed; TypeScript, ESLint and Supabase CLI guard |
| `node tests/run-unit-suite.mjs` | Passed: 1,122; skipped: 1; failed: 0 |
| Edge gateway tests | Passed: 52 |
| Edge `deno check` | Passed |
| Edge contract tests | Passed: 4 |
| P0 disposable PostgreSQL integration | Passed: 12/12 steps |
| Legacy payment ledger PostgreSQL integration | Passed: 13/13 steps |
| Chromium browser evidence | Existing desktop/mobile journeys passed |
| Firefox/WebKit | Unavailable locally; no cross-browser claim |
| Android/iOS | Existing reports identify signing/store and device-lab gates; no new claim made |

The one skipped unit test is the PostgreSQL-only provider approval test in the
database-free test server; the corresponding disposable PostgreSQL coverage is
present. No local release-blocking defect was reproduced.

## Scope classification

### A — Mandatory for the initial production launch

These are mandatory only for the launch scope actually enabled:

- Confirm the production Supabase project, migration ledger and release commit
  in an owner-approved change window.
- Fresh backup/recovery evidence and an approved rollback authority.
- Production Edge Function deployment and Pages API-origin/proxy wiring.
- Auth, RLS, Storage and health smoke tests against the real target.
- Live payment configuration and signed webhook verification if online payment
  is enabled at launch.
- Canonical HTTPS origin, DNS/SSL and production environment separation.
- Critical customer, provider and admin smoke journeys.

### B — Required only when the feature is enabled

- Razorpay live keys, webhook secret, provider dashboard configuration and
  reconciliation runbook for online payment.
- Google OAuth production client configuration.
- Maps provider key and terms readiness.
- Push provider enrollment and store signing for native distribution.
- A30/A31 migrations, A32 ledger backfill and A33 payment cutover if the legacy
  ledger/payment cutover is part of launch.
- Login branding, public ads, account closure and other routes whose schema or
  privileged RPC is not in the approved launch scope.

### C — Post-launch enhancement

- Remaining non-critical route-map entries without launch consumers.
- Public ads and login-branding workflows where their database boundary is not
  yet approved.
- Additional browser engines and expanded native device matrix.
- Optional reporting, catalog and administrative convenience routes.

### D — Externally blocked

- A30/A31 owner/DBA approvals tied to exact migration checksums.
- A32 owner/Finance decision for legacy JSON backfill.
- A33 separate backend/Finance approval for payment endpoint cutover.
- Fresh recovery-point evidence and independently authorized restore procedure.
- `cli_login_postgres` role removal: password is neutralized and the role is
  NOLOGIN/expired, but removal requires `supabase_admin` ADMIN authority.
- Edge deployment credentials/approval, Cloudflare Pages origin/proxy secret,
  DNS/SSL cutover and production smoke-test window.
- Razorpay production credentials and webhook registration.
- Android/iOS release-owner, reviewer and store approvals.

## Migration reconciliation

The local manifest is ordered by the 14-digit migration version. The local
chain contains 99 migrations and the generated manifest/checksums are
internally consistent. The two newest local-only additions remain separately
gated:

| Approval | Migration | SHA-256 | Status |
|---|---|---|---|
| A30 | `20261214120000_service_booking_transition_rpc.sql` | `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` | Owner/DBA approval required |
| A31 | `20261214130000_legacy_payment_ledger_rpc.sql` | `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` | Owner/DBA approval required |

A32 and A33 remain separate decisions; they must not be inferred from A30/A31.
Repository evidence is internally inconsistent about historical hosted
application claims, so this report treats the current executable coverage
artifact as authoritative: hosted-verified routes remain **0** until a fresh,
read-only hosted ledger and deployment verification are recorded.

## Security and recovery

- Auth/RLS/Storage: locally tested with transaction-local claims, ownership
  isolation, protected Storage references and fail-closed privileged paths.
- Payments: unsupported live operations fail closed; local tests cover signed
  callbacks, replay/idempotency, amount/currency binding, refunds, concurrency
  and rollback. Razorpay production configuration is not available in the
  current environment.
- Backups: prior reports record daily WAL-G/RPO evidence and a logical restore
  rehearsal, but a fresh recovery point and current provider-side execution
  evidence are required for the actual release window. PITR remains disabled
  under the recorded R-5 decision.
- Security incident: `cli_login_postgres` is contained (NOLOGIN, expired,
  password hash cleared, no grants); final role removal remains externally
  blocked by missing ADMIN authority.

## Exact release sequence

1. Owner confirms the production project, launch scope, release artifact and
   change window.
2. DBA captures a fresh completed backup/recovery point and records rollback
   authority and restore evidence.
3. Approvers create checksum-tied A30/A31 records, and separately decide A32
   and A33 if those capabilities are in scope.
4. Run the read-only migration preflight against the confirmed target; apply
   only individually approved migrations in order, with postchecks and
   rollback evidence.
5. Deploy the reviewed Edge Function and configure the Pages proxy/origin with
   owner-approved secrets; verify no secret is browser-visible.
6. Configure Razorpay only if online payments are enabled; register the exact
   webhook URL/secret and run a controlled signed smoke test.
7. Run Auth, RLS, Storage, health, customer, provider, admin and payment smoke
   journeys against production; record results and rollback readiness.
8. Obtain explicit release approval, then perform DNS/Pages/native cutover in
   the approved window. Monitor and retain the rollback path.

Until these steps have fresh evidence and explicit approvals, production is
**NO-GO** and hosted verified remains **0**.

## Final blocker-closure update — 2026-12-15

Current local validators were rerun without changing production state:

- Route coverage generator: **PASS**, 287 mapped / 219 locally verified / 62
  pending / 6 intentionally disabled / 0 hosted verified.
- `scripts/provider-config-preflight.mjs`: transactional email **PASS**;
  Google OAuth, Google Maps and Razorpay **NOT_CONFIGURED**.
- `scripts/check-release-readiness.mjs`: **12 passed, 1 externally blocked**;
  the GitHub release environment cannot be queried outside approved CI.
- `scripts/validate-migration-approval.mjs`: correctly **REFUSED** without a
  migration-specific approval request; no hosted connection was opened.

No reproducible local release defect was found and no local remediation was
necessary in this closure pass. The external blockers below remain open.

Phase 2 preparation is recorded in:

- `docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md`
- `docs/release/BOOKOURSPACE_PRODUCTION_CUTOVER_RUNBOOK.md`

These documents prepare, but do not authorize, hosted migrations, role removal,
credential changes, Edge/Pages deployment, payment activity or DNS cutover.

Phase 3 owner decisions and the ordered execution checklist are consolidated in
`docs/release/BOOKOURSPACE_OWNER_DECISION_SHEET.md`. The approval register now
uses the explicit states `OWNER_DECISION_REQUIRED`, `BLOCKED_EXTERNAL`,
`VERIFIED_COMPLETE`, `APPROVED` and `REJECTED`; no mandatory row is currently
`VERIFIED_COMPLETE` for production cutover.

## Evidence references

- `docs/release/evidence/no-gcp/edge-rpc-coverage.json`
- `docs/release/BOOKOURSPACE_AUTONOMOUS_EXECUTION_TRACKER.md`
- `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`
- `docs/release/BOOKOURSPACE_P0_16_PRODUCTION_MIGRATION_READINESS.md`
- `docs/release/BOOKOURSPACE_R6_EXECUTION_READINESS_REPORT.md`
- `supabase/MIGRATION_MANIFEST.json`

