# BookOurSpace Recovery Validation Plan

## Evidence classification

**BLOCKED:** no usable restore point, PITR timestamp, backup freshness, encrypted backup artifact, restore rehearsal or measured RPO/RTO was verified in this session. The repository's recovery reports consistently require owner-managed backup access and explicitly prohibit guessing or using the suspect role.

**VERIFIED:** the local database harness can create and validate a disposable PostgreSQL cluster. This proves local rehearsal capability only; it is not a hosted backup or restore proof.

## Safe validation plan

1. Owner identifies the authoritative backup/PITR source and retention window in Supabase Dashboard.
2. Owner records a non-secret restore timestamp, backup age, expected data scope and project/ref.
3. Restore is performed only into a disposable, isolated project or approved local artifact; never into the shared target without separate approval.
4. Reconcile schema/migration ledger, RLS/policies, storage metadata, Auth configuration, extensions and representative booking/payment invariants.
5. Measure time from restore request to usable read-only verification (RTO) and compare the restore timestamp with the incident point (RPO).
6. Record rollback/disposal authority and preserve evidence; do not alter the shared project.

## Required approvals

Owner approval is required for backup export, restore, disposable project creation/cost, credential access and any data handling. **No restore was initiated.**

**Status:** **BLOCKED** pending authoritative recovery evidence and owner approval.

