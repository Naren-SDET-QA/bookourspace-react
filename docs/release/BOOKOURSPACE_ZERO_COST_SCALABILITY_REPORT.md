# BookOurSpace — Zero-Additional-Infrastructure Scalability Report

**Date:** 2026-12-14 (Asia/Kolkata)  
**Repository:** `/Users/aa/Downloads/bookourspace-react`  
**Commit base:** `0d60465` + `5ec08cb` preserved; scalability changes committed on top (local only, not pushed).  
**Scope:** existing React + Capacitor + Supabase Pro only. No Redis, NGINX, paid load balancer, managed queue, extra hosting, deployment, production migration, credential change or production load test was performed.

## 1. Executive result

Local disposable-environment measurements show a large capacity improvement from zero-cost changes:

| Scenario (15s, 1s think time) | Baseline p95 / error / throughput | Final p95 / error / throughput |
|---|---|---|
| 100 VUs | 118.2 ms / 0% / 95.5 req/s | **34.7 ms / 0% / 98.8 req/s** |
| 500 VUs | 682.0 ms / 0% / 318.9 req/s | **46.5 ms / 0% / 487.8 req/s** |
| 1,000 VUs | 2.25 s / 0% / 316.9 req/s | **105.0 ms / 0% / 947.3 req/s** |
| 5,000 VUs | 3.08 s / **74.54% errors** / 983.0 req/s | **2.47 s / 6.36% errors / 1,591.2 req/s** |

- Public listing response: **294,592 bytes (500 items, limit ignored) → 16,542 bytes raw / 2,929 bytes gzip (20 items)**.
- k6 received data at 1,000 VUs: **844 MB → 36 MB** per 15s run.
- Public keyset query plan: **2.492 ms / 127 block reads + 22 hits → 0.060 ms / 3 shared hits** (20,028 active rows).
- **No claim of 100,000 concurrent users is made.** 5,000 VUs still produced 6.36% local failures; local hardware and the local HTTP/DB stack are not production Supabase. Production capacity requires an approved hosted load test.

## 2. Implemented changes (zero additional infrastructure)

| Requirement | Implementation |
|---|---|
| PostgreSQL query/index/pagination | `listPublicPage` keyset pagination `(updated_at DESC, id ASC)` with opaque cursor, bounded `limit` 1–500 (default preserved at 500), category/subcategory/price filters, `nextCursor`; invalid cursor → `400 INVALID_LISTING_CURSOR`. Pending additive migration `docs/ai/pending-migrations/20261216000600_scalability_indexes.sql` adds partial keyset indexes + `pg_trgm` GIN indexes for title/subcategory search. |
| Connection pooling | `postgresPool.ts`: bounded env-tunable `BOS_PG_POOL_MAX` (default 8), connect/idle timeouts, `statement_timeout` (10s), `query_timeout` (12s), `lock_timeout` (3s), `idle_in_transaction_session_timeout` (15s), `application_name=bookourspace-api`. Benchmarked pool 8 vs 16. |
| Safe CDN/browser caching | Public listing/detail/category APIs: `Cache-Control: public, max-age=30, s-maxage=30, stale-while-revalidate=60`, `Vary: Accept-Encoding`, ETag. Existing hashed static assets remain `public, max-age=31536000, immutable`; HTML remains `no-cache`; service worker caches only static assets. |
| Private-data cache integrity | `apiNoStoreByDefault` remains the default for all `/api/*`; auth, notifications, availability, booking and payment routes return `no-store` (verified). No user, availability or payment response is cached publicly. |
| Image/API response size | API JSON gzip compression for responses ≥1 KB (`apiCompression.ts`, level 4, transport-only, fail-open); public listing `limit` + keyset cuts payload; existing responsive images/static compression/immutable caching retained. |
| DB-backed async processing | Existing DB-backed AI knowledge-ingestion job queue (`ai_knowledge_ingestion_jobs`, queue index) remains the justified asynchronous path; no new queue/Redis/worker hosting added. Notification campaigns remain on the existing authoritative store; adding an unused DB queue was intentionally avoided. |
| Idempotency | Existing DB-backed idempotency for bookings/payments retained and regression-tested (unique keys + SQL RPCs, webhook event dedupe). `/api/notifications/send` now accepts `Idempotency-Key` (or body key), stores a bounded 5,000-entry key map in the authoritative store, and replays the same notification/campaign with `Idempotent-Replayed: true`. |
| Rate limiting / abuse protection | Existing DB-backed distributed limiter retained (`private.consume_api_rate_limit`): auth 20/min, payments/bookings 120/min, admin 300/min, other reads 300/min per identity/IP, 429 + `Retry-After`, fail-closed 503 if limiter unavailable. k6 verification: 340 requests → 300 allowed + 40 × 429 with `Retry-After`. |
| Query timeouts / graceful failure | Pool/session timeouts above; client-side query timeout; existing route 503 paths; compression failure falls back to identity; limiter fails closed; pool idle-error listener prevents process crash. |
| Round-trip reduction | Public listing path combined role/JWT setup into one statement and removed the redundant media-read transaction: **~11 statements/2 transactions → ~6 statements/1 transaction** (including rate-limit RPC). RLS semantics preserved (verified by RLS/pagination integration tests). |
| Measurement | Repeatable k6 scripts in `loadtests/k6/` + PostgreSQL sampler + result JSON in `loadtests/k6/results/`. |

## 3. Benchmark method

- Disposable local PostgreSQL 17 database seeded with **20,000 active synthetic listings** (plus 28 demo rows); loopback only, never production.
- API server: existing Express app, `NODE_ENV=test` with the repository's existing `BOS_TEST_RATE_LIMIT` capacity mode so the DB limiter is off for pure capacity measurement. **Rate limiting was tested separately with the limiter enabled.**
- k6 v2.4.0, constant VUs 100 / 500 / 1,000 / 5,000, 15 s each, 1 s think time, mixed read traffic (listings 50%, categories 22%, detail 19%, health 6%, branding 3%). `Accept-Encoding: gzip` sent.
- Three stages: **Baseline** (unmodified code, pool 8, no new indexes) → **Optimized stage** (indexes + pagination + gzip + cache + round-trip reduction, pool 8) → **Final** (same + pool 16). Results are short local runs; not a sustained soak or production benchmark.
- PostgreSQL sampled every 2 s (`pg_stat_activity`, `pg_stat_database`) during each run; DB metrics include the sampler connection.

## 4. Measured results

### 4.1 k6 capacity matrix (15 s, 1,000+ `iterations` per scenario)

| VUs | Stage | p95 | Errors | Throughput | Data received |
|---:|---|---:|---:|---:|---:|
| 100 | Baseline | 118.2 ms | 0% | 95.5 req/s | 225 MB |
| 100 | Optimized (pool 8) | 29.2 ms | 0% | 98.7 req/s | 3.6 MB |
| 100 | Final (pool 16) | 34.7 ms | 0% | 98.8 req/s | 3.6 MB |
| 500 | Baseline | 682.0 ms | 0% | 318.9 req/s | 779 MB |
| 500 | Optimized (pool 8) | 84.9 ms | 0% | 486.1 req/s | 18 MB |
| 500 | Final (pool 16) | 46.5 ms | 0% | 487.8 req/s | 18 MB |
| 1,000 | Baseline | 2.25 s | 0% | 316.9 req/s | 844 MB |
| 1,000 | Optimized (pool 8) | 203.9 ms | 0% | 946.2 req/s | 36 MB |
| 1,000 | Final (pool 16) | 105.0 ms | 0% | 947.3 req/s | 36 MB |
| 5,000 | Baseline | 3.08 s | **74.54%** | 983.0 req/s | 659 MB |
| 5,000 | Optimized (pool 8) | 3.01 s | **12.47%** | 1,232.8 req/s | 48 MB |
| 5,000 | Final (pool 16) | 2.47 s | **6.36%** | 1,591.2 req/s | 64 MB |

Pool-size comparison at 5,000 VUs (same optimized code before round-trip reduction): pool 8 → 12.47% errors / 1,232.8 req/s; pool 16 → 5.35% errors / 1,369.9 req/s. The final run with round-trip reduction measured 6.36% / 1,591.2 req/s; run-to-run variance and local resource saturation mean 5,000 VUs should be treated as **above the reliable local ceiling**, not as a supported capacity.

Error signature at 5,000 VUs: k6 `http_req_failed` and rising connect/blocked times (p95 connect ~2.7 s, max ~7.8 s in the pool-8 run), consistent with local connection/backlog saturation rather than business 4xx responses. 100/500/1,000 VUs had zero request failures.

### 4.2 Query plan (disposable 20,028 active rows)

| Plan | Execution | Buffers |
|---|---:|---|
| With `idx_listings_public_keyset` (pending migration) | **0.060 ms** — Index Only Scan, limit 20 | 3 shared hits |
| Without the new keyset index | 2.492 ms — top-N Sort over 20,028 rows | 22 shared hits + 127 reads |

### 4.3 Database utilization / connection counts

| Metric | Baseline (pool 8) | Optimized stage (pool 8) | Final (pool 16) |
|---|---:|---:|---:|
| Peak DB connections (incl. sampler) | 10 | 9 | 17 |
| Peak active | 8 | 7 | 6 |
| Peak idle | 8 | 8 | 16 |
| Peak idle-in-transaction | 8 | 7 | 13 |
| Max waiting locks | 0 | 0 | 0 |
| Min buffer cache hit ratio | 99.99% | 100% | 100% |

DB CPU/disk utilization was not directly sampled (no OS/Docker metrics collector in the disposable harness); connections, activity states, locks and cache hit ratio are the measured DB signals. Hosted Supabase connection counts/quota were not queried.

### 4.4 API response and cache verification

- Baseline `GET /api/marketplace/listings?limit=20`: **294,592 bytes**, 500 rows returned, no gzip, `Cache-Control: public, max-age=30`.
- Final same request: **16,542 bytes raw / 2,929 bytes gzip**, 20 rows + `nextCursor`; headers `Cache-Control: public, max-age=30, s-maxage=30, stale-while-revalidate=60`, `Vary: Accept-Encoding`, `Content-Encoding: gzip`, ETag.
- Cursor page 2 returned distinct rows; invalid cursor returned `400 {"ok":false,"error":"INVALID_LISTING_CURSOR"}`.
- Private/availability/payment checks: `/api/auth/me`, `/api/notifications`, `/api/stays/:id/availability`, `/api/payments/create-intent`, `/api/bookings/atomic` → `Cache-Control: no-store` (verified; 401/400 where appropriate).
- Rate limiting (limiter enabled): 340 sequential requests → **300 allowed, 40 × 429**, `Retry-After` present on every 429, 100% checks succeeded.
- Notification idempotency: first `POST /api/notifications/send` with `Idempotency-Key` → `201` (notification `notif-…`, campaign `NOTIF-…`); replay → `200`, `Idempotent-Replayed: true`, same IDs.
- Runtime pool verification: `statement_timeout=9s`, `lock_timeout=3s`, `idle_in_transaction_session_timeout=15s`, `application_name=bookourspace-api`, `max=16`, `query_timeout=11s` with the benchmark env override.

### 4.5 Regression tests

- Full unit/contract/integration suite: **1,081 tests — 1,080 passed, 0 failed, 1 skipped**.
- Targeted scalability/security set: 74 tests — 73 passed, 0 failed, 1 skipped (payments, refunds, booking money guard, rate limit, cache privacy, static compression, new compression/pagination, provider-listing PostgreSQL RLS).
- New tests: `tests/api-compression.test.mjs`, `tests/listing-pagination.test.mjs`; `e2e/marketplace-base-state.spec.ts` **3/3 passed**; `npm run lint` **PASS**; `npm run build` **PASS**.
- Note: concurrent owner work added `supabase/functions/send-push-notification` (Deno). Root Node `tsconfig.json` now excludes `supabase/functions` so Node typechecking does not falsely fail on Deno globals; owner work was preserved and not committed by this task. `tests/native-release-config.test.mjs` now ignores the new XCUITest bundle ID when asserting the app ID.

## 5. Supabase Pro quota and compute bottleneck analysis

Provider-documented Pro allowances (to be confirmed for the actual organisation in the Supabase dashboard; not independently queried here):

| Resource | Pro allowance | Source |
|---|---|---|
| Base price / compute | From $25/month; compute add-ons with $10/mo credit covering one Micro instance | [Supabase Pricing](https://supabase.com/pricing) |
| Database disk | 8 GB per project (overage $0.125/GB) | [Supabase Pricing](https://supabase.com/pricing) |
| Egress | 250 GB egress + 250 GB cached egress | [Supabase Pricing](https://supabase.com/pricing) |
| Monthly active users | 100,000 | [Supabase Pricing](https://supabase.com/pricing) |
| Pooler | Supavisor shared/dedicated; pool size is a Dashboard setting; client/backend limits depend on compute size | [Connection pooling & limits](https://supabase.com/docs/guides/database/connecting-to-postgres/pooling-and-limits) |

Repo/hosted evidence: production project `obkfgxjzlscungkhbyvq` (ap-south-1, PostgreSQL 17.11), recorded DB size ~21 MB on 2026-12-13; compute size, Supavisor pool size, current egress and MAU are **not recorded** and must be checked in the dashboard. No hosted quota or load test was performed.

**Egress bottleneck (dominant at scale):**

| Load (sustained) | Optimized data rate | Projected daily egress | 250 GB egress exhausted in |
|---|---:|---:|---:|
| 100 VUs | 0.24 MB/s (3.6 MB/15s) | ~20.7 GB/day | ~12 days |
| 500 VUs | 1.2 MB/s (18 MB/15s) | ~104 GB/day | ~2.4 days |
| 1,000 VUs | 2.4 MB/s (36 MB/15s) | ~207 GB/day | ~1.2 days |
| 1,000 VUs (baseline) | 56.3 MB/s (844 MB/15s) | ~4.9 TB/day | ~1.3 hours |

These are sustained-load projections, not 24/7 production traffic. They show why payload/page-size reduction and CDN caching are essential; cached egress has a separate 250 GB allowance. Actual production traffic shape and CDN cache hit ratio are unknown.

**Compute/connection bottlenecks identified:**

1. **Database compute and pool size are unknown and likely the hard ceiling.** Supavisor/client limits depend on the compute instance; `BOS_PG_POOL_MAX` (8–16 tested) must be sized within the project's direct/pooler limits per API instance. The local 5,000-VU failures occurred while the pool was saturated; hosted Supabase will exhaust its compute/connection budget earlier than the local machine.
2. **Remote round-trip cost.** The public listing path still needs a transaction (BEGIN, role/JWT setup, single SELECT, COMMIT), a media SELECT and (in production) the rate-limit RPC. We reduced it from ~11 statements/2 transactions to ~6 statements/1 transaction; on a remote Supabase region each extra RTT adds latency. Co-locate the API with `ap-south-1` and use the session/transaction pooler appropriately.
3. **Rate limiter adds one DB RPC per API request.** Capacity runs disabled it (existing test-mode switch); production throughput will be lower than the benchmark. Load tests with the limiter enabled and CDN caching in front of public reads are the next measurement.
4. **Egress** as above; mitigated by gzip + pagination + `s-maxage`/CDN, but a 500-row default response remains large if clients omit `limit`.
5. **Write paths (bookings/payments) were not load-tested.** Their idempotency and lock guards are regression-tested, but high-concurrency write contention at Supabase Pro compute is unmeasured.
6. **DB-backed async work** (AI ingestion) shares the same database; its queue/worker load must be measured separately against the Pro compute budget.

**Zero-infrastructure recommendations:**

- Apply the pending scalability indexes after R-6 approval; keep `pg_trgm` search indexes if search traffic justifies their write cost.
- Have clients send `limit=20` (or `limit=50`) and use `nextCursor`; keep default 500 only for backward compatibility.
- Serve public catalogue/detail/category APIs through the existing static host/CDN so `s-maxage`/`stale-while-revalidate` are effective; never cache private/auth/availability/payment endpoints.
- Use Supavisor transaction mode (6543) for transaction-local RLS/API traffic where supported, or session mode (5432) if session settings/prepared statements are required; size `BOS_PG_POOL_MAX` per instance against the project pool/compute limit and monitor connection saturation. Set the new `BOS_PG_*` timeout envs.
- Keep the DB rate limiter; monitor its RPC cost and add CDN caching to absorb anonymous reads.
- Track p95/p99, error rate, DB connections, cache hit ratio, 429s and egress in the Supabase dashboard; run an approved hosted k6 test before capacity commitments.

## 6. Files changed

- `src/server/postgresPool.ts` — bounded pool configuration/timeouts, optional media transaction management.
- `src/server/providerListingRepository.ts` — keyset pagination, combined role/JWT setup, no redundant media transaction.
- `src/server/platformApi.ts` — `limit`/`cursor` parsing, `nextCursor`, public cache headers, invalid-cursor handling.
- `src/server/apiCompression.ts` (new) — gzip API response middleware.
- `server.ts` — registers compression; notification dispatch idempotency; store key map.
- `.env.example` — `BOS_PG_*` tuning variables.
- `docs/ai/pending-migrations/20261216000600_scalability_indexes.sql` (new, **unapplied**).
- `loadtests/k6/browse.js`, `rate-limit.js`, `sample-db.mjs`, `run-matrix.sh`, `README.md` (new).
- `loadtests/k6/results/{baseline,optimized,final}/*.json` + `db-*.json` (benchmark evidence).
- `tests/api-compression.test.mjs`, `tests/listing-pagination.test.mjs` (new).
- `tests/native-release-config.test.mjs` — ignore UI-test bundle id when asserting app id.
- `tsconfig.json` — exclude Deno `supabase/functions` from Node typecheck.
- `docs/release/BOOKOURSPACE_ZERO_COST_SCALABILITY_REPORT.md` (this report).

## 7. Remaining risks / blockers

- **Production migration not applied** (per instruction): indexes are pending R-6 approval; the benchmark DB was disposable and received them locally only.
- **No approved hosted Supabase load test**; actual compute size, Supavisor pool size, egress, MAU, DB size growth and CDN cache hit ratio are unverified.
- **5,000-VU local target not met without errors** (6.36%); no 100,000-user claim. Local machine/HTTP stack saturation is a confounder.
- **Rate-limiter-enabled capacity and write/payment load** were not benchmarked.
- **DB CPU/disk/IO metrics** were not collected; only connections/states/locks/cache hit.
- **CDN configuration** is owner/infra-side; headers are emitted but hosted caching must be verified.
- **Owner concurrent changes** (push Edge Function, iOS entitlements) are preserved uncommitted; not part of this scalability change.

## 8. Verdict

**Local scalability optimization: verified and effective. Production capacity: NOT CERTIFIED.**

Zero-cost changes materially improved latency, throughput, payload size and error rate in a disposable environment. Production readiness still requires approved index application, a hosted load test within Supabase Pro quota/compute limits, and CDN/rate-limiter verification.

---

# Hosted Capacity Verification & Final Scalability Closure — 2026-12-14 (follow-up)

**Scope:** read-only hosted Supabase verification, production CDN probes, migration lock/storage/approval review, controlled rate-limiter overhead, write-concurrency regression and progressive higher-concurrency local runs. No production writes, migrations, load tests, deployments, credential changes or pushes were performed.

## A. Hosted Supabase capacity (read-only, owner keychain credentials)

Management API \`GET /v1/projects/obkfgxjzlscungkhbyvq\` and read-only PostgreSQL transactions

| Item | Verified value |
|---|---|
| Project / status / region | \`React\` / \`ACTIVE_HEALTHY\` / \`ap-south-1\` |
| PostgreSQL | 17.11 (`postgres_engine 17`, GA) |
| Compute | **Micro (default)** — selected compute add-ons list is empty; DB reports \`max_connections=60\`, \`shared_buffers=286,728 kB\` (~280 MB), \`max_worker_processes=6\`, \`effective_cache_size=491,528 kB\`, \`work_mem=2,184 kB\`, \`maintenance_work_mem=32 MB\` |
| DB storage | **21 MB** used; \`public.listings\` **0 rows / 112 kB**; 8 profiles; 0 bookings |
| Direct connection cap | **60** |
| Supavisor | \`aws-0-ap-south-1.pooler.supabase.com:6543\`, **transaction mode**; API reports \`default_pool_size: null\`, \`max_client_conn: null\` (unset/default; effective pool size not exposed by API — dashboard confirmation required) |
| Backups | 8 physical backups (latest 2026-12-14T02:38Z); WAL-G enabled; **PITR disabled** |
| DB activity | 8 backends; 5,804,989 commits; 127,370 rollbacks; 2,127 blocks read; 7,364,704,817 blocks hit (~99.99997% hit); **temp_bytes 263.8 GB cumulative**; 0 deadlocks |
| I/O counters | client backend reads 2,490; writes 0; hits 7,383,967,722; evictions 0 (pg_stat_io) |
| Realtime publication | **12 tables** in \`supabase_realtime\`: bookings, listings, notifications, platform_config_versions, platform_module_flags, profiles, seat_locks, service_category_config_versions, service_category_configs, service_delivery_profiles, service_tracking_events, service_tracking_locations |
| Dominant DB statements (pg_stat_statements) | WAL decode query: **2,741,572 calls / 18.9M ms**; publication-table queries: 48k–126k calls each; top temp-spilling query 102 calls / 62.8s; app listing SQL is absent from top callers because production has 0 listings |
| 7-day usage counters (API) | REST 41, Auth 5, Storage 108, **Realtime 9,354** requests |
| Egress / cached egress / MAU | **Not exposed by the accessible read-only APIs**; exact current usage/remaining quota requires the owner Supabase Dashboard/Billing export |

**Exact remaining quota (verified vs unverified):**

- Database storage: 21 MB used of 8 GB Pro allowance → **~7.98 GB remaining** (provider allowance; dashboard confirmation still required).
- Egress/cached egress (250 GB + 250 GB Pro allowance) and 100,000 MAU: **unverified remaining**; usage endpoints exposed only request counts, not bytes/MAU. 7-day request counts are tiny (REST 41, auth 5, storage 108, realtime 9,354), so no quota pressure is currently evidenced.
- CPU/RAM utilization: provider compute metrics are not exposed by the SQL/API endpoints used; compute is Micro per settings/add-ons. The cumulative 263.8 GB temp spill and 18.9M ms WAL/publication statement time are the strongest hosted pressure indicators.
- **Actual bottleneck found:** the hosted Micro database's dominant work is Supabase Realtime/WAL publication overhead (12 published tables including high-churn \`seat_locks\`, \`bookings\` and tracking tables), not the application catalogue queries. Trimming Realtime publication to tables that actually need live subscriptions is a zero-cost, owner-approved optimization; it was **not** changed here.

## B. CDN verification (production read-only)

- Production \`https://bookourspace.com\` is behind **Cloudflare**; repeated \`GET /\` returned **cf-cache-status: HIT** (3/3), \`cache-control: public, max-age=0, must-revalidate\`, gzip.
- \`/api/health\`, \`/health/live\`, \`/api/marketplace/listings?limit=1\`, \`/manifest.webmanifest\` and \`/assets/brand/bos-favicon-v2.png\` all return **404**; the deployed static root contains no current hashed assets. **The current build/API is not deployed**, so production listing cache HIT/MISS, CDN cache rules, and invalidation after listing updates cannot be verified without a deployment approval.
- Local origin cache semantics verified:
  - Public detail: \`Cache-Control: public, max-age=30, s-maxage=30, stale-while-revalidate=60\`, \`Vary: Accept-Encoding\`, ETag; conditional request returned **304 Not Modified**.
  - Updating a listing row was visible on the **next origin request** (immediate origin invalidation); browser/CDN staleness is bounded by the 30s max-age / 60s SWR window. There is **no explicit CDN purge hook** (no CDN API/credentials); if tighter freshness is required, lower max-age or add owner-approved purge integration.
  - Auth/notifications/availability/payment/booking endpoints returned \`Cache-Control: no-store\` (verified earlier).
- A Cloudflare cache rule must cache only public catalogue/detail/category paths and bypass cookies/Authorization/auth/availability/payment/booking paths. This rule was not created or changed here.

## C. Scalability migration review

Review draft: [R-6-SCALABILITY-INDEXES-REVIEW-DRAFT.md](</Users/aa/Downloads/bookourspace-react/docs/release/approvals/R-6-SCALABILITY-INDEXES-REVIEW-DRAFT.md>). SHA-256 \`9f569f578b49586eccc52449780edddee78bfd2e070e9fdf8b419e8e99569c78\`.

- Hosted preconditions: \`pg_trgm\` already installed; \`listings\` 0 rows / 112 kB; DB 21 MB; \`maintenance_work_mem\` 32 MB; backups current; PITR off.
- Lock: plain \`CREATE INDEX\` in one transaction takes a **SHARE lock on \`listings\`** (reads continue; writes/DDL wait). At 0 rows/112 kB this is expected to be milliseconds; on a busy listing table a non-transactional \`CONCURRENTLY\` variant should be preferred.
- Storage: disposable 20,028-row measurement — table 17 MB; five indexes **4.7 MB total** (keyset 808 kB, category 1,128 kB, subcategory 1,024 kB, title GIN 1,456 kB, subcategory GIN 328 kB); keyset \`REINDEX\` ~0.04 s. Current hosted storage delta is negligible; GIN indexes add write cost and can be dropped if search usage does not justify them.
- Rollback SQL and approval requirements are in the draft. **Not applied; no migration/lock occurred on production.**

## D. Rate limiting with limiter enabled + RPC overhead

- Controlled 340-request run with limiter enabled: **300 allowed + 40 × HTTP 429**, every 429 had \`Retry-After\`; 100% checks passed.
- Sequential 250-request latency with limiter **enabled** vs **disabled** (same local server/DB): avg **0.697 ms / p95 1.08 ms** vs avg **0.188 ms / p95 0.30 ms** → ~**0.51 ms/request local overhead**.
- Direct PostgreSQL RPC benchmark: 1,000 \`private.consume_api_rate_limit\` calls in **91.5 ms** (~0.09 ms DB-side each); remote Supabase RTT adds further cost.
- No safe optimization was made that weakens distributed abuse protection (in-memory caching/bucketing would weaken cross-instance correctness). The zero-cost optimization is to absorb anonymous public reads at the CDN so fewer requests reach the limiter RPC; keep the DB limiter for abuse protection. Production capacity measurements should account for this overhead (the capacity runs used the existing test-mode limiter-off switch).

## E. Write concurrency and idempotency

Targeted disposable/unit suite: **59 tests — 58 passed, 0 failed, 1 skipped** (payments/refunds/booking/webhook/rate-limit). Explicit concurrency assertions passed:

- \`concurrent holds never double-book the last unit\` — PASS.
- \`concurrent same-intent UTR retries remain pending and never settle\` — PASS.
- \`a duplicate callback is idempotent and changes nothing\` — PASS.
- \`an event id is required so duplicate callbacks can be de-duplicated\` — PASS.
- \`a verify replay returns the stored settlement for the bound booking\` — PASS.
- Webhook fail-closed without signing secret — PASS; forged/unsigned callbacks refused.
- No double-booking, duplicate settlement or financial-state double transition was observed in these tests.

**Not performed:** hosted write-concurrency/load testing (production has 0 bookings/listings; no approval for production writes) and local 1,000-VU write-mix load (only read-heavy capacity was benchmarked). Payment integrity remains covered by existing DB uniqueness/RPC guards and the tests above.

## F. Higher-concurrency capacity results (local disposable, same k6 scenario)

| VUs | p50 | p95 | p99 | Errors | Throughput | Data received | Verdict |
|---:|---:|---:|---:|---:|---:|---:|---|
| 1,000 | 6.1 ms | 105.0 ms | 170.5 ms | 0% | 947.3 req/s | 36 MB | **PASS (local)** |
| 2,000 | 434.0 ms | 891.5 ms | 937.6 ms | 0.76% | 1,102.1 req/s | 44 MB | **CONDITIONAL (local)** — not error-free |
| 5,000 | 993.0 ms | 2.47 s | 2.58 s | 6.36% | 1,591.2 req/s | 64 MB | **NOT CERTIFIED** |
| 10,000 | 3.02 s | 3.69 s | 4.56 s | 74.14% | 1,358.4 req/s | 23 MB | **FAIL (local ceiling)** |

CPU/memory/IO during the 2,000→10,000 VU runs (sampler 1s, local host; Node values include multiple test servers, not k6):

| Metric | Peak |
|---|---:|
| PostgreSQL CPU | 318.9% |
| PostgreSQL RSS | 810 MB |
| Node/tsx processes CPU | 353% |
| Node/tsx processes RSS | 5,580 MB |
| Load average (1m) | 18.89 |
| Free host memory | 19.2 GB |
| PostgreSQL connections (incl. sampler) | 17 (pool 16 + sampler); active 9; idle-in-transaction 14 |
| Waiting locks | 0 |
| Buffer cache hit ratio | 100% |
| pg_stat_io delta (client backend) | 62 reads; 0 writes |

The local machine is CPU/memory saturated by 10,000 VUs; these results identify the **local** ceiling (~1,000 VUs clean; ~1,100–1,600 req/s at failure), not hosted capacity. No 100,000-user claim is made.

## G. Separate capacity verdicts

| Target | Verdict | Basis |
|---|---|---|
| **1,000 VUs** | **Local PASS** (0 errors, p95 105 ms); hosted **NOT CERTIFIED** | Local k6 final run; no approved hosted test/API deployment |
| **2,000 VUs** | **CONDITIONAL / NOT CLEAN** (0.76% errors, p95 891 ms); hosted **NOT CERTIFIED** | Local progressive run |
| **5,000 VUs** | **NOT CERTIFIED** (6.36% errors; local ceiling exceeded) | Local final run |
| **10,000 VUs** | **FAIL locally** (74.14% errors) | Local progressive run |
| **Hosted production** | **NOT CERTIFIED / UNTESTED** | API returns 404; DB has 0 listings/bookings; no approved production load test; compute Micro; Realtime WAL pressure identified |

## H. Remaining owner approvals / actions

1. **Hosted load-test approval** (non-production or approved production window) and a deployed API origin; current production domain is static-only with 404 API/assets.
2. **R-6 approval** for \`20261216000600_scalability_indexes.sql\` after reviewing lock/rollback; apply in an approved window; verify post-apply plan/index sizes.
3. **Cloudflare cache rules + purge mechanism** for public catalogue paths (bypass cookies/Authorization/auth/availability/payment/booking); confirm production HIT/MISS and invalidation TTL.
4. **Supabase dashboard export** for actual egress, cached egress and MAU usage; confirm effective Supavisor pool size (API fields are null).
5. **Realtime publication review** — trim \`supabase_realtime\` from 12 tables to the minimal set (WAL/publication statements dominate hosted DB time); owner decision required.
6. **Hosted write-concurrency/payment load test** only after explicit approval and with disposable/test-mode provider configuration; never against production financial state.
7. **Compute upgrade decision** only after hosted evidence; current Micro (60 direct connections, ~280 MB shared buffers, ~480 MB effective cache) should not be assumed sufficient for sustained 5,000+ concurrency.

**Final closure verdict:** zero-cost local optimizations are verified and materially improve capacity; hosted quota identity/compute/storage and realtime bottleneck are verified read-only; hosted capacity, production CDN listing cache and write-load capacity remain **NOT CERTIFIED** pending owner approvals and a deployed API.
