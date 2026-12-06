# BookOurSpace Hosted Blockers

Date: 2026-12-01

| Severity | Blocker | Status | Required evidence/action |
|---|---|---|---|
| P0 | CLI login role has unresolved membership/`SET ROLE` path despite `NOLOGIN` | BLOCKED | Supabase Support confirmation and supported cleanup procedure; no role mutation now |
| P0 | Service-role credential affected version, consumers, and invalidation status unknown | BLOCKED | Redacted Cloud Run, Secret Manager, CI, Edge/native inventory and provider status |
| P1 | Supabase advisor reports 12 anon and 64 authenticated callable `SECURITY DEFINER` functions | OWNER APPROVAL REQUIRED | Function-by-function exposure review, then approved migration or grants change |
| P1 | Five mutable `search_path` functions | OWNER APPROVAL REQUIRED | Review and approved `SET search_path` migration |
| P1 | Leaked-password protection disabled | OWNER APPROVAL REQUIRED | Auth owner approval and provider-console change |
| P1 | Eight RLS-enabled tables have no policies | BLOCKED / OWNER APPROVAL REQUIRED | Confirm intentional private/service-only tables; apply only approved policy change |
| P2 | `pg_trgm` installed in `public` schema | OWNER APPROVAL REQUIRED | Confirm extension dependency and approved relocation plan |
| P1 | Backup/PITR freshness, retention, restore point, RPO/RTO unavailable | BLOCKED | Provider console evidence and approved disposable restore rehearsal |
| P1 | Production Cloud Run identity, revision, IAM, health and secret versions unavailable | BLOCKED | GCP read-only inventory |
| P1 | OAuth and Razorpay provider evidence unavailable | BLOCKED | Provider sandbox/configuration evidence and owner approval |
| P1 | Flutter role derivation and account-deletion backend boundary unresolved | BLOCKED | Canonical repository/Edge Function source and hosted RLS evidence |

Production remains **NO-GO** until P0/P1 blockers are resolved with evidence.
