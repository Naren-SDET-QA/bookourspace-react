# Backup / PITR execution plan — NOT AUTHORIZED

Date: 2026-11-30  
Repository: `/Users/aa/Downloads/bookourspace-react`

This packet prepares hosted backup, restore, and PITR evidence. It does **not** authorize taking a hosted dump, changing PITR settings, rotating credentials, or applying migrations.

## What is already proven locally

`bash supabase/tests/run_backup_recovery_drill.sh` on a throwaway PostgreSQL 17.11 cluster:

- Applies baseline + every local migration (86 files)
- `pg_dump -Fc` then restore into a second database
- Catalog match (tables, views, functions, policies, RLS, indexes)
- Profile-privacy assertions on the restored copy

That proves the **migration package** restores. It does **not** prove hosted PITR, Storage object bytes, or production recoverability.

## Hosted artifacts (historical, development project)

Encrypted dumps exist under `/Users/aa/BookOurSpace_Backups/react/` for Mumbai `obkfgxjzlscungkhbyvq`. Those dumps are **development** snapshots. They are not a production restore point.

Known limits:

- `pg_dump` includes auth/storage **metadata**, not Storage object bytes
- GPG encrypt is ready on the backup keyring; interactive decrypt needs pinentry
- Skip-backup remains forbidden for a future apply

## Required hosted evidence (each a separate owner yes)

### 1. Identity

- Confirm the dump target is the intended project ref
- Mumbai `obkfgxjzlscungkhbyvq` = development
- Production project must be a different ref, not yet identified

### 2. Encrypted backup-only

```text
BOS_BACKUP_AUTHORIZED=backup-only
BOS_PROD_REF_CONFIRM=<exact-ref>
BOS_MUMBAI_BACKUP_DIR=<new directory outside the repo>
bash supabase/install_mumbai_migrations.sh --backup-only
```

Success criteria:

- New `backup.dump.gpg` outside the repo
- Recipient fingerprint recorded (not the secret)
- SHA-256 of ciphertext recorded
- No migration applied

### 3. Isolated restore rehearsal

- Decrypt on a workstation with pinentry (do not leave plaintext in the repo)
- Restore into disposable PostgreSQL 17.11
- Compare public table count, RLS enabled/disabled, policy count, auth user count, latest `schema_migrations` version
- Wipe plaintext after hashing

### 4. PITR

Dashboard / project-management evidence required:

- PITR enabled
- Retention window (days)
- Latest restore point timestamp
- Region `ap-south-1` for Mumbai development; production region recorded separately

A dump is not PITR. Do not claim PITR from `pg_dump` success.

### 5. Then, and only then, migration apply

Follow `docs/release/BOOKOURSPACE_HOSTED_MIGRATION_EXECUTION_PLAN.md`. The apply installer still requires a new `.gpg` path and refuses skip-backup.

## Production

Production backup/PITR must be taken on the **dedicated production** project after it exists. Reusing a Mumbai development dump as a production backup is forbidden.

## Finalized hosted procedure (still not executed)

Use this order. Each numbered item is a separate owner yes. Do not skip backup.

### Mumbai development dump

1. Owner names ref `obkfgxjzlscungkhbyvq` and confirms **development**.
2. `BOS_BACKUP_AUTHORIZED=backup-only` `BOS_PROD_REF_CONFIRM=obkfgxjzlscungkhbyvq` `BOS_MUMBAI_BACKUP_DIR=<new dir outside repo>`.
3. `bash supabase/install_mumbai_migrations.sh --backup-only`.
4. Record ciphertext sha256, GPG recipient fingerprint, directory mode `700`.
5. Restore into disposable PostgreSQL 17.11; compare table/RLS/policy/migration counts.
6. Wipe plaintext.

### PITR (dashboard)

Owner captures screenshots/export (no secrets):

- PITR enabled true/false
- Retention days
- Latest restore point timestamp
- Region

A dump is not PITR. Hosted PITR remains **UNVERIFIED** until those fields exist.

### Production

Repeat dump + restore + PITR on the **dedicated production** project after it exists. `supabase/install_production_migrations.sh` refuses Mumbai. Do not copy a Mumbai dump forward as a production restore point.

## Not executed

No hosted backup, decrypt of a new archive, PITR change, or restore against hosted data was performed by this document.
