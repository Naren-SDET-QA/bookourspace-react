# BookOurSpace Phase 52C.11 — Controlled Hosted Verification Report
Date: 2026-11-30

## Scope and safety

Repository identity matched: /Users/aa/Downloads/bookourspace-react, branch feat/universal-gps-tracking, HEAD 6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0. Current status contained 154 lines; existing changes were preserved.

No hosted systems, provider audit channels, credentials, migrations, backups, restores, deployments, IAM, Secret Manager, payments, email, or production data were accessed or modified. Owner authorization for hosted inspection was not supplied, so every hosted gate below is BLOCKED or NOT VERIFIED.

## LOGIN incident

Confirmed local evidence: Supabase CLI v2.117.0, selected from /Users/aa/.local/bin/supabase, emitted Initialising login role... during the prior linked migration-list command around 2026-11-29 15:03 UTC. Local binary inspection found a v1.createLoginRole request with read_only:false when no database password was supplied.

Provider acceptance, request ID, temporary role identity, grants, memberships, TTL, expiry, cleanup, connection identity, network-ban activity, credential impact, and data effects are **NOT VERIFIED**. Incident status remains **POSSIBLE WRITE — UNRESOLVED**.

Required inspection approval: security/incident owner and provider audit access. Required evidence: redacted request status, role identifier, grant scope, lifecycle/cleanup, and related audit events. Credential rotation, role cleanup, and invalidation require separate modification approval.

## Hosted gate matrix

| Gate | Status | Exact evidence required |
|---|---|---|
| Production Supabase project identity | BLOCKED | Authoritative project/org/region record and endpoint identity |
| Migration ledger parity | BLOCKED | Current hosted ledger compared with 86-file local manifest/checksums and two pending versions |
| Schema/object parity | BLOCKED | Read-only catalog of tables, views, functions, indexes, triggers, roles, grants, and unexpected objects |
| RLS | BLOCKED | Policy definitions, enabled/forced state, owners, grants, and approved two-account probes |
| Storage | BLOCKED | Bucket metadata and policy definitions; no object download required |
| Edge Functions | BLOCKED | Deployed function metadata, source revision, JWT verification, CORS/authorization configuration, health |
| Authentication/session | BLOCKED | Deployed React/session behavior and hosted revocation evidence |
| PITR/recovery | BLOCKED | PITR state, retention, newest restore point, freshness, recovery timestamp, approved restore evidence |
| Cloud Run | BLOCKED | Revision, image/source mapping, IAM, service account, secret-reference/version IDs, health/log metadata |
| Production integrations | BLOCKED | Payment/webhook/refund, email delivery, legal approval, booking/inventory evidence |

## Read-only verification sequence

1. Obtain written inspection approval and confirm the exact production project reference.
2. Capture redacted Supabase identity, ledger, schema, RLS, Storage, and Edge Function metadata.
3. Capture recovery dashboard metadata without starting backup/restore operations.
4. Capture Cloud Run/IAM/Secret Manager reference metadata without reading payloads or changing bindings.
5. Run only approved non-mutating two-account authorization and health probes.
6. Reconcile results against the local manifest, security matrix, and Phase 52C.10 baseline.

No operation in this sequence is authorized by this report; it is an owner-review procedure.

## Final hosted verification result

**BLOCKED / NOT VERIFIED.** No authoritative hosted evidence was available. Production remains NO-GO.
