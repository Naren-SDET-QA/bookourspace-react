# BookOurSpace CLI Incident Finalization Plan

Date: 2026-12-01
Project: `obkfgxjzlscungkhbyvq`

## Current evidence

**CONDITIONALLY VERIFIED:** project identity is correct and healthy. Read-only SQL verified that `cli_login_postgres` exists, `rolcanlogin=false`, `rolvaliduntil` is expired, and the role is still a member of `postgres` with `admin_option=false`, `inherit_option=false`, `set_option=true`. Database CONNECT is true; CREATE is false; TEMPORARY is true. No active session for the role was returned. A current `postgres` management session was visible, which is not evidence of suspect-role use.

**VERIFIED:** the role was not used by the local React application or CI/CD repository search. Previous provider-log searches found no role-specific creation, authentication, SET ROLE, or DROP ROLE events in the queried windows.

**BLOCKED:** provider lifecycle history, historical use, provider-managed dependency, and the outcome of any prior DROP ROLE request remain unavailable.

## Supported cleanup path

Supabase documents `DELETE /v1/projects/{ref}/cli/login-role` as an experimental/Beta Management API endpoint for deleting CLI login roles. It must not be called until Support/owner approval confirms that the project is eligible, no provider workflow depends on the role, and the current NOLOGIN state and membership are understood.

## Approval-gated sequence

1. Obtain Supabase Support's lifecycle/dependency answer and preserve the case ID.
2. Capture a fresh read-only catalog snapshot and verify no suspect session.
3. Approve the exact endpoint, actor, timing, rollback/Support path and observation window.
4. Call the official endpoint only under that approval; do not manually recreate, revoke, grant or drop the role.
5. Re-run read-only role, membership, ownership, privilege and session queries.
6. Verify CLI migration inspection, application health, CI/CD checks and provider logs without passwordless CLI database login.

**Status:** containment is verified; permanent cleanup is **OWNER APPROVAL REQUIRED / BLOCKED**. Incident closure is not claimed.

