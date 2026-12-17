# BookOurSpace Phase 31 — Production Maintenance Runbook

## Status: PREPARED — execution requires separate explicit authorization

Run only during an owner-approved maintenance window by named operators. Do not substitute local evidence for production evidence.

1. **Identity:** record the approved Supabase project and GCP project/service identity from the deployment owner; verify against the change ticket without printing secrets.
2. **Incident:** review the temporary login-role incident, confirm containment, inspect approved logs, and obtain security-owner closure.
3. **Credentials:** inventory secret owners and rotation dates; rotate only under an approved change, then verify revocation and service restart.
4. **Schema:** read the migration ledger and schema version; compare to the reviewed manifest without applying migrations during verification.
5. **Authorization:** execute approved least-privilege checks for Auth, RLS, Storage, RPC, session revocation, and cross-user isolation using disposable/approved accounts.
6. **Backup/PITR:** verify provider backup/PITR configuration, retention, restore target, and RPO/RTO evidence.
7. **Recovery:** perform a controlled restore rehearsal only on an approved isolated target; record checksums, schema, auth, Storage metadata, and application health.
8. **Monitoring:** verify health, error, auth, payment, database, latency, and security alerts; test notification routing without creating customer impact.
9. **Deployment:** verify immutable artifact, environment bindings, migration approval, canary/rollback plan, and operator access.
10. **Rollback:** record the exact prior artifact/configuration, trigger conditions, owner, communications path, and post-rollback verification.

Required outputs are signed evidence, timestamps, operator identities, ticket/change ID, pass/fail results, and explicit go/no-go approval. This runbook was not executed against production.
