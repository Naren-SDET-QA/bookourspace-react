# R-2 approval record — RLS recovery strategy decision

| | |
|---|---|
| **Record status** | **APPROVED — owner-completed (decision only; authorizes no hosted operation, dump, role/grant change, restore or PITR).** |
| Decision | How a complete recovery artifact is produced for `obkfgxjzlscungkhbyvq` |
| Evidence | `docs/recovery/BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md`; `docs/release/evidence/hosted-readonly/20261205T212000Z/` |
| Target | `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`) |

**Status ladder:** `PREPARED` → (owner records the decision below) → `APPROVED`. This
record is at **APPROVED** (decision only). R-2 authorizes no operation, so there is no
`EXECUTED` step; `VERIFIED` applies only to the recorded decision, never to a hosted change.

**Execution dependency:** none to record this decision, and no hosted action may follow from
it. It must be `APPROVED` before the R-3 rehearsal method can be selected (R-3 field 3 is
the path this decision names), before any R-A2 role/credential approval is drafted, and
before any claim of a complete logical recovery artifact is made.

## Context (verified)

`public` + `storage` contain 102 RLS-enabled tables; 100 are not readable by
`bos_recovery_readonly` because it is `NOBYPASSRLS`, and a `row_security=off`/`pg_dump`
probe fails. No complete logical dump is possible from the current assessment role.

## Options

| Option | Meaning | Safety / cost |
|---|---|---|
| **C (recommended)** | Physical-only recovery: rely on provider WAL-G backups and provider-supported restore into a disposable project; keep `bos_recovery_readonly` assessment-only | Zero new privilege; provider-supported path; no local logical artifact; no selective restore |
| **A2** | Dedicated `bos_backup_dump` role with `BYPASSRLS`, SELECT on `public`/`storage` only, no `auth` USAGE, short-lived credential | Bounded read-elevation; enables logical dump/local PG17 rehearsal; needs new role/grants approval + credential workflow |
| **A1** | Grant `BYPASSRLS` to the existing assessment role | Not recommended: couples assessment identity to full-data read |
| **B** | Per-table SELECT policies for the recovery role (~100 objects) | Not recommended: permanent policy surface and recurring drift |

## Owner completion fields (all required)

| # | Field | Owner entry |
|---|---|---|
| 1 | Decision (`C` / `A2` / `other`, named) | **`C`** — provider physical-only restore |
| 2 | Approver name and role | Thodeti Narendra Babu — Owner |
| 3 | Decision date/time (ISO 8601 + timezone) | `2026-12-06T22:30:00+05:30` |
| 4 | Rationale / conditions | Provider WAL-G physical backups remain the canonical recovery strategy; keep `bos_recovery_readonly` assessment-only with no new role or privilege. R-3 still requires its own approval and a disposable target. This decision does not authorize a dump, restore, role/grant change or PITR change. |
| 5 | Review or expiry date | `2027-03-06` |

## Confirmations (owner ticks each)

| # | Confirmation | Owner |
|---|---|---|
| 6 | I understand this decision does **not** itself authorize a restore, dump, role/grant change, migration or PITR change | ☑ |
| 7 | If **C**: I approve the provider physical-restore path as the canonical recovery strategy; R-3 still requires its own approval | ☑ |
| 8 | If **A2**: I understand a new role plus grants and a credential workflow need separate approvals before any dump | n/a — **C** selected |
| 9 | I confirm the option selected is consistent with the approved data scope (`public` + `storage`; `auth` out of scope) | ☑ |

## Recording

Complete this file and add the matching entry to
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`. Blank/partial means **not approved**.
