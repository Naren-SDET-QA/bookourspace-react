# BookOurSpace — prioritised execution backlog

Date: 2026-12-05 (Asia/Kolkata) · Project `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`)
Canonical verdict: **NO-GO** until a restore is rehearsed and proven.
Evidence root: `docs/release/evidence/hosted-readonly/` (`20261205T123752Z`, `20261205T183000Z`, `20261205T190000Z`)
Rules in force: no hosted write, grant, policy, role change, PITR change, restore or deployment without explicit recorded approval. This pass performed **read-only** inspection only.

Status legend: **VERIFIED** · **READY (approval-gated)** · **DECISION REQUIRED** · **BLOCKED** · **NOT STARTED**

## CURRENT STATE — 2026-12-06 (supersedes stale gate lines in the dated history below)

- **R-1:** **APPROVED** original (`CHG-R1-20261206-01`; execution failed the Phase C postcheck
  and rolled back: **APPROVED but BLOCKED, no changes persisted**) **plus** amendments approved
  2026-12-06: **Change A** `CHG-R1-20261207-02` (conditional `REVOKE bos_recovery_readonly FROM
  postgres`) and **Change B** `CHG-R1-20261207-03` (pinned `extensions` PUBLIC-USAGE revision,
  SHA-256 `3c09a246…9a0a`), window `2026-12-07T09:00–13:00+05:30`; **no execution confirmed**.
- **R-2:** **APPROVED — decision `C`** (provider physical-only; review 2027-03-06).
  **R-3:** still `PREPARED` (target/recovery point/window absent). **R-5:** **APPROVED —
  `ACCEPT_DAILY_RPO`, 24 hours** (PITR not approved; review 2027-03-06). **R-4:** `PREPARED`.
  **R-6:** preparation only (9/9 coverage; no apply approval). **Hosted authorization:** BLOCKED —
  no authorized identities or target approval; no connection opened.
- **Verdict: NO-GO.** Authoritative status:
  [`BOOKOURSPACE_FINAL_PRODUCTION_BLOCKER_CLOSURE.md`](<../../BOOKOURSPACE_FINAL_PRODUCTION_BLOCKER_CLOSURE.md>)
  §Current state. Outstanding actions:
  [`BOOKOURSPACE_OWNER_DBA_PROVIDER_ACTION_REGISTER.md`](<BOOKOURSPACE_OWNER_DBA_PROVIDER_ACTION_REGISTER.md>).

Sections below are dated historical records from 2026-12-05; statements such as "no approval
recorded", "register still says None" or "R-1 PREPARED" describe that earlier pass and are
superseded by this banner.

## Execution gate 1 — STOPPED: no approval recorded (2026-12-05T13:57Z)

Read-only approval-presence checks C1–C12 (see
`docs/release/evidence/hosted-readonly/20261205T193000Z/approval-gate-check.txt`): all
commands exited 0, and every result shows **no recorded owner approval** — the approval
register still says "None", no `APPROVED` decision exists, and
`BOS_RESTORE_APPROVAL_REF` is unset. The certifying preflight currently exits `2` at the
auth-ACL gate; the hosted before-state is captured in
`before-state-for-approval.txt`. **No hosted change was executed and execution stopped at
the gate.** Exact approval requests (R-1…R-6) with the required fields:
[`docs/release/BOOKOURSPACE_OWNER_APPROVAL_REQUESTS_20261205.md`](<BOOKOURSPACE_OWNER_APPROVAL_REQUESTS_20261205.md>).

**Phase 1 update (2026-12-05 19:35 IST):** approvals re-checked — still none. The R-1
completion record is prepared for owner review at
[`docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md`](<approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md>)
with status **PREPARED — AWAITING OWNER COMPLETION**. Missing owner fields: Decision, Change
reference, Approver, Date/time, Execution window, Conditions/exclusions, plus safety
confirmations 7–12. Execution remains stopped; no hosted change was made.

**R-1 execution re-check (2026-12-05 19:40 IST):** Gate 1 **FAILED** — the R-1 record
still reads PREPARED/AWAITING (6/6 owner fields blank, confirmations unticked) and the
approval register still records no approval. Target ID, approved SQL SHA-256, before-state
evidence SHA-256 and hosted before-state all matched; **no execution occurred, 0 hosted
writes**. Evidence: `docs/release/evidence/hosted-readonly/20261205T194000Z/r1-gate1-recheck.txt`.

**R-1 execution attempt #2 (2026-12-05 19:46 IST):** still **FAIL — STOP**. The record
remains PREPARED/AWAITING (0/6 fields, confirmations unticked, mtime unchanged 19:35); the
register still records "None" (mtime Dec 3). Target ID, SQL SHA-256, before-state SHA-256
and live ACL before-state all matched (no drift). **Execution not performed, 0 hosted
writes.** Evidence: `docs/release/evidence/hosted-readonly/20261205T194500Z/r1-gate1-recheck-2.txt`.

**R-1 final execution attempt #3 (2026-12-05 19:49 IST):** re-validated — record still
PREPARED/AWAITING (0/6 fields, confirmations unticked, unchanged mtime 19:35), register
still "None", no signed artifact. Hashes, target and live ACL state still match. **No
execution, 0 hosted writes, STOP.** Evidence:
`docs/release/evidence/hosted-readonly/20261205T194500Z/r1-gate1-recheck-3.txt`.

**Status verification (2026-12-05 21:05 IST):** R-6 rollback/recovery coverage was
**VERIFIED as preparation** (2 rollback SQL + 6 forward-only plans = 8/8 at that time).
Migration manifest **PASS**; approval state unchanged (R-1 PREPARED/0-of-6; register
"None"; R-2/R-3/R-5 unrecorded; R-4 no case id); hosted state unchanged → no hosted writes.
Evidence: `docs/release/evidence/hosted-readonly/20261205T210000Z/`.

**Input change and correction (2026-12-05 21:20 IST):** a 9th pending migration
`20261205124500_stay_confirm_booking_revoke_authenticated.sql` was added and
`20261205123000` bytes changed. Re-verified: manifest now **93/93**, pending set now **9**,
coverage **9/9** (2 rollback SQL + 7 forward-only plans; R-6 row added for the new
revoke). Found and fixed two concrete defects: the owner runbook pinned the stale
`20261205123000` hash (`3d763a…` → now `1af577…`, and the revoke hash added), and
`validate_pending_production_migrations.sh` covered only 6 of 9 pending files (now all 9,
with grant/revoke/search-path assertions and a portable SHA-256 fallback for Linux CI).
CI now runs the migration/recovery gates; regression tests added:
`tests/pending-package-consistency.test.mjs` and `tests/ci-release-gate-contract.test.mjs`.

**CI hardening pass (2026-12-05 21:30 IST):** fixed a secret-scan false negative
(gitleaks was narrowed to the latest commit; now full fetched history), replaced a
hardcoded ledger-evidence path with newest-evidence discovery, and added fail-closed
contract assertions. Validation: manifest 93/93 PASS; pending validator all 9 PASS;
preflight guard 49/49 PASS; regression tests **9/9 pass**; no hosted changes. No further
actionable local defects found; the single owner decision packet remains the existing
R-1…R-6 owner approval requests plus the R-1 record.

| Priority | Item | Status | Current evidence | Exact next action / owner decision |
|---|---|---|---|---|
| P0 | Recovery-role least-privilege remediation | **BLOCKED — execution postcheck failed; no changes persisted** | Record + register complete (CHG-R1-20261206-01); canonical R-1 validator exit 0; SQL hash `cbc7f2af…87e3` verified; window `2026-12-06T21:00+05:30 → 2026-12-07T01:00+05:30`; Gate 1 pre-check passed; execution aborted at Phase C postcheck (`extensions` USAGE inherited via PUBLIC); after-state unchanged; no REVOKEs persisted | Owner decision required: approve broader `REVOKE USAGE ON SCHEMA extensions FROM PUBLIC` after role-impact review, or approve a revised expected-state/postcheck |
| P0 | Rerun certifying preflight; require PASS | **BLOCKED** | Preflight defects fixed; current run passes identity/role/privilege gates and stops at the 16-grant auth-ACL gate; after remediation it will stop at the RLS-completeness gate (100 tables) | Depends on P0 remediation + P0 RLS decision; `PASS:` is mandatory before any dump/restore/migration |
| P0 | Physical-only recovery strategy | **DECISION REQUIRED** | [Decision brief](<../recovery/BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md>): C (physical provider restore) recommended; A2 fallback; B/A1 rejected | Owner records decision C (or A2) in the decision record |
| P0 | Disposable PostgreSQL 17 restore rehearsal | **READY (approval-gated)** | [Runbook](<../recovery/BOOKOURSPACE_DISPOSABLE_PG17_RESTORE_REHEARSAL_RUNBOOK.md>); harness requires `BOS_RESTORE_APPROVAL_REF`; tests 3 pass/1 skip; no restore executed | Owner supplies approval ref, recovery point, target, data-handling and window; then run path C or A2 |
| P0 | `cli_login_postgres` membership via Supabase Support | **BLOCKED (provider)** | Role `NOLOGIN`, expired `2026-12-05T06:07:49Z`, member of `postgres` (`SET=true`, `ADMIN=false`, grantor `supabase_admin`), no sessions; owner session cannot revoke (42501) | Owner submits investigation-only Support case per [provider plan](<../recovery/BOOKOURSPACE_CLI_LOGIN_POSTGRES_PROVIDER_ACTION.md>) and records case id/response |
| P0 | Accept WAL-G RPO or approve PITR | **DECISION REQUIRED** | `walg_enabled=true`, `pitr_enabled=false`, 8/8 physical backups `COMPLETED`, newest `2026-12-05T02:38:54Z` (~10 h at capture), oldest `2026-11-28`; RPO ≤ ~24 h | Owner accepts the daily window **or** approves PITR enablement as a separate change |
| P1 | Reconcile and apply approved pending migrations | **READY (coverage VERIFIED; apply blocked)** | Hosted ledger **85 rows** (incl. baseline), local manifest **93** verified (checksums), **9 pending**, 0 unexpected hosted rows; pending validator PASS (all 9 covered); **rollback/recovery coverage 9/9** (2 rollback SQL + 7 documented forward-only plans) | Owner approves recovery evidence first, then each migration individually; see pending list and R-6 recovery table |
| P1 | RLS / Storage / RPC / Edge Function / authorization verification | **BLOCKED — no authorized test identities/target approval** | Catalog still VERIFIED (92/92 RLS-on, 175 policies, 8 no-policy server-only; 3 buckets/8 policies; 215 functions/144 definer/0 missing `search_path`). **Runtime gate probe:** `run_hosted_rls_two_account.sh` → exit 2, `BLOCKED: Set BOS_HOSTED_RLS_APPROVED… No hosted connection was opened`; all `BOS_HOSTED_RLS_*` unset; no test-account config found. Evidence: `docs/release/evidence/hosted-readonly/20261206T214700Z/hosted-auth-gate-blocked.txt` | Owner must provide: exact target project + approval ref/window; role-separated accounts (anon, customer A/B, provider, active/inactive admin, super admin) with IDs/roles/status and approved token channel; read-only SQL/PostgREST capability acting as those identities; fixtures or separate fixture-creation approval; separate exact approval for any mutating test; R-6 migration baseline decision |
| P1 | Live Razorpay/payment and refund flows | **BLOCKED (provider evidence); local gate fixed** | Local env is test-mode (`rzp_test_`), `RAZORPAY_WEBHOOK_SECRET` unset. **Local fixes:** production runtime refuses test keys (`pgRazorpayReady`/`stayRazorpayReady`), matching provider preflight; Stay refund webhook event ids are keyed by the unique provider refund id; provider refund responses are validated for payment id, amount, INR currency and processed/pending status (pending is not marked refunded until the signed webhook); admin refund creation sends a stable per-intent Razorpay idempotency key so retries/concurrent requests cannot create a second refund; immediate admin settlement uses the same canonical `razorpay:stay:refund.processed:<refundId>` event id as the webhook, so the later webhook is an idempotent replay. Tests pass. | Owner supplies live console evidence and approved credentials; no provider call made |
| P1 | Google OAuth, Maps, email, SMS, push | **PARTIAL / BLOCKED** | Hosted Auth: Google **enabled** with provider-managed client id/secret (redirect allowlist unverified); **email provider disabled**, no SMTP; phone disabled, Twilio selected but no credentials; Maps key unset locally; no Firebase/FCM/APNs code | Owner confirms intended auth providers, Google redirect allowlist, Maps key restrictions, email sender, and the SMS/push include-or-defer decision |
| P1 | Production domain, DNS, TLS | **PARTIAL VERIFIED (API HTTPS redirect fixed locally)** | `bookourspace.com` + `www` resolve via Cloudflare (A/AAAA/NS); TLS cert valid (Google Trust Services WE1, 2026-10-09→2027-01-07); HTTPS 200; **HTTP also 200 (no forced HTTPS redirect)**; **no HSTS/CSP/X-Frame/X-Content-Type/Referrer-Policy headers observed**; `api.bookourspace.com` absent; origin hidden by proxy. **Local API fixes:** explicit `x-forwarded-proto: http` now 308-redirects to `APP_URL` HTTPS origin with health-probe exemptions; production `APP_URL` must be a canonical HTTPS origin (no credentials/path/query/fragment/custom port), enforced at startup and by the redirect middleware; tested. | Owner still fixes edge HTTPS redirect + security headers, records hosting origin/headers evidence, and confirms the canonical API hostname |
| P1 | Android/iOS production configuration and signed release | **BLOCKED (signing assets)** | Android `release` signingConfig references `keystoreProperties`, but no `android/key.properties`/keystore present; `applicationId com.bookourspace.app`, versionCode 1 / 1.0; iOS `CODE_SIGN_STYLE=Automatic`, no `DEVELOPMENT_TEAM`, no provisioning profile/p12, bundle id `com.bookourspace.app`, 1.0 | Owner supplies keystore/properties, Apple team/provisioning, store accounts; produce signed AAB/IPA and device smoke evidence |
| P2 | Booking, inventory, pricing, cancellation, session revocation end-to-end | **PARTIAL — local VERIFIED; hosted BLOCKED** | Booking/inventory/guest guard batch **13/13**; session/movie-inventory batch **15/15**; stay-filters via tsx **12/12**; two-instance PostgreSQL revocation harness **PASS**; no hosted synthetic-account end-to-end | Owner approves isolated hosted accounts/flows; repeat against the approved target, not `postgres` |
| P2 | Production inventory readiness and final launch sign-off | **BLOCKED** | Depends on every P0/P1 gate above; no production inventory/sign-off evidence exists | Owner sign-off only after restore is proven and P0/P1 gates close |

## Pending migrations (authoritative, 2026-12-05T13:45Z)

### Focused recovery-readiness delta — 2026-12-05

- Restore harness negative-path review: three guarded invocations exited `2`; shell syntax
  passed; no cluster or `pg_restore` was invoked. Required opt-in, local dump, approval
  reference, and cleanup/loopback safeguards are present.
- Migration package consistency corrected: filesystem inventory shows rollback files for
  `20261203050000` **and** `20261204120000`; the owner package now records both. The other
  seven pending versions have per-migration forward-only recovery plans in the owner package
  and still require individual approval.
- R-2/R-3/R-5 decisions remain unrecorded; no recovery or restore gate advanced.

Local manifest 93 migrations verified (unique versions + SHA-256). Hosted ledger 85 rows
including baseline `00000000000000`; the only hosted row absent locally is that baseline.
**9 local versions are pending:**

1. `20261129100000_application_session_revocations`
2. `20261130120000_advertisement_campaigns`
3. `20261201000000_pin_catalog_function_search_paths`
4. `20261203050000_gate_public_stay_quote_and_calendar` (repository rollback SQL exists)
5. `20261203120000_pin_business_helper_search_paths`
6. `20261204120000_ad_public_projection_security_invoker` (repository rollback SQL exists)
7. `20261205123000_stay_confirmation_grants_forward`
8. `20261205124500_stay_confirm_booking_revoke_authenticated`
9. `20261205140000_authenticated_rpc_search_path_conformance`

Earlier reports saying 5 or 12 pending are stale. Local validation re-run this pass:
`migration_manifest` PASS (baseline + 92, checksums), pending-migration validator PASS.
No apply was authorized or attempted.

## Executed in this pass (read-only only)

## Full remediation execution update — 2026-12-05 (Asia/Kolkata)

The current repository state was revalidated without hosted writes or other gated
operations. No new local defect was reproduced, so no application or migration bytes were
changed in this pass. The local gates passed: `npm test` (697 total / 696 passed / 0 failed /
1 skipped), `npm run lint`, `npm run build`, migration manifest and pending-migration
validation, local safety and recovery-preflight guards, and `git diff --check`.

Issue classification is explicit: local remediation is exhausted for the current state;
provider access is required for recovery, hosted integrations, hosting headers and signing
evidence; owner approval is required for R-1 through R-5 decisions and any hosted change;
production evidence is required for restore, certifying preflight, hosted parity, runtime
authorization, and live release gates. The NO-GO verdict is unchanged.

- Hosted migration ledger, RBAC/RLS/Storage/RPC catalogs, Edge Functions list, Auth config
  metadata (no secret values printed).
- Live DNS/TLS/HTTP header checks for `bookourspace.com` and `www.bookourspace.com`.
- Static provider/mobile configuration inventory (key names/presence only).
- Focused local P2 test batches and the local two-instance session-revocation harness.
- Approval-presence checks C1–C12, hosted before-state capture and a certifying-preflight
  run for the approval packet (all read-only; preflight exit 2 at the auth-ACL gate).
- No hosted write, grant, policy, role change, PITR change, dump, restore or deployment.

## Blocking order for GO

1. Restore is proven (owner approves path C/A2 + target + approval ref; rehearsal evidence archived).
2. P0 remediation executed and certifying preflight prints `PASS:`.
3. RLS decision recorded and its approved path in place.
4. `cli_login_postgres` incident disposition recorded.
5. P1 provider/domain/signing/migration gates close; P2 hosted end-to-end passes; final sign-off.
