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

### New approvals required by Phase 68

| # | Change | Approver | Status |
|---|---|---|---|
| A23 | Re-approve the updated `20261206120000_guard_booking_money_columns.sql` hash `1ff90edf3d372a97b9fd6d08bdd719a375aab375bb0b51cd66367240858c5994` (adds the PUBLIC revoke) | Supabase owner + DBA | BLOCKED — file still unapplied |
| A24 | Designate the approved release commit range and publication target | Owner / Tech lead | BLOCKED — 85-commit range requires a decision |
| A25 | Create the GitHub `android-release` environment, reviewers and five signing secrets | GitHub admin + keystore owner | BLOCKED — verified absent on 2026-12-13 |
| A26 | Play Console internal-testing declarations and tester validation | Play Console admin | BLOCKED — external |
| A27 | Hosted RLS/Storage/RPC/migration/incident/backup evidence and restore rehearsal | Supabase owner/DBA | BLOCKED — no authorized hosted access |
| A28 | Production change ticket, window, smoke tests and rollback authority | Production owner | BLOCKED — external |

### Phase 68 verdict

**CONDITIONALLY READY** — repository complete; production traffic remains **NO-GO** until
A23–A28 are approved and evidenced.
