# BookOurSpace Phase 2 Blocker Dependency Map

```text
Provider role history/dependency evidence ─┐
Current NOLOGIN catalog snapshot ──────────┼─> CLI cleanup approval ─> supported cleanup ─> post-checks
Recovery point and isolated restore ───────┤
                                          └─> hosted migration approval ─> ledger/schema/RLS checks

Secret consumer inventory ─> coordinated credential rotation approval ─> staged cutover checks

OAuth provider/client/callback evidence ─> sandbox login verification
Razorpay sandbox/webhook evidence ───────> signed payment/refund verification

GCP/Cloud Run identity + secret bindings + production Supabase ref
    └─> environment separation approval ─> deployment approval (not in this phase)
```

## Dependency details

| Blocker | Depends on | Current state | Consequence |
|---|---|---|---|
| CLI permanent cleanup | provider lifecycle/dependency answer, owner approval | BLOCKED/approval required | keep NOLOGIN; incident open |
| Hosted migrations | recovery point, ledger reconciliation, SQL/RLS review | approval required | do not apply either file |
| Credential rotation | complete consumer/store inventory and rollback window | blocked | do not rotate |
| OAuth | approved origin, client/callback settings, QA account | blocked | no real login evidence |
| Payments | sandbox account/webhook and finance owner | blocked | no provider transaction evidence |
| Recovery | provider backup/PITR evidence and isolated target | blocked | RPO/RTO unknown |
| Production separation | actual GCP/Cloud Run/IAM identity and production Supabase ref | blocked | no deployment approval |

The local application remains test-ready, but no local pass can substitute for these hosted dependencies.

