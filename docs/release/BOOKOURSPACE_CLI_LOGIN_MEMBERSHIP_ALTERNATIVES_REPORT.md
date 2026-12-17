# BookOurSpace — `cli_login_postgres` Membership Alternatives

Date: 2026-12-17  
Decision: **LOGIN OPEN — residual membership risk unresolved**

Evidence: `docs/release/evidence/hosted-readonly/20261217-cli-login-retain-state.md`

## Verified state

`cli_login_postgres` is `NOLOGIN`, expired, `NOINHERIT`, non-superuser,
`NOCREATEROLE`, `NOCREATEDB`, `NOREPLICATION`, `NOBYPASSRLS`, with zero active
sessions, owned relations/functions and dependency rows. It remains a direct
member of `postgres` with `SET=true`, `INHERIT=false`, `ADMIN=false`.

## Possible privilege paths

1. Direct connection is currently blocked by `NOLOGIN`; expiration is secondary.
2. If a session were established by provider/administrator authentication,
   direct membership with `SET=true` permits `SET ROLE postgres`; `NOINHERIT`
   prevents automatic use but does not remove this path.
3. Future indirect grants with `SET=true` could create additional role-switch
   paths, so the full membership graph must be checked after any change.
4. Provider/admin authority can restore LOGIN or modify membership outside the
   application RLS boundary.
5. `ADMIN=false` means this membership cannot itself grant or revoke
   `postgres` membership.

PostgreSQL documents that `INHERIT=false` blocks automatic inheritance while
`SET=true` permits `SET ROLE`; `ADMIN=false` blocks membership administration.
[Role membership](https://www.postgresql.org/docs/17/role-membership.html),
[GRANT role options](https://www.postgresql.org/docs/19/sql-grant.html), and
[SET ROLE](https://www.postgresql.org/docs/17/sql-set-role.html).

Supabase documents `postgres` as the default administrative role and
`supabase_admin` as an internal administrative role. [Supabase Postgres roles](https://supabase.com/docs/guides/database/postgres/roles).

## Decision matrix

| Option | Security impact | Operational impact | Verification | Decision |
|---|---|---|---|---|
| A. Retain membership; accept residual risk | Current login blocked, but `SET ROLE postgres` path remains | Lowest impact | Role/session/membership checks; provider intervention cannot be ruled out | Requires explicit risk acceptance; does not remove residual risk |
| B. Retain role; provider removes `postgres` membership | Removes residual delegated admin path while preserving audit history | Provider ticket and post-change evidence; no app downtime expected | Role retained, membership absent, zero sessions/objects/dependencies | **RECOMMENDED** |
| C. Retain membership; provider sets `SET=false` | Reduces direct switch path but leaves privileged membership | Provider change and verification required | `set_option=false` plus full membership graph | Less clean than B; requires residual-risk acceptance |

## Recommendation

Choose **Option B**: retain the disabled role for audit/forensics, remove only its
`postgres` membership through Supabase provider authority, and independently verify
the result. Option A is acceptable only with explicit owner risk acceptance.

## Provider support request

> Project `obkfgxjzlscungkhbyvq`, PostgreSQL 17.11. Retain
> `cli_login_postgres`; do not drop or recreate it. It is NOLOGIN and expired.
> Please confirm whether its direct `postgres` membership can safely remain. If
> not, remove only that membership, preserving all other role state. Do not enable
> LOGIN, reset credentials, alter application roles, change RLS/grants, run
> migrations, change booking flags, deploy or modify data. Return a provider
> change reference and independent before/after evidence for role attributes,
> membership graph and SET/INHERIT/ADMIN options, sessions, owned objects,
> dependencies and effective `SET ROLE postgres` ability. Do not return secrets.

## Verification requirement

Option B must show: role retained, NOLOGIN, expired, zero direct/indirect
`postgres` membership paths with SET enabled, zero sessions, zero owned
relations/functions and zero dependency rows. Option A requires explicit residual-
risk acceptance and recurring review. LOGIN remains open until the selected path
is complete and evidenced. Production remains **NO-GO**.
