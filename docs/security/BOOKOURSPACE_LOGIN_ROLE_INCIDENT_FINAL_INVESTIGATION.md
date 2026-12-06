# BookOurSpace LOGIN Role Incident — Final Investigation
Date: 2026-12-01
Project: obkfgxjzlscungkhbyvq / ap-south-1

## Executive summary
**OPEN — POSSIBLE WRITE — UNRESOLVED.** Local evidence confirms that Supabase CLI 2.117.0 used a passwordless linked-database path capable of calling provider operation v1.createLoginRole with read_only:false. Owner-supplied SQL confirms a role named cli_login_postgres existed with LOGIN and membership allowing explicit SET ROLE postgres. No direct table grants, owned objects, active sessions, or effective CREATE privileges were returned by the supplied checks. This does not prove the role was unused or that it never assumed postgres.

## Evidence classification
| Finding | Classification |
|---|---|
| CLI v2.117.0 emitted login-role initialization before linked migration listing | CONFIRMED |
| CLI code path could call v1.createLoginRole with read_only:false | CONFIRMED locally |
| cli_login_postgres existed with rolcanlogin=true | CONFIRMED by owner-supplied SQL |
| Membership permitted SET ROLE postgres | CONFIRMED by owner-supplied SQL |
| Direct table/routine grants and owned objects | NOT OBSERVED in supplied query results |
| Provider accepted the original request | NOT VERIFIED |
| Historical SET ROLE, DDL, DML, role/grant or data changes | NOT VERIFIED |
| Automatic expiry/cleanup completed | NOT VERIFIED |
| Unauthorized access or data modification | NOT VERIFIED |

## Timeline
- 2026-11-29 around 15:03 UTC: linked migration-list command ran with CLI 2.117.0; exact provider request result unknown.
- 2026-12-01 04:20:10.846632+00: password validity timestamp reported for cli_login_postgres; interpretation requires provider context.
- Query-time owner checks: no active sessions observed; exact query timestamp not supplied.
- Current cleanup state: unknown.

## Privilege impact
The role was not superuser and had rolbypassrls=false, but membership in postgres with set_option=true allowed explicit role assumption. The postgres role was reported as createrole, createdb, and bypassrls capable. Therefore direct-grant emptiness is insufficient to dismiss the exposure.

## Missing evidence
Provider audit/request records, role creation/alter timestamps, role membership history, authentication logs, source IP/application name, SET ROLE evidence, DDL/DML audit history, cleanup/expiry records, and affected-consumer inventory.

## Closure criteria
Provider evidence must establish request outcome, role lifecycle, grants/membership, activity, cleanup, and any data/role changes. Security owner must approve containment and credential decisions. Until then the incident remains open and production is NO-GO.

Hosted changes performed: ZERO.

