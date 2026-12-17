# BookOurSpace — Final blocker closure delta

Date: 2026-12-17T07:32:19Z  
Continues: `docs/release/BOOKOURSPACE_FINAL_BLOCKER_CLOSURE_REPORT.md`  
Decision: **NO-GO**

This is a delta only. Prior audits, the 15-file SHA set, and the 07:27:54Z
inventory were not repeated as new reports. Restore was not executed. Hosted
SQL, Homebrew `db query --read-only`, Management API `list-migration-history`,
migrations, deployments, credential changes, commits and pushes were not run.

## What this continuation completed

| Item | Result | Evidence |
|---|---|---|
| Eight backup candidates | Comparison table refreshed; **none selected** | `list_physical_backups.sh` at 2026-12-17T07:32:19Z: 8/8 `COMPLETED` physical; PITR `false`; newest `2026-12-17T02:38:54.683Z` (4.9 h, only row inside R-5 24 h); `BOOKOURSPACE_OWNER_R3_BACKUP_SELECTION_PACKAGE.md` |
| R-3 restore execution | Remain gated | `BOS_RESTORE_DISPOSABLE=1` + fake `PGDMP` → `BLOCKED: BOS_RESTORE_APPROVAL_REF`; validation → `BOS_RESTORE_VALIDATION_APPROVAL_REF`; preflight → `BOS_RECOVERY_PROJECT_REF`; unit tests 3 pass / 1 skip |
| Read-only DB auth paths | Investigated; none connected for SQL | See §Auth paths. MCP HTTP 401 `No access token provided` |
| Ledger reconciliation | Prepared fail-closed; added least-privilege method | `run_hosted_ledger_reconciliation.sh` exit 2 without approval; 2.117.0 `cli-readonly-query` refused; `mgmt-migrations` refused without `SUPABASE_ACCESS_TOKEN` |
| Edge / Pages local | 281 locally verified / 0 deployment-ready / 0 hosted | Edge contract 4/4; coverage JSON exclusive statuses; `supabase functions list` `[]`; `wrangler` absent |
| Payments local | Fail-closed / not live | Provider preflight Razorpay `NOT_CONFIGURED`; listings PG `:55440` down (`pg_isready` rc=2). Port 5432 was not used |
| Android signing local | Workflow 12 PASS / 1 CI-only BLOCKED | `check-release-readiness.mjs`; empty `VITE_NATIVE_API_ORIGIN` exit 2; Play `--service-account is required`; no `key.properties`; local AAB 15.5 MB 2026-12-13 is self-signed (`jarsigner` PKIX / self-signed, expiry 2054-04-30) — not Play identity |
| Smoke / rollback local | Dry-run only | `phase5-production-smoke.mjs --dry-run` `safeToRun: false`; no origin/session/confirm |
| Manifest / 15 checksums / Services | Unchanged | Pending validator PASS; Services SHA `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`; CLI guard `--scan` PASS |
| Baseline | **104 / 98 / 5 / 7 / 15** | Local SQL count 104; hosted 98 not re-queried live. PostgreSQL 17.11 (Homebrew). PITR excluded |

No production write, restore, migration, deployment, credential change, commit or push. Owner fields were not filled. `R-6-migration-approvals.json` remains absent.

## Auth paths (supported vs this workflow)

| Path | Vendor support | Permission | This workflow | Use for ledger |
|---|---|---|---|---|
| Management API backups list | Yes | Backups Read only | **Used** (`backups list`) | Inventory only |
| MCP `list_migrations` `read_only=true` | Yes | Migrations Read only | HTTP **401** | After owner OAuth |
| GET `/v1/projects/{ref}/database/migrations` | Yes | `database_migrations_read` | **Not executed** | Prepared method `mgmt-migrations` (least privilege) |
| Homebrew supabase **≥3.4** `db query --read-only --remote=<ref>` | Yes | Database Read only → `POST .../database/query/read-only` | **Not executed** | Prepared method `cli-readonly-query` |
| Homebrew 3.4 `migration list --remote` without `--password` | Needs `database_write` (createLoginRole) | **Forbidden** | Never |
| PATH CLI **2.117.0** `db query --linked` / `migration list` | `/database/query` and `createLoginRole` `read_only:false` | **Forbidden** | Never |
| `bos_recovery_readonly` session pooler / direct TLS | Yes (project SQL) | Recovery role | Preflight fail-closed; role unprovisioned | Prepared method `recovery-psql` |
| Database token access / `supabase_read_only_user` | Public alpha; enable is a hosted write; PG ≥17.6.1.081 (17.11 qualifies) | **Not enabled** | Owner decision |
| Dashboard JSON export of `schema_migrations` | Yes | Waiting on owner file | Prepared method `json-file` |

CLI identity: PATH `2.117.0`; Homebrew `3.4.0` at `/opt/homebrew/Cellar/supabase/3.4.0/bin/supabase`. Project `obkfgxjzlscungkhbyvq`. PITR remains excluded.

## Exact evidence and approvals still missing

| Missing | Owner action |
|---|---|
| Selected WAL-G timestamp | Copy one `inserted_at` from the eight-candidate table into the selection package and R-3 field 4 |
| R-3 fields 1–9 and confirmations 10–14 | Named DBA, independent verifier, cleanup owner, disposable PG 17.11 target (not production), window, `BOS_RESTORE_APPROVAL_REF` |
| Isolated restore + validation logs | After R-3 `APPROVED`, run existing harness; then verifier sign-off and cleanup proof |
| Authorized read-only ledger auth | One of: MCP OAuth on the approved URL; scoped PAT `database_migrations_read`; recovery-role DSN; or JSON export. Then run `run_hosted_ledger_reconciliation.sh` |
| Live hosted ledger vs baseline 98/7 | Cannot close until the authorized path returns `schema_migrations` |
| `R-6-migration-approvals.json` | Separate 15-file apply approval after recovery `VERIFIED`. Services RPC stays excluded until its own signature |
| Edge/Pages deploy | Window, environment inventory, smoke, rollback (A28) |
| Razorpay | Sandbox/live keys, webhook, settlement, Finance approval |
| Android / Play | Production `VITE_NATIVE_API_ORIGIN`, Play signing identity (not the self-signed local AAB), reviewers, device smoke |
| Production smoke/rollback | Named origin, session, confirm, rollback owner |

## Remaining owner actions (mandatory)

1. Select one backup timestamp from the eight-candidate table (candidate 1 is the only row within R-5 24 h at capture; still unselected).
2. Complete R-3 fields 1–9 and confirmations 10–14.
3. Authorize one read-only ledger path, then run `run_hosted_ledger_reconciliation.sh`.
4. After recovery `VERIFIED`, sign the exact 15-file hosted package.
5. Approve Edge/Pages, Razorpay, Android/Play, and A28 smoke/rollback independently.

Production remains **NO-GO** until those are independently evidenced.
