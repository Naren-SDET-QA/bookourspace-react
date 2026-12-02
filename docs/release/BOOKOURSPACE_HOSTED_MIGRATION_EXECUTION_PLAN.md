# Hosted migration execution plan — NOT AUTHORIZED

Date: 2026-11-30  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`

This is a preparation packet. It does **not** authorize `--apply`, `supabase db push`, role changes, or production targeting.

## Target identity

| Claim | Required fact |
|---|---|
| Mumbai `obkfgxjzlscungkhbyvq` | **Development** project only. Production startup refuses this ref (`PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT`). |
| Production Supabase | **Not identified.** `BOS_PRODUCTION_SUPABASE_PROJECT_ID` is unset. Cloud Run substitutions still say `REPLACE_WITH_PRODUCTION_SUPABASE_PROJECT_REF`. |
| Apply tool | `bash supabase/install_mumbai_migrations.sh --apply` only. Never `supabase db push`. |
| Approval env | `BOS_MUMBAI_APPLY_APPROVED` must equal `obkfgxjzlscungkhbyvq` (the ref, not `1`). Also `BOS_MUMBAI_CONFIRM_REF` equal to the same ref. |

Do not apply these files to production. A dedicated production project must exist first, with its own backup/PITR and a separate owner yes.

## Pending files (local chain vs last hosted snapshot)

Last read-only hosted ledger (prior session, development project): 85 rows (baseline + 84 files) through `20261127170000`. Local: baseline + **86** files. Manifest **PASS**.

| Version | File | sha256 | Begin/commit | Hosted |
|---|---|---|---|---|
| `20261129100000` | `application_session_revocations.sql` | `67ca8fd20495ed37a7fa6c5b2014676320de8e1d362dee70256eb7ed611ab6dd` | yes | reported absent |
| `20261130120000` | `advertisement_campaigns.sql` | `7107ba715453fa16c525ef95596a1fa925adb9d74eca91453066310e8d16c42f` | yes | reported absent |

Both files are additive. Ads migration creates NOLOGIN `bookourspace_ads_server` (no LOGIN). Session-revocation creates `private.application_session_revocations` with RLS forced.

## Preconditions (each needs its own owner yes)

1. Reconfirm live ledger with a **read-only** compare (`compare_migration_history.sh` / `BEGIN READ ONLY`). Stop if extras, renames, or checksum drift appear.
2. LOGIN incident cleanup authorized separately (`DROP ROLE cli_login_postgres` after session check). Status this tracker: **POSSIBLE WRITE — UNRESOLVED**.
3. Encrypted backup **before** apply. Skip-backup is forbidden (`BOS_MUMBAI_SKIP_BACKUP_APPROVED` must be empty).
4. Isolated restore of that dump on disposable PostgreSQL 17.11 **PASS**.
5. PITR window recorded from the project dashboard (not inferred from a dump).
6. `BOS_MUMBAI_BACKUP_DIR` points at a new `*.gpg` outside the repo.
7. Profile backfill: skip only if missing profiles still 0.
8. Double-apply preflight **PASS** against the restore replica from item 4 (see below). Blocking: both installers refuse `--apply` without it.

## Double-apply preflight (mandatory, blocking)

`20261129100000_application_session_revocations.sql` is single-shot: it creates
`application_session_revocations_server_only` without a guard, so a second apply
fails mid-file with `policy "application_session_revocations_server_only" for
relation "application_session_revocations" already exists`. A rolled-back single
apply does not reproduce that failure, so it cannot be caught by review alone.

Run the guard against the loopback restore replica of the **pre-apply** state
(the item 4 rehearsal), never against hosted:

```bash
BOS_MIGRATION_PREFLIGHT_TARGET='postgres://postgres@127.0.0.1:<port>/<restore-db>'
npm run migration:preflight -- --target "$BOS_MIGRATION_PREFLIGHT_TARGET" \
  --migration supabase/migrations/20261129100000_application_session_revocations.sql \
  --migration supabase/migrations/20261130120000_advertisement_campaigns.sql
```

- The target must be loopback (`localhost`, `127.0.0.1`, `::1`); a hosted host or
  pooler is refused before any connection.
- It does not read `supabase_migrations.schema_migrations`; each file is probed
  inside `begin; … rollback;`, so nothing persists. It reports `idempotent` or
  `single-shot` and refuses (`DOUBLE_APPLY_REFUSED`) when the version is already
  present on the replica or was already attempted in the current window.
- Exit `0` = cleared, `2` = refusal/blocked, `1` = probe failure. A failed run
  writes no claim, so a corrected retry is not deadlocked.
- Attempts are claimed in `$TMPDIR/bos-migration-apply-window.json` for 12 h per
  target + version. `--new-window` is only for a confirmed non-committed attempt;
  never use it to retry a committed apply.
- Enforcement, not convention: `supabase/install_mumbai_migrations.sh --apply`
  requires `BOS_MIGRATION_PREFLIGHT_TARGET` and re-runs the preflight per pending
  file immediately before that file's first hosted statement;
  `supabase/install_production_migrations.sh` requires it too and refuses
  `--apply` without it. Neither has a skip flag.

The migration files stay unchanged; the mitigation is this gate, not editing an
unapplied single-shot file.

## Apply sequence if Mumbai development is later authorized

This is still **not** production.

1. `bash supabase/install_mumbai_migrations.sh --plan` (local).
2. Authorized `--backup-only` (`BOS_BACKUP_AUTHORIZED=backup-only` + `BOS_PROD_REF_CONFIRM=<ref>`).
3. Isolated restore rehearsal PASS.
4. Double-apply preflight against that replica must exit 0 (**blocking**, see above).
5. Owner yes for `--apply` with `BOS_MUMBAI_APPLY_APPROVED=<ref>` and `BOS_MIGRATION_PREFLIGHT_TARGET=<loopback replica url>`.
6. Apply the two pending files only (installer skips versions already in `schema_migrations`; the installer re-runs the preflight per file and stops on refusal). Treat `20261129100000` as single-shot: at most one committed apply, no replay.
7. Post-apply read-only: history 87 rows, ads role NOLOGIN, revocation table present, public RLS still all-on, no new LOGIN roles.

## Production apply (separate project)

Blocked until a dedicated production project ref exists and is **not** in `DEVELOPMENT_SUPABASE_PROJECT_REFS`. Then repeat backup → restore → double-apply preflight (loopback replica) → PITR → checksum review → per-file authorization. Do not copy Mumbai as production.

## Rollback

Installer has no down-migration for these two files. Rollback is restore-forward from the pre-apply encrypted dump (or PITR). `DROP ROLE bookourspace_ads_server` and dropping `ad_campaigns` would be a separate destructive write and is not part of this packet.

## Not executed

No hosted connection, dump, apply, or role change was performed by this document.
