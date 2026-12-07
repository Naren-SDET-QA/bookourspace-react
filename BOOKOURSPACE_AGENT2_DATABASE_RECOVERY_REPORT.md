# BOOKOURSPACE AGENT 2 — Database recovery report

Date: 2026-11-30  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`  
Mode: evidence review only. **No backup, dump, PITR change, decrypt, or restore against hosted.**

**Verdict: local restore of the migration package is proven. Hosted PITR and production recoverability are UNVERIFIED. Recovery operations remain NO-GO without a separate owner yes.**

---

## 1. PITR status

No dashboard or Management API read was performed in this session (Supabase MCP handshake is `auth_required`; no hosted SQL).

Standing packet `docs/release/BOOKOURSPACE_BACKUP_PITR_EXECUTION_PLAN.md` (NOT AUTHORIZED) still requires owner evidence for:

- PITR enabled
- Retention window (days)
- Latest restore-point timestamp
- Region (`ap-south-1` for Mumbai development; production region recorded separately)

A `pg_dump` success is not PITR. Do not claim point-in-time recovery from the local drill or from ciphertext archives.

---

## 2. Archive freshness

Local archives under `/Users/aa/BookOurSpace_Backups/react/` (development project `obkfgxjzlscungkhbyvq`):

| Artifact | Observed | Role |
|---|---|---|
| `obkfgxjzlscungkhbyvq-20261125T153000Z-pre-migration.gpg` (242022 bytes) + `.sha256` | newest hosted ciphertext in this directory listing | development dump |
| `obkfgxjzlscungkhbyvq-20261125T151519Z` and earlier 20261125 dirs | same day | development |
| `obkfgxjzlscungkhbyvq-20261108T160611Z` | older encrypted dump; prior restore rehearsal PASS | development |
| `obkfgxjzlscungkhbyvq-20261106T105408Z` | first encrypted dump generation | development |
| `local-db-recovery-20261126T175352Z-sql` and `…verified` / `…verified2` | 2026-11-26 | **local** recovery drills |

Gaps:

- No hosted archive after **2026-11-25**. Local chain now includes GPS, ownership, helper isolation, truncate revoke, backfill review, session revocation, ads (files through `20261130120000`).
- `pg_dump` includes Auth/storage **metadata**, not Storage object bytes (`bos-public-media` / `bos-private-documents`).
- GPG encrypt is ready on the backup keyring; interactive decrypt needs pinentry. Prior sessions: encrypt PASS, pinentry decrypt often SKIPPED without TTY.
- Skip-backup remains forbidden for a future `--apply`.

These dumps are **development** snapshots. They are not a production restore point.

---

## 3. Restore evidence

### Proven locally (migration package)

- This session: `bash supabase/tests/run_local_validation.sh` on a throwaway Homebrew **PostgreSQL 17.11** cluster — **ALL CHECKS PASSED**, 86 files applied, 94 tables. Cluster is disposable and was not the hosted project.
- Continuation 2026-11-30: `run_backup_recovery_drill.sh` PASS (dump sha256 `5a9991fc1fed48d3446a549d1d1d005703363a63f0453207e52c269037dc7b0b`; catalog match; RLS 94/94). That proves the **SQL package** dumps and restores. It does not prove hosted PITR.

### Historical hosted-dump restore (development ciphertext)

Prior missions restored 20261106 / 20261108 dumps onto disposable PG 17.11 with catalog assertions. Those restores used `--no-privileges` in at least one rehearsal, so privilege snapshots are not hosted-faithful. Storage bytes were excluded.

### Not proven

- Hosted PITR clone
- Production project restore (production ref unset)
- Decrypt of 20261125 ciphertext in this session
- Auth session continuity after restore
- Storage object byte recovery

---

## 4. Backup and recovery gaps

1. **Production identity missing.** `BOS_PRODUCTION_SUPABASE_PROJECT_ID` is unset. Cloud Run still substitutes `REPLACE_WITH_PRODUCTION_SUPABASE_PROJECT_REF`. Mumbai `obkfgxjzlscungkhbyvq` is development; production startup refuses it.
2. **LOGIN incident POSSIBLE WRITE — UNRESOLVED** (`cli_login_postgres`). Cleanup is a hosted write.
3. **PITR dashboard unread** this session.
4. **Archive lag** vs local chain (last hosted `.gpg` 2026-11-25; two later additive migrations plus earlier unapplied sets depending on live ledger).
5. **Storage objects** not in dumps.
6. **Rollback SQL** covers only hardening + ownership, not ads/session-revocation.
7. **Credential rotation OPEN.** Exposed DB passwords historically unrotated; Keychain `bos-production-backup` is a planning artifact, not a completed production rotation.
8. **2026-11-05 skip-backup apply** still has no pre-change dump for that window.

---

## 5. Safe recovery-readiness plan (NOT AUTHORIZED)

Each step needs its own owner yes. Do not combine with production deploy.

1. **Identity.** Confirm dump target ref. Mumbai = development. Production = a different ref that does not appear in `DEVELOPMENT_SUPABASE_PROJECT_REFS`.
2. **Encrypted backup-only** on the intended project:

   ```text
   BOS_BACKUP_AUTHORIZED=backup-only
   BOS_PROD_REF_CONFIRM=<exact-ref>
   BOS_MUMBAI_BACKUP_DIR=<new directory outside the repo>
   bash supabase/install_mumbai_migrations.sh --backup-only
   ```

   Success: new `backup.dump.gpg`, recipient fingerprint (not the secret), SHA-256 of ciphertext, **zero** migrations applied.
3. **Isolated restore rehearsal** on disposable PostgreSQL 17.11 with pinentry decrypt. Compare table count, RLS, policies, auth user count, latest `schema_migrations`. Wipe plaintext after hashing.
4. **PITR evidence** from the project dashboard (enabled, retention, latest restore point, region).
5. **Storage.** Separate object-byte backup or documented accept of metadata-only recovery.
6. **LOGIN / rotation** decided before using the dump as a trusted restore point.
7. **Only then** follow `docs/release/BOOKOURSPACE_HOSTED_MIGRATION_EXECUTION_PLAN.md`.

Production backup/PITR must be taken on the dedicated production project after it exists. Reusing a Mumbai development dump as production backup is forbidden.

---

## 6. What this session did not do

No `--backup-only`, no `pg_dump` against hosted, no GPG decrypt of customer archives, no PITR toggle, no password rotation, no Storage copy.
