# BookOurSpace LOGIN Role — Privilege and Dependency Audit
Date: 2026-12-01

## Supplied role evidence
- cli_login_postgres: LOGIN true, INHERIT false, BYPASSRLS false, CREATEROLE false, CREATEDB false, connlimit -1.
- Membership: member of postgres; admin_option=false, inherit_option=false, set_option=true.
- postgres: CREATEROLE true, CREATEDB true, BYPASSRLS true, not superuser.
- No active sessions observed at query time.
- No role-specific settings returned.
- No owned pg_class objects or pg_namespace schemas.
- CONNECT on postgres and template1; TEMP on postgres; no effective CREATE privilege in supplied checks.
- No information_schema table grants or routine/usage rows returned.

## Interpretation
The role had no demonstrated direct object grants or ownership in the supplied results. However, explicit SET ROLE postgres creates an assumable privilege path. Empty information-schema results do not prove absence of inherited, membership-derived, provider-managed, default, or historical privileges. Password validity is separate from rolcanlogin: an expired password can prevent password authentication while LOGIN remains true and does not prove the role was disabled.

## Dependency analysis
Repository review found no approved application consumer for cli_login_postgres. Potential consumers include the historical CLI operation, provider-managed temporary connection flow, local developer tooling, and any undisclosed external integration. Cloud Run, CI/CD, backup, support, and external consumer use cannot be established from local files without secret metadata and provider audit evidence.

## Required provider checks
Read-only provider/database evidence must cover role attributes, memberships, grants including inherited/set-role paths, ownership, authentication logs, audit logs, role creation/alter/drop events, database activity, and current cleanup state. Do not run further passwordless linked CLI database commands.

## Result
Direct privilege exposure: PARTIALLY VERIFIED. Historical use and dependency inventory: NOT VERIFIED. Hosted changes: ZERO.

