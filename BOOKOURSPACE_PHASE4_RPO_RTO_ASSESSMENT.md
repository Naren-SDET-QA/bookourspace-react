# BookOurSpace Phase 4 — RPO/RTO Assessment

## Current assessment

**RPO: NOT ESTABLISHED.** No provider PITR timestamp, backup freshness, retention period or independently verified backup artifact is available.

**RTO: NOT ESTABLISHED.** No restore request, restore duration, target provisioning time or post-restore verification duration has been measured.

No numeric RPO/RTO estimate is justified by the current evidence. Project health and local test speed cannot substitute for restore measurements.

## What must be measured

- RPO: incident/cutoff timestamp minus the newest successfully restorable provider point, including any transaction/data gaps.
- RTO: restore request start through target availability, schema/RLS/storage verification, application connectivity and owner acceptance.
- Record provider queue time, restore duration, post-restore validation duration and any manual recovery work separately.

## Approval dependencies

The owner must approve the target, data scope, backup/PITR access, cost, encryption/key handling, test accounts, data retention and disposal. Supabase/provider support is required if the dashboard cannot expose backup/PITR evidence or PostgreSQL 17.11 compatibility.

## Classification

| Item | Classification |
|---|---|
| Local rehearsal harness | VERIFIED |
| Hosted backup/PITR availability | MISSING EVIDENCE |
| PostgreSQL 17.11 restore support for this project | CONDITIONALLY VERIFIED |
| Disposable restore target | OWNER APPROVAL REQUIRED / MISSING EVIDENCE |
| Numeric RPO | BLOCKED |
| Numeric RTO | BLOCKED |

