# BookOurSpace — Production Owner Approval Register

## Approval model

No hosted, credential, migration, role, policy, payment, backup, or provider change may be executed without explicit owner approval documented here. Local code fixes and tests do not require approval.

## Pending approvals (all BLOCKED until approved)

| # | Change | Approver | Status |
|---|---|---|---|
| A1 | Hosted Supabase security SQL (RLS, privileges, SECURITY DEFINER, search paths) | Supabase owner | BLOCKED |
| A2 | Pending migration apply to production (88-migration plan) | Supabase owner + DBA | BLOCKED |
| A3 | Credential rotation (if incident evidence requires) | Provider owners | BLOCKED |
| A4 | Google OAuth production configuration | Google Cloud + Supabase owner | BLOCKED |
| A5 | Razorpay production configuration & webhook | Payment owner | BLOCKED |
| A6 | Email/SMS provider selection & config | Owner | BLOCKED |
| A7 | Maps API key restrictions & terms | Owner | BLOCKED |
| A8 | Push notification enrollment | Owner | BLOCKED |
| A9 | Backup/PITR enablement & restore drill | Supabase owner | BLOCKED |
| A10 | Android release signing & Play Store submission | Android release owner | BLOCKED |
| A11 | iOS release signing & App Store submission | iOS release owner | BLOCKED |
| A12 | GoDaddy/hosting deployment (out of current objective) | Web/hosting owner | NOT APPLICABLE (excluded) |

## Approved in this session

- R-1 — CHG-R1-20261206-01 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-06T20:45:00+05:30 — sha256 cbc7f2af4ee42631b47ac55b7d092ee4fb846a37bfba2b2a26a0c698259387e3 (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md).
- R-1 Change A — CHG-R1-20261207-02 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-06T22:30:00+05:30 — `REVOKE bos_recovery_readonly FROM postgres`, target obkfgxjzlscungkhbyvq, window 2026-12-07T09:00:00+05:30–2026-12-07T13:00:00+05:30 (closed without execution; expired — re-approval required), conditional on fresh membership evidence and separate execution confirmation (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md §7).
- R-1 Change B — CHG-R1-20261207-03 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-06T22:30:00+05:30 — broader `extensions` PUBLIC-USAGE revoke, sha256 3c09a246c533d53dba72a154ad6e74d5cf6f25b0ca1e5feb9b81da51e1b79a0a, target obkfgxjzlscungkhbyvq, window 2026-12-07T09:00:00+05:30–2026-12-07T13:00:00+05:30 (closed without execution; expired — re-approval required), executing only the pinned revision artifact (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md §8).
- R-2 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-06T22:30:00+05:30 — decision `C` (provider physical-only recovery; review 2027-03-06; authorizes no hosted operation) (record: docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md).
- R-5 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-06T22:30:00+05:30 — `ACCEPT_DAILY_RPO`, 24 hours, PITR not approved, review 2027-03-06, recovery claim conditional on R-3 (record: docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md).

## Local work performed without approval (allowed)

- Documentation deliverables created.
- No code changes made beyond existing worktree state; no commits/pushes/resets.

## Verdict

**BLOCKED** — all production-affecting changes await explicit owner approval.- R-1 Change A — CHG-R1-20261208-04 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-07T23:55:00+05:30 — fresh membership containment, sha256 f6f59f89adacdb937a245a254756ce1a7235e694a08478559af5a5279d3303dd, target obkfgxjzlscungkhbyvq, window 2026-12-08T09:00:00+05:30–2026-12-08T13:00:00+05:30, conditional on fresh Gate 1 evidence, verifier/rollback owner, hosted authorization and separate execution confirmation (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md §10).
- R-1 Change B — CHG-R1-20261208-05 — APPROVED by Thodeti Narendra Babu — Owner on 2026-12-07T23:55:00+05:30 — fresh broader `extensions` PUBLIC-USAGE revoke, sha256 44454be5a7f7d9ff151822ed3433280c9066aa4bdd2e21a967e3527c93a224b9, target obkfgxjzlscungkhbyvq, window 2026-12-08T09:00:00+05:30–2026-12-08T13:00:00+05:30, conditional on fresh Gate 1, hosted authorization and separate execution confirmation (record: docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md §11).

---

## Phase 66 — repository remediation (2026-12-12)

**Repository status:** CONDITIONALLY READY. All locally actionable defects found in Phase
66 were fixed and tested; the full report is
`docs/release/BOOKOURSPACE_PHASE66_COMPLETE_REMEDIATION_REPORT.md`. The readiness matrix is
`docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MATRIX.md`; owner decisions are in
`docs/release/BOOKOURSPACE_PHASE66_OWNER_DECISION_REGISTER.md`; administrator actions are in
`docs/release/BOOKOURSPACE_PHASE66_OWNER_HANDOFFS.md`.

**No approval below is granted by that work.** Phase 66 performed no hosted connection,
SQL, migration apply, restore, credential rotation, deployment, signing or Play
publication.

### New approvals required by Phase 66

| # | Change | Approver | Status |
|---|---|---|---|
| A13 | Apply `20261206120000_guard_booking_money_columns.sql` | Supabase owner + DBA | BLOCKED — per-migration approval required |
| A14 | Apply `20261206130000_pg_partial_refund_settlement.sql` | Supabase owner + DBA | BLOCKED — per-migration approval required |
| A15 | Apply `20261206140000_bound_refund_and_claim_amounts.sql` | Supabase owner + DBA | BLOCKED — per-migration approval required |
| A16 | Confirm production-only Supabase architecture and reject local/prod sharing | Supabase owner | BLOCKED — owner confirmation |
| A17 | Accept that legacy browser booking sync no longer writes `public.bookings` directly | Product/Backend | BLOCKED — product confirmation |
| A18 | Provision GitHub `android-release` environment, reviewers, 4 public variables and 5 signing secrets | GitHub admin + keystore owner | BLOCKED — external |
| A19 | Approve the signed-AAB run (`publish=false`, versionCode/versionName) | Release owner | BLOCKED — external |
| A20 | Play internal-testing declarations, testers and validation | Play Console admin | BLOCKED — external |
| A21 | Decide `verify-full` TLS enforcement and pin the CA into the runtime image | Owner/DBA | OPEN — owner decision |
| A22 | Decide HttpOnly session cookie, server phone OTP, capture-after-cancellation policy | Security/Product/Finance | OPEN — owner decisions |

### Phase 66 verdict

**CONDITIONALLY READY** — repository remediation complete; activation blocked only by the
named external gates above. Production traffic remains **NO-GO** until A13–A21 are
approved and evidenced.

---

## Phase 67 — final commit and readiness (2026-12-13)

Phase 66/67 repository work is committed locally in `c4f8c70`, `78c96cb`, `aeafe45` and
`8972508`, plus the documentation commit `09527c4` and the Phase 67 report commit. **No push or merge was performed.** Phase 67 added two
hardening changes: local development sign-in and the demo-session route now reject
proxy-forwarded requests, and the demo-session route is enabled only in
`NODE_ENV=development|test`.

No hosted connection, SQL, migration apply, restore, credential rotation, deployment,
signing or Play publication was performed. All Phase 66 approvals A13–A22 remain in force
as **BLOCKED/OPEN** and are the only remaining activation gates. The final Phase 67
report is `docs/release/BOOKOURSPACE_PHASE67_FINAL_PRODUCTION_READINESS_REPORT.md`.

**Phase 67 verdict:** **CONDITIONALLY READY** — repository complete; production traffic
remains **NO-GO** until the external gates are evidenced.

---

## Phase 68 — zero-blocker repository closure (2026-12-13)

**Repository status:** CONDITIONALLY READY. Phase 68 closed the remaining Chromium
failures, added two security hardening changes and re-verified the pending migration
package. Full report:
`docs/release/BOOKOURSPACE_PHASE68_ZERO_BLOCKER_CLOSURE_REPORT.md`.
Release range review: `docs/release/BOOKOURSPACE_PHASE68_RELEASE_RANGE_REVIEW.md`.
Decision register: `docs/release/BOOKOURSPACE_PHASE66_OWNER_DECISION_REGISTER.md` §E.
Handoffs: `docs/release/BOOKOURSPACE_PHASE66_OWNER_HANDOFFS.md` §7.

**No approval below is granted by that work.** Phase 68 performed no hosted connection,
SQL, migration apply, restore, credential rotation, deployment, signing or Play
publication, and no push/merge.

- **Production designation** — APPROVED by Thodeti Narendra Babu (Owner) on 2026-12-13 via direct owner instruction — `obkfgxjzlscungkhbyvq` (“React”, ap-south-1) is the **authoritative production Supabase project and identity** for this release. Read access and health were independently verified (`ACTIVE_HEALTHY`, PostgreSQL 17.11); owner signature line for the deployment change ticket remains open (A28).
- **Hosted migration window** — EXECUTED under direct owner instruction on 2026-12-13T13:19–13:21Z — all **13 reviewed pending migrations** applied to `obkfgxjzlscungkhbyvq` after a rehearsal on a logical production replica; one transaction per file with lock/statement timeouts; ledger rows recorded after commit; hosted ledger now **98 = baseline + 97**, pending 0. A stale `pg_dump` idle transaction was terminated to clear a lock. Formal change-ticket ID remains pending (A28).
- **PITR decision (R-5) reaffirmed** — APPROVED by Thodeti Narendra Babu (Owner) on 2026-12-13 — `ACCEPT_DAILY_RPO` remains in force; PITR is **not** purchased. Current evidence: 8 completed daily physical backups, WAL-G healthy, and an isolated logical restore rehearsal with identical row counts on all 92 tables.
- **Android release signing** — EXECUTED under direct owner instruction on 2026-12-13 — new 4096-bit upload key generated (no prior Play upload certificate existed), `android-release` environment created with branch policies (`main`, tag `v*`) and a 5-minute wait timer, five signing secrets and three public variables provisioned, and a signed AAB produced (`versionCode 10`, certificate `d149dcec…6480`). Required reviewers and `VITE_NATIVE_API_ORIGIN` remain open (A25).
- **Protected Android signing workflow** — VERIFIED under direct owner instruction on 2026-12-13 — `release/phase68-candidate` was published (fast-forward; `main` untouched) and the protected workflow ran successfully (`49123555044`): release gates passed, signing secrets materialized, Java 21 bundle built, bundletool metadata and certificate verified, artifact uploaded. Temporary scaffolding was removed afterwards. Three CI/release-integrity defects were fixed: a required source file hidden by `.git/info/exclude`, PostgreSQL 17 client provisioning, and JDK 25 vs Gradle 8.14.3.
- **Login-role incident (A3)** — credential neutralized under direct owner instruction on 2026-12-13 — `cli_login_postgres` is NOLOGIN, expired, owns no objects, has no grants, and its **password hash was set to NULL**. The role and its `postgres` membership still exist because the available `postgres` connection lacks the ADMIN option required to drop the role; removal needs `supabase_admin` (A29).

### Owner decisions recorded 2026-12-13 (post-verification)

- **GitHub reviewers:** deferred. The owner accepted the `android-release` environment with deployment branch policies (`main`, tag `v*`) and a 5-minute wait timer; required reviewers stay open until a second GitHub account exists (A25/O68-14).
- **Play internal testing:** deferred. No Play service-account credentials were provided; the signed AAB, certificate and the ready automation (`scripts/play-internal-release.mjs`) are waiting (A26/O68-19).
- **Production deployment:** owner-executed. No target/window/ticket or production `VITE_NATIVE_API_ORIGIN` was provided; the owner accepted the prepared deployment and rollback runbook (`docs/release/BOOKOURSPACE_PHASE68_DEPLOYMENT_RUNBOOK.md`) (A28/O68-20).
- **Production identity:** `obkfgxjzlscungkhbyvq` (“React”, ap-south-1) is recorded as the authoritative production project per the owner’s 2026-12-13 instruction; the formal change-ticket signature remains part of A28.

### New approvals required by Phase 68

| # | Change | Approver | Status |
|---|---|---|---|
| A23 | Applied `20261206120000_guard_booking_money_columns.sql` (PUBLIC revoke hash `1ff90edf…5994`) | Supabase owner + DBA | **APPLIED** 2026-12-13 and postflight-verified |
| A24 | Designate the approved release commit range and publication target | Owner / Tech lead | BLOCKED — 93-commit range still requires a decision (no push authorized) |
| A25 | GitHub `android-release` environment, reviewers and signing secrets | GitHub admin + keystore owner | **PARTIAL PASS** — environment + branch policies + wait timer + 5 secrets + 3 variables; **protected workflow verified end-to-end (run 49123555044)**, CI artifact certificate `d149dcec…6480`; required reviewers (second account) and production `VITE_NATIVE_API_ORIGIN` still open |
| A26 | Play Console internal-testing declarations and tester validation | Play Console admin | BLOCKED — no Play Console access |
| A27 | Hosted RLS/Storage/RPC/migration/incident/backup evidence and restore rehearsal | Supabase owner/DBA | **VERIFIED** 2026-12-13 — see `docs/release/BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md` |
| A28 | Production change ticket, window, smoke tests and rollback authority | Production owner | BLOCKED — no deployment target/ticket |
| A29 | Drop `cli_login_postgres` and its `postgres` membership (password already NULL; NOLOGIN/expired; needs `supabase_admin` ADMIN option) | Security owner / Supabase admin | BLOCKED — available credentials lack ADMIN option |

### Phase 69 final verification (2026-12-13)

- **PITR / backups:** decision `R-5 ACCEPT_DAILY_RPO` remains APPROVED and closed; PITR stays
  disabled. Verified 8/8 completed daily backups, 7,970 WAL segments archived with 0 failures, and
  a successful logical restore rehearsal. RPO ≤ 24 h; RTO provider-assisted and not timed
  end-to-end. Not reopened.
- **A29 role cleanup:** blocked on a `supabase_admin` (superuser) connection, which is not present
  on this machine. `cli_login_postgres` currently has no password, no LOGIN, no expiry grant, no
  owned objects, no grants and no policy references; only the inert role row and its `postgres`
  membership remain. Exact SQL is recorded in the Phase 69 report §4.1.
- **Production API origin:** no deployed application API exists publicly (`https://bookourspace.com`
  and `www` serve a static landing page; `/api/health` → 404). `VITE_NATIVE_API_ORIGIN` was **not**
  guessed and remains unset.
- **Android:** protected workflow run `49123555044` remains the verified success; CI artifact
  re-verified (SHA-256 `c72cc89f…40ce`, certificate `d149dcec…6480`, version 10/1.0.10). The
  existing upload certificate was preserved; no new key generated.
- **Play / deployment:** no Play credentials and no deployment target/window/ticket were provided;
  no upload or deployment was performed.
- **Validation:** clean `npm ci`, tsc/lint/build/audit, 1002/1003 tests (1 environment skip), full
  Chromium suite, bundle secret scan, 438-commit gitleaks, migration manifest/validator, hosted
  parity, and release-readiness 12 PASS / 1 fail-closed BLOCKED.

### Phase 68 verdict

**CONDITIONALLY READY** — repository complete, hosted schema security and migration parity
verified, the 13-file migration window applied, backups and a restore rehearsal evidenced, and a
signed Android artifact produced. Production traffic remains **NO-GO** until A24–A29 are closed
(release range, reviewer/origin, Play, deployment, role removal).

### New approvals required by P0.4/P0.3 follow-up (2026-12-14)

| # | Change | Approver | Status |
|---|---|---|---|
| A30 | Apply `20261214120000_service_booking_transition_rpc.sql` (audit columns, helper, actor-bound transition RPC, grants) — sha256 `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` | Supabase owner + DBA | **BLOCKED — owner approval required; local/disposable rehearsal only** |
| A31 | Apply `20261214130000_legacy_payment_ledger_rpc.sql` (new additive legacy payment ledger tables, append-only event/audit rules, service-role-only RPCs, rollback) — sha256 `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` | Supabase owner + DBA | **BLOCKED — owner approval required; local/disposable rehearsal only** |
| A32 | Approve any explicit legacy JSON payment-record backfill into the new ledger (records are not migrated automatically) | Owner / Finance | **BLOCKED — owner decision required** |
| A33 | Rewire `/api/payments/razorpay/webhook`, `/api/payments/webhook*` and `/api/payments/verify-upi` from the legacy JSON store to reviewed RPCs | Backend owner + Finance | **BLOCKED — separate cutover approval required** |

No hosted migration, backfill, endpoint cutover, deployment, credential or DNS change was performed
for A30–A33. Production remains **NO-GO**; hosted verified remains **0**.
