# LOGIN incident — investigation close-out and remediation plan

Incident status: **POSSIBLE WRITE — UNRESOLVED**  
Execution status: **NOT AUTHORIZED**  
Date: 2026-11-30

This plan finishes the local investigation. It does **not** connect, DROP, ALTER, GRANT, or rotate.

## What is known (historical, not re-verified this run)

| Item | Historical note |
|---|---|
| Role | `cli_login_postgres` on development Mumbai `obkfgxjzlscungkhbyvq` |
| Origin | Supabase CLI v2.117.0 `createLoginRole(... read_only:false)` during `migration list --linked` ~2026-11-29 15:03 UTC |
| Catalog (2026-11-29 19:17 UTC read-only) | `rolcanlogin=true`; `rolvaliduntil=2026-11-29 15:08:03.833159+00`; member of `postgres`; 0 table grants; 0 live backends |
| Cleanup | **Not dropped** |
| Gate L / R2 | Pooler password leak **OPEN** until rotation evidence exists |
| Production | Role was observed on **development**. Production project does not exist. Do not assume the role exists in production. |

Standing owner rule: keep **POSSIBLE WRITE — UNRESOLVED** until a **new** authorized catalog query.

Do not use PATH `/Users/aa/.local/bin/supabase` (v2.117.0) against a linked project. Use Homebrew CLI 3.x or `psql` with an explicit DSN.

## Investigation complete locally

1. Role is a provider CLI login, not an application role.
2. Ads migration creates `bookourspace_ads_server` **NOLOGIN** — unrelated, safe locally.
3. Session-revocation table uses `service_role` only — no new LOGIN.
4. Application runtime uses HMAC sessions + optional durable revocation hashes — no `cli_login_postgres` consumer in source.
5. Consumers of the **postgres** password (pooler DSN) remain: installer, backup Keychain, future Cloud Run secret. Those are rotation consumers, not this role.

## Remediation (each step a separate owner yes)

### A. Authorized read-only re-query (development only)

```sql
BEGIN READ ONLY;
SELECT current_user, current_setting('transaction_read_only');
SELECT rolname, rolcanlogin, rolsuper, rolcreaterole, rolreplication, rolbypassrls,
       rolinherit, rolvaliduntil
  FROM pg_roles WHERE rolname = 'cli_login_postgres';
SELECT COUNT(*) FROM pg_stat_activity WHERE usename = 'cli_login_postgres';
SELECT r.rolname, m.admin_option, g.rolname AS grantor
  FROM pg_auth_members am
  JOIN pg_roles r ON r.oid = am.member
  JOIN pg_roles m ON m.oid = am.roleid
  JOIN pg_roles g ON g.oid = am.grantor
 WHERE r.rolname = 'cli_login_postgres';
ROLLBACK;
```

Success criteria: transaction_read_only on; ROLLBACK; no secret printed.

If the role is absent: record **CATALOG OBJECT GONE**; incident still open until Gate L rotation is evidenced.

If present and `rolvaliduntil` in the past: record **EXPIRED OBJECT STILL PRESENT**; proceed to B.

### B. DROP (hosted write)

Preconditions: A passed; `pg_stat_activity` count 0; no CLI command running; owner yes names the exact project ref.

```sql
DROP ROLE cli_login_postgres;
```

If DROP fails because of remaining grants, stop. Do not `CASCADE`.

### C. Password rotation

Follow `docs/security/PRODUCTION_CREDENTIAL_ROTATION_RUNBOOK.md`. Development and production are **separate** projects. Rotating Mumbai does not rotate production.

### D. Close incident

All required:

- [ ] Fresh catalog query recorded
- [ ] DROP result recorded **or** owner accepts expired-object residual risk in writing
- [ ] Development postgres password rotated and consumers updated
- [ ] Production project, if it exists, has no `cli_login_postgres` (or a documented CLI-minted TTL role the owner accepts)
- [ ] CLI v2.117.0 removed from operator PATH for this repo

Until then the tracker keeps **POSSIBLE WRITE — UNRESOLVED**.
