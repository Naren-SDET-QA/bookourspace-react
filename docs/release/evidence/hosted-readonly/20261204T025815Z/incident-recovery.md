# CLI login-role incident and recovery status

## Incident

**OPEN / UNVERIFIED.** `supabase db dump --dry-run` printed `Initialising login role...` and a script containing a `PGPASSWORD` for `cli_login_postgres`. The credential is treated as compromised. Whether the CLI created or rotated the hosted role is unknown.

- Credential value: not recorded in this evidence set, not searched for, not reproduced.
- Role state (`rolcanlogin`, grants, memberships, `rolvaliduntil`): **UNKNOWN** — requires the owner runbook queries.
- Provider statement on the Management API call: **not received**.
- Containment (rotation / `NOLOGIN` / drop, CLI token revocation): **not performed**.

## Recovery

**BLOCKED.** No backup artifact exists; no restore rehearsal has been performed. `supabase/recovery/logical_recovery_preflight.sh` fails closed with exit 2 without the access gate. Local PostgreSQL 17.11 is available as a future disposable target.

Backup and restore remain NO-GO pending: a least-privilege backup identity, an approved artifact location/encryption policy, a verified restore point, and a named disposable target.
