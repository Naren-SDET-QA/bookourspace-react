# DBA evidence — local production-migration gates (Phase 4 complete)

Date: 2026-12-15  
Repository: `bookourspace-react`  
Scope: local validators, A30/A31 pins, installer apply gates, stay inventory RLS UPDATE policy names  
Not performed: hosted apply, Mumbai connection, secret print, schema/SQL invention, route changes, autonomous-tracker edits

Verdict: **local gates PASS**. Hosted apply remains **BLOCKED**. Production remains **NO-GO**.

## 1. Local validators

| Command | Exit code | Output |
|---|---|---|
| `node supabase/tests/migration_manifest.mjs` | `0` | `PASS manifest verified: baseline + 99 migrations, unique versions, sha256 match` |
| `bash supabase/tests/validate_pending_production_migrations.sh` | `0` | `PASS: pending migrations — all 15 files sha256, transaction checks, NOLOGIN role safety, grant/revoke boundaries, search-path conformance, booking money guard, stay property binding, manifest.` / `Hosted apply remains unauthorized.` |

No schema was re-invented. No routes were added. No migration files were edited.

## 2. A30 / A31 files and SHA-256

Both files exist under `supabase/migrations/`.

Command: `shasum -a 256 supabase/migrations/20261214120000_service_booking_transition_rpc.sql supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql`  
Exit code: `0`

Hashes only:

```
be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1
029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb
```

| ID | File | SHA-256 |
|---|---|---|
| A30 | `supabase/migrations/20261214120000_service_booking_transition_rpc.sql` | `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` |
| A31 | `supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql` | `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` |

These match `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` and `docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md`. Local/disposable only; absent from hosted apply.

## 3. Installer apply is blocked without owner approval

Hosted apply: **blocked**.

`supabase/install_production_migrations.sh` never writes. `--apply` is gated, then the wrapper always stops.

Command: `bash supabase/install_production_migrations.sh --apply` (no production env; no Mumbai connection)  
Exit code: `2`  
Output: `BLOCKED: BOS_PRODUCTION_SUPABASE_PROJECT_ID is unset. Do not invent a production ref. Provision the project first.`

Grep gates in `supabase/install_production_migrations.sh`:

| Line | Gate |
|---|---|
| 20 | `BOS_PRODUCTION_SUPABASE_PROJECT_ID` must be set (not invented) |
| 24–28 | retired/placeholder refs refused; ref must be the shared project |
| 65 | `--apply` requires `BOS_MIGRATION_PREFLIGHT_TARGET` (loopback restore replica; cannot be skipped) |
| 73–80 | `--apply` requires `BOS_MIGRATION_APPROVALS` file and per-file `scripts/validate-migration-approval.mjs` (missing file / refused approval: “No hosted write was attempted”) |
| 85 | terminal stop: `Production installer stopped before $MODE. Owner must approve backup then apply against $PROD_REF. Never supabase db push. Never use install_mumbai_migrations.sh against production.` |

There is **no skip-backup flag** in `install_production_migrations.sh`.

Mumbai installer (`supabase/install_mumbai_migrations.sh` lines 140–141) forbids skip-backup:

```
[[ -z "${BOS_MUMBAI_SKIP_BACKUP_APPROVED:-}" ]] \
  || fail 'Pre-change backup cannot be skipped for a Mumbai apply.'
```

Skip-backup remains **forbidden**.

## 4. Stay inventory authenticated owner RLS UPDATE (names only)

Local migration chain (no new SQL). Current `FOR UPDATE TO authenticated` policy names:

| Table | Policy name | Last defined in |
|---|---|---|
| `stay_properties` | `Business owners/managers update stay properties` | `20261213090000_bind_stay_property_listing_ownership.sql` (replaces phase-3 policy of the same name) |
| `stay_room_types` | `Active owners/admins update stay room types` | `20261101073937_admin_stay_inventory_safety.sql` (not replaced later) |
| `stay_units` | `Active owners/admins update stay units` | `20261101073937_admin_stay_inventory_safety.sql` (not replaced later) |

All three tables have an authenticated owner (or owner/admin) UPDATE policy. No hosted catalog check was run.

## 5. Remaining owner blockers

Exact remaining owner blockers (unchanged; not closed by local gates):

| ID | Blocker | Status |
|---|---|---|
| **A30** | Owner/DBA checksum-tied approval to apply `20261214120000_service_booking_transition_rpc.sql` (`be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1`) | **BLOCKED** |
| **A31** | Owner/DBA checksum-tied approval to apply `20261214130000_legacy_payment_ledger_rpc.sql` (`029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb`); depends on A30 | **BLOCKED** |
| **A32** | Owner/Finance decision on explicit legacy JSON payment-record backfill; not inferred from A30/A31 | **BLOCKED** |
| **A33** | Separate backend/Finance approval to cut over payment endpoints to reviewed ledger RPCs | **BLOCKED** |
| **skip-backup** | Pre-change encrypted backup required; `BOS_MUMBAI_SKIP_BACKUP_APPROVED` must stay empty; production installer has no skip path | **forbidden** |

A30–A33 plus skip-backup forbidden. Hosted apply unauthorized. No `db push`. No Mumbai apply.

## 6. What this evidence does not authorize

- Hosted migration apply, backup skip, role change, credential print, or DNS/Pages/Edge deployment
- Inferring A32/A33 from A30/A31 hashes
- Treating local validator PASS as production GO
