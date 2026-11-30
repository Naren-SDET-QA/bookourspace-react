# BookOurSpace Phase 52C.12 — Production Verification Report
Date: 2026-11-30

## Verification matrix
| Gate | Result | Evidence / blocker |
|---|---|---|
| Repository identity | PASS | Expected path, branch, and HEAD verified |
| Local security/authentication | PASS locally | Existing tests and focused 64-test security run pass |
| AUTH-02 | PARTIALLY VERIFIED / OPEN | Hosted/deployed route, RPC, RLS, Storage, Edge Function, and two-account evidence absent |
| LOGIN incident | BLOCKED | CLI createLoginRole path confirmed locally; provider acceptance/lifecycle/cleanup unavailable |
| Production Supabase identity | BLOCKED | Mumbai ref is development; dedicated production ref unidentified |
| Migration package | PASS locally | 86 files, checksums, ordering, duplicate-version checks pass |
| Migration parity/execution | BLOCKED | Hosted ledger unavailable; no migration executed |
| RLS/Storage | BLOCKED | Hosted policies, grants, forced-RLS, bucket policies, and effective behavior unavailable |
| Edge Functions/RPCs | BLOCKED / NOT VERIFIED | Canonical source, deployed revision, JWT, ACL, owner, and search_path evidence absent |
| PITR/recovery | BLOCKED | Hosted freshness, retention, restore point, and recovery procedure evidence absent |
| Cloud Run | PASS statically / BLOCKED deployed | Static validator passes; active revision, image, IAM, service account, secrets, health/logs unavailable |
| Booking/inventory | PASS locally / NOT VERIFIED production | Hosted cross-account behavior absent |
| Payment/refund | PASS locally / NOT VERIFIED production | Live provider, webhook, refund and reconciliation evidence absent |
| Email/legal | PASS locally / NOT VERIFIED production | Delivery, sender, jurisdiction and owner approval absent |
| Rollback/monitoring | BLOCKED | Active production revision, monitoring, logs, and rollback evidence absent |

## LOGIN evidence classification
Confirmed: CLI v2.117.0 emitted Initialising login role... around 2026-11-29 15:03 UTC and local binary evidence shows createLoginRole(..., read_only:false).

Unknown: provider acceptance, role identity, grants, memberships, TTL, expiry, cleanup, connection identity, network-ban effects, credential impact, and data effects. Do not claim success or failure.

Historical evidence only: cli_login_postgres was previously recorded with canlogin true, membership of postgres, zero table grants, expired role validity, and zero live backends. This is not current evidence and does not identify the temporary role.

## Required hosted evidence
- Provider audit/request record and non-secret role lifecycle evidence.
- Dedicated production project/org/region identity.
- Current ledger/catalog/RLS/Storage/Edge Function/function ACL metadata.
- PITR/backup freshness and valid restore-point evidence.
- Cloud Run revision/image/source/IAM/service-account/Secret Manager version/health/log evidence.
- Approved non-mutating hosted authorization and integration probes.

## Approval separation
Inspection approval is separate from modification approval. Required modification approvals remain outstanding for credential rotation, role cleanup, migrations, backup/restore, IAM/Secret Manager changes, Cloud Run deployment, and production customer/provider actions.

## Final verdict
**NO-GO.** Mandatory production gates remain BLOCKED or NOT VERIFIED. LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.
