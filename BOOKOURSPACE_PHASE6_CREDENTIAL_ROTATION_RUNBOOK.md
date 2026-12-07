# BookOurSpace Phase 6 — Credential Rotation Runbook

Planning only; do not rotate in this phase.

## Preconditions

1. Owner identifies the affected secret name/version and confirms exposure evidence without revealing the value.
2. Inventory Cloud Run, CI/CD, Edge Functions, Flutter/native builds, local operators, backup tools and external services.
3. Confirm production/development project identity and a healthy approved deployment.
4. Obtain replacement credential through the provider-approved flow and store it in the approved secret manager.
5. Define maintenance/observation window, rollback authority and incident owner.

## Coordinated sequence

1. Create a new secret version; never print it or place it in Git/build args/browser variables.
2. Update consumers in dependency order: staging/test, backend runtime, CI/CD, Edge Functions/external services, then native build configuration if applicable.
3. Deploy/configure only after separate deployment approval; verify each consumer starts and authenticates.
4. Run health, Auth/API, database, account-closure/media, authorization-negative, webhook and payment-safety checks as applicable.
5. Observe logs for old-version use without exposing values.
6. Invalidate/revoke the old credential only after owner approval and no-old-use evidence.
7. Re-run client bundle and log leak scans; record versions, timestamps and results.

## Rollback/containment

If a consumer fails, stop the cutover and use the approved prior secret version only for the bounded rollback window. Do not restore an exposed value after confirmed compromise. Disable optional privileged capability if necessary, preserve evidence, and escalate to the owner/provider.

## Closure criteria

All consumers mapped and healthy, no client exposure, old credential invalidated, no old-version use during observation, provider/deployment evidence retained, and owner/security sign-off recorded.

