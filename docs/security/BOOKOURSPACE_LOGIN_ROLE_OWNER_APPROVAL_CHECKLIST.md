# BookOurSpace LOGIN Role — Owner Approval Checklist
Date: 2026-12-01

| Decision | Approval required | Status |
|---|---|---|
| Obtain provider audit records for v1.createLoginRole | Security/incident owner | PENDING |
| Inspect hosted role and audit metadata read-only | Supabase owner | PENDING |
| Revoke postgres membership | Security + database owner | NOT APPROVED |
| Set role NOLOGIN | Security + database owner | NOT APPROVED |
| Rotate affected credentials | Security + every consumer owner | NOT APPROVED |
| Drop cli_login_postgres | Database owner + provider confirmation | NOT APPROVED |
| Execute migrations | Release/database owner and recovery approval | NOT APPROVED |
| Deploy Cloud Run | Release/cloud owner | NOT APPROVED |

## Required evidence before write approval
- Exact provider request outcome and role identifier.
- Current role attributes, memberships, sessions, ownership and grants.
- Historical audit evidence for authentication, SET ROLE, DDL, DML and role changes.
- Consumer inventory and cutover plan.
- Verified recovery point and rollback plan.
- Owner-confirmed target and change window.

## Proposed closure sign-off
Incident status may change from POSSIBLE WRITE — UNRESOLVED only after independent provider evidence resolves acceptance, lifecycle, privilege use, cleanup and impact. Until then: OPEN, production NO-GO, hosted changes ZERO.

