# BookOurSpace External Approval Register

Date: 2026-12-15 (Asia/Kolkata)  
Scope: Supabase + Cloudflare Pages production release; GCP excluded

| ID | Required decision/action | Owner | Evidence required | Dependencies | Status |
|---|---|---|---|---|---|
| EXT-DB-30 | Approve `20261214120000_service_booking_transition_rpc.sql` by exact SHA-256 | Supabase owner + DBA | Signed approval, migration preflight, postchecks and rollback result | Fresh backup; confirmed target | OWNER_DECISION_REQUIRED |
| EXT-DB-31 | Approve `20261214130000_legacy_payment_ledger_rpc.sql` by exact SHA-256 | Supabase owner + DBA | Signed approval, ledger/RLS/grant checks and rollback result | A30 decision; fresh backup | OWNER_DECISION_REQUIRED |
| EXT-FIN-32 | Decide whether legacy JSON payment records are backfilled | Owner + Finance | Written scope decision, mapping, reconciliation and abort criteria | A31 decision | OWNER_DECISION_REQUIRED |
| EXT-FIN-33 | Approve payment endpoint cutover to reviewed ledger RPCs | Backend owner + Finance | Cutover diff, replay/idempotency evidence, rollback owner and smoke result | A31 and A32 decision; Razorpay readiness | OWNER_DECISION_REQUIRED |
| EXT-SEC-29 | Remove `cli_login_postgres` and residual membership | Security owner / Supabase admin | Fresh read-only catalog evidence, authorized removal result and incident closure | `supabase_admin` ADMIN authority | BLOCKED_EXTERNAL |
| EXT-DR-01 | Capture release-window backup and approve recovery plan | Supabase owner + DBA | Fresh COMPLETED backup, recovery point, RPO/RTO, named authority | Confirmed production target | OWNER_DECISION_REQUIRED |
| EXT-EDGE-01 | Deploy reviewed Supabase Edge Functions | Supabase owner / release operator | Deployment IDs, environment inventory by secret name, health/smoke results | EXT-DR-01; release artifact | OWNER_DECISION_REQUIRED |
| EXT-PAGES-01 | Configure Cloudflare Pages API origin and proxy secret | Pages owner / release operator | Project/environment evidence, HTTPS origin, proxy smoke and rollback result | EXT-EDGE-01; canonical domain | OWNER_DECISION_REQUIRED |
| EXT-PAY-01 | Configure Razorpay production keys and signed webhook | Payment owner | Secret-manager references, webhook registration, signed test and reconciliation owner | EXT-FIN-33 if ledger cutover is enabled | BLOCKED_EXTERNAL |
| EXT-DNS-01 | Approve DNS/SSL cutover and rollback window | Domain owner / release manager | DNS records, certificate check, cache policy, rollback authority | EXT-PAGES-01 | OWNER_DECISION_REQUIRED |
| EXT-AUTH-01 | Configure Google OAuth production redirect/origins | Supabase/Auth owner | Provider config evidence and login smoke result; no secret values | Canonical HTTPS origin | BLOCKED_EXTERNAL |
| EXT-NATIVE-01 | Approve native API origin and store release gates | Mobile/release owner | `VITE_NATIVE_API_ORIGIN`, reviewer evidence and device smoke results | EXT-DNS-01 | OWNER_DECISION_REQUIRED |
| EXT-SCOPE-01 | Confirm initial launch feature scope | Product owner | Explicit list of enabled modules/payment modes and deferred routes | All launch decisions | OWNER_DECISION_REQUIRED |

## Exact migration pins

- A30: `20261214120000_service_booking_transition_rpc.sql` —
  `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1`
- A31: `20261214130000_legacy_payment_ledger_rpc.sql` —
  `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb`

## Owner decision rule

No row marked OPEN may be treated as approved from local tests or historical
reports. Each row requires fresh, target-specific evidence. No hosted migration,
role operation, credential change, deployment or DNS operation is authorized by
this register.

