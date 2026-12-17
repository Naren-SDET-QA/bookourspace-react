# BookOurSpace P0.27 — R-3 authorization and disposable PostgreSQL 17 validation

Date: 2026-12-17  
Status: **NO-GO — stopped before restore**

P0.27 follow-up access check: the canonical working tree is available at
`/Users/aa/Downloads/bookourspace-react`, and the Supabase CLI is now linked to
the designated project `obkfgxjzlscungkhbyvq` (`React`, `ap-south-1`,
`ACTIVE_HEALTHY`, PostgreSQL 17.11). This resolves the earlier source/project
access gap; it does not provide R-3 approval or a disposable restore runtime.

## Checkpoint evidence

| Checkpoint | Result | Evidence |
|---|---|---|
| P0.26 specification inspected | PASS | `docs/release/BOOKOURSPACE_P0_26_OWNER_DBA_MIGRATION_HANDOFF.md` remains `PREPARED — NOT APPROVED`. |
| 15-file package SHA-256 validation | PASS | `bash supabase/tests/validate_pending_production_migrations.sh` → all 15 files verified; package unchanged. |
| Services exclusion | PASS | `20261216100000_service_booking_creation_rpc.sql` remains excluded; SHA-256 `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`. |
| R-3 owner authorization | BLOCKED | R-3 record is `PREPARED — AWAITING OWNER APPROVAL`; decision, approval reference, target, window, cleanup owner and verifier are blank. |
| Disposable PostgreSQL 17 runtime | BLOCKED | Docker client cannot connect to `unix:///Users/aa/.docker/run/docker.sock`; no disposable container is available. Host `initdb` was not retried. |
| Restore | NOT EXECUTED | Correctly stopped before any restore or migration execution. |
| Schema/RLS/RPC/grant/data validation | NOT EXECUTED | Requires approved target and successful restore. |
| Rollback/recovery evidence | NOT EXECUTED | No migration or restore was run. |
| Cleanup | NOT APPLICABLE | No temporary restore environment was created. |

## Machine-verifiable commands

```text
bash supabase/tests/validate_pending_production_migrations.sh
PASS: pending migrations — all 15 files sha256, transaction checks, NOLOGIN role safety, grant/revoke boundaries, search-path conformance, booking money guard, stay property binding, manifest.

docker version --format 'server={{.Server.Version}}'
failed to connect to the docker API at unix:///Users/aa/.docker/run/docker.sock

initdb --version
initdb (PostgreSQL) 17.11
```

The PostgreSQL 17 binary exists, but no disposable server was started. No hosted Supabase connection was used for migration execution.

## Required unlock actions

1. Owner completes and signs R-3 fields 1–9 and confirmations 10–14, including a valid approval reference.
2. DBA/owner provides a disposable PostgreSQL 17 target or makes the approved Docker runtime available.
3. Named verifier and cleanup owner confirm the execution window.
4. Re-run only the restore/validation harness after those prerequisites exist.

Baseline remains: **104 local / 98 hosted / 5 local-only / 7 pending / 15 hosted-package files**. PITR remains excluded. No hosted write, restore, migration apply, credential/role change, commit or push occurred.

Final verdict: **R-3 NOT AUTHORIZED; disposable validation NOT RUN; next-stage hosted migration GO is NO-GO.**
