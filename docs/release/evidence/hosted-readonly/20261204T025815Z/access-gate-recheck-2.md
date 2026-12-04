# Access gate — recheck 2

- UTC: 2026-12-04T03:02:57Z (08:32 IST)
- HEAD: `0a412b3eb018c9eeb6052b79710a504ee8251d7a`
- Branch: `feat/universal-gps-tracking` (ahead 6)
- Worktree: 395 entries (305 untracked / 90 modified), **0 staged**

## Result: STILL BLOCKED — no provisioning detected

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

No role was created, no credential was generated, no passfile was written, and no hosted command was attempted. `production_assessment_readonly.sql` and the recovery preflight were **not** run.

## Exact owner setup required

1. In the Supabase Dashboard for project `obkfgxjzlscungkhbyvq`, open SQL Editor and run
   `supabase/recovery/production_readonly_role_provisioning.sql`. It creates `bos_recovery_readonly`
   as NOLOGIN with no memberships and read-only grants.
2. Download the project's SSL certificate from Settings → Database → SSL configuration and save it as
   `~/.config/bos/ca.pem`.
3. Create `~/.config/bos/pgpass`, mode `600`, containing one line:
   `aws-0-ap-south-1.pooler.supabase.com:5432:postgres:bos_recovery_readonly:<password>`
   The password must never be pasted into chat, code, or a report.
4. Export, in the shell that will run the preflight:
   ```
   BOS_RECOVERY_PROJECT_REF=obkfgxjzlscungkhbyvq
   BOS_RECOVERY_HOST=aws-0-ap-south-1.pooler.supabase.com
   BOS_RECOVERY_PORT=5432
   BOS_RECOVERY_DBNAME=postgres
   BOS_RECOVERY_DBUSER=bos_recovery_readonly
   PGPASSFILE=$HOME/.config/bos/pgpass
   PGSSLROOTCERT=$HOME/.config/bos/ca.pem
   ```
5. Run `BOS_RECOVERY_CHECK_ONLY=1 bash supabase/recovery/logical_recovery_preflight.sh`, then the same
   command without the flag. The preflight does not yet assert the role name, so confirm the printed
   `ROLE_FLAGS` first field is `bos_recovery_readonly` and not `postgres`.

Status: **BLOCKED**. Production remains NO-GO.
