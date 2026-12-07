# BookOurSpace Phase 7 Owner Approval Request

Date: 2026-12-01

No hosted remediation is requested for execution by this report. The following independent approvals are required before any hosted action:

## Approval A — Read-only hosted evidence collection

Approve a redacted inventory of Cloud Run revisions, Secret Manager secret names/version metadata/IAM, CI/CD bindings, Supabase Edge Function secret references, and native/external consumers. Values must not be retrieved or recorded. Evidence must identify project and environment scope.

## Approval B — Replacement credential preparation

Approve creation or issuance of a replacement credential only after every consumer is mapped and the provider-supported mechanism is confirmed. No creation occurred in Phase 7.

## Approval C — Coordinated configuration rollout

Approve updating each identified hosted/local consumer and deploying only after a tested order, health checks, rollback path, and maintenance window are accepted. No deployment occurred.

## Approval D — Old credential invalidation

Approve revocation/invalidation only after replacement use is verified across all consumers and rollback/containment is ready. The old value must never be displayed. No invalidation occurred.

## Approval E — CLI role cleanup

Approve no action at present. `cli_login_postgres` must remain `NOLOGIN`; membership and `SET ROLE` state must not be changed until Supabase confirms the supported procedure and scope.

## Required approval record

For each approval, record: owner, exact project/environment, operation, date/window, expected impact, preconditions, verification evidence, rollback/containment, and explicit APPROVE or REJECT. Silence is not approval.

## Current recommendation

Approve only read-only evidence collection if the owner has the required console permissions. Do not approve credential rotation, invalidation, deployment, or PostgreSQL role cleanup until the remaining evidence is complete and separately reviewed.
