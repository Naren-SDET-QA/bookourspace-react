# `cli_login_postgres` retain-but-disable read-only evidence

Captured: 2026-12-17  
Target: `obkfgxjzlscungkhbyvq`  
Method: Supabase read-only SQL inspection; no writes executed

| Check | Result |
|---|---|
| `rolcanlogin` | `false` |
| `rolvaliduntil` | `2026-12-17 04:39:32.807809+00` (expired at capture) |
| `rolsuper` / `rolcreaterole` / `rolcreatedb` | `false / false / false` |
| `rolinherit` / `rolreplication` / `rolbypassrls` | `false / false / false` |
| `rolconnlimit` | `-1` |
| Membership | member of `postgres` |
| Membership `SET` | `true` |
| Membership `INHERIT` | `false` |
| Membership `ADMIN` | `false` |
| Active sessions | `0` |
| Owned relations | `0` |
| Owned functions | `0` |
| `pg_shdepend` dependency rows | `0` |

## Security assessment

The role cannot authenticate while `NOLOGIN` remains in force and its expiration
is past. `rolinherit=false` means the membership is not automatically inherited
into ordinary role sessions, and `admin_option=false` prevents the role from
granting/revoking the `postgres` role. Residual risk remains because the role can
request `SET ROLE postgres` if an authorized administrator or provider restores
LOGIN or otherwise uses the membership on its behalf. The membership is therefore
not zero-risk and should remain a tracked security exception.

No password, token, secret, or role credential was recorded.

## Independent verification SQL

```sql
select rolname, rolcanlogin, rolvaliduntil, rolsuper, rolcreaterole,
       rolcreatedb, rolinherit, rolreplication, rolbypassrls, rolconnlimit
from pg_roles where rolname = 'cli_login_postgres';

select member.rolname, parent.rolname, m.set_option,
       m.inherit_option, m.admin_option
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname = 'cli_login_postgres';

select count(*) from pg_stat_activity
where usename in ('cli_login_postgres','cli_login_postgres.obkfgxjzlscungkhbyvq');
```

Expected retained-state result: `NOLOGIN`, expired, no sessions, no owned objects,
membership present with `SET=true`, `INHERIT=false`, `ADMIN=false`.
