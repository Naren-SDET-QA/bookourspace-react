# BookOurSpace Phase 52C.15 — Remediation Plan
Date: 2026-12-01

## Current status
Discovery is complete; remediation is intentionally not executed. The only accessible Supabase project is development/shared Mumbai, and no active Cloud Run production service was discovered in checked regions.

## Proposed operations (not authorized for execution yet)
| Operation | Preconditions | Risk | Required evidence/approval |
|---|---|---|---|
| Provider LOGIN audit lookup | Exact project ref, timestamp, provider audit channel | Incident misclassification | Security/incident owner and provider audit access |
| Supabase catalog/ledger inspection | Dedicated production ref and safe read-only interface | Wrong-target inspection; CLI role creation | DBA/Supabase owner; connection identity proof |
| PITR/backup metadata inspection | Correct production project | False recovery confidence | Recovery owner and redacted dashboard evidence |
| Credential rotation/temporary-role cleanup | Provider role identity and consumer inventory | Service outage or deleting wrong role | Incident/security owner; staged replacement and rollback |
| Migration apply | Ledger parity, backup/PITR, schema/dependency/lock review | Data/schema outage | DB/release approval; explicit migration list and rollback plan |
| Cloud Run/IAM/Secret metadata inspection | Exact GCP project/service/region | Wrong-project disclosure | Cloud owner read-only access |
| Cloud Run deploy/IAM/secret changes | All mandatory gates PASS | Outage or credential exposure | Cloud/release owner and rollback revision |

## Required order
1. Establish and record production Supabase and Google Cloud identities.
2. Obtain provider LOGIN audit evidence and close or contain the incident.
3. Establish recovery point/PITR evidence for the correct production database.
4. Compare the 86-file migration manifest and two pending versions with the hosted ledger.
5. Verify RLS, Storage, Edge Functions, RPCs, session revocation, and AUTH-02.
6. Verify Cloud Run revision/IAM/Secret Manager metadata and health.
7. Obtain payment/email/legal/booking/inventory evidence.
8. Present a final go/no-go package; only then consider separately approved modifications.

## Blockers
- P0: production Supabase identity and LOGIN provider evidence.
- P0: migration parity and recovery evidence.
- P0: hosted authorization/RLS/Storage/Edge Function/AUTH-02 evidence.
- P1: Google Cloud production project/service/revision/IAM/secrets/health.
- P1: payment, refund, email, booking/inventory and legal production evidence.

## Local baseline
Phase 52C.10 remains valid: npm 556/536/0/20; focused security 64 pass; Playwright 555 scheduled/461 passed/0 failed/94 skipped; TypeScript/build/static deployment audit/diff-check pass.

## Final decision
**NO-GO.** No production remediation operation should be executed until the exact targets and recovery/evidence gates are established.
