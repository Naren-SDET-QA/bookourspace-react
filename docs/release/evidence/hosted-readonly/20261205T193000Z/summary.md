# Execution gate 1 — approval check and before-state (2026-12-05T13:57Z)

Scope: determine whether owner approvals are recorded before any hosted change.
All actions read-only. **No hosted write, grant, policy, role change, PITR change, dump,
restore, migration or deployment was performed.**

| File | Contents |
|---|---|
| `approval-gate-check.txt` | C1–C12 approval-presence checks with exit codes; all exit 0, every result shows no recorded approval |
| `before-state-for-approval.txt` | Role/ACL/membership state, hosted ledger 85 rows, WAL-G 8/8 COMPLETED + PITR disabled (catalog queries exit 0) |
| `preflight-before-remediation.txt` | Certifying preflight **exit 2**: blocked at the 16 auth-relation ACL gate |

## Gate result

- No owner approval recorded (register: "None"; no APPROVED decision; no approval dir;
  `BOS_RESTORE_APPROVAL_REF` unset).
- Execution stopped before hosted changes, as required.
- Exact approval requests R-1…R-6: `docs/release/BOOKOURSPACE_OWNER_APPROVAL_REQUESTS_20261205.md`.

## Hosted before/after

Before captured (16 auth relation grants, 2 auth/storage default grants, `extensions` USAGE,
public 92/92 readable, 0 writes, role attributes unchanged, ledger 85, WAL-G 8/8, PITR off).
After: N/A — no change was executed.

## Test / restore

No application tests were re-run (no code change); no restore/rehearsal was executed.
Prepared SQL and the rehearsal harness remain prepared and are not marked executed.
Verdict: NO-GO.

## Phase 1 update — R-1 approval record prepared (2026-12-05T14:05Z)

- Re-checked approvals: still none (register "None"; no APPROVED decision).
- Prepared the owner-completion record: `docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md`
  (status PREPARED — AWAITING OWNER; SQL SHA-256 `cbc7f2af…87e3`; before-state SHA-256 `39784dde…945a`).
- Phase 2 (execute R-1) did not start. No hosted change. Evidence: `phase1-r1-approval-preparation.txt` (checks A1–A6, exit codes as shown).
