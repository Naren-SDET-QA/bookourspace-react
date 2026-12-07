# BookOurSpace Phase 5 — Payment Sandbox Readiness

## Current state

**BLOCKED for sandbox execution.** Templates define Razorpay key ID, key secret and webhook secret names, but no genuine sandbox credentials, provider account, webhook endpoint or owner approval is available. The application intentionally fails closed without them.

## Preconditions

1. Payments owner and finance owner approve a non-production Razorpay account and test amount.
2. DevOps confirms an approved HTTPS sandbox endpoint and isolated database/test data.
3. Owner stores secrets in the approved secret manager; values never enter source, chat or logs.
4. Confirm webhook signature scheme, raw-body handling, event ID/idempotency policy and replay window.
5. Confirm no live mode, real customer data or production database is selected.

## Proposed sandbox checks

- Create one sandbox order with server-derived amount.
- Complete or simulate provider-approved test payment.
- Deliver a genuine signed sandbox webhook and verify settlement once.
- Replay the same event and confirm no duplicate settlement.
- Send forged/missing/altered signature and confirm rejection.
- Verify failed/abandoned payment does not confirm inventory.
- Process one approved sandbox refund; verify amount bound and idempotency.
- Reconcile provider dashboard, application ledger and booking state.

No transaction or refund was initiated. Rollback/containment is to disable online payment capability and preserve the evidence if any check fails.

