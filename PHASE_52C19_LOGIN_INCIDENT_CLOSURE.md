# PHASE 52C.19 — LOGIN incident closure

Date: 2026-12-01 (UTC)
Related: F6 §3.1 (`F6_LOCAL_DEV_RECOVERY_VALIDATION_REPORT.md`), Supabase CLI v2.117.0

## Incident (evidence-backed)

While diagnosing `supabase db dump --linked --dry-run`, CLI **v2.117.0** printed the generated `pg_dump` script, including `export PGPASSWORD=...` for a freshly minted role `cli_login_postgres`. F6 recorded that the value appeared on stdout, was not written to repo files, and is a CLI-managed dump helper rather than the project database password.

## Live role state (2026-12-01)

Queried `pg_roles` on production `obkfgxjzlscungkhbyvq`:

| Attribute | Value |
|---|---|
| `rolname` | `cli_login_postgres` |
| `rolcanlogin` | true |
| `rolsuper` | false |
| `rolreplication` | false |
| `rolbypassrls` | false |
| `rolvaliduntil` | **2026-11-29 15:08:03+00** (expired before this audit) |
| Owned relations | 0 |
| Owned namespaces | 0 |
| Member of | `postgres` |

The leaked password is past `rolvaliduntil`. PostgreSQL rejects login for an expired role. Residual risk is the leftover role object still present in the catalog.

## Cleanup attempts (failed — documented)

1. `REVOKE postgres FROM cli_login_postgres` as pooler user `postgres.<ref>` → `42501` only roles with ADMIN option on `postgres` may revoke.
2. `DROP ROLE IF EXISTS cli_login_postgres` as the same user → `42501` requires `CREATEROLE` and ADMIN option on `cli_login_postgres`.
3. Management API `POST /v1/projects/{ref}/database/query` `DROP ROLE IF EXISTS cli_login_postgres` → same `42501`.

The role was created by a higher platform principal (CLI login-role mint). This checkout cannot drop it with the available postgres/Management SQL rights.

`--dry-run` was **not** used in this phase.

## Closure status

**PARTIAL — expired, not dropped.**

| Gate | Result |
|---|---|
| Provider evidence that the role was created | PASS — role exists in `pg_roles` |
| Grants | Member of `postgres`; no owned relations |
| Expiry | PASS — `rolvaliduntil` 2026-11-29 |
| Cleanup | **BLOCKED** — insufficient privilege to `DROP ROLE` |
| Password rotation of the leaked secret | N/A — role expired; password cannot be rotated without recreating the role |
| Project database password | Not the leaked secret; see credential rotation report |

## Owner action still required

In the Supabase dashboard SQL as `supabase_admin`, or via a future CLI dump cycle that the platform uses to recycle login roles:

```sql
DROP ROLE IF EXISTS cli_login_postgres;
```

Until then, do not run `supabase db dump --dry-run` on this project. Prefer CLI v3+ if dump tooling is needed; do not upgrade solely to close this ticket.
