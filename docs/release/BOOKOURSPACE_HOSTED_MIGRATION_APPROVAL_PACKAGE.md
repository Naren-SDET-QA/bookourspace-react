# BookOurSpace — Hosted Migration Approval Package

Status: **PREPARED — NOT AUTHORIZED**  
Target: `obkfgxjzlscungkhbyvq` / PostgreSQL 17.11  
Package: **15 files only**; Services creation migration excluded

## Approval fields

| Field | Owner / DBA entry |
|---|---|
| Approval reference | ______________________________ |
| Production target confirmation | ______________________________ |
| Backup/recovery evidence reference | ______________________________ |
| DBA / executor | ______________________________ |
| Independent verifier | ______________________________ |
| Execution window | ______________________________ |
| Rollback decision owner | ______________________________ |
| Approval timestamp/signature | ______________________________ |

The exact ordered file list, SHA-256 values, dependencies, preflight SQL,
post-migration SQL and rollback assessment remain in
`BOOKOURSPACE_P0_26_OWNER_DBA_MIGRATION_HANDOFF.md` and are validated by:

```text
bash supabase/tests/validate_pending_production_migrations.sh
```

Apply one file at a time and stop on the first failure. Files without a safe
down migration require the approved recovery plan; no ad-hoc reverse SQL is
authorized.

## Explicit exclusion

`20261216100000_service_booking_creation_rpc.sql` remains separate and requires
its own approval. SHA-256:
`056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`.

Blank approval fields mean **not authorized**. This document does not authorize
hosted writes.
