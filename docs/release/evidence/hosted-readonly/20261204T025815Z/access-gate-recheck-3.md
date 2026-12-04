# Access gate — recheck 3

- UTC: 2026-12-04T03:05:57Z (08:35 IST)
- HEAD at check: `50eba2b` (`docs(evidence): recheck hosted read-only access gate (still blocked)`)
- Branch: `feat/universal-gps-tracking`
- Target required: `obkfgxjzlscungkhbyvq`

## Result: BLOCKED — owner provisioning is still unavailable

Values were checked as set/unset only. No credential contents were read or
printed.

| Requirement | Observed |
|---|---|
| `BOS_RECOVERY_PROJECT_REF` | unset |
| `BOS_RECOVERY_HOST` | unset |
| `BOS_RECOVERY_PORT` | unset |
| `BOS_RECOVERY_DBNAME` | unset |
| `BOS_RECOVERY_DBUSER` | unset |
| `PGPASSFILE` | unset |
| `PGSSLROOTCERT` | unset |
| `~/.pgpass`, `~/.config/bos/pgpass`, `~/.bos/pgpass` | absent |
| `~/.config/bos/ca.pem`, `~/.bos/ca.pem` | absent |

The config-only preflight was intentionally invoked without credentials and
failed closed with exit 2 before any connection attempt:

`BLOCKED: BOS_RECOVERY_PROJECT_REF must match the approved production project.`

No role was created, no credential or passfile was written, no hosted command
was run, and `production_assessment_readonly.sql` was not executed.

## Owner setup required

1. Provision `bos_recovery_readonly` using
   `supabase/recovery/production_readonly_role_provisioning.sql` in the
   Supabase project `obkfgxjzlscungkhbyvq`.
2. Download the project CA to `~/.config/bos/ca.pem`.
3. Create `~/.config/bos/pgpass` with mode `600`, containing the approved
   session-pooler entry for `bos_recovery_readonly`; never expose the password.
4. Export the five `BOS_RECOVERY_*` variables plus `PGPASSFILE` and
   `PGSSLROOTCERT` in the execution shell.
5. Run config-only preflight, then the real preflight, and confirm the reported
   role is `bos_recovery_readonly` before running the read-only assessment.

Status: **BLOCKED**. Production remains **NO-GO**.
