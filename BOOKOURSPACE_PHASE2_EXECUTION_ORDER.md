# BookOurSpace Phase 2 Execution Order

This is an approval-gated order, not an execution record.

1. **Freeze and evidence baseline.** Preserve the dirty checkout, record project identity, current NOLOGIN catalog snapshot, provider Support case and redacted configuration inventory. Verify: timestamps and hashes recorded. Rollback: none; containment is NOLOGIN.
2. **Close the provider-evidence gap.** Ask Supabase to confirm role origin, dependency, history and supported deletion endpoint. Verify: written non-secret answer and request status. If unavailable, classify BLOCKED and stop.
3. **Approve CLI cleanup.** Owner names the exact official endpoint, actor, window, rollback/support path and observation period. Verify: post-operation catalog and provider checks. Rollback: do not recreate; use Support/recovery.
4. **Establish recovery evidence.** Identify PITR/backup source and perform an isolated restore rehearsal only after approval. Verify RPO/RTO and application invariants. Rollback: dispose isolated target.
5. **Reconcile migrations.** Review hashes, dependencies, transaction boundaries, role/grant implications and disposable results. Verify hosted ledger immediately before any future apply. No apply in this phase.
6. **Inventory and rotate credentials.** Map server, CI/CD, Flutter, Cloud Run and external consumers by secret name/version. Cut over staged replacements, verify, then revoke old versions. No rotation now.
7. **Verify OAuth and payment sandboxes.** Confirm callback/provider configuration, execute only approved non-production tests, and reconcile audit/webhook evidence. No live transactions.
8. **Verify production identity/separation.** Read-only confirm GCP, Cloud Run, Supabase ref, Secret Manager bindings, Auth origin and payment mode. Keep deployment blocked if any mismatch remains.
9. **Owner gate.** Review all evidence and sign a separate decision for each hosted write/deployment. Until then, hosted readiness remains BLOCKED.

