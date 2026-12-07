# Phase 13 Master Blocker Register

Date: 2026-12-01

| ID | Area | Severity | Status | Required next action |
|---|---|---:|---|---|
| WEB-01 | GoDaddy product/domain/DNS/SSL/API runtime | P1 | BLOCKED BY EVIDENCE | Owner identifies hosting product and production origin |
| AND-01 | Signed Android release/Play Console | P1 | AWAITING OWNER APPROVAL | Owner supplies signing/Play release authority |
| IOS-01 | Signed iOS archive/App Store Connect | P1 | AWAITING OWNER APPROVAL | Owner supplies Apple team/signing authority |
| SUP-01 | Hosted function grants/RLS/Auth/extension state | P0 | BLOCKED BY EVIDENCE | Function/table-specific evidence and approved changes |
| CRED-01 | Service-role consumers/version/invalidation | P0 | BLOCKED BY EVIDENCE | Redacted hosted consumer inventory |
| REC-01 | Backup/PITR/RPO/RTO | P1 | BLOCKED BY EVIDENCE | Provider backup evidence and restore rehearsal approval |
| MIG-01 | Hosted ledger trails local later migrations | P1 | AWAITING OWNER APPROVAL | Reconcile and approve migration sequence |
| PAY-01 | Razorpay sandbox/provider evidence | P1 | AWAITING OWNER APPROVAL | Sandbox account/webhook approval |
| OAUTH-01 | Provider OAuth allowlists | P1 | BLOCKED BY EVIDENCE | Verify dashboard/client configuration |
| FLT-01 | Flutter/mobile repository validation | P1 | BLOCKED BY EVIDENCE | Explicitly out of scope per user instruction |

No new React defect was confirmed in this phase. `cli_login_postgres` remains `NOLOGIN`.
