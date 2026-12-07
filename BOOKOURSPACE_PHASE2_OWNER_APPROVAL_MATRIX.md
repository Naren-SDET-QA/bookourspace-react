# BookOurSpace Phase 2 Owner Approval Matrix

| Action | Evidence | Risk if skipped | Approval required | Verification | Rollback/containment |
|---|---|---|---|---|---|
| Support-assisted CLI role cleanup | NOLOGIN verified; membership remains; provider history absent | latent SET ROLE path or role recreation | security + database owner + Support | role absent or provider-confirmed final state; no sessions; app/CLI checks | keep NOLOGIN; Support/recovery |
| Service-role rotation | consumers named, stores unavailable | outage or stale credential use | security, app, DevOps and provider owners | all consumers healthy; old version unused | restore prior version briefly, then revoke |
| Restore rehearsal | local rehearsal only; hosted RPO/RTO absent | unknown recoverability/data loss | data owner + security + Supabase/GCP owner | isolated restore reconciles invariants and timing | dispose isolated target; do not touch shared project |
| OAuth verification | local interception only | broken login/callback or wrong origin | Auth owner + Google/Supabase owner | real non-production login and callback audit | disable test provider path; no production change |
| Razorpay sandbox verification | local signature/idempotency only | duplicate/incorrect settlement | payments owner + finance + provider owner | signed order/webhook/refund/replay evidence | disable online payment capability |
| Migration apply | two local-only migrations; one creates a NOLOGIN role | schema/RLS/role drift | database owner + security + app owner | ledger, schema, RLS and smoke checks | restore or approved forward fix |
| Production separation | actual GCP identity unavailable | cross-environment data/secret use | owner + DevOps/security | read-only identity and config reconciliation | keep deployment blocked |

No approval is implied by this matrix. All listed actions remain unexecuted.

