# BookOurSpace — Controlled Production Launch Decision

Date: 2026-12-17  
Decision: **CONTROLLED LAUNCH PLAN — NOT YET AUTHORIZED**

## Approved business scope

The initial launch may allow real venue owners to register, replace explicitly
classified sample listings, upload media and manage their own listings. Sample
records must be separately classified and must never be bulk-deleted or confused
with customer-owned records after onboarding begins.

## Mandatory pre-launch gates

- Hosted migration ledger reconciled against the approved 15-file package.
- Hosted Auth, RLS, Storage ownership and API authorization independently verified.
- Edge/Pages deployment, environment configuration and rollback evidence complete.
- Registration and listing-management smoke tests pass against the approved target.
- Sample-data ownership and replacement rules are documented and enforced.
- A credible recovery plan is approved before accepting real customer data.

## Explicitly disabled at initial launch

- Online bookings and inventory holds.
- Customer payments, refunds and settlement flows.
- Any route whose server-side pricing, concurrency, payment or refund controls are
  not hosted-verified.

These features may be enabled only after separate production verification and
approval. Disabling them must fail closed at the API boundary, not only in the UI.

## Recovery policy

Historical restoration of disposable sample data is deferred as a launch
prerequisite. This does not waive recovery planning: before real customer data is
accepted, the owner must approve a no-cost backup/recovery strategy, retention,
restore owner, verifier, window and cleanup procedure. The existing R-3 physical
restore remains pending and is not claimed as completed.

## Current release decision

This policy changes the business launch scope, not the security or authorization
requirements. Production remains **NO-GO** until the mandatory pre-launch gates,
hosted ledger reconciliation and release approvals are independently evidenced.

## Active execution priorities

1. Obtain explicit approval for `cli_login_postgres` cleanup.
2. Obtain separate approval to disable the four online-booking flags.
3. Apply and verify sample-data deletion safeguards without touching customer-owned records.
4. Deploy and verify listing-only Edge/Pages routes.
5. Complete hosted owner-isolation, deployment, rollback and smoke tests.
6. Establish the recovery plan before accepting real customer data.

Migrations `20261214120000` and `20261214130000` remain deferred. The 15-file
hosted package and Services exclusion remain unchanged. No unapproved hosted
write, deployment or chargeable operation is authorized.
