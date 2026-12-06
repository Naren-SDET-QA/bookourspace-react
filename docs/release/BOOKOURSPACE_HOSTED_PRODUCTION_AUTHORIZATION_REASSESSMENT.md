# BookOurSpace — Hosted production authorization reassessment

Date: 2026-11-29 (query window `2026-11-29 19:17:20+00`)  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Branch: `feat/universal-gps-tracking`  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`  
Status entries at assessment: **101** (preserved; this document is additive)

**Mode:** read-only assessment. No role drop, credential rotation, backup, PITR change, migration apply, project creation, Cloud Run deploy, or production data mutation was performed.

**Overall recommendation:** **WITHHOLD all six hosted actions.** Do not treat `APPROVE HOSTED WRITES 1-6` as a valid authorization instrument. Each action needs its own explicit owner yes, after the defects below are corrected.

**Production verdict:** **NO-GO.** Mumbai `obkfgxjzlscungkhbyvq` is the designated **development** project. No dedicated production Supabase project is identified in the repository, process environment, or Cloud Run configuration.

---

## 1. Sources reviewed

| Source | Role in this assessment |
|---|---|
| `docs/release/BOOKOURSPACE_OWNER_HOSTED_WRITE_AUTHORIZATION_20261130.md` | Proposed six-action packet (reassessed) |
| `docs/release/BOOKOURSPACE_PHASE52C_ADVERTISEMENT_IMPLEMENTATION_REPORT.md` | Local ads implementation |
| `docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MASTER_AUDIT_20261130.md` | Latest master audit |
| `docs/security/OVERLAPPING_LOGIN_ROLE_INCIDENT_OUTCOME_20261130.md` | Prior LOGIN incident report |
| `REACT_RECOVERY_GATE_R2_CREDENTIAL_CONTAINMENT.md` / `R2_1` | Earlier credential-leak incident |
| Phase 50 / 51 session-revocation reports | Local revocation design and gaps |
| `supabase/migrations/20261129100000_application_session_revocations.sql` | Pending file A |
| `supabase/migrations/20261130120000_advertisement_campaigns.sql` | Pending file B |
| `src/server/supabaseProductionGuard.ts` | Development-ref deny list |
| `deploy/cloudrun/service.yaml`, `cloudbuild.yaml`, `env.production.example`, `CHECKLIST.md` | Production deploy intent |
| `supabase/install_mumbai_migrations.sh` | Actual apply/backup gates |

Local checksums: `node supabase/tests/migration_manifest.mjs` **PASS** — baseline + 86 files.

This session also ran a **catalog-only** session against the approved **development** project (not production): Keychain `bos-production-backup`, target guard `obkfgxjzlscungkhbyvq`, `BEGIN READ ONLY` / `ROLLBACK`. No DSN or password is recorded here.

---

## 2. LOGIN incident — evidence from this session

### 2.1 Confirmed facts (catalog, 2026-11-29 19:17:20+00)

Target: development project `obkfgxjzlscungkhbyvq` via session pooler `aws-0-ap-south-1.pooler.supabase.com:5432`, database `postgres`, session user `postgres`, PostgreSQL **17.11**.

| Field | Observed |
|---|---|
| Catalog role name | `cli_login_postgres` |
| `rolcanlogin` | `true` |
| `rolsuper` / `rolcreaterole` / `rolcreatedb` / `rolreplication` / `rolbypassrls` | all `false` |
| `rolinherit` | `false` |
| `rolconnlimit` | `-1` (unlimited) |
| `rolvaliduntil` | `2026-11-29 15:08:03.833159+00` |
| Expired relative to `now()` | **true** |
| Table grants (`information_schema.role_table_grants` grantee) | **0** |
| `pg_shdepend` rows for the role | **0** |
| `pg_stat_activity` rows `usename=cli_login_postgres` | **0** |
| Membership | **member** of `postgres`; `admin_option=false`; **grantor=`supabase_admin`** |
| Other `cli_login%` roles | none besides this one |

`BEGIN READ ONLY` reported `transaction_read_only=on`. An earlier autocommit probe with `PGOPTIONS` showed `off` (pooler session reset). All statements in both probes were SELECT/catalog. `ROLLBACK` completed.

Related catalog (same session):

| Object | Hosted |
|---|---|
| `bookourspace_ads_server` | **absent** (count 0) |
| `private.application_session_revocations` | **absent** |
| `public.ad_campaigns` | **absent** |
| `anon` / `authenticated` / `service_role` | present, `rolcanlogin=false` |
| `schema_migrations` rows | **85** (baseline marker + 84 files) |
| Latest hosted version | `20261127170000` `business_backfill_review_server_only` |
| Public tables / RLS on | **92 / 92** |
| History compare | local 86 files, hosted 84 file rows; **missing `20261129100000` and `20261130120000`** |

### 2.2 Confirmed vs unverified

**Confirmed**

- The role object exists on the development project.
- It still has `LOGIN`.
- Password validity has expired, so PostgreSQL will reject new password authentication for that role.
- It is a member of `postgres` because `supabase_admin` granted that membership.
- It currently has no table grants, no recorded owned shared dependencies, and no live backends under that `usename`.
- The 2026-11-30 outcome file’s core attributes match this session.

**Unverified (do not treat as fact)**

- That `supabase migration list --linked` on 2026-11-29 **created** the role. Circumstantial: grantor is `supabase_admin`, TTL ~5 minutes after the reported CLI time. No SQL audit row was read in this session.
- That the Gate L **leaked pooler password** still works. That password must not be tested.
- That the `postgres` password in Keychain is the same secret as on 2026-11-24, or that dashboard rotation happened. This session only proved **a** Keychain DSN still authenticates as `postgres`.
- Active credentials other than live backends (stolen password material, CLI caches, CI). Expiry blocks *this role’s* password auth; it does not prove every copy of every secret is dead.

**Naming (confirmed distinction)**

- Catalog role: `cli_login_postgres`.
- Supavisor tenant username form used in older leak reports: `cli_login_postgres.obkfgxjzlscungkhbyvq`.
- These name the same CLI-minted LOGIN on this project’s pooler. They are not a second catalog role (inventory `cli_login%` = 1).

### 2.3 Incident status (evidence-only)

| Incident | Status after this assessment |
|---|---|
| 2026-11-29 overlapping LOGIN-role write | **CONFIRMED CATALOG OBJECT, CURRENTLY EXPIRED.** Cleanup (`DROP ROLE` / `NOLOGIN`) **not** performed. |
| Gate L / R2 leaked CLI pooler password | **OPEN — ROTATION NOT VERIFIED.** Last dedicated verification (R2.1, 2026-11-24) found the pre-rotation `postgres` credential still authenticated. This session did not re-test that claim beyond “Keychain still connects as `postgres`.” |
| Production LOGIN-role exposure | **NOT APPLICABLE.** No production project is identified. |

`NOINHERIT` does not remove the membership. While the role could authenticate, `SET ROLE postgres` would be available because it is a member of `postgres`. Expiry is the current login block.

### 2.4 This session did not drop the role

No `DROP ROLE`, `ALTER ROLE`, `REVOKE`, or `GRANT` was issued.

---

## 3. Defects in the 2026-11-30 authorization packet

The packet is **not executable as written** and **mixes development writes with production release**.

| Packet claim | Actual installer / runtime rule |
|---|---|
| `BOS_MUMBAI_APPLY_APPROVED=1` | Installer requires `BOS_MUMBAI_APPLY_APPROVED=obkfgxjzlscungkhbyvq` |
| `--backup-only` with only `BOS_MUMBAI_CONFIRM_REF` | Requires `BOS_BACKUP_AUTHORIZED=backup-only`, `BOS_PROD_REF_CONFIRM=obkfgxjzlscungkhbyvq`, absolute new `BOS_MUMBAI_BACKUP_DIR` outside the repo |
| Apply command omits backup path and DSN | Apply requires `BOS_MUMBAI_DATABASE_URL` and `BOS_MUMBAI_BACKUP_PATH` (`*.gpg`, must not exist yet). Skip-backup is **refused** if set |
| Actions 1–4 described as production readiness | They target **development** Mumbai |
| Action 5 “provision a new project” | No candidate production ref exists to verify |
| Bundled phrase `APPROVE HOSTED WRITES 1-6` | One yes would authorize unrelated environments and incomplete commands |

PATH `supabase` in this environment is **v2.117.0**. Prior incident guidance: do not run that binary against the linked project. This assessment did not.

---

## 4. Six independent approval decisions

### Action 1 — `DROP ROLE cli_login_postgres`

| Item | Finding |
|---|---|
| **Decision** | **WITHHOLD.** Do not authorize in the same breath as production deploy. |
| Target | Development `obkfgxjzlscungkhbyvq` only |
| Operation | Catalog write: remove the LOGIN role object |
| Expected impact | Role row gone; CLI may remint a new `cli_login_postgres` on the next privileged CLI use |
| Preconditions | Confirm no in-flight Supabase CLI; confirm `pg_stat_activity` still 0; prefer password rotation (Action 2) first so derived pooler logins die even if DROP is delayed |
| Risks | DROP while CLI is running; operator confusion with pooler username; DROP fails if ownership appears later; remint recreates LOGIN |
| Backup / rollback | Catalog-only; restore of a dump would recreate roles only if the dump included global role data (custom dumps here are typically `--no-owner` / database-level). Rollback is recreate-by-CLI, not a table restore |
| Verification | Re-query `pg_roles` / `pg_auth_members`; live session count 0 |
| Separate authorization | **Yes.** Exact SQL, exact project ref, after a fresh session check |

Safer alternative (still a separate write, not executed): `ALTER ROLE cli_login_postgres NOLOGIN` and/or `CONNECTION LIMIT 0` before DROP.

---

### Action 2 — Rotate Mumbai database password and consumer secrets

| Item | Finding |
|---|---|
| **Decision** | **WITHHOLD until the owner runs dashboard rotation and a post-rotation reconnect proof.** |
| Target | Development `obkfgxjzlscungkhbyvq` (`postgres` password and derived pooler logins) |
| Operation | Dashboard password reset; update Keychain `bos-production-backup`, local gitignored DSN, and any Secret Manager copies that still point at Mumbai |
| Expected impact | Invalidates current `postgres` password and Supavisor mappings derived from it |
| Preconditions | Inventory of every consumer; do not paste secrets into chat; do not test the leaked `cli_login` password |
| Risks | Local/dev app and leftover Cloud Run (if any) break until secrets are updated; incomplete inventory leaves a live consumer |
| Backup / rollback | Rotation is not reverted by a SQL dump. Keep a break-glass path in the password manager, not in git |
| Verification | New DSN connects; old DSN fails; `cli_login%` inventory recorded **without** presenting the leaked secret |
| Separate authorization | **Yes.** This is the open Gate L / R2 credential response. Quarantine of plaintext files is **not** rotation |

Evidence this session: Keychain DSN still authenticates as `postgres`. That is compatible with “rotation never happened” and with “rotation happened and Keychain was updated.” R2.1 (2026-11-24) is the last report that distinguished those cases and found rotation **not** in effect.

---

### Action 3 — Encrypted backup + restore rehearsal + PITR record

| Item | Finding |
|---|---|
| **Decision** | **WITHHOLD as written.** Packet command would fail installer gates. Creating a new dump was **not** done in this assessment. |
| Target | Development Mumbai (script name `backup_production_readonly.sh` still binds `PROD_REF` to `BOS_APPROVED_REF` = Mumbai) |
| Operation | `pg_dump` + GPG encrypt + isolated restore; dashboard PITR window is a **manual** owner record |
| Expected impact | New `.gpg` outside the repo; ACCESS SHARE during dump; **not** a production PITR proof |
| Preconditions | Correct env: `BOS_BACKUP_AUTHORIZED=backup-only`, `BOS_PROD_REF_CONFIRM=obkfgxjzlscungkhbyvq`, new absolute `BOS_MUMBAI_BACKUP_DIR`, recovery GPG identity. Interactive pinentry for decrypt rehearsal |
| Risks | Operators treating a Mumbai dump as production recovery; overwriting an archive (installer refuses existing dir); dump excludes Storage object bytes |
| Backup / rollback | This action **is** the recovery point for later Mumbai apply |
| Verification | `SHA256SUMS`, isolated restore object counts, Auth user/identity counts, GPG roundtrip |
| Separate authorization | **Yes.** Distinct from apply. Existing archives through `20261125T153000Z-pre-migration.gpg` exist; **PITR window is unverified in this session** |

---

### Action 4 — Apply the two pending Mumbai migrations

| Item | Finding |
|---|---|
| **Decision** | **WITHHOLD.** Wrong approval flag in the packet; target is development; production schema is a different project. |
| Target | Development `obkfgxjzlscungkhbyvq` only |
| Operation | Installer apply of versions not in hosted history (see §5) |
| Expected impact | Creates `private.application_session_revocations`; creates NOLOGIN `bookourspace_ads_server` + ad tables; records two history rows. **No production runtime change** |
| Preconditions | Action 3 (or an equivalent new encrypted restore point) **on Mumbai**; `BOS_MUMBAI_APPLY_APPROVED` **equals the ref**; `BOS_MUMBAI_BACKUP_PATH`; `BOS_MUMBAI_DATABASE_URL`; skip-backup unset; profile backfill skip only if missing profiles still 0 |
| Risks | Applying development schema and calling it production; creating a new database role (`bookourspace_ads_server`) which is a hosted write adjacent to the LOGIN incident; installer connecting with `postgres` |
| Backup / rollback | Restore-forward from the Action 3 dump. `supabase/rollback` has no down files for these two versions |
| Verification | History 87 rows (85+2); tables exist; `bookourspace_ads_server` NOLOGIN; `anon`/`authenticated` still lack table grants |
| Separate authorization | **Yes, and split 4a/4b if the owner wants one migration at a time** |

Do not run `supabase db push`. Do not use CLI 2.117.0 against the linked project.

---

### Action 5 — Dedicated production Supabase project

| Item | Finding |
|---|---|
| **Decision** | **WITHHOLD / CANNOT APPROVE.** The proposed production project **does not exist as an identified object** in this repository or this environment. |
| Target | Unknown. Must **not** be `obkfgxjzlscungkhbyvq`, `ezrxykyocgbolpaebnqx`, or `sfoizxarbljhldmkgsma` (`DEVELOPMENT_SUPABASE_PROJECT_REFS`) |
| Operation | Owner creates or names a project; set `BOS_PRODUCTION_SUPABASE_PROJECT_ID` to that ref only |
| Expected impact | First time production Node can start; full migration chain must be applied **there**, not only the two pending Mumbai files |
| Preconditions | Owner supplies the ref from the Supabase dashboard/org. This session did **not** list org projects (CLI 2.117.0 avoided) |
| Risks | Setting Mumbai as production (runtime throws `PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT`); applying Mumbai-only deltas and skipping the rest of the chain on a greenfield project |
| Backup / rollback | New project needs its own backup/PITR **before** its first apply |
| Verification | Ref is 20-char, not on the deny list, reachable, empty-or-known history, matches every `SUPABASE_*` / `VITE_SUPABASE_*` value |
| Separate authorization | **Yes.** Identity first; migrations later |

Last recorded org inventory (Gate E, historical): only Stockholm `ezrxykyocgbolpaebnqx` and Mumbai `obkfgxjzlscungkhbyvq`. That inventory was **not** refreshed in this session. Treat current org contents as **unverified**.

Process env `BOS_PRODUCTION_SUPABASE_PROJECT_ID`: **unset**. `.env` / `.env.local`: key absent. `deploy/env.production.example`: placeholder `__PRODUCTION_SUPABASE_PROJECT_REF__`.

---

### Action 6 — Cloud Run deploy + post-deploy smoke

| Item | Finding |
|---|---|
| **Decision** | **WITHHOLD.** No GCP project is configured locally; no production Supabase ref exists to substitute; live service was not found. |
| Target | Intended: Cloud Run `bookourspace-api` in `asia-south1`. Actual: `gcloud config get-value project` empty; `gcloud run services describe/list` fail with project unspecified |
| Operation | Image build (`cloudbuild.yaml` is build-only) then separately approved `gcloud run services replace` |
| Expected impact | Public or IAM-gated HTTPS API; `APP_URL` still `https://bootstrap.invalid` until post-deploy rewrite |
| Preconditions | Action 5 ref; Secret Manager secrets `bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key` **for the production project**; owner decision on `allUsers` invoker |
| Risks | Substituting Mumbai into `${SUPABASE_PROJECT_ID}` (build step greps the deny list and should refuse); startup probe `/api/health` restarts the container on Postgres blips (`CHECKLIST.md` wants `/health/live` for startup/liveness); Secret Manager `latest` pointing at a Mumbai DSN |
| Backup / rollback | Cloud Run revision rollback is not a database restore |
| Verification | `deploy/POST_DEPLOY.md`: `/health/live` 200, `/api/health` 200, recorded `status.url` |
| Separate authorization | **Yes.** After Action 5 and production schema, not after Mumbai-only Action 4 |

Static `python3 deploy/cloudrun/verify-deployment-config.py`: **PASS** (YAML/template only). That pass does **not** prove secrets, GCP project, or a live service.

`service.yaml` takes `BOS_PRODUCTION_SUPABASE_PROJECT_ID` from `${SUPABASE_PROJECT_ID}` at `envsubst` time. It does not hard-code Mumbai. It also does not name any real production ref.

`deploy/env.production.example` still comments `BOS_LISTINGS_DATABASE_URL` as a “Supabase Mumbai pooler URI”. That comment is a documentation hazard; the variable must point at the **production** project pooler.

---

## 5. Pending migrations — individual review

Both files are local-only. Hosted history does not contain them. SHA-256 matches file, `MIGRATION_MANIFEST.json`, and `supabase/migrations.sha256`.

### 5.1 `20261129100000_application_session_revocations.sql`

| Item | Value |
|---|---|
| SHA-256 | `67ca8fd20495ed37a7fa6c5b2014676320de8e1d362dee70256eb7ed611ab6dd` |
| Bytes | 1085 |
| Schema | `create schema if not exists private`; table `private.application_session_revocations` (`token_signature_hash bytea PK`, `revoked_at`, `expires_at`) |
| Data | None (DDL only) |
| Permissions | `REVOKE ALL` from `public`, `anon`, `authenticated`; `GRANT USAGE` on `private` to `service_role`; table grant `SELECT, INSERT, DELETE` to `service_role` only |
| RLS | `ENABLE` + `FORCE`; policy `application_session_revocations_server_only` to `service_role` |
| LOGIN roles | None created |
| App contract | Production Express attaches `SessionRevocationRepository` when `NODE_ENV=production` and a pool exists (`server.ts`). Fail closed `503 SESSION_REVOCATION_UNAVAILABLE` |
| Compatibility | Additive. Hosted table currently absent, so production-mode Node against Mumbai today would 503 revocation if this file is not applied **and** the process is production |
| Rollback | Restore-forward from pre-change dump; `DROP TABLE` would destroy revocation rows |
| Recovery point | Required **before** apply (Action 3) |

Local two-instance proof: disposable cluster harness `supabase/tests/run_session_revocation_two_instance.sh` (later than Phase 51). Phase 51 HTTP two-instance via production smoke remains **not run** (harness hit `PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT`).

### 5.2 `20261130120000_advertisement_campaigns.sql`

| Item | Value |
|---|---|
| SHA-256 | `7107ba715453fa16c525ef95596a1fa925adb9d74eca91453066310e8d16c42f` |
| Bytes | 5241 |
| Schema | `public.ad_campaigns`, `public.ad_campaign_audit`, view `public.ad_public_projection` |
| Roles | `CREATE ROLE bookourspace_ads_server NOLOGIN NOINHERIT` if missing; `GRANT bookourspace_ads_server TO postgres` |
| Data | None (empty tables) |
| Permissions | `REVOKE ALL` from `public`, `anon`, `authenticated`, `service_role` on tables and view; grants only to `bookourspace_ads_server` (`SELECT/INSERT/UPDATE` campaigns; `INSERT/SELECT` audit) |
| RLS | `ENABLE` + `FORCE` on both tables; server-only policies |
| LOGIN roles | **None.** This is a NOLOGIN role, distinct from `cli_login_postgres` |
| App contract | `AdvertisementRepository` uses `SET LOCAL ROLE bookourspace_ads_server`. Outage: `503 AD_STORE_UNAVAILABLE` |
| Compatibility | Additive. Hosted ads role/tables currently absent |
| Rollback | Drop view/tables then drop role; restore-forward preferred |
| Recovery point | Required **before** apply |

Phase 52C local tests (reported): API 401/403/409/503, disposable persistence, Chromium fail-closed homepage. **Hosted ads apply remains a separate write.** Creating `bookourspace_ads_server` is still a hosted role write even though it is NOLOGIN.

---

## 6. Production Supabase project identity

| Check | Result |
|---|---|
| Named in authorization packet | No concrete ref; “provision or confirm” |
| `BOS_PRODUCTION_SUPABASE_PROJECT_ID` in process env | Unset |
| Gitignored `.env` / `.env.local` | Key absent |
| `deploy/env.production.example` | Placeholder only |
| `service.yaml` | `${SUPABASE_PROJECT_ID}` substitution |
| Deny list | Mumbai, Stockholm, retired Mumbai |
| This session org listing | **Not performed** (avoid CLI 2.117.0) |
| Historical org listing | Only the two development/legacy projects |
| Conclusion | **No production project is identified. Existence cannot be verified. Mumbai must not be used as production.** |

---

## 7. Cloud Run vs production secrets

| Check | Result |
|---|---|
| Template secrets | `bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key` via `secretKeyRef.latest` |
| Secret **values** in GCP | **Unverified** (no GCP project in local `gcloud`) |
| Live service `bookourspace-api` | **Unverified / not addressable** without `--project` |
| Demo/sandbox flags in YAML | Off (`0` / `false`) |
| Razorpay live secrets | Commented out |
| IAM | YAML has no `allUsers`; public invoke is a separate owner decision |
| Probe mismatch | YAML startup `/api/health`, liveness `/api/live`; checklist wants `/health/live` for startup and liveness |
| Canonical `APP_URL` | Pending; `bootstrap.invalid` for first revision only |

---

## 8. Recommended sequencing (after separate yeses)

Do **not** approve 1–6 together.

1. **Action 5 identity** — owner names or creates the production project ref. Stop if the ref is Mumbai.
2. **Action 2** — rotate Mumbai `postgres` password and update every Mumbai consumer (development containment). Independent of production.
3. **Action 1** — disable or drop `cli_login_postgres` on Mumbai after a fresh session check.
4. **Action 3** — new Mumbai encrypted dump + restore rehearsal + dashboard PITR note, using the real installer gates.
5. **Action 4a/4b** — apply the two files to **Mumbai development** only, if development should match local.
6. **Production schema** — separate apply of the **full** chain on the Action 5 project, with its own backup. Not the same authorization as Action 4.
7. **Action 6** — Cloud Run only after the production ref, production secrets, and production schema exist. Fix probe policy if the owner wants checklist semantics.

Local Phase 52C application work can stay in the tree. It does not authorize any line above.

---

## 9. Stop condition

**STOP.** Wait for a separate explicit owner authorization for each hosted action, with the corrected target, flags, and verification listed in that action’s table.

No hosted write is authorized by this document.
