# BookOurSpace — Production Cutover & Rollback Runbook (PREPARED, NOT EXECUTED)

**Status:** PREPARED, NOT APPROVED, NOT EXECUTED.  
**Baseline:** `177486d` (local, unpushed). Production today serves a stale “Coming soon” static page through Cloudflare; `/api/*` and `/health*` return empty 404s.  
**No deployment, DNS, Cloudflare, secret, migration or Realtime-publication change was made by this preparation.**

## 1. Smallest safe cutover

The existing `deploy/cloudrun/Dockerfile` already builds the React SPA and serves it **same-origin with the Express API** on port 8080 (`tsx server.ts`). Deploying this one service and pointing the domain at it is smaller and safer than adding a reverse proxy or splitting origins:

1. Deploy `bookourspace-api` (existing `deploy/cloudrun` runbook) with the current build, secrets and `APP_URL`.
2. Point `bookourspace.com` (Cloudflare origin/DNS or Cloud Run domain mapping, owner-approved) at that service, keeping Cloudflare in front if desired.
3. Verify app/assets, `/health/live`, `/api/health`, public listings, auth 401 JSON, unknown-API JSON 404 and private `no-store`.
4. Roll back by shifting traffic/DNS to the previous revision/origin.

Alternative only if a static-only web host must remain: deploy the API to Cloud Run, build the SPA with `VITE_WEB_API_ORIGIN=https://<api-origin>` and `BOS_WEB_APP_ORIGINS=https://bookourspace.com`, add `/api` rewrite or CORS, and update Cloudflare cache rules. This adds cross-origin/CORS and rewrite work and is not the preferred path.

## 2. Supavisor pooling reconciliation

| Consumer | Connection mode | Evidence / constraint |
|---|---|---|
| Cloud Run Express API (`BOS_LISTINGS_DATABASE_URL` secret) | **Transaction pooler, port 6543 — recommended** | SQL audit: all JWT/role state uses `set_config(..., true)`/`SET LOCAL`; locking uses `pg_advisory_xact_lock`; no session-level state in request paths; compatible with transaction pooling. Hosted Supavisor currently advertises port 6543 / `pool_mode=transaction`. |
| AI maintenance runner (`scripts/phase3-ai-maintenance-runner.mjs`) | **Session pooler/direct, port 5432 required** | It pins a client and uses session-level `pg_try_advisory_lock`/`pg_advisory_unlock`; transaction pooling could strand the lock on a different backend. It is a separate CLI process, not the API service. |
| Session pooler API alternative | Port 5432 also compatible | Use only if the secret already points at 5432; confirm effective Supavisor pool size in the Supabase Dashboard (`default_pool_size` is not returned by the Management API). |

Hosted limits: Micro compute, `max_connections=60`, Supavisor transaction mode 6543, `default_pool_size`/`max_client_conn` null in API. Cloud Run sets `maxScale=2` and `BOS_PG_POOL_MAX=8` → **≤16 API backend connections**, leaving headroom for PostgREST/Realtime/operations and below 60 direct. Do not raise pool size without a hosted load test and dashboard pool-size confirmation.

## 3. Environment names and secret requirements (no values displayed)

Run `python3 deploy/cloudrun/verify-env-names.py` (prints names/classifications only). Current result: **25 required env names present; 3 Secret Manager refs**:

- `BOS_LISTINGS_DATABASE_URL` ← `bos-listings-database-url` (transaction pooler 6543 recommended)
- `BOS_SERVER_HMAC_SECRET` ← `bos-server-hmac-secret` (64+ random chars)
- `SUPABASE_SECRET_KEY` ← `supabase-secret-key` (never client-side)

Public build values (`SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, etc.) are non-secret; `APP_URL`, `IMAGE`, `SERVICE_ACCOUNT` are deploy-time substitutions. No `VITE_*` secret names exist. Razorpay/email remain fail-closed unless the owner adds their own Secret Manager entries and service env refs.

## 4. Deployment steps (owner approval required; commands use placeholders)

1. **Preconditions:** deployment approval recorded; target GCP project/billing confirmed; production Supabase project ref confirmed; Secret Manager values exist; current backups verified; rollback authority named. Resolve `PROJECT_ID`, `REGION=asia-south1`, `SERVICE=bookourspace-api`, `IMAGE`, `SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `SERVICE_ACCOUNT`.
2. **Build/push image:** follow `deploy/cloudrun/README.md` §3 using `gcloud builds submit --config deploy/cloudrun/cloudbuild.yaml --substitutions ...` (cloudbuild.yaml builds/pushes only; no deploy).
3. **First revision (only for a brand-new service):** use `APP_URL=https://bootstrap.invalid` as documented in `README.md` §4, `envsubst < deploy/cloudrun/service.yaml | gcloud run services replace - --region "$REGION" --project "$PROJECT_ID"`. Do not use `.invalid` as a canonical URL.
4. **Resolve canonical URL and update `APP_URL`:** follow `deploy/POST_DEPLOY.md` and `README.md` §5 (`status.url`; `APP_URL` update). No hostname is guessed here.
5. **Public invoker:** only if approved, add `allUsers`/`roles/run.invoker` per `README.md` §5; keep private otherwise.
6. **Cutover the domain:** with Cloudflare/DNS owner approval, route `bookourspace.com` (and `www`) to the Cloud Run service/domain mapping or reverse proxy. Preserve the old static origin/records for rollback. Do not alter Cloudflare cache rules to cache `/api/*` broadly.
7. **Post-deploy verification:** run §6 below; then rebuild native apps with `VITE_NATIVE_API_ORIGIN` per `deploy/POST_DEPLOY.md`; update Supabase Auth redirect URLs; verify CDN cache/private bypass.

## 5. Rollback plan

No database schema change is part of this cutover (R-6 indexes are a separate approval and additive). Rollback steps:

1. If the new Cloud Run revision is unhealthy/bad: shift traffic to the previous revision:
   ```bash
   gcloud run revisions list --service bookourspace-api --region asia-south1 --project "$PROJECT_ID"
   gcloud run services update-traffic bookourspace-api --region asia-south1 --project "$PROJECT_ID" --to-revisions "<previous-revision>=100"
   ```
2. If the domain cutover is the problem: restore the prior Cloudflare origin/DNS records (the previous coming-soon/static origin) with owner approval; purge stale CDN cache for `/` and `/assets/*`.
3. If R-6 indexes were applied in a separate change and must be rolled back (owner-approved SQL; no data loss):
   ```sql
   drop index if exists public.idx_listings_public_title_trgm;
   drop index if exists public.idx_listings_public_subcategory_trgm;
   drop index if exists public.idx_listings_public_subcategory_keyset;
   drop index if exists public.idx_listings_public_category_keyset;
   drop index if exists public.idx_listings_public_keyset;
   ```
   Do not drop `pg_trgm`; it pre-existed.
4. Realtime publication changes (if separately approved): rollback SQL is an owner-approved `alter publication supabase_realtime add table ...` for the prior membership; client code does not depend on removed tables (`service_category_config*` had no subscribers). No publication change is part of this deployment.
5. Verify rollback with §6; record revision/DNS/cache state and timestamps.

## 6. Post-deploy verification commands

Set `BASE` to the approved canonical origin (Cloud Run `status.url` first; then `https://bookourspace.com` after cutover):

```bash
BASE="https://<approved-origin>"
curl -fsS "$BASE/health/live"                          # {"ok":true,...,"probe":"liveness"}
curl -fsS "$BASE/api/health"                           # {"ok":true,"service":"bookourspace-api"} (503 = DB down)
curl -fsS "$BASE/api/marketplace/listings?limit=20" | head -c 300
curl -sS -o /dev/null -w 'auth_me=%{http_code}\n' "$BASE/api/auth/me"        # 401 JSON, Cache-Control no-store
curl -sS -o /dev/null -w 'unknown_api=%{http_code}\n' "$BASE/api/does-not-exist" # 404 JSON API_ROUTE_NOT_FOUND
curl -sSI "$BASE/" | grep -iE 'HTTP/|cache-control|content-type'            # current app HTML, not "Coming soon"
curl -sS "$BASE/" | grep -c 'Coming soon'                                   # must be 0
curl -sSI "$BASE/manifest.webmanifest" | grep -iE 'HTTP/|cache-control'
curl -sSI "$BASE/assets/<current-hash>.js" | grep -iE 'HTTP/|cache-control'  # public, max-age=31536000, immutable
curl -sSI "$BASE/api/marketplace/listings?limit=1" | grep -iE 'HTTP/|cache-control|cf-cache-status'
curl -sSI "$BASE/api/payments/capabilities" | grep -iE 'HTTP/|cache-control' # private no-store
```

Also verify: Cloudflare cache HIT/MISS on repeat public listing requests, private/auth/availability/payment bypass, `BOS_PG_POOL_MAX`/DB connections in Supabase dashboard, RLS regression tests against the deployed API, register/login/logout, and no console/API 404s. Record evidence against the deployed revision/SHA.

## 7. Owner approval checklists

**Deployment**
- [ ] Owner names GCP project/billing and approves a window + rollback authority.
- [ ] Approved commit SHA and `deploy/cloudrun` image digest recorded.
- [ ] Secret Manager values exist and are granted only to `bookourspace-api` service account (no values in repo/history).
- [ ] `SUPABASE_PROJECT_ID` confirmed as production; backups current; compute/pool headroom confirmed.
- [ ] `APP_URL`, invoker policy, startup/liveness probes and resource limits reviewed; hosted load test planned.
- [ ] Rollback revision and old origin/records recorded.

**DNS / Cloudflare**
- [ ] Owner approves `bookourspace.com`/`www` cutover target (Cloud Run domain mapping or origin route) and TTL/window.
- [ ] Current Cloudflare DNS/origin and static coming-soon origin saved for rollback.
- [ ] Cache rules: cache only public catalogue/detail/category + static assets; bypass auth/cookies/Authorization, payments, bookings, stays availability, notifications, admin/provider/super-admin, webhooks.
- [ ] Purge policy for listing updates documented/approved; verify HIT/MISS and no authenticated cache leakage.
- [ ] No change to DNS/Cloudflare performed without this approval.

**R-6 indexes**
- [ ] Owner reviews [R-6 scalability draft](../../docs/release/approvals/R-6-SCALABILITY-INDEXES-REVIEW-DRAFT.md), lock/storage/rollback and SHA.
- [ ] Apply only in an approved window after a verified backup/recovery point; run `analyze public.listings`; verify plan/storage.
- [ ] Rollback SQL rehearsed; no index applied by this preparation.

**Realtime changes**
- [ ] Owner approves any hosted `supabase_realtime` publication trimming (candidate: `service_category_config_versions`, `service_category_configs`; confirm `seat_locks`, `bookings`, `notifications`, `profiles`).
- [ ] Client-only cleanup deployed (dead listeners removed, seat_locks global listener removed, debounced refresh, unique channel topics); publication untouched here.
- [ ] Post-deploy check Realtime requests/WAL/publication statements, reconnect and tracking/booking/live-edit workflows; publication rollback SQL prepared.
- [ ] No publication, RLS, rate-limit, auth or payment-integrity changes made without separate approval.
