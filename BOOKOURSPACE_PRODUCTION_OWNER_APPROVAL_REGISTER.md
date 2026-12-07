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
