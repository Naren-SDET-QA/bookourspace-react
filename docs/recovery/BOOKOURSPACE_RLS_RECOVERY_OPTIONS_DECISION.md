# RLS recovery options — decision brief

Date: 2026-12-05 (Asia/Kolkata)
Status: **DECISION REQUIRED — no change prepared for execution by this brief.**
Scope: how a complete recovery artifact can be produced for `obkfgxjzlscungkhbyvq`
(PostgreSQL 17.11, `ap-south-1`), given that `bos_recovery_readonly` is
`NOBYPASSRLS` and the schema is RLS-heavy.
Evidence: `docs/release/evidence/hosted-readonly/20261205T123752Z/role-privilege-verify.txt`,
`docs/release/evidence/hosted-readonly/20261205T183000Z/acl-inventory.txt`.

## 1. The proven constraint

- `public` + `storage` contain **102** tables with row-level security enabled.
- **100** of them have no SELECT-applicable policy for `bos_recovery_readonly`;
  only 2 have a policy the role can use.
- The role is deliberately `NOBYPASSRLS`. A `row_security = off` read probe fails with
  `query would be affected by row-level security policy for table "profiles"`.
- `pg_dump` runs with `row_security = off`; it will fail the same way on the 100 tables.
- Therefore **no complete logical dump can be produced by this role**, even after the
  auth-ACL cleanup. The role is currently usable only for catalog assessment.

The `logical_recovery_preflight.sh` gate already enforces this: it fails closed when any
in-scope RLS table is unreachable, and its guard suite explicitly rejects a `BYPASSRLS`
role. That is intentional for the assessment role, and it is why this decision cannot be
made inside the tooling.

## 2. Options

| # | Option | What changes | Security posture | Maintenance burden | Rehearsal / portability |
|---|---|---|---|---|---|
| **A1** | Grant `BYPASSRLS` to the existing `bos_recovery_readonly` | One role attribute + credential rotation; preflight gains an approved-bypass mode | Highest-risk variant: one role is both assessment and full-data dump identity; leaked credential reads all app rows (auth still blocked by missing schema USAGE) | Low | Full logical dump; local PG17 rehearsal possible |
| **A2** | Create a dedicated `bos_backup_dump` role with `BYPASSRLS`, SELECT on `public`/`storage` only, no `auth` USAGE, short-lived credential rotated per run | New role + grants + credential workflow + separate preflight profile | **Bounded**: BYPASSRLS applies only to tables it can already SELECT; separate credential and lifecycle from the assessment role; no write grants; auth remains unreachable | Medium (second role, rotate credential each dump) | Full logical dump; local PG17 rehearsal possible |
| **B** | Add SELECT policies for `bos_recovery_readonly` on ~100 tables | ~100 `CREATE POLICY` statements in a hosted migration; new RLS tables need new policies | No attribute elevation, but large permanent policy surface; every new RLS table silently drops from recovery until a policy is added (preflight then blocks, but the drift recurs) | High and repeating | Full logical dump only while policy coverage is complete |
| **C** | Physical-only recovery: rely on Supabase WAL-G physical backups and provider-supported restore into a disposable project | No database change; no new role or policy | **Safest**: zero privilege change; uses the provider's supported backup/restore path; credentials unchanged | Low; provider-owned | No local logical artifact; rehearsal is provider-executed into a disposable project; no selective/partial restore; no off-provider portability |

Current provider backup facts: `walg_enabled=true`, `pitr_enabled=false`, 8/8 physical
backups `COMPLETED`, oldest `2026-11-28T02:38:55Z`, newest `2026-12-05T02:38:54Z`,
so RPO is up to ~24 h and retention is ~8 days.

## 3. Recommendation

**Adopt Option C as the canonical production recovery strategy** and keep
`bos_recovery_readonly` as an assessment/catalog role only. Reasons:

1. It is the only option that adds **zero** privileged read capability and no new
   credentials or policies — the smallest security and operational change.
2. It uses the path Supabase itself supports and operates (WAL-G + provider restore),
   which is also the only path that can actually restore the managed `auth`/`storage`
   internals faithfully.
3. It removes the false expectation that a logical dump of a hosted Supabase project is
   the primary recovery artifact; the project's own documentation already says a
   faithful rehearsal needs a Supabase-hosted restore target.

**If the owner requires logical portability or a local PostgreSQL 17 rehearsal artifact**,
adopt **Option A2** (dedicated `bos_backup_dump` role with `BYPASSRLS`, SELECT on
`public` + `storage` only, no `auth` USAGE, short-lived credential) as a secondary,
separately approved path.

**Do not adopt B** at this scale, and **do not adopt A1**: both create lasting
privilege/policy surface, and A1 couples the assessment identity to a full-data read
capability. If A2 is approved, the preflight needs an explicit approved-bypass profile
(the current guard intentionally rejects `BYPASSRLS`).

## 4. Consequence for P0-3 (restore rehearsal)

| Choice | How the rehearsal is performed | Remaining approval |
|---|---|---|
| C (recommended) | Provider restores the newest WAL-G recovery point into a disposable, separately named project; verify PG 17.11, schema/RLS/table counts, storage object metadata, then delete the target | Provider restore request, disposable target, maintenance window, data-handling approval |
| A2 | `pg_dump -Fc` with the approved dump identity, then `supabase/recovery/logical_restore_rehearsal.sh` on a disposable local PG 17.11 cluster (harness is ready; `BOS_RESTORE_APPROVAL_REF` required) | New role + grants + credential approval, then rehearsal approval |
| B | Not recommended | — |

Either way, **P0-3 remains BLOCKED until the owner approves one path and a target**.
No restore was attempted; no role, policy or attribute was changed by this brief.

## 5. Acceptance criteria for the chosen option

- Fresh WAL-G recovery point recorded immediately before the exercise, with `status=COMPLETED`.
- Recovery target identity, PostgreSQL version (17.11.x) and project reference recorded.
- Restored schema contains the expected public table set, RLS enabled on the expected tables,
  the migration ledger matches, and spot-checked row counts/sequence values match the
  recorded source snapshot.
- Storage object metadata (bucket count, object count, sizes/SHA-256 where available) checked.
- Restoration performed under read-only verification; no writes to the source project.
- Target cleaned up (or explicitly retained) and the cleanup recorded.
- Evidence archived under `docs/release/evidence/` with no secrets, dumps or PII in the repository.

## 6. Decision record (to be filled by the owner)

| Field | Value |
|---|---|
| Decision | C / A2 / other |
| Approver and date | |
| Change reference | |
| Approved recovery point | |
| Disposable target | |
| Window | |
| Data-handling constraints | |
| Rollback/cleanup owner | |
| Reviewed/expires | |
