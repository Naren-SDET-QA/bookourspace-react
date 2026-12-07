# Phase 8 Hosted Execution Approval

## Current verdict

**BLOCKED — OWNER APPROVAL REQUIRED.**

## Proposed independent approvals

1. Apply `20261201000000_pin_catalog_function_search_paths.sql` to the specified Supabase project, with pre/post catalog and application verification.
2. Perform a function-by-function review and any grant changes for the 12 anonymous and 64 authenticated `SECURITY DEFINER` findings.
3. Decide whether the eight RLS/no-policy tables are intentionally backend-only; approve only narrowly justified policies.
4. Enable leaked-password protection through the supported Supabase Auth configuration path.
5. Decide whether to relocate `pg_trgm` from `public` after dependency and rollback review.

## Preconditions

- Confirm project identity and environment.
- Confirm current migration ledger and backup/PITR evidence.
- Review application callers and negative tests.
- Define rollback/containment and maintenance window.
- Record explicit owner, scope, timestamp, and approval for each item.

## Prohibited now

No hosted migration, grant/revoke, RLS policy, Auth setting, extension change, role operation, credential action, deployment, or provider API mutation was performed. `cli_login_postgres` remains `NOLOGIN`.
