# Blockers and owner actions

| # | Blocker | Status | Owner action |
|---|---|---|---|
| 1 | No read-only production access | BLOCKED | Create `bos_recovery_readonly` via `supabase/recovery/production_readonly_role_provisioning.sql`; download Supabase CA; create mode-600 passfile; export `BOS_RECOVERY_*`, `PGPASSFILE`, `PGSSLROOTCERT` |
| 2 | Hosted schema/RLS/RPC/Storage parity unknown | BLOCKED | Run `production_assessment_readonly.sql` after (1) |
| 3 | Hosted migration ledger unknown | BLOCKED | Section 2 of the same script; reconcile against the 89-file manifest |
| 4 | `cli_login_postgres` incident open, credential compromised | OPEN | Revoke CLI token; `ALTER ROLE cli_login_postgres NOLOGIN` + rotate or drop; run `BOOKOURSPACE_CLI_LOGIN_OWNER_RUNBOOK.md` queries; obtain Supabase Support statement |
| 5 | No verified backup / restore rehearsal | BLOCKED | Approve backup identity + artifact handling; take backup; restore into disposable loopback PG 17 |
| 6 | Provider configuration unverified | BLOCKED | Razorpay console evidence, OAuth redirect allowlist, Maps restrictions/terms, email provider; SMS/Push remain deferred |
| 7 | MCP authentication failing | BLOCKED | `grok mcp login supabase` and confirm `grok mcp list-tools supabase` exits 0 |

Production verdict: **NO-GO**. No hosted change was made in this phase.
