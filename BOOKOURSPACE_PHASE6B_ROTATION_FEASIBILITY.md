# BookOurSpace Phase 6B — Rotation Feasibility

## Feasibility result

**CONDITIONALLY READY** for a future owner-approved rotation; **not ready to execute now**.

## Consumer assessment

- React/Node server: identifiable source consumers use `SUPABASE_SECRET_KEY` or legacy `SUPABASE_SERVICE_ROLE_KEY`; update path is technically clear.
- Browser: no service-role consumer; no browser update should be made.
- Cloud Run: template update path is clear, but active revision, Secret Manager version and IAM mapping are missing.
- CI/CD: repository-level references are identifiable, but hosted secret bindings and logs are missing.
- Flutter/native: no service-role reference found in this repository; external build configuration is unknown.
- Supabase Edge Functions: no repository function tree; provider inventory is required.
- Local development/tests: synthetic local service-role fixtures exist; do not replace them with hosted credentials.
- Administrative/backup tools: external usage is unknown; owner inventory required.

## Safe sequence once prerequisites are met

1. Record the affected secret name/version and incident decision without reading the value.
2. Complete hosted/external consumer inventory and confirm project/environment separation.
3. Obtain owner-approved replacement credential and store it as a new server-only secret version.
4. Update staging/test consumers, then backend/Cloud Run, CI/CD, Edge Functions and external services in dependency order.
5. Verify startup, Supabase calls, account closure/media validation, authorization-negative tests and relevant webhooks.
6. Observe old-version use without logging values.
7. Obtain separate approval and invalidate the old credential.
8. Verify old-version rejection, client bundle exclusion, logs and all consumer health.

## Rollback

Before invalidation, revert consumers to the prior version only within an approved bounded window. After confirmed compromise, do not restore the exposed credential; issue a new replacement and disable optional privileged paths if necessary.

## Blocking prerequisites

Complete consumer matrix, replacement readiness, deployment identity, rollback owner/window, provider invalidation semantics and explicit SR-001/SR-002/SR-003 approvals.

