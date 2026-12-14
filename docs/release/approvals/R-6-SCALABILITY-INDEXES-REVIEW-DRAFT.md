# R-6 Scalability Indexes — Review / Approval / Rollback Draft

**Status:** DRAFT — **NOT APPROVED, NOT APPLIED** to hosted production.  
**Date:** 2026-12-14 (Asia/Kolkata)  
**File:** `docs/ai/pending-migrations/20261216000600_scalability_indexes.sql`  
**SHA-256:** `9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78` — **bytes:**     1028  
**Target:** production project `obkfgxjzlscungkhbyvq` (ap-south-1, PostgreSQL 17.11).  
**Prepared by:** scalability closure run (automated review; not an owner approval).

## Why

The public catalogue query `status='active' ORDER BY updated_at DESC, id LIMIT n` and
`ILIKE '%term%'` title/subcategory search need matching indexes. On a disposable
20,028-row dataset the keyset query was 2.492 ms / 127 block reads without the new index
and 0.060 ms / 3 shared hits with it.

## Hosted preconditions (read-only verified 2026-12-14)

| Fact | Value |
|---|---|
| Production database size | 21 MB |
| `public.listings` rows / size | 0 rows / 112 kB |
| Existing listing indexes | 7 (pkey, owner, business, verified_by, owner_status_updated, active_services_recent, uniq owner request) |
| `pg_trgm` extension | **already installed** (migration's `create extension if not exists` is a no-op) |
| `max_connections` / shared_buffers | 60 / 286,728 kB (~280 MB) |
| `maintenance_work_mem` / `work_mem` | 32 MB / 2,184 kB |
| Current hosted load | 8 profiles, 0 listings, 0 bookings; 7-day REST 41, auth 5, storage 108, realtime 9,354 requests |
| Backups | 8 physical backups (latest 2026-12-14T02:38Z); WAL-G enabled; PITR **disabled** |

## Lock, time and storage implications

- Five indexes are created in one transaction using plain `CREATE INDEX` (not
  `CONCURRENTLY`). PostgreSQL takes a **SHARE lock on `public.listings`** for the
  build: reads remain available; INSERT/UPDATE/DELETE and DDL on `listings` wait
  until commit. With the hosted table at **0 rows / 112 kB**, the build is expected
  to take milliseconds, and no listing writes are currently present.
- `CREATE EXTENSION IF NOT EXISTS pg_trgm` is a no-op because the extension is
  already installed. The transaction includes the extension statement for local
  portability; if the hosted extension were removed, the apply session would need
  the database owner.
- Disposable 20,028-row measurement (not production): table 17 MB; new indexes
  **4.7 MB total** — keyset 808 kB, category 1,128 kB, subcategory 1,024 kB,
  title GIN 1,456 kB, subcategory GIN 328 kB. `REINDEX` of the keyset index took
  ~0.04 s.
- Expected hosted storage delta at 0 rows is negligible (tens of kB metadata; Disk
  allowance 8 GB, currently 21 MB used). If listings grow to ~20k rows, budget
  ~4.7 MB + write amplification for the two GIN indexes. GIN indexes add write
  cost on title/subcategory updates; drop the trigram indexes if search traffic or
  write cost does not justify them.

## Rollback

All five objects are additive and can be removed without data loss:

```sql
drop index if exists public.idx_listings_public_title_trgm;
drop index if exists public.idx_listings_public_subcategory_trgm;
drop index if exists public.idx_listings_public_subcategory_keyset;
drop index if exists public.idx_listings_public_category_keyset;
drop index if exists public.idx_listings_public_keyset;
-- Do NOT drop pg_trgm if other objects depend on it; it pre-existed this migration.
```

Rollback requires the same approval/window and a follow-up migration record; code
remains correct without the indexes (queries use the existing fallback plans).

## Required owner actions (none performed)

1. Approve this exact file/SHA and a change window; confirm production target identity.
2. Choose plain transactional build (recommended at current 0 rows/short lock) or a
   non-transactional `CREATE INDEX CONCURRENTLY` variant if listings grow before
   approval.
3. Apply in an owner-approved session with a fresh backup/recovery point and
   `statement_timeout`/`lock_timeout` set; run `analyze public.listings` after.
4. Record per-file R-6 approval/register entry, postflight query-plan check, and
   rollback confirmation.

No production migration, write or lock was executed by this draft.
