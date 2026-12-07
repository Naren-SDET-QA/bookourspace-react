# BookOurSpace Service-Role Rotation Plan

## Inventory

**VERIFIED:** repository configuration and deployment templates identify server-only consumers by variable name: `SUPABASE_SECRET_KEY` (with legacy service-role compatibility), `BOS_LISTINGS_DATABASE_URL`, `BOS_SERVER_HMAC_SECRET`, payment secrets and OAuth server secrets. Source guards prevent secret keys from entering `VITE_*` client configuration. No secret values were printed.

**BLOCKED:** the actual deployment secret store, Cloud Run revisions, CI/CD secret bindings, external operators and current secret age/usage were not accessible. A production project identity is not confirmed.

## Approval-gated rotation

1. Owner inventories every runtime, CI/CD, backup and operator consumer by secret name and version, without copying values.
2. Confirm the target project and current healthy deployment; capture a rollback window.
3. Create replacement credentials in the approved provider flow and store them under new secret versions.
4. Deploy/configure consumers in a controlled staging-first cutover; do not rotate this session.
5. Verify startup, Auth/API calls, database access, webhook verification, admin flows and negative authorization tests.
6. Revoke the old credential only after logs show no old-version use; retain a time-bounded rollback plan.

No rotation, credential read, deployment or hosted change was performed.

**Status:** **OWNER APPROVAL REQUIRED / BLOCKED**.

