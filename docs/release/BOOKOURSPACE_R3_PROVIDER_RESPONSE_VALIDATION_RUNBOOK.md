# BookOurSpace — R-3 Provider Response Validation Runbook

Status: **PREPARED — NO PROVIDER RESPONSE CONSUMED**  
Project: `obkfgxjzlscungkhbyvq`  
Target: disposable PostgreSQL 17.11 only  
PITR: **NOT REQUIRED**

## Provider-response checklist

The owner/DBA must provide all fields below through the approved secure channel:

| Evidence | Required acceptance condition |
|---|---|
| Backup identifier and timestamp | Exact provider ID and `inserted_at`; matches the owner-approved R-3 selection |
| Artifact retrieval | Supported mechanism and local artifact path; no undocumented endpoint |
| Cryptographic integrity | SHA-256 and method; recomputed locally against the artifact |
| WAL dependencies | Explicit completeness statement or manifest showing all required WAL; no inferred completeness |
| Compatibility | Explicit PostgreSQL 17.11 compatibility |
| Cost | Explicit statement that download/restore creates no charge; stop if a new project, storage or paid feature is required |
| Provider reference | Ticket/response reference and date |

Metadata-only responses are rejected. Responses without artifact integrity,
complete WAL evidence, provider identity, or PostgreSQL 17.11 compatibility are
rejected. Artifacts with mismatched hashes, symlinks, unsupported formats or
unverifiable provenance are rejected.

## Fail-closed validation

After the owner supplies a local evidence JSON and artifact, run offline:

```text
BOS_PROVIDER_EVIDENCE_APPROVED=1 \
BOS_PROVIDER_EVIDENCE_FILE=/secure/path/provider-backup-evidence.json \
python3 supabase/recovery/validate_provider_backup_evidence.py
```

The validator performs no network request and requires project identity,
`COMPLETED`/physical status, artifact path, SHA-256, WAL completeness,
PostgreSQL 17.11, provider reference and an explicit non-chargeable statement.

## Restore sequence — prepared, not executable yet

Only after the validator passes and the R-3 record reads `APPROVED`:

1. Confirm the owner-selected backup ID/timestamp matches the evidence file.
2. Confirm DBA, verifier, cleanup owner, target and execution window.
3. Set `BOS_RESTORE_DISPOSABLE=1`, `BOS_RESTORE_APPROVAL_REF=<approved-ref>` and
   `BOS_RESTORE_DUMP=<verified-local-artifact>`.
4. Run `supabase/recovery/logical_restore_rehearsal.sh` against the process-owned
   loopback PostgreSQL 17.11 target.
5. Run `validate_disposable_restore.sh` with its separate validation approval
   reference.
6. Preserve stdout/stderr, exit codes, PostgreSQL version, object counts, RLS,
   grants, functions, extensions, indexes, constraints, ledger and integrity
   results in the off-repository evidence location.

No hosted project, production database, shared development database or paid
resource may be used as the restore target.

## Independent verification and cleanup

The verifier must independently confirm the artifact hash, target isolation,
PostgreSQL 17.11, schemas/tables/sequences, constraints/indexes/extensions,
functions/triggers, migration ledger, RLS/policies, roles/grants and representative
application data checks. The verifier records a separate signed decision.

The cleanup owner records stopped server/container, deleted temporary data,
removed artifact handling per the approved retention plan, and absence of
leftover listening ports or temporary directories. Any cleanup failure keeps R-3
open.

## Current owner actions

1. Obtain the provider response and artifact through an approved no-cost path.
2. Complete the expanded R-3 package and select one backup.
3. Obtain explicit non-chargeable confirmation.
4. Run the offline evidence validator; do not run restore if it fails.
5. Obtain independent verification and cleanup evidence.

Production remains **NO-GO** until provider evidence, approved restore,
independent verification, hosted ledger reconciliation and separate release
approvals are complete.
