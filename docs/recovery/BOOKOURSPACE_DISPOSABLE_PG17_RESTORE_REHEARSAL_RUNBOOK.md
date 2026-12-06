# Disposable PostgreSQL 17 restore rehearsal — runbook (prepared, not executed)

Date: 2026-12-05 (Asia/Kolkata)
Status: **PREPARED — NOT EXECUTED. Owner approval required before any run.**
Harness: `supabase/recovery/logical_restore_rehearsal.sh`
Guard tests: `tests/logical-restore-rehearsal.test.mjs` (4 tests: 3 pass, 1 skipped because
no disposable unit-database is configured in this environment)
Approval gate: the harness now refuses to start without `BOS_RESTORE_APPROVAL_REF`.

## 1. Purpose and safety boundary

Prove that a recorded recovery point is restorable onto a disposable PostgreSQL 17.11
target and that the restored database contains the expected schema, RLS state and data
shape. The rehearsal:

- never connects to hosted Supabase;
- never restores into the shared development/fixture cluster (ports 55440/55442 are refused);
- creates and destroys its own loopback cluster under a private temp directory;
- requires an approval reference and the explicit disposable-target flag;
- prints no dump contents, credentials or PII.

## 2. Approval record required before running

| Field | Required |
|---|---|
| Approval reference (`BOS_RESTORE_APPROVAL_REF`) | Change/ticket id + date, 6–120 chars of `A-Za-z0-9._:-` |
| Approver | Owner/DBA name |
| Chosen recovery path | C (provider physical) or A2 (approved logical dump role) — see `BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md` |
| Recovery point | WAL-G backup timestamp/status or logical dump SHA-256 |
| Disposable target | New project ref (path C) or confirmed loopback-only cluster (path A2) |
| Data-handling approval | Where the artifact lives, how it is deleted |
| Window / rollback-contact owner | Date-time and named owner |

No rehearsal may start while any field is blank.

## 3. Path C — provider physical restore (recommended)

1. Record the recovery point immediately before the exercise (read-only):
   `GET https://api.supabase.com/v1/projects/obkfgxjzlscungkhbyvq/database/backups`
   Require `walg_enabled=true`, chosen backup `status=COMPLETED`, and record
   `inserted_at`, `is_physical_backup`, `pitr_enabled`.
2. Owner requests a provider-supported restore of that recovery point into the approved
   disposable project (new, separately named, non-production). Provide the target ref,
   window and contact.
3. Verify the target (read-only, as an approved role):
   - `select current_setting('server_version_num')` is `170011`;
   - expected public table set exists, RLS is enabled on the expected tables;
   - migration ledger matches the recorded source snapshot;
   - spot-checked row counts and sequence values match the source snapshot taken in step 1;
   - storage bucket/object counts and sizes match the recorded source metadata.
4. Record evidence under `docs/release/evidence/` (no dumps, no PII in the repository).
5. Delete or explicitly retain the target; record the decision and deletion confirmation.

Abort if the provider cannot restore to a disposable target, if the target is not
PostgreSQL 17.11, or if the recovery point is not `COMPLETED`.

## 4. Path A2 — approved logical dump + local PG17 rehearsal

Preconditions: A2 role and grants approved, credential provisioned by the owner through the
secret path, auth-ACL remediation approved/executed, and `logical_recovery_preflight.sh`
prints `PASS:` first.

1. Produce the dump with the approved dump identity (never `postgres`, never
   `cli_login_postgres`). Archive it encrypted, outside the repository; record SHA-256.
2. Run the harness:

```
BOS_RESTORE_DISPOSABLE=1 \
BOS_RESTORE_APPROVAL_REF='<approval-ref-from-§2>' \
BOS_RESTORE_DUMP='/path/to/approved.dump' \
bash supabase/recovery/logical_restore_rehearsal.sh
```

Expected output:

```
APPROVAL_REF: <ref>
PASS: disposable PostgreSQL 17 restore rehearsal restored public_tables=<n> rls_on=<n> server=170011
NO_HOSTED_TARGET: pg_restore ran only against 127.0.0.1 in a process-owned cluster.
```

`RESTORE_WARNINGS` is acceptable only for filtered managed schemas (`supabase_vault`,
`pg_cron`, `pg_net`, `pg_graphql`, realtime/graphql/vault); any `ERROR:` touching `public`
or `storage` objects is an abort.

3. Compare the harness counts with the source snapshot recorded before the dump
   (public tables, RLS-on tables, migration ledger entries, selected row counts).
4. Archive harness output + the comparison table; delete the dump and the temp cluster
   (the harness removes its own cluster; verify no `bos-restore-rehearsal.*` directory remains).

## 5. Fail-closed behaviours already verified

| Condition | Behaviour |
|---|---|
| `BOS_RESTORE_DISPOSABLE` unset | exit 2, no cluster created |
| Dump is a URL/DSN | exit 2, no cluster created |
| Dump missing or symlink | exit 2 |
| Dump header not `PGDMP` | exit 2 |
| `BOS_RESTORE_APPROVAL_REF` missing/malformed | exit 2, no cluster created |
| Reserved port | exit 2 |
| Restored cluster not PG 17 / no public tables | exit 2 with filtered errors |
| Any hosted connection attempt | impossible by design; harness only uses 127.0.0.1 |

## 6. Abort criteria

- recovery point not `COMPLETED` or older than the approved window;
- preflight does not print `PASS:`;
- any credential/approval field missing;
- `pg_restore` errors on `public`/`storage` objects;
- restored version is not PostgreSQL 17.11;
- schema/RLS/row-count comparison outside the approved tolerance;
- any request to write to the source project.

## 7. What must never happen in a rehearsal

- restoring over the source project or any shared environment;
- using the `postgres` owner login or `cli_login_postgres` as the dump identity;
- committing dumps, credentials, PII or target connection strings to the repository;
- enabling PITR, changing backups, applying migrations or deploying during the rehearsal;
- treating a successful local restore as proof of provider-PITR recoverability (PITR is
  disabled; the daily WAL-G window is a ≤24 h RPO).

## 8. Current status

All preparation is complete; **execution remains BLOCKED** on the owner approvals in §2
and on the recovery-path decision. No restore, dump, target creation or provider action was
performed while preparing this runbook.
