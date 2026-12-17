# BookOurSpace Owner Decision Sheet — Phase 3

Date: 2026-12-15 (Asia/Kolkata)  
Decision state: **NO-GO — decisions and external evidence outstanding**

This is the consolidated decision sheet for the existing approval IDs. It does
not grant approval and does not authorize production operations.

| Decision | Exact owner decision | Consequence | Dependencies | Required evidence | Current state |
|---|---|---|---|---|---|
| EXT-SCOPE-01 | Choose initial launch modules, payment modes and deferred route groups | Defines mandatory release gates and avoids route-count-driven scope | Product, finance and release owners | Signed scope list | OWNER_DECISION_REQUIRED |
| EXT-DB-30 | Approve/reject A30 at the pinned hash | Enables service lifecycle RPC migration | Fresh backup and target confirmation | Signed approval + postchecks/rollback | OWNER_DECISION_REQUIRED |
| EXT-DB-31 | Approve/reject A31 at the pinned hash | Enables additive payment ledger RPCs | A30 decision and backup | Signed approval + RLS/grant/rollback evidence | OWNER_DECISION_REQUIRED |
| EXT-FIN-32 | Approve or reject legacy JSON payment backfill | Determines whether historical records enter the new ledger | A31 and Finance mapping | Mapping, reconciliation and abort criteria | OWNER_DECISION_REQUIRED |
| EXT-FIN-33 | Approve or reject payment endpoint cutover | Changes settlement/reconciliation authority | A31/A32 and Razorpay readiness | Cutover diff, replay/refund evidence, rollback owner | OWNER_DECISION_REQUIRED |
| EXT-SEC-29 | Authorize `supabase_admin` role removal | Closes residual incident membership | Authorized admin connection | Fresh catalog evidence and closure record | BLOCKED_EXTERNAL |
| EXT-DR-01 | Accept recovery authority, RPO/RTO and release backup | Allows any production write window | Confirmed target | Fresh COMPLETED backup and recovery record | OWNER_DECISION_REQUIRED |
| EXT-EDGE-01 | Authorize Edge deployment | Makes the reviewed gateway reachable | Artifact, recovery and secrets | Deployment IDs and smoke results | OWNER_DECISION_REQUIRED |
| EXT-PAGES-01 | Authorize Pages origin/proxy configuration | Connects frontend API traffic | Edge deployment and canonical domain | Environment evidence and proxy smoke | OWNER_DECISION_REQUIRED |
| EXT-PAY-01 | Enable Razorpay production payments | Enables live money movement | Payment cutover decision and provider account | Provider registration, secret references and signed test | BLOCKED_EXTERNAL |
| EXT-DNS-01 | Authorize DNS/SSL cutover | Makes the release publicly reachable | Pages/Edge smoke and rollback | DNS, certificate and cache evidence | OWNER_DECISION_REQUIRED |
| EXT-AUTH-01 | Configure Google OAuth production origins | Enables production sign-in | Canonical HTTPS origin | Provider config and login smoke | BLOCKED_EXTERNAL |
| EXT-NATIVE-01 | Approve native API origin/store release | Enables native distribution | DNS/API origin and store reviewers | Signed artifact, origin and device evidence | OWNER_DECISION_REQUIRED |

## Ordered owner response

1. Confirm scope (`EXT-SCOPE-01`).
2. Decide whether payments and native distribution are launch features.
3. Approve/reject A30/A31 and separately decide A32/A33.
4. Name recovery and rollback authorities and provide fresh backup evidence.
5. Provide authorized Supabase admin access for EXT-SEC-29, if removal is
   required in the release window.
6. Authorize Edge, Pages, OAuth, Razorpay and DNS operations in dependency order.

Blank, historical or general project approval does not satisfy any row.

## Ordered production execution checklist

- [ ] Scope and enabled payment modes recorded (`EXT-SCOPE-01`).
- [ ] Production Supabase project and release artifact confirmed.
- [ ] Fresh backup/recovery point and rollback authority recorded (`EXT-DR-01`).
- [ ] A30 approval and preflight evidence recorded (`EXT-DB-30`).
- [ ] A30 applied and postchecks/rollback evidence recorded.
- [ ] A31 approval and preflight evidence recorded (`EXT-DB-31`).
- [ ] A31 applied and ledger/RLS/grant checks recorded.
- [ ] A32 backfill decision recorded, if in scope (`EXT-FIN-32`).
- [ ] A33 payment cutover approval and reconciliation owner recorded (`EXT-FIN-33`).
- [ ] `cli_login_postgres` removal authorized and verified (`EXT-SEC-29`).
- [ ] Supabase Edge deployment authorized and smoke-tested (`EXT-EDGE-01`).
- [ ] Google OAuth configured and smoke-tested, if enabled (`EXT-AUTH-01`).
- [ ] Razorpay configured and signed webhook smoke-tested, if enabled (`EXT-PAY-01`).
- [ ] Cloudflare Pages origin/proxy configured and smoke-tested (`EXT-PAGES-01`).
- [ ] DNS/SSL cutover and rollback window authorized (`EXT-DNS-01`).
- [ ] Native artifact/origin/store gates completed, if enabled (`EXT-NATIVE-01`).
- [ ] Final owner GO recorded only after all mandatory rows are VERIFIED_COMPLETE.

Until the applicable boxes have independent evidence, the release controller
must retain **NO-GO**.

