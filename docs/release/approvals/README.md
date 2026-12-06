# Owner approval records — R-1 … R-5 (+ R-6 package)

Canonical, owner-completion records for the recorded decisions that gate execution.
**No value in these files is approved until the owner fills it in and records the matching
entry in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`.** Status legend:
`PREPARED` → `APPROVED` → `EXECUTED` → `VERIFIED`.

| ID | Decision needed | Canonical record | Current status | Gate it opens when APPROVED |
|---|---|---|---|---|
| **R-1** | Revoke-only ACL remediation (16 `auth.*` SELECT grants, 2 default-privilege rows, `extensions` USAGE) | `docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md` | **BLOCKED — postcheck failed; no changes persisted.** Change A (`CHG-R1-20261207-02`, conditional) and Change B (`CHG-R1-20261207-03`, pinned revised SQL) approved 2026-12-06; execution not confirmed | Change A needs fresh membership evidence; Change B executes only the pinned revision artifact, after Gate 1 and separate confirmation |
| **R-2** | RLS recovery strategy: C (physical-only, recommended) / A2 (dedicated bypass dump role) / other | `docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md` | **APPROVED — decision `C`** (2026-12-06; decision only, review 2027-03-06) | Selects the recovery path used by R-3; does not itself authorize any hosted change |
| **R-3** | Disposable PostgreSQL 17 restore rehearsal (approval ref, recovery point, target, data handling, cleanup) | `docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md` | **PREPARED / AWAITING** | Rehearsal execution on a disposable target only |
| **R-4** | `cli_login_postgres` Support case submission + disposition record | `docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md` | **PREPARED / AWAITING** | Owner submission of the investigation-only case; no role change by the agent |
| **R-5** | WAL-G RPO acceptance **or** PITR approval | `docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md` | **APPROVED — `ACCEPT_DAILY_RPO`, 24 h** (2026-12-06; PITR not approved; review 2027-03-06) | Records the accepted recovery window; PITR remains a separate change |
| **R-6** | Per-migration apply approvals (9 pending) | Owner packet R-6 section + `docs/release/approvals/R-6-migration-approvals.json` (owner-created; machine-checked) | Coverage **VERIFIED as preparation** (9/9); no apply approval | Individual migration applies, only after recovery evidence + certifying `PASS:`; enforced by `scripts/validate-migration-approval.mjs` on the installer `--apply` path |

## Recording rules

1. Complete the record file **and** add the matching entry to
   `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` under “Approved in this session”.
2. A blank, partial, or contradictory record is **not approval**; execution stops.
3. Do not infer approval from chat, plans, or prepared documents.
4. The agent validates the relevant record against current pinned evidence before acting and
   stops on any mismatch.

## Evidence references shared by these records

- Project: `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`).
- Migration manifest: 93/93 verified; 9 pending; recovery coverage 9/9 documented.
- Recovery-role ACL drift: 16 auth relation grants; 2 auth/storage default-privilege rows;
  `extensions` USAGE true; public 92/92 readable, 0 writes.
- WAL-G: `walg_enabled=true`, `pitr_enabled=false`, 8/8 `COMPLETED`, newest
  `2026-12-05T02:38:54.272Z`, oldest `2026-11-28T02:38:55.457Z`.
- RLS: 102 tables with RLS; 100 not readable by the `NOBYPASSRLS` recovery role.
- `cli_login_postgres`: `NOLOGIN`, expired `2026-12-05T06:07:49Z`, member of `postgres`
  (`SET=true`, `ADMIN=false`, grantor `supabase_admin`), no active sessions.
