# BookOurSpace — `cli_login_postgres` Owner Decision Record

Date: 2026-12-17  
Status: **DECISION REQUIRED — LOGIN GATE OPEN**

## Current verified state

Evidence: `docs/release/evidence/hosted-readonly/20261217-cli-login-retain-state.md`

`cli_login_postgres` is retained, `NOLOGIN`, expired, non-superuser,
non-createrole, non-createdb, non-replication, `NOBYPASSRLS`, `NOINHERIT`, with
zero sessions, zero owned relations/functions and zero dependency rows. It remains
a member of `postgres` with `SET=true`, `INHERIT=false`, `ADMIN=false`.

## Owner decision comparison

| Option | Security | Operational impact | Status |
|---|---|---|---|
| A — retain membership with documented residual-risk acceptance | Authentication remains blocked, but privileged delegation remains possible | No provider intervention; exception requires periodic review | Owner decision required; LOGIN open |
| B — retain role but request provider removal of `postgres` membership | Removes residual delegated-role path while preserving the disabled role for audit | Requires provider action and independent post-change evidence | **Recommended; owner/provider action required** |

## Recommended decision

Choose **Option B**. Keeping the role preserves audit history, while removing its
`postgres` membership eliminates unnecessary privileged delegation. Do not attempt
the membership change through the current connection because it lacks `ADMIN OPTION`.

Owner decision: `A / B / DEFER` ____________________  
Decision reference: ____________________  
Owner/date: ____________________

Provider support reference: ____________________  
Provider response date: ____________________  
Provider operator/reference: ____________________

## Prepared provider request

> Project: `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11). Please retain the role
> `cli_login_postgres` but keep it `NOLOGIN` and expired. Remove only its
> membership in role `postgres`, if provider authority confirms the change is
> safe. Do not drop/recreate the role, reset credentials, change application
> roles, modify RLS/grants, run migrations, change booking flags, deploy, or alter
> production data. Capture before/after role attributes, expiration, memberships
> and options, sessions, owned relations/functions, dependency rows and effective
> privileged-role access. Return the change reference and independent verification
> showing the role retained, NOLOGIN, expired, zero `postgres` membership, zero
> sessions, zero owned objects and zero unresolved dependencies. Do not include
> passwords, tokens or secrets.

This request explicitly does **not** authorize dropping or recreating the role,
enabling LOGIN, changing its password, changing application roles, modifying
RLS/grants, migrations, booking flags, deployment or production data.

## Independent post-change verification SQL

```sql
select rolname, rolcanlogin, rolvaliduntil, rolsuper, rolcreaterole,
       rolcreatedb, rolinherit, rolreplication, rolbypassrls, rolconnlimit
from pg_roles where rolname = 'cli_login_postgres';

select member.rolname as member_role, parent.rolname as granted_role,
       m.set_option, m.inherit_option, m.admin_option
from pg_auth_members m join pg_roles member on member.oid=m.member
join pg_roles parent on parent.oid=m.roleid
where member.rolname='cli_login_postgres';

select count(*) from pg_stat_activity
where usename in ('cli_login_postgres','cli_login_postgres.obkfgxjzlscungkhbyvq');
select count(*) from pg_class where relowner='cli_login_postgres'::regrole;
select count(*) from pg_proc where proowner='cli_login_postgres'::regrole;
select count(*) from pg_shdepend where refobjid='cli_login_postgres'::regrole::oid;
```

Expected Option B result: role exists, `NOLOGIN`, expired, no `postgres`
membership, zero sessions, zero owned relations/functions and zero dependency
rows. Until recorded independently, LOGIN remains **OPEN** and production
remains **NO-GO**.
