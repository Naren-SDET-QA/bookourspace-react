# LOGIN and credential-rotation status — 2026-11-30 continuation

Status: **POSSIBLE WRITE — UNRESOLVED**  
Rotation: **OPEN — PLANNING ONLY — NOT AUTHORIZED**  
Remediation plan: `docs/security/LOGIN_INCIDENT_REMEDIATION_PLAN.md` (local investigation complete; hosted steps unauthorized).  
This document is investigation only. No hosted connection, `DROP ROLE`, `ALTER ROLE`, password reset, or secret rewrite was performed in this continuation.

## `cli_login_postgres`

| Claim | Standing treatment |
|---|---|
| Role name | `cli_login_postgres` (CLI-minted catalog object on development Mumbai) |
| This continuation | **Not re-queried.** Prior catalog notes are historical and do not close the incident. |
| Prior read-only notes (2026-11-29/30, development `obkfgxjzlscungkhbyvq`) | Role present; `rolcanlogin=true`; `rolvaliduntil` recorded as `2026-11-29 15:08:03.833159+00`; member of `postgres`; 0 table grants; 0 live backends; **not dropped** |
| Gate L / R2 leak | Pooler password leak remains **OPEN** until rotation evidence exists |
| Owner standing | Incident stays **POSSIBLE WRITE — UNRESOLVED** until a **new** authorized verification |

Cleanup (`DROP ROLE` / `NOLOGIN`) is a hosted write. Do not run it from this packet.

Do not use PATH `/Users/aa/.local/bin/supabase` (v2.117.0) against the linked project.

## Credential rotation

Source: `docs/security/PRODUCTION_CREDENTIAL_ROTATION_RUNBOOK.md`

- Execution status: **not started**
- Strategy A (replacement LOGIN role) vs B (postgres password reset): **not selected**
- Runbook architecture sentence that treated Mumbai as shared Dev+Prod is **stale**; stamped 2026-11-30. Production must use a dedicated project.
- Consumers still needing a rotation plan after a production project exists: Cloud Run `bos-listings-database-url`, Keychain `bos-production-backup`, local `BOS_LISTINGS_DATABASE_URL` / `BOS_MUMBAI_DATABASE_URL`, backup DSN, CI, any remaining CLI pooler login

No rotation, Keychain overwrite, or Secret Manager version create was performed.

## Required owner yes (separate packets)

1. Read-only catalog re-query of development Mumbai (optional; does not close production).
2. `DROP ROLE cli_login_postgres` after session check.
3. Database password rotation on the **correct** project, then consumer updates.
4. Dedicated production project provisioning before any production rotation.
