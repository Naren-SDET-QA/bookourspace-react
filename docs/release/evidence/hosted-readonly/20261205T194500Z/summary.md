# R-1 execution attempt #2 — Gate 1 validation (2026-12-05T14:13Z)

Claim under test: "the owner has completed and recorded the R-1 approval."
Result: **FAIL — STOP. R-1 not executed.**

| File | Contents |
|---|---|
| `r1-gate1-recheck-2.txt` | Checks C1–C10 with exit codes, sign-off search, pinned hashes, target identity, live ACL before-state |

## Verified results

| Item | Result |
|---|---|
| R-1 record status | PREPARED — AWAITING OWNER; fields 0/6, confirmations unticked (mtime unchanged 19:35) |
| Approval register | "None. No restricted operation was performed." (mtime unchanged 2026-12-03) |
| Signed artifact / approver / change ref | none found |
| Pinned SQL SHA-256 | matches `cbc7f2af…87e3` |
| Pinned before-state SHA-256 | matches `39784dde…945a` |
| Target `obkfgxjzlscungkhbyvq` | VERIFIED (React, ap-south-1, PG 17.11.0.011) |
| Live ACL before-state | UNCHANGED — 16 auth grants, 2 outer defaults, extensions USAGE, 92/92 public readable, 0 writes, role LOGIN, 0 memberships |
| Execution | **not performed** |
| Hosted writes | **0** |

Prerequisites passed; approval gate failed. No values were fabricated. Verdict: NO-GO.

## Attempt #3 update — 2026-12-05T14:18Z

Re-validated the declared sign-off: record/register byte-for-byte unchanged (record
PREPARED/AWAITING, 0/6 fields, confirmations unticked, mtime 19:35; register "None",
mtime 2026-12-03); no signed artifact. Pinned hashes, target identity and live ACL
before-state all still match (no drift). **Execution not performed; 0 hosted writes.**
Evidence: `r1-gate1-recheck-3.txt`. Verdict: FAIL — STOP / NO-GO.
