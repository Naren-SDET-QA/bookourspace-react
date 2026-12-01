# PHASE 52C.19 — Database verification report

Date: 2026-12-01 (UTC)
Target: `obkfgxjzlscungkhbyvq` (ap-south-1)
Channel: Keychain `bos-production-backup` via session pooler `aws-0-ap-south-1.pooler.supabase.com:5432` as `postgres.<ref>`. PGOPTIONS `default_transaction_read_only` is **not** honoured by this pooler. Subsequent metadata queries used `BEGIN READ ONLY` inside SQL, which did set `transaction_read_only=on`.

No migration was applied. No customer row contents were exported.

## Ledger reconciliation

The prompt figure of “86 migration files / two pending” is **stale**. Live counts:

| Source | Count |
|---|---|
| Local `supabase/migrations/*.sql` | 128 |
| Git-tracked migration files | 127 |
| Untracked local-only file | `20261125180000_local_security_search_path_hardening.sql` |
| Hosted `schema_migrations` rows | 85 (includes baseline `00000000000000`) |
| Hosted file versions (excluding baseline) | 84 |
| Missing on hosted (in local tree) | **47** |
| Hosted-only (not in this tree) | **3** |
| Renames | 0 |

Hosted latest versions:

- `20261112060000` `public_read_admin_helper_isolation` (hosted-only)
- `20261127155114` `revoke_api_role_truncate` (hosted-only; created_by `tnarendra2027@gmail.com`)
- `20261127170000` `business_backfill_review_server_only` (hosted-only)

Hosted-only SQL (short, privilege-only):

1. `20261112060000` — 49 bytes, filename recorded; statements body is the version name only in the ledger dump.
2. `20261127155114` — `REVOKE TRUNCATE` on public from `anon`/`authenticated`, plus default-privilege revoke on public and storage.
3. `20261127170000` — `REVOKE ALL` on `public.business_backfill_review` from `public`, `anon`, `authenticated`, `service_role`.

The historically cited pair `20261119100000_user_access_control_engine` and `20261120100000_builder_page_unpublish` are two of the **47** missing versions. They are not a self-contained pending set.

**Apply decision: NO-GO.** Applying 47 files, or pretending the gap is two files, is unsafe. The local and hosted chains have also diverged in both directions (hosted-only versions exist). A forward apply needs a new encrypted dump, statement-level review of hosted-only SQL checked into this tree, and explicit owner approval.

## Schema / RLS / functions

| Check | Result |
|---|---|
| Public tables | 92 |
| RLS enabled | 92 / 92 |
| RLS disabled | 0 |
| Public policies | 175 |
| Storage policies | 8 |
| SECURITY DEFINER in public/private | 161 |
| Definer functions with unpinned `search_path` | 0 |
| NOT VALID constraints | `listings.listings_price_range_check`, `live_edit_cinema_screen_owners.live_edit_cinema_owner_screen_fkey`, `payment_verifications.payment_verifications_intent_id_fkey`, `realtime.messages.messages_payload_exclusive` |

## Inventory and test data (aggregates only)

| Object | Count |
|---|---|
| `auth.users` | 8 |
| `auth.identities` | 8 (google 6, email 2) |
| `auth.sessions` | 7 |
| `profiles` | 8 (customer 6, admin 1, provider 1) |
| Super Admin profiles | 1 |
| Listings | 0 |
| Stay properties | 0 |
| Bookings | 0 |
| `stay_bookings` table present | no (0) |
| `media_assets` | 1 (`parent_id` `bos-media-test-20261105`) |
| Storage objects | 2 / 148357 metadata bytes |

Auth email domains: `gmail.com` 6, `bookourspace.local` 1, `outlook.com` 1.

This database still holds development/test identities and the 2026-11-05 media test asset. It does **not** hold customer listings or bookings. It is not empty of people: eight Auth users exist and should be reviewed before customer launch (retain Super Admin, remove or freeze fixture/local accounts).

## Backup / recovery (existing subscription)

Management API `GET /v1/projects/obkfgxjzlscungkhbyvq/database/backups`:

- Organization plan: **pro**
- `walg_enabled`: true
- `pitr_enabled`: **false**
- Selected addons: **none** (PITR available, not purchased)
- Daily physical backups COMPLETED from 2026-11-24 through 2026-12-01 02:38 UTC

Strongest protection **without changing the plan**: keep daily WAL-G physical backups; take an encrypted logical dump to the owner GPG key before any hosted apply. PITR is not present and was not enabled (PITR is a paid addon).

Restore rehearsal against hosted was **not** run (would be a write/restore). Previous isolated restore evidence exists from 2026-11-08 dumps under `~/BookOurSpace_Backups/react/`. A fresh dump was not taken in this phase.

## Session / privileged RPC / Storage

- Storage buckets are not public; object bytes remain the tagged test media.
- Privileged definer search_path pin: 0 unpinned in public/private.
- Session revocation and hosted Auth settings (Google-only vs email) were **not** fully verified through the dashboard in this pass. Auth identities already include email (2) and Google (6), so Auth is not Google-only.
- Pooler connections as `postgres` are **read-write**. Backup scripts must keep `BEGIN READ ONLY` / `pg_dump` with explicit options; PGOPTIONS alone is insufficient on this pooler.
