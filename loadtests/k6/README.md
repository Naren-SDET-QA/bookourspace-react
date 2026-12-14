# BookOurSpace k6 load tests (disposable local environment only)

Never point these tests at production or a shared database without explicit owner approval.

1. Start a disposable local PostgreSQL + app:
   - `BOS_DEV_DB_PORT=60199 BOS_DEV_DB_DATA_DIR=/tmp/bos-db-bench-60199 PORT=50199 npm run dev:local`
   - For capacity runs, start the API against the same loopback database with the existing test-mode switch so the DB rate limiter is off for the capacity measurement:
     `NODE_ENV=test BOS_LISTINGS_DATABASE_URL=<loopback URL> PORT=50203 BOS_PG_POOL_MAX=16 BOS_SERVER_HMAC_SECRET=<local-only-secret> npx tsx server.ts`
2. Seed synthetic listings (20,000 active rows) in the disposable DB; apply the pending scalability indexes **only** to that disposable DB for optimized runs.
3. Run the matrix:
   `BASE_URL=http://127.0.0.1:50203 DURATION=15s RESULTS_DIR=loadtests/k6/results/final bash loadtests/k6/run-matrix.sh`
4. Sample DB utilization alongside:
   `DATABASE_URL=<loopback URL> SAMPLE_MS=120000 OUT_FILE=loadtests/k6/results/db-final.json node loadtests/k6/sample-db.mjs`
5. Rate-limiter verification must run with the limiter enabled (normal development server), not the capacity server:
   `BASE_URL=http://127.0.0.1:50199 REQUESTS=340 k6 run loadtests/k6/rate-limit.js`

`browse.js` models 50% public listings, 22% categories, 19% listing detail, 6% health, 3% login-branding with a 1-second think time. `VUS` is the concurrent-user count; `DURATION` defaults to 15s. Results in `results/` are local benchmark evidence, not production capacity claims.

`sample-db.mjs` also records PostgreSQL CPU/RSS, Node process CPU/RSS, load average, free memory and `pg_stat_io` counters (local host only). Progressive runs at 2,000 and 10,000 VUs are saved in `results/summary-2000.json` / `summary-10000.json` with `db-high.json`. Rate-limit overhead evidence: direct RPC ~0.09 ms/call; sequential endpoint overhead ~0.5 ms/request locally; enabled limiter still returns 429 with Retry-After.
