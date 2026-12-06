# LOGIN-role incident outcome — 2026-11-30

Project: `obkfgxjzlscungkhbyvq` (ap-south-1)  
Method: read-only `psql` via the backup Keychain DSN. No `supabase` CLI. No `CREATE`/`DROP`/`GRANT`. No secret values printed.

## Verdict

**CONFIRMED WRITE, CURRENTLY EXPIRED.**

The 2026-11-29 `supabase migration list --linked` path did create a provider LOGIN role. The role object is still present. Its password validity has expired. It has no table grants. It was **not** dropped.

Incident status is no longer “possible write unresolved.” Cleanup (`DROP ROLE`) remains a separately authorized hosted write and was **not** performed.

## Evidence (non-secret)

| Field | Value |
|---|---|
| Role name | `cli_login_postgres` |
| `rolcanlogin` | true |
| Superuser / createrole / replication / bypassrls | false |
| `rolvaliduntil` | `2026-11-29 15:08:03.833159+00` |
| Table grants (`information_schema.role_table_grants`) | 0 |
| Membership | `cli_login_postgres` → `postgres` |
| Incident CLI time | ~2026-11-29 15:03 UTC |
| Role TTL | ~5 minutes; expired the same day |

PostgreSQL rejects login after `rolvaliduntil`. The role can no longer authenticate. The catalog row remains.

## Hosted schema snapshot from the same session

- `supabase_migrations.schema_migrations` rows: 85 (baseline marker + 84 files)
- Latest hosted version: `20261127170000`
- Local files: 86
- Missing on hosted: `20261129100000_application_session_revocations`, `20261130120000_advertisement_campaigns`
- Public tables with RLS enabled: 92 / 92

## Required owner follow-up (writes)

1. `DROP ROLE cli_login_postgres;` after confirming no session uses it.
2. Rotate the database password and update Keychain / Secret Manager (still unconfirmed).
3. Do not run PATH `/Users/aa/.local/bin/supabase` (v2.117.0) against the linked project. Use Homebrew CLI 3.x or `psql` with an explicit DSN.

## Reassessment addendum — 2026-11-29 19:17:20+00 (read-only)

Catalog re-query on development `obkfgxjzlscungkhbyvq` (`BEGIN READ ONLY` / `ROLLBACK`). No `DROP`/`ALTER`/`GRANT`. See `docs/release/BOOKOURSPACE_HOSTED_PRODUCTION_AUTHORIZATION_REASSESSMENT.md`.

| Field | This session |
|---|---|
| Role | `cli_login_postgres` still present |
| `rolcanlogin` | true |
| `rolinherit` | false |
| `rolvaliduntil` | `2026-11-29 15:08:03.833159+00` (expired) |
| Membership | member of `postgres`; `admin_option=false`; grantor `supabase_admin` |
| Table grants | 0 |
| `pg_shdepend` | 0 |
| Live backends for this `usename` | 0 |

Unverified in this addendum: that the 2026-11-29 CLI invocation created the role; that the Gate L leaked password still works; that the `postgres` password was rotated. Keychain still authenticates as `postgres`. Status remains **CONFIRMED CATALOG OBJECT, CURRENTLY EXPIRED**; cleanup not performed.
