# BookOurSpace Owner Approval Required

Date: 2026-12-01

The following actions require separate explicit approval. No approval is inferred from prior reports.

1. Supabase function-grant and `search_path` remediation, including review of the 12 anonymous and 64 authenticated `SECURITY DEFINER` findings.
2. Enabling leaked-password protection in Supabase Auth.
3. Any RLS policy change or extension relocation.
4. Permanent cleanup of `cli_login_postgres` membership or role, after Supabase Support confirms the supported procedure.
5. Creation, rotation, revocation, or invalidation of service credentials.
6. Updates to Cloud Run, Secret Manager, CI/CD secrets, Edge Function configuration, OAuth, Razorpay, IAM, or deployments.
7. Hosted migrations, backup/PITR changes, restore rehearsals, or production data operations.

Each approval must specify project/environment, exact operation, scope, window, preconditions, verification evidence, rollback/containment, and named owner. Until then, keep `cli_login_postgres` as `NOLOGIN`, preserve all credentials, and keep hosted readiness blocked.
