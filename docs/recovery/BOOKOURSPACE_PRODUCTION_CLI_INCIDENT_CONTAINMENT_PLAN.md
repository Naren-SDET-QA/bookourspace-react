# BookOurSpace — Production CLI incident containment and verification plan

Date: 2026-12-04 (Asia/Calcutta)
Repository: `/Users/aa/Downloads/bookourspace-react`
Development Supabase ref: `obkfgxjzlscungkhbyvq` (Mumbai / `ap-south-1`, PostgreSQL 17.11). A dedicated production project is not created or identified.
HEAD: `f44fcfc` — Git state untouched (0 staged)

Related evidence:
`docs/recovery/BOOKOURSPACE_READ_ONLY_BACKUP_RECOVERY_CAPABILITY_ASSESSMENT.md`,
`BOOKOURSPACE_PRODUCTION_READINESS_OWNER_REPORT_20261203.md` (Addendum 3),
`BOOKOURSPACE_CLI_LOGIN_OWNER_RUNBOOK.md`,
`BOOKOURSPACE_CLI001_SUPABASE_SUPPORT_REQUEST.md`.

## 1. Incident summary

A documented `supabase db dump --dry-run` produced login-role initialization and password-bearing output according to the supplied owner evidence. The current validity and exposure of that credential are **UNVERIFIED**; no unauthorized access has been established. Backup and restore remain blocked until the role state, local session state, and credential lifecycle are independently confirmed.

## 2. Timeline (local, verified)

| Time (IST) | Event |
|---|---|
| 00:13:37 | Phase started. `git rev-parse` = `f44fcfc`; `git status --porcelain` = 400 entries; **0 staged**. Agent shell had no `BOS_RECOVERY_*`, no `PGPASSFILE`, no `PGSSLROOTCERT`, and no passfile/CA under `~/.config`, `~/.bos`, or `~/.pgpass`. |
| 00:13:46 | Versions inspected: `psql`, `pg_dump`, `pg_restore` = 17.11 (Homebrew); `supabase` = 2.117.0. `supabase db dump --help` read (documents `--dry-run` as "Prints the pg_dump script that would be executed"). `supabase/.temp/cli-latest` mtime updated by the CLI's own version check. |
| ~00:14 | `supabase db dump --dry-run --project-ref obkfgxjzlscungkhbyvq` executed, exit **0**. Output began with `Initialising login role...`, then `DRY RUN: *only* printing the pg_dump script to console.`, then `Dumping schemas from remote database...`, then a script containing `PGHOST=db.obkfgxjzlscungkhbyvq`, `PGPORT=5432`, `PGUSER=cli_login_postgres`, `PGPASSWORD=<redacted>`, `PGDATABASE=postgres`. |
| 00:16 | `git status` unchanged; only `supabase/.temp/cli-latest` had a new mtime. No repository file was written by the command. |
| 00:20 | Assessment report and readiness addendum written, both secret-free. |
| 00:16:34 (next check) | HEAD still `f44fcfc`, 400 entries, 0 staged. |

The command was executed once. It was not repeated, and no other database, CLI dump, or provider command was run.

## 3. Confirmed versus unverified hosted effects

**Confirmed locally**

1. The CLI printed a role-initialisation message *before* the dry-run branch, so a Management API call path ran even though `--dry-run` was requested.
2. The CLI had a password for `cli_login_postgres` at that moment — either freshly generated or previously stored.
3. The printed script targeted `db.obkfgxjzlscungkhbyvq:5432` with user `cli_login_postgres` — a direct connection, not the pooler.
4. No local Git or repository state changed.

**Unverified (must not be asserted either way)**

1. Whether `cli_login_postgres` was created, rotated, or merely re-read.
2. Whether any role attribute (`rolcanlogin`, `rolvaliduntil`), grant, or membership changed.
3. Whether the password printed matches a currently valid credential.
4. Whether the role has connected recently, and from where.
5. Whether the historical incident's original role state was ever cleaned up.

Production modification status is therefore **UNVERIFIED**, not "none".

## 4. Credential exposure classification

| Attribute | Assessment |
|---|---|
| Secret type | Database login password for a temporary CLI role (`cli_login_postgres`) |
| Exposure vector | Owner-reported password-bearing CLI stdout; the value and its recipients are not reproduced or independently verified |
| Persisted to repository? | **No** — no repository file contains it; reports carry `<redacted>` only |
| Persisted elsewhere | Local terminal scrollback, agent transcript/logs, possibly shell history |
| Blast radius | Potential direct PostgreSQL login as a role whose current validity and grants are unknown |
| Classification | **Potentially exposed / current validity UNVERIFIED** |
| Constraint honoured | The value was not searched for, copied, re-printed, or written to any file during this phase |

No grep for the literal secret was performed, precisely because that would replicate it into new logs.

## 5. Owner/provider rotation steps

The exposed credential is a **database role password**, not a Supabase API key, so it cannot be rotated from the project's API-key page. Recommended order:

1. **Revoke the CLI's management credential** so the tool cannot re-provision the role: Dashboard → Account → Access Tokens → revoke the token used by `supabase login` on this machine. If the CLI instead reuses a linked session, remove it with `supabase logout` (local only).
2. **Neutralise the role** in Dashboard → Database → SQL Editor (owner session):
   ```sql
   ALTER ROLE cli_login_postgres NOLOGIN;
   ALTER ROLE cli_login_postgres PASSWORD '<new random value generated in the dashboard>';
   ```
   `NOLOGIN` alone is sufficient to stop password use; rotating the password additionally invalidates the printed value for any future `LOGIN` re-enable.
3. **If the role is not needed**, use the supported cleanup instead of rotation: review dependencies, then `DROP ROLE cli_login_postgres;` — only after confirming no ownership or membership depends on it. This is the terminal fix and should be preferred once the CLI no longer requires it.
4. **Open a support case** using the already-drafted `BOOKOURSPACE_CLI001_SUPABASE_SUPPORT_REQUEST.md`, asking for confirmation of whether role initialisation performed a write and for supported cleanup guidance. Support is the only party that can attest to the Management API side effect.
5. **Purge local copies** after rotation: clear terminal scrollback and shell history for the session, and review `supabase/.temp/` (it holds `pooler-url` and `linked-project.json`, which may embed credentials). Do not read those files into a log to inspect them; delete or replace them as part of re-linking.

Steps 1–5 are owner actions. None was performed here.

## 6. Role-state evidence required to close the incident

Run through the existing `BOOKOURSPACE_CLI_LOGIN_OWNER_RUNBOOK.md` (read-only SQL, owner session, redacted output):

1. `SELECT rolname, rolcanlogin, rolsuper, rolinherit, rolbypassrls, rolcreaterole, rolcreatedb, rolconnlimit, rolvaliduntil FROM pg_roles WHERE rolname IN ('cli_login_postgres','postgres');`
2. Memberships: rows in `pg_auth_members` where the role is member or parent.
3. Object/table/function grants to the role, and role ownership.
4. `pg_stat_activity` filtered for `usename = 'cli_login_postgres'` (current sessions).
5. Postgres logs for the role around the incident window (Dashboard → Logs), redacted.
6. Support confirmation of the Management API call and its effect.

Closure requires: rotation/`NOLOGIN`/`DROP` confirmed, no unexpected membership or ownership, no active sessions, and a written provider statement.

## 7. Preflight identity-gate remediation (implemented; proposal retained as history)

**Status update 2026-12-04 18:50 IST:** the gate below is now implemented in the
working/staged revision of `supabase/recovery/logical_recovery_preflight.sh`.
Verified by source review and by its guard test
(`supabase/tests/logical_recovery_preflight_guard_test.sh`, exit 0, **37 checks
passed**), which covers: `BOS_RECOVERY_DBUSER` must equal
`bos_recovery_readonly`; post-connect `current_user` and `session_user` must both
match (so `SET ROLE` cannot launder an identity); and the connected role's
attributes are audited. The original proposal is retained below as history, not
as outstanding work.

Reviewed source at `supabase/recovery/logical_recovery_preflight.sh` (current revision, 121 lines, mtime 00:10:37). It validates project ref, pooler host, port, database, passfile mode, CA presence, TLS, server version, and read-only session. It **does not** validate the connected role name or reject elevated attributes — which is why the privileged `postgres` identity passed with `ROLE_FLAGS: postgres|false|true|true|true|true`.

Proposed patch (not applied: the file is shared with a concurrent session; apply after confirming ownership):

```bash
# After the DBUSER syntax checks, before any connection:
EXPECTED_ROLE="${BOS_RECOVERY_EXPECTED_ROLE:-bos_recovery_readonly}"
if [ "$DBUSER" != "$EXPECTED_ROLE" ] && [ "${BOS_RECOVERY_ALLOW_PRIVILEGED_ROLE:-0}" != '1' ]; then
  fail "BOS_RECOVERY_DBUSER must be $EXPECTED_ROLE; set BOS_RECOVERY_ALLOW_PRIVILEGED_ROLE=1 to acknowledge a privileged identity."
fi

# After ROLE_ROW is captured, before the PASS line:
IFS='|' read -r role_name role_super role_createrole role_createdb role_bypassrls role_replication <<EOF
$ROLE_ROW
EOF
if [ "$role_super" = 't' ] || [ "$role_createrole" = 't' ] || [ "$role_createdb" = 't' ] || [ "$role_replication" = 't' ]; then
  [ "${BOS_RECOVERY_ALLOW_PRIVILEGED_ROLE:-0}" = '1' ] \
    || fail "connected role $role_name carries elevated privileges; refusing without BOS_RECOVERY_ALLOW_PRIVILEGED_ROLE=1."
  printf 'WARNING: privileged role %s accepted by explicit override.\n' "$role_name" >&2
fi
```

Rationale: `BYPASSRLS` is legitimately required for a *complete* dump (otherwise RLS hides rows and the backup is silently incomplete), but `CREATEROLE`, `CREATEDB`, `REPLICATION`, and superuser never are. The gate keeps `BYPASSRLS` usable while forcing an explicit acknowledgement for everything else, and defaults to the least-privilege role name.

## 8. Closure criteria

| # | Criterion | Evidence source |
|---|---|---|
| 1 | Printed password no longer valid (rotated or role set `NOLOGIN`/dropped) | Owner SQL output after the change |
| 2 | Role state known: existence, `rolcanlogin`, `rolvaliduntil`, attributes | Runbook query 1 |
| 3 | Membership and ownership verified as expected (ideally none) | Runbook queries 2–3 |
| 4 | No active sessions for the role | `pg_stat_activity` |
| 5 | Provider statement on whether dry-run wrote anything | Supabase Support reply |
| 6 | Local copies purged (history, scrollback, `supabase/.temp`) | Owner attestation |
| 7 | Backup identity decided (`bos_recovery_readonly` + scoped `BYPASSRLS`) | Written owner decision |

## 9. Current backup and restore decisions

- **Backup creation: NO-GO.** Credential lifecycle and role state are unverified, the backup identity is undecided, and artifact handling (path, encryption, retention) is unapproved.
- **Restore rehearsal: NO-GO.** No artifact exists, and the local disposable target has not been authorised.

Both remain NO-GO until §8 closes and the earlier assessment's approvals are granted.

## 10. Status of this phase

| Item | Result |
|---|---|
| Production configuration changed by this phase | **No** (documentation and source review only) |
| Database commands executed | **None** |
| Provider changes | **None** |
| Secret printed or written | **No** |
| Production modification state | **UNVERIFIED** pending provider confirmation |

## 11. Evidence reconciliation update — 2026-12-04 (owner-supplied)

| Evidence | Conservative interpretation |
|---|---|
| Owner ran `ALTER ROLE cli_login_postgres NOLOGIN;` and SQL Editor returned `Success. No rows returned` | An attempted containment action is reported; provider-side execution context and subsequent state still require independent evidence. |
| Supplied role query returned `rolcanlogin=false`, `rolsuper=false`, `rolcreaterole=false`, `rolcreatedb=false`, `rolbypassrls=false`, `rolreplication=false`, with the supplied `rolvaliduntil` | `rolcanlogin=false` and the listed attributes were verified **at the time of the supplied query**. This does not prove the role has remained unchanged. |
| Later terminal output included `Initialising login role...`, `DRY RUN`, and `Dumping schemas from remote database...` | Current hosted role state cannot be assumed from the earlier query. The `DRY RUN` text alone does not prove the run was harmless or read-only. |
| Owner selected `No` during `supabase logout`; CLI returned `context canceled` | Local logout was **NOT COMPLETED**. |
| Owner decision not to revoke tokens at this time | Token revocation was **NOT PERFORMED**; this is an owner decision, not closure evidence. |
| Password rotation/removal and Supabase Support confirmation | **NOT VERIFIED / NOT SUPPLIED**. |

No unauthorized access has been established by the supplied evidence. The password must not be described as confirmed compromised or exposed to an unauthorized party. Incident status remains **OPEN / UNVERIFIED**. Backup creation and restore rehearsal remain **NO-GO** pending their separate approval and evidence gates.

## 11. Implemented control — 2026-12-04 00:52 IST

Repository check confirmed that **no script, npm script, or CI job invoked `supabase db dump`**; the unsafe invocation was issued manually against the linked project while following incident guidance. The fix therefore adds a guard rather than deleting a call site.

| File | Change |
|---|---|
| `scripts/guard-supabase-cli.mjs` (new) | Command-position detector for `supabase db dump`, `db dump --dry-run`, `db pull/push/reset`, remote `migration`, `link`, `login/logout`, `functions/storage/secrets`. `--dry-run` is explicitly classified as **not** read-only. Detects env-prefixed invocations (`PGPASSWORD=… supabase db dump`). Redacts credentials in any reported line. CLI modes: `--scan`, `--check "<command>"`. Prose in comments and reports stays allowed. |
| `supabase/recovery/logical_recovery_preflight.sh` | Fail-closed guard inserted immediately after `fail()`, **before** any binary check or connection: rejects any argument and rejects `BOS_RECOVERY_SUPABASE_CLI` / `BOS_RECOVERY_ALLOW_DUMP`. Exit 2, no psql, no CLI. |
| `package.json` | New `guard:supabase-cli` script; `lint` now runs the guard after `tsc --noEmit`, so existing CI (`.github/workflows/ci.yml` line 45) enforces it without a workflow edit. |
| `tests/cli-dump-guard.test.mjs` (new) | 10 regression tests, no network or database. |

Test results: `tsx --test tests/cli-dump-guard.test.mjs` → **10 passed, 0 failed**, exit 0. `npm run lint` → exit 0 with `PASS: no forbidden Supabase CLI invocation`. `bash -n` on the preflight → exit 0. `git diff --check` → exit 0.

Remaining limitation: a human can still type the command in a terminal — this control prevents the *repository* from doing so and makes an accidental opt-in fail closed, but it cannot stop an operator running the CLI outside the repo.
