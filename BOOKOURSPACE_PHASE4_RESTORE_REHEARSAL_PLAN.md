# BookOurSpace Phase 4 — Restore Rehearsal Plan

Planning only. Do not restore the shared project.

## Preconditions

1. Owner identifies an authoritative backup/PITR point and records timestamp/retention.
2. Owner approves an isolated disposable project or offline backup artifact, cost and data handling.
3. Confirm PostgreSQL version/extension compatibility and obtain non-secret target metadata.
4. Freeze the source evidence package: migration ledger, schema hash, RLS inventory, storage/Auth configuration inventory and application revision.
5. Confirm no `cli_login_postgres` connection or passwordless CLI path is used.

## Procedure

1. Select a restore point that predates the rehearsal cutoff and record the expected RPO.
2. Restore into the isolated target using the provider-approved backup/PITR method. Never target the shared project.
3. Record request start/end times for RTO measurement; do not change source settings.
4. Verify PostgreSQL version, extensions, schemas, tables, indexes, functions and migration history.
5. Verify RLS enabled/forced state, policies, role grants, storage buckets/policies and Auth-related configuration without exposing secrets.
6. Point a disposable application/test harness at the target using separately approved test configuration.
7. Run read-only health checks and approved local-style tests for listings, booking inventory/concurrency, payment ledger invariants, session revocation, media access and authorization-negative paths.
8. Reconcile row counts/checksums for selected non-sensitive reference data and record discrepancies.

## Success criteria

- Restore completes within the owner-approved RTO measurement window.
- Restored timestamp meets the approved RPO target.
- Migration/schema/extension inventories reconcile.
- RLS/storage/Auth checks match the approved baseline.
- Booking/inventory invariants show no double booking or cross-account visibility.
- Payment records remain internally consistent; no real transaction is created.
- Application connectivity and negative authorization checks pass.

## Failure criteria and containment

Any restore error, version/extension mismatch, missing policy, privilege drift, unexplained data loss, failed invariant or secret-handling issue is a failure. Stop, preserve logs, do not repair the shared source, and escalate to the owner/provider.

## Cleanup

After evidence capture, owner-authorized operator deletes/disposes only the isolated target and confirms no source change. If a disposable project incurs cost, owner approval and deletion evidence are required. No cleanup was performed in this task.

