# BookOurSpace Phase 6C — Service-Role GO / NO-GO

## Decision

**NO-GO for credential rotation.** The hosted consumer inventory and exact credential/version status are incomplete.

## Read-only evidence completed

- Repository server-side candidate consumers and Cloud Run template references inventoried.
- Browser/client boundary reviewed; no service-role exposure found locally.
- Native templates reviewed; only public Supabase values are defined there.
- CI workflow reviewed for local safety/secret scanning; hosted secret bindings remain unavailable.

## Evidence still unavailable

- Exact affected secret name/version and project-side status.
- Cloud Run services, revisions, active secret-version references and runtime IAM.
- Secret Manager version state/last-use metadata without payload retrieval.
- GitHub/CI hosted secret bindings and historical logs.
- Supabase Edge Function inventory/configuration.
- Flutter/native external build variables.
- Backup, operator and other external consumers.
- Provider-supported read-only evidence of old credential activity or invalidation status.

## Approvals still required

Security owner must approve evidence collection scope; project/Supabase owner must provide provider metadata; DevOps must authorize read-only GCP/Secret Manager/CI inspection; application/native owners must attest external consumers. SR-001 replacement creation, SR-002 consumer updates and SR-003 invalidation remain separate and unapproved.

## Prohibited

Do not retrieve or print credentials, rotate/revoke secrets, update hosted secret stores, deploy, write to databases, run migrations or operate PostgreSQL roles. Do not use passwordless CLI database commands. Keep `cli_login_postgres` NOLOGIN.

**Final verdict: BLOCKED BY MISSING EVIDENCE.**

