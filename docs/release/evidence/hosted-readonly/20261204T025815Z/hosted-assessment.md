# Hosted assessment

**Not executed.** `supabase/recovery/production_assessment_readonly.sql` was not run because the access gate is BLOCKED.

- No database connection was opened.
- No read-only transaction was started.
- No schema, catalog, RLS, grants, Storage, RPC, or extension data was collected.

What the script would yield once access exists (sections 1–9): connection/TLS identity, migration ledger, per-table RLS + policy counts, RLS-enabled tables with zero policies, all SECURITY DEFINER functions with owner/`proconfig`/effective `anon`/`authenticated`/`service_role` EXECUTE, full `pg_policies` rows, extension placement, `cli_login_postgres` role and membership state, and objects owned by the read-only role.

Local reference only (not hosted evidence): a disposable PostgreSQL 17 cluster built from the baseline plus all 89 migrations produced 143 SECURITY DEFINER functions, 12 anon-executable and 64 authenticated-executable, all with pinned `search_path`.

Status: **BLOCKED**.
