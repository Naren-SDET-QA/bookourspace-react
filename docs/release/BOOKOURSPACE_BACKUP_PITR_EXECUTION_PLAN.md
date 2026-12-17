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

## P0.23 recovery-readiness addendum — 2026-12-17

### Current target

| Field | Verified value | Status |
|---|---|---|
| Supabase project | `obkfgxjzlscungkhbyvq` / React | CLOSED — target is recorded in `supabase/backup/react-target.conf` and R-2 |
| Region | `ap-south-1` | CLOSED — recorded target metadata |
| PostgreSQL | 17.11 | CLOSED — recorded hosted version and local tooling target |
| Recovery strategy | R-2 path `C`, provider physical-only restore | CLOSED as strategy decision; does not authorize execution |
| Latest physical backup | `2026-12-17T02:38:54.683Z`, `COMPLETED`, `is_physical_backup=true` | CLOSED for inventory freshness; restoreability still requires R-3 |
| Backup inventory | 8 completed physical backups, newest through `2026-12-17T02:38:54.683Z`, oldest `2026-12-10T02:38:55.466Z` | CLOSED — read-only script evidence |
| WAL-G | `true` | CLOSED — read-only inventory evidence |
| PITR | Not required for this recovery gate | Out of scope by owner direction; no PITR change or claim is needed |

### Exact recovery blocker

P0.24 obtained a current-project physical backup inventory through the authenticated read-only Management API path. The latest point is `2026-12-17T02:38:54.683Z`, status `COMPLETED`, physical backup, for `obkfgxjzlscungkhbyvq`. This establishes availability and freshness metadata, not successful restoreability. PITR is out of scope for this gate. R-3 remains `PREPARED — AWAITING OWNER APPROVAL`, so hosted recovery readiness remains **BLOCKED** until the approved disposable restore is executed and verified.

The owner/DBA must obtain, through the existing Supabase Pro capabilities and approved access path:

1. a fresh physical backup inventory for `obkfgxjzlscungkhbyvq`, including `status=COMPLETED`, `inserted_at`, `is_physical_backup`, region, and current PITR/WAL-G flags;
2. an approved disposable restore target and execution window;
3. completed R-3 fields 1–9 and confirmations 10–14, including verifier and cleanup owner;
4. provider restore output proving PostgreSQL 17.11 schema, migration ledger, RLS, RPCs, grants, indexes, constraints and integrity checks.

### Restore validation checklist

After an approved provider restore, record exact evidence for: PostgreSQL version; `supabase_migrations.schema_migrations` ledger and latest version; all public/private tables, views, functions and triggers; RLS enabled state and policy count; function owners, `SECURITY DEFINER` bodies, fixed search paths and EXECUTE ACLs; required indexes, unique constraints and foreign keys; booking/payment/service ledger row-count spot checks; storage metadata references; provider/tenant isolation negative tests; and cleanup of the disposable target. A successful local PostgreSQL 17 rehearsal proves only that the selected artifact is locally restorable; it does not prove hosted recovery or production readiness.

### Approval matrix

| Approval | Status | Required evidence |
|---|---|---|
| Fresh production recovery evidence | **CLOSED — INVENTORY ONLY** | `list_physical_backups.sh` on 2026-12-17: ref `obkfgxjzlscungkhbyvq`, region `ap-south-1`, PostgreSQL 17.11, 8/8 physical backups `COMPLETED`; newest `2026-12-17T02:38:54.683Z`. PITR is out of scope. |
| R-3 disposable restore rehearsal | **PREPARED / BLOCKED TO EXECUTE** | A current recovery point exists, but owner must complete R-3 fields 1–9 and confirmations 10–14 before restore. |
| 15-file hosted migration package | **PREPARED / BLOCKED TO APPLY** | Validator passes and package is unchanged; per-file owner/DBA approvals and recovery gate still absent |
| Services creation migration | **LOCAL_ONLY / BLOCKED TO APPLY** | SHA-256 `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`; separate approval required |
| Execution window / responsible DBA | **BLOCKED** | Named window, DBA, verifier, rollback owner and abort criteria are missing |

No paid add-on, hosted write, migration apply, credential change, role change or deployment was performed.

### Exact 15-file hosted approval list

Each row requires an independent owner/DBA approval tied to the filename and SHA-256. These are the existing reviewed pending files only:

| Migration | SHA-256 |
|---|---|
| `20261129100000_application_session_revocations.sql` | `67ca8fd20495ed37a7fa6c5b2014676320de8e1d362dee70256eb7ed611ab6dd` |
| `20261130120000_advertisement_campaigns.sql` | `7107ba715453fa16c525ef95596a1fa925adb9d74eca91453066310e8d16c42f` |
| `20261201000000_pin_catalog_function_search_paths.sql` | `3f5aabd51431248c4011f19b707002bd4405b5c91df7f7b270e61f424158dcf4` |
| `20261203050000_gate_public_stay_quote_and_calendar.sql` | `38d6f80bce84ddbc9097249bbf551491e3f17c778d640032f2953da0580e7d02` |
| `20261203120000_pin_business_helper_search_paths.sql` | `f51187c3c98f5f6d2e5053fca01dddb24ebc33bb50a0032138c92d348c4732c1` |
| `20261204120000_ad_public_projection_security_invoker.sql` | `f02ff84024e07e074ff54761a7f05fa69d360433937e113e8414a16a551b9e19` |
| `20261205123000_stay_confirmation_grants_forward.sql` | `1af57701a50145ac11293253eed470da8e5cc02e8b2fca7365cfe84748cc931d` |
| `20261205124500_stay_confirm_booking_revoke_authenticated.sql` | `acd576d852d0e8cb564656139573c6236a11db8ae61e6ab876b4785a4a9e51d1` |
| `20261205140000_authenticated_rpc_search_path_conformance.sql` | `21b57f6f0960d624908438514ca87e41799195d6ccf7f455d0dff7cb8337563a` |
| `20261206120000_guard_booking_money_columns.sql` | `1ff90edf3d372a97b9fd6d08bdd719a375aab375bb0b51cd66367240858c5994` |
| `20261206130000_pg_partial_refund_settlement.sql` | `0346b860c9b6f72729dc6a11dc6442875a58ce407ae507a22af77d064f1476a7` |
| `20261206140000_bound_refund_and_claim_amounts.sql` | `79b6355e32187a6b69def84dbdf4778a7b7e5688e7459d2f5cf5eb850803c3db` |
| `20261213090000_bind_stay_property_listing_ownership.sql` | `cd9654abc4216a9040c9b423dc19f584c14510f3c16bc2468f6507cff77a72f0` |
| `20261214120000_service_booking_transition_rpc.sql` | `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` |
| `20261214130000_legacy_payment_ledger_rpc.sql` | `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` |

`20261216100000_service_booking_creation_rpc.sql` is intentionally excluded from this table and requires separate approval at SHA-256 `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`.

## P0.26 owner/DBA execution readiness — 2026-12-17

The consolidated handoff is [BOOKOURSPACE_P0_26_OWNER_DBA_MIGRATION_HANDOFF.md](BOOKOURSPACE_P0_26_OWNER_DBA_MIGRATION_HANDOFF.md). It contains blank approval fields, the exact 15-file order and hashes, preflight/post-migration SQL, R-3 restore sequence, rollback/recovery assessment and Services separate-approval request.

| Gate | Status |
|---|---|
| R-3 approval handoff | **PREPARED — NOT APPROVED** |
| 15-file package checksums/order/dependency sequence | **PREPARED — VALIDATOR PASS** |
| Preflight and post-migration SQL | **PREPARED** |
| Rollback/recovery assessment | **PREPARED — no automatic down migration authorized** |
| Services migration approval | **PREPARED — SEPARATE / LOCAL_ONLY** |
| Hosted execution authorization | **BLOCKED** |

## P0.25 physical-backup restore gate — 2026-12-17

| Gate | Status | Evidence |
|---|---|---|
| Backup availability | **CLOSED — AVAILABLE** | `bash supabase/recovery/list_physical_backups.sh` passed for `obkfgxjzlscungkhbyvq`; newest completed physical backup `2026-12-17T02:38:54.683Z`, PostgreSQL 17 target, 8/8 completed. |
| Backup integrity | **NOT VERIFIED** | Inventory exposes status/timestamp/physical metadata only; no content hash or restore validation was available. |
| R-3 approval | **BLOCKED** | `R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md` remains `PREPARED — AWAITING OWNER APPROVAL`; decision, approval ref, target, window, cleanup owner and verifier fields are blank. |
| Restore | **NOT EXECUTED** | Restore was correctly withheld because R-3 prerequisites are incomplete. |
| Post-restore validation | **PENDING** | Requires an approved disposable target and successful restore. |
| Cleanup | **PENDING** | Requires a named cleanup owner and an executed disposable restore. |
| Hosted migration gate | **BLOCKED** | 15-file package is prepared; per-file approval, recovery execution evidence and separate Services approval remain outstanding. |

The newest physical backup is suitable to nominate for R-3, but availability is not restore integrity. The restore sequence remains: owner approval → approved isolated target → restore → PostgreSQL/schema/ledger/RPC/RLS/grant/index/constraint/data checks → independent verification → cleanup evidence. PITR remains excluded.
