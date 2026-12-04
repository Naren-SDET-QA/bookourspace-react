# Access gate

Checked 2026-12-04T02:58:15Z. Values are reported as set/unset only; no secret was read or printed.

| Requirement | Observed | Status |
|---|---|---|
| `BOS_RECOVERY_PROJECT_REF` | unset | FAIL |
| `BOS_RECOVERY_HOST` | unset | FAIL |
| `BOS_RECOVERY_PORT` | unset | FAIL |
| `BOS_RECOVERY_DBNAME` | unset | FAIL |
| `BOS_RECOVERY_DBUSER` | unset | FAIL |
| `PGPASSFILE` | unset | FAIL |
| `PGSSLROOTCERT` | unset | FAIL |
| Passfile on disk (`~/.pgpass`, `~/.config/bos/pgpass`, `~/.bos/pgpass`) | absent | FAIL |
| CA on disk (`~/.config/bos/ca.pem`) | absent | FAIL |
| MCP alternative path | `grok mcp list-tools supabase` → exit 1, "requires authentication" (last checked 2026-12-04 00:59 IST) | FAIL |
| Local PostgreSQL 17 available for later rehearsal | `postgresql@17` running on 127.0.0.1:5432; clients 17.11 | PASS (tooling only) |

The intended role `bos_recovery_readonly` exists only as provisioning SQL in `supabase/recovery/production_readonly_role_provisioning.sql`; it has never been created.

**Gate: BLOCKED.** No workaround was attempted, per instruction.
