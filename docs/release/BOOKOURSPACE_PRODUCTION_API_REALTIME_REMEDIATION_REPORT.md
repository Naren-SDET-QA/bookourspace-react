# BookOurSpace — Production API & Realtime Bottleneck Remediation Report

**Date:** 2026-12-14 (Asia/Kolkata)  
**Repository:** `/Users/aa/Downloads/bookourspace-react`  
**Baseline commits:** `177486d` (local, unpushed) and earlier `10c7514` / `5ec08cb` / `0d60465` preserved.  
**Mode:** read-only production inspection + safe local verification. **No commits, pushes, deployments, DNS/Cloudflare changes, credentials changes, migrations, Realtime publication changes or production load tests were performed** (per the Safety section; report file only).

## Executive summary

1. **API 404 root cause is proven:** `bookourspace.com` serves a stale **“Coming soon” static page** (11,445-byte HTML with no app scripts/assets) through Cloudflare. The current React build and Express API are **not deployed**; there is no API origin/reverse proxy/rewrite and `api.bookourspace.com` does not resolve. Every probed `/api/*` and `/health*` path returns an **empty HTTP 404 from Cloudflare/static origin**, whereas the application’s own unknown-API handler returns a JSON `API_ROUTE_NOT_FOUND` body — so the Express server is not behind the domain at all.
2. **Realtime/WAL is a historical hosted bottleneck, currently idle:** 12 tables are in `supabase_realtime`; `realtime.list_changes` WAL decoding accounts for **2,741,572 calls / 18.9M ms** in pg_stat_statements. There are **0 current Realtime subscriptions**, and WAL call count did not grow over a 60-second observation, so polling pauses when nobody subscribes. The risk activates when the app is deployed: every app mount subscribes a **9-table unfiltered wildcard channel**, plus tracking/live-edit channels; high-churn tables (`seat_locks`, `bookings`, tracking) are published and two published `service_category_config*` tables have no subscriber.
3. **CDN:** Cloudflare caches the deployed coming-soon root (`HIT` ×3), but current app assets/API are 404, so production listing cache HIT/MISS and post-update invalidation cannot be verified until deployment. Local origin caching semantics are correct (public 30s/s-maxage + SWR, ETag/304, private `no-store`); no explicit purge hook exists.
4. **R-6 indexes and pool config:** indexes remain unapplied and justified (0.060 ms vs 2.492 ms on 20k rows); hosted `listings` has 0 rows/112 kB and `pg_trgm` is already installed. Hosted Micro has 60 direct connections and Supavisor transaction mode on 6543; deploy template expects session pooler 5432, a configuration choice to reconcile before deployment.
5. **Verdict:** root cause is verified and closures are prepared; **production API, CDN listing cache and hosted capacity remain NOT CERTIFIED** pending owner-approved deployment/routing, Realtime publication decision, cache rules and R-6 migration approval.

## 1. Production API diagnosis

### 1.1 Evidence

| Probe | Result |
|---|---|
| `GET https://bookourspace.com/` | HTTP 200, **Cloudflare `cf-cache-status: HIT`**, `cache-control: public, max-age=0, must-revalidate`, gzip. Body: 11,445-byte **“Coming soon”** page, title “BookOurSpace — Find your space”; **no application scripts or `/assets` references** |
| DNS | `bookourspace.com` A → Cloudflare IPs; `api.bookourspace.com` → **NXDOMAIN**; SPF `include:secureserver.net` (static hosting mail/SPF) |
| `GET /health`, `/health/live`, `/api/health`, `/api/ready`, `/api/marketplace/listings`, `/api/auth/me`, `/api/login-branding`, `/api/live-page-config`, `/api/notifications`, `/api/admin/login-branding`, `/api/ai/metrics`, `/api/platform-settings/module-flags` | **HTTP 404**, `server: cloudflare`, **content-length 0**, no `cf-cache-status`; **not JSON** |
| `POST /api/payments/create-intent` | HTTP 404, empty body |
| `GET /api/stays/:id/availability` | HTTP 404, empty body |
| Application’s own unknown `/api` handler (`src/server/apiRouteNotFound.ts`) | Would return `404` JSON `{ok:false,error:"API_ROUTE_NOT_FOUND",message:"No API route matches this method and path."}` with `Cache-Control: no-store` — **not observed in production**, proving Express is not serving the domain |
| Repo hosting config | No `_redirects`, `_headers`, `wrangler*`, worker, reverse-proxy or web/API deploy workflow. Only `.github/workflows/android-release.yml` and `ci.yml` (CI validates the existing `deploy/cloudrun` config; **no Cloud Run deploy job**) |
| Frontend API base | `src/lib/webApiOrigin.ts` defaults to same-origin `/api`; only rewrites when `VITE_WEB_API_ORIGIN` is set. Production build/deploy settings are not present in the deployed page. `.env`/`.env.local` `APP_URL=http://localhost:5173`; `VITE_WEB_API_ORIGIN`/`VITE_NATIVE_API_ORIGIN` are unset in template |
| Existing API hosting config | `deploy/cloudrun/` prepares a Cloud Run service `bookourspace-api` (asia-south1, 1 vCPU / 512 MiB, min 0 / **max 2**, port 8080, Dockerfile serves both `dist` and Express). `deploy/cloudrun/README.md`: “Nothing here deploys automatically.” `deploy/env.production.example`: API host/`APP_URL` owner-supplied |
| GCP access (read-only) | Accessible gcloud projects (`bookmyspace-42c8e`, `gen-lang-client-0546443421`, four `project-*`/`numeric-pilot-*` projects) all report **Cloud Run Admin API not enabled**; no deployed `bookourspace-api` observed in accessible projects. Owner/prod GCP project may differ and was not modified |
| Local production build | `dist/index.html` + hashed `dist/assets/index-*.js/css` + `dist/manifest.webmanifest` exist and current `npm run build` passes; Cloud Run Dockerfile copies `dist` and runs `tsx server.ts` |
| Application route inventory | **319 handler registrations / 266 unique API paths across 27 server files** (details §1.2) |

### 1.2 Root cause determination

| Candidate cause | Verdict | Evidence |
|---|---|---|
| **Missing API deployment** | **YES — primary** | No Express service is reachable behind `bookourspace.com` or `api.bookourspace.com`; 404 bodies are empty, not app JSON; no Cloud Run service found in accessible projects; no web/API deploy workflow |
| **Incorrect frontend API base URL** | **Not applicable to deployed page; latent risk** | Deployed page is a coming-soon HTML with no app/API calls. Once the app is deployed static-only, default relative `/api` will 404 unless `VITE_WEB_API_ORIGIN` or a same-origin reverse proxy is configured |
| **Cloudflare routing/origin configuration** | **YES (missing route/origin)** | Cloudflare serves static root; no origin/route for `/api/*` or `/health*`; `api.` DNS absent; no Worker/rewrite config in repo |
| **Missing reverse proxy or rewrite rules** | **YES** | No `_redirects`/proxy/Worker config; static host cannot execute Express. Expected design is Express serving SPA+API same-origin (`webApiOrigin.ts` comment), or `VITE_WEB_API_ORIGIN` target |
| **Stale frontend build** | **YES** | Production root is a “Coming soon” page with no app scripts; current `dist` assets/manifest all 404 in production |

**Root cause:** production is a **stale static “Coming soon” site on Cloudflare with no Express API deployment and no `/api`/`/health` origin routing**. It is not an app route or auth bug.

### 1.3 API implementation → production routing map

All production paths in this table return the empty 404 unless noted: **not routed/deployed**.

| Domain / route prefix | Implementation file(s) | Production status |
|---|---|---|
| `GET /health/live`, `/api/live`, `/api/health/live`, `/live`; `GET /api/health`, `/api/ready`, `/health` | `server.ts` (liveness/readiness; `/api/health` performs DB `select 1`) | 404 |
| `/api/marketplace/listings`, `/api/marketplace/listings/:id`, `/api/marketplace/categories`, `/api/modules`, `/api/payments/razorpay/create-order`, `/api/bookings/cancellation-quote`, `/api/auth/super-admin/session` | `src/server/platformApi.ts` (24 handlers) | 404 (listings probed) |
| `/api/auth/*` (Google, phone/local OTP, session, me, logout, protected) | `server.ts` | 404 (`/api/auth/me` probed) |
| `/api/login-branding`, `/api/admin/login-branding*` | `src/server/loginBrandingApi.ts` (6 handlers) | 404 (both probed) |
| `/api/live-page-config*`, `/api/admin/modules*`, `/api/admin/policies*` | `src/server/platformSettingsApi.ts` / `server.ts` | 404 |
| `/api/payments/*`, `/api/bookings/*` (atomic, cancellation, intents, webhooks) | `server.ts` + `src/server/stayPayments.ts` + `src/server/pgPaymentsApi.ts` | 404 (`create-intent` probed) |
| `/api/stays/*` (search, listing detail, availability, holds, room-types, checkout, bookings, receipts) | `src/server/stayApi.ts` (16), `staySearchApi.ts` (7), `stayHostApi.ts` (24), `stayAdminApi.ts` (6) | 404 (availability probed) |
| `/api/pg/*`, `/api/provider/pg/*`, `/api/admin/pg/*` | `pgBookingsApi.ts` (7), `pgPaymentsApi.ts` (7), `pgAdminApi.ts` (16) | 404 |
| `/api/venues/*`, `/api/provider/venue-bookings/*`, `/api/admin/venues/*`, `/api/admin/venue-disputes/*` | `venueBookingsApi.ts` (20) | 404 |
| `/api/classes/*`, `/api/provider/classes/*`, `/api/admin/classes/*` | `classEnrollmentApi.ts` (11) | 404 |
| `/api/services/*`, `/api/provider/services/*`, `/api/admin/services/*` | `serviceBookingApi.ts` (15), `serviceCommerceApi.ts` (10), `serviceCatalogRepository.ts` (15) | 404 |
| `/api/movies/*`, `/api/seats/*`, `/api/passes/*` | `server.ts` + `moviesShowtimesApi.ts` (3) | 404 |
| `/api/notifications*` | `server.ts` | 404 |
| `/api/admin/*`, `/api/super-admin/*` (users, roles, ads, reports, modules, settings, etc.) | `server.ts`, `platformApi.ts`, `platformSettingsApi.ts`, `advertisementApi.ts`, `providerListingsApi.ts`, `businessApi.ts`, `pgAdminApi.ts` | 404 |
| `/api/provider/*` (listings, registrations, media) | `providerListingsApi.ts` (11), `stayHostApi.ts`, `platformBuilderRepository.ts` (17), `server.ts` | 404 |
| `/api/builder/*` | `platformBuilderRepository.ts` (16) | 404 |
| `/api/locations/*`, `/api/businesses*`, `/api/account/close`, `/api/media/finalize`, `/api/mail/status`, `/api/pg/payments/provider-webhook` | `locationSearchApi.ts`, `businessApi.ts`, `accountClosureApi.ts`, `mediaValidationApi.ts`, `transactionalEmail.ts`, `server.ts` | 404 |
| `/api/ai/*` | `src/server/ai/enterpriseApi.ts` + `server.ts` | 404 |
| `/assets/*`, `/manifest.webmanifest`, other SPA routes (`/#...`) | `server.ts` static serving (`staticCompression`, SPA fallback) or static host | Root `/` is stale coming-soon; assets/manifest **404** |

Local Express contract: after all API routes, `/api/*` misses return JSON 404 (`apiRouteNotFound`); missing built assets return plain 404; extensionless routes fall back to built `dist/index.html` (200, no-cache). If the current Express server were behind the domain, `/api/health` would be 200 and unknown `/api` would be JSON.

### 1.4 Smallest safe remediation plan (not executed)

**Option A — recommended (reuse existing single Express service; no new provider):**
1. Obtain owner approval for a deploy window and the GCP project/billing/secrets; populate Secret Manager values (`bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key`) without exposing them.
2. Build/push the existing `deploy/cloudrun/Dockerfile` from the approved SHA; deploy `bookourspace-api` (asia-south1) per runbook, with `APP_URL` set to the canonical HTTPS origin after URL discovery; verify `/health/live` and `/api/health` on the service URL.
3. Route `bookourspace.com` (Cloudflare origin/DNS or Cloud Run domain mapping) to that service, preserving Cloudflare in front. Express serves both `dist` SPA and `/api`/`/health` same-origin; no `/api` rewrite needed. (Cloud Run service currently maxScale 2 / 1 vCPU / 512 MiB — review capacity before go-live; see §4.)
4. Verify production: root serves current app (not coming-soon), `/assets/*` and `/manifest.webmanifest` 200, `/health/live` 200, `/api/health` 200, `/api/marketplace/listings` 200, `/api/auth/me` 401 JSON, unknown `/api` JSON 404; then CDN cache checks.

**Option B — keep static-only frontend + separate API host:**
1. Deploy the API to an existing/approved Node host; set `VITE_WEB_API_ORIGIN=https://<api-origin>` and build the release SPA; set `BOS_WEB_APP_ORIGINS=https://bookourspace.com` and verify CORS/preflight; ensure cookies/Authorization work.
2. Deploy the current static build + Cloudflare cache rules for public paths only; add `/api` rewrite if staying same-origin instead of split origin.

No DNS, Cloudflare, secret or deployment change was made.

## 2. Realtime / WAL investigation

### 2.1 Publication membership (read-only hosted)

`supabase_realtime` contains **12 tables**: `bookings`, `listings`, `notifications`, `platform_config_versions`, `platform_module_flags`, `profiles`, `seat_locks`, `service_category_config_versions`, `service_category_configs`, `service_delivery_profiles`, `service_tracking_events`, `service_tracking_locations`.

Current `realtime.subscription` rows: **0** (no active subscribers). 7-day API counters: realtime 9,354 requests; REST 41, auth 5, storage 108. `realtime.messages` daily partitions are tiny (~24 kB each); `realtime.subscription` table 160 kB.

### 2.2 Application subscribers (code evidence)

| Channel / caller | Tables | Filter/event | Lifecycle / notes |
|---|---|---|---|
| `subscribeToRlsChanges` — one channel per `MarketplaceContext` mount (`supabase.ts:674`) | listings, bookings, enquiries, reviews, user_module_configs, seat_locks, notifications, profiles, platform_config_versions | `*` wildcard, **no filters**; every event triggers full `loadRlsData` refresh | Unique topic `bos-rls-realtime-sync-<n>`; cleanup removes channel. **Amplification risk:** one event becomes a full data refetch for every connected client |
| `subscribeToLiveEditChanges` (`src/lib/liveEdit/realtime.ts`) | listings | `*`, no filter; RLS scopes rows | Fixed topic `live-edit-listings`; one panel per entry point; cleanup on unmount |
| `subscribeToDeliveryTracking` (`deliveryTrackingClient.ts`) | service_tracking_locations, service_tracking_events, service_delivery_profiles, **service_bookings** | INSERT/UPDATE with `booking_id=eq.<id>` (service_bookings filter uses `id=eq.<id>`) | Topic per booking; polling fallback exists in `useDeliveryTracking`; cleanup on inactive/unmount |
| `subscribeToPlatformModuleFlags` (`stayDiscoveryData.ts`) | platform_module_flags | `*`, no filter | Fixed topic `platform-module-flags-changes`; called from ServicesDiscovery, FormerLocalServices, AdminPlatformModuleSettings, HotelsStayExperience (mostly mutually exclusive screens, but same topic is a collision risk) |

**Dead / mismatched listeners:** code subscribes to `enquiries`, `reviews`, `user_module_configs` (global channel) and `service_bookings` (tracking), but these four tables are **not in `supabase_realtime`**, so those callbacks currently never receive events. `service_bookings` status updates rely on polling fallback. No code subscribers exist for `service_category_config_versions` or `service_category_configs`.

**Duplicate/reconnect risks:** RLS channel uses unique sequence (safe); live-edit and platform-module-flags use fixed topic names, so simultaneous mounts/remounts can hit “cannot add postgres_changes callbacks after subscribe()” (noted in repo comment). No application-level resubscribe/dedupe beyond channel cleanup; Supabase client handles reconnect.

### 2.3 Table classification (recommendation only — publication unchanged)

| Table | Classification | Rationale |
|---|---|---|
| `public.listings` | **REQUIRED** | Live Edit panel and global refresh depend on listing changes; core provider/admin workflow |
| `public.platform_module_flags` | **REQUIRED** | Four UI components subscribe to module visibility changes |
| `public.platform_config_versions` | **REQUIRED** | Global channel dispatches `bos-live-page-config-refresh` for live page config |
| `public.service_delivery_profiles` | **REQUIRED** | Delivery tracking status/profile updates (polling fallback exists) |
| `public.service_tracking_events` | **REQUIRED** | Delivery tracking events, filtered by booking |
| `public.service_tracking_locations` | **REQUIRED** | Live delivery locations, filtered by booking |
| `public.bookings` | **NEEDS OWNER CONFIRMATION** | Global wildcard refresh; RLS-scoped. Could be narrowed/filtered or replaced with refresh-on-focus, but live booking state UX may need it |
| `public.seat_locks` | **NEEDS OWNER CONFIRMATION** | High-churn movie seat locks; global wildcard refreshes all clients. Should be scoped/filtered or moved to polling/seat-screen-only subscription; publication membership may remain if scoped |
| `public.notifications` | **NEEDS OWNER CONFIRMATION** | Global refresh for live notifications; could be polling/structured channel per user |
| `public.profiles` | **NEEDS OWNER CONFIRMATION** | Global refresh for profile/role changes; low churn but broad exposure; verify business need |
| `public.service_category_config_versions` | **NOT REQUIRED** | No application subscriber found; config changes load via API |
| `public.service_category_configs` | **NOT REQUIRED** | No application subscriber found; config changes load via API |

**Missing from publication but subscribed:** `enquiries`, `reviews`, `user_module_configs` (global) and `service_bookings` (tracking). Do **not** add them automatically; either remove the dead listeners (zero WAL cost) or add only after owner confirms the workflow. `service_bookings` tracking updates currently rely on polling.

### 2.4 WAL decoding and query-plan findings

- Hosted: `wal_level=logical`, `max_wal_senders=5`, `max_replication_slots=5`, `track_commit_timestamp=off`; `pg_replication_slots` returned no rows at observation time (Realtime manages transient/logical decoding outside persistent slots).
- Top WAL statement (pg_stat_statements): **2,741,572 calls / 18,916,681 ms / mean 6.90 ms**:
  ```sql
  SELECT wal->>$5 as type, wal->>$6 as schema, wal->>$7 as table,
         COALESCE(wal->>$8,$9) as columns, COALESCE(wal->>$10,$11) as record,
         COALESCE(wal->>$12,$13) as old_record, wal->>$14 as commit_timestamp,
         subscription_ids, errors, slot_changes_count
  FROM realtime.list_changes($1,$2,$3,$4)
  ```
- `realtime.list_changes` (SQL, `SET log_min_messages='fatal'`) builds publication metadata from `pg_publication`, `MATERIALIZED` `pg_logical_slot_get_changes(slot_name,..., add-tables=<all published tables>)`, counts slot changes, and applies Realtime RLS filtering. Plan characteristics: one WAL slot decode per poll for **12 tables**, plus publication metadata scans (`pg_publication_tables` queries are also among top statements: 48k/126k/101k calls) and per-row RLS filtering; the function is parameterized, so a direct `EXPLAIN` of `pg_logical_slot_get_changes` is not safely executable read-only. The observed mean of 6.9 ms/call and 18.9M ms cumulative is the best available hosted plan/cost evidence.
- **Important nuance:** with 0 active `realtime.subscription` rows, WAL call count stayed **2,741,572 across 60 seconds** (no growth), i.e. Realtime polling pauses when nobody subscribes. The 2.74M calls are historical when clients were connected. Pressure returns when the app is deployed; every app mount adds a 9-table unfiltered channel, so cost scales with **subscriber count × publication breadth × write rate** (especially `seat_locks`, `bookings`, tracking tables).
- Other hosted DB load is much smaller by comparison (e.g. PostgREST `platform_config_versions` query 95,237 calls/54.5s; profiles 1,145 calls/26.1s); 263.8 GB cumulative temp spill and 7.36B buffer hits are recorded. There is no evidence that app listing SQL is currently a top hosted consumer (hosted listings = 0).

### 2.5 Realtime remediation (owner approval required; not executed)

1. Trim `supabase_realtime` by removing `service_category_config_versions` and `service_category_configs` (no subscribers); consider narrowing other tables after owner confirmation.
2. Narrow client subscriptions: remove dead listeners for `enquiries`, `reviews`, `user_module_configs`; scope `seat_locks`/tracking filters; replace the 9-table wildcard full-refresh channel with targeted per-domain channels or throttled refresh; unique channel topics for live-edit/module-flags.
3. Re-measure WAL/publication call time, realtime requests, DB CPU and egress after deploying. No publication change or code change was made in this task.

## 3. CDN, caching and invalidation

- Production behind **Cloudflare**; root 3/3 `HIT`, `public, max-age=0, must-revalidate`, gzip; `/api/*` and `/health*` return 404 with no `cf-cache-status`; current assets/manifest 404. **Production listing cache HIT/MISS and invalidation are not verifiable without a deployment.**
- No Cloudflare config/API token in repo (no Wrangler/Worker/rules); no cache rule was changed. Safe cache-key requirements: only public catalogue/detail/category and public branding/live-config paths; bypass on `Authorization`, cookies, `/api/auth`, `/api/payments`, `/api/bookings`, `/api/stays` (availability/holds/checkout), `/api/notifications`, `/api/admin`, `/api/provider`, `/api/super-admin`, `/api/pg`, `/api/services`, `/api/classes`, `/api/venues`, `/api/ai`, webhooks.
- **Cache-poisoning risk:** if a future Cloudflare rule caches `/api/*` indiscriminately, authenticated/personalized responses could be served to other users. The app's `apiNoStoreByDefault` sets `no-store` on all `/api/*` unless explicitly public; public routes set `public, max-age=30, s-maxage=30, stale-while-revalidate=60` + `Vary: Accept-Encoding` + ETag. Cloudflare must still bypass auth/cookies or only match explicit public paths.
- **Invalidation:** origin update is immediately visible (verified locally); browser/CDN staleness is bounded by 30s max-age / 60s SWR; no cache-tag/purge hook exists. Recommend shorter TTL or an owner-approved Cloudflare purge-on-publish/listing-update integration; never cache authenticated/availability/payment responses.
- Local evidence: detail ETag → conditional `304 Not Modified`; listing row update visible on next origin request; private endpoints (`/api/auth/me`, `/api/notifications`, availability, payments, booking) return `no-store`.

## 4. R-6 indexes and connection/pool configuration

- **R-6:** `20261216000600_scalability_indexes.sql` remains pending. Hosted `listings` = 0 rows / 112 kB, DB 21 MB, `pg_trgm` already installed; local 20k-row plan benefit 2.492 ms/127 reads → **0.060 ms/3 shared hits**; 5 indexes ~4.7 MB on 20k rows; plain `CREATE INDEX` takes SHARE lock on listings (reads continue, writes wait) — milliseconds at current size; rollback SQL in [R-6-SCALABILITY-INDEXES-REVIEW-DRAFT.md](</Users/aa/Downloads/bookourspace-react/docs/release/approvals/R-6-SCALABILITY-INDEXES-REVIEW-DRAFT.md>). **Not applied.**
- **Pool:** hosted Micro: **60 direct connections**, `shared_buffers≈280 MB`, `effective_cache_size≈480 MB`, `statement_timeout=12000ms`, `idle_in_transaction_session_timeout=0ms`. Supavisor API: host `aws-0-ap-south-1.pooler.supabase.com`, **port 6543 / pool_mode=transaction**; `default_pool_size` and `max_client_conn` are `null` in the API (dashboard check required). Deploy template `deploy/env.production.example` describes a **session pooler URI on port 5432** — this must be reconciled with the transaction pooler before deployment. App pool default is 8 (benchmark used 16), with 10s statement / 12s query / 3s lock / 15s idle-in-transaction timeouts; `deploy/cloudrun/service.yaml` caps at 2 instances, so max app connections ≈ 16–32 per pool setting, under 60 direct but shared with PostgREST/Realtime/migrations. Use transaction pooler (6543) for API traffic where compatible (all current RLS/session settings are transaction-local) and size pool ≤ project pool limit; avoid raising blindly.
- **Compute boundary:** Cloud Run template is 1 vCPU / 512 MiB, min 0 / max 2; hosted DB is Micro. Local higher-concurrency runs saturated the local host (Node RSS 5.58 GB/10k VUs, load avg 18.9); these resources are far below a 5,000+ VU target. No hosted load test was run. Capacity remains **NOT CERTIFIED**.

## 5. Verification evidence

- Read-only production probes (root, 16 API/health paths, DNS, Cloudflare headers) — all 404/edge behavior recorded in this report.
- Read-only hosted Supabase Management API + SQL: project/compute/settings, backups, pooler, publication membership, realtime subscriptions (0), pg_stat_statements (WAL + publication queries), `realtime.list_changes` definition, storage/IO/activity, usage counters; 60s WAL polling stability check.
- Read-only GCP/gcloud: accessible projects lack Cloud Run Admin API; no deployed service found.
- Local tests: `npm test -- tests/api-route-not-found.test.mjs tests/web-api-origin.test.mjs tests/live-edit-integration.test.mjs tests/live-edit-ui.test.mjs tests/universal-delivery-tracking.test.mjs` → **22/22 passed**.
- Local production build output verified (`dist/index.html` + hashed assets/manifest); build/lint had passed in prior committed runs and no code was changed in this task.
- No commits/pushes: `177486d` remains the latest local commit; owner concurrent changes (push Edge Function, iOS entitlements) remain uncommitted/preserved.

## 6. Remaining blockers / owner approvals

1. **Deploy approval** for the current build + Express API (Cloud Run `bookourspace-api` runbook or approved Node host), with the GCP project/billing/secrets and canonical `APP_URL`.
2. **DNS/Cloudflare origin or split-origin approval:** route `bookourspace.com` to the Express service, or deploy static SPA with `VITE_WEB_API_ORIGIN` + `BOS_WEB_APP_ORIGINS`; add Cloudflare cache rules and bypass for private/auth paths, plus a purge policy if needed.
3. **R-6 approval** to apply scalability indexes (after deployment/content verification).
4. **Realtime publication decision:** owner approval to remove `service_category_config*` (no subscribers) and confirm/narrow `seat_locks`, `bookings`, `notifications`, `profiles`; code follow-up to remove dead listeners and scope/duplicate channel names.
5. **Supabase dashboard exports:** effective Supavisor pool size, egress/cached egress and MAU actual/remaining; confirm 21 MB DB / compute Micro; review 263.8 GB cumulative temp spill.
6. **Hosted load test** after deployment (1,000 → higher progressive) with Cloud Run max-2 instances / 512 MiB and Micro DB; revisit compute/instance sizing only with measured hosted evidence.
7. **Owner decision** on whether Cloud Run/API hosting (existing config) is approved at all; no new paid infrastructure is recommended before hosted evidence.

**Verdict:** API 404 root cause and Realtime/WAL pressure are diagnosed with read-only evidence; remediation is ready for owner-approved execution. Production API, CDN listing cache, Realtime publication and hosted capacity are **NOT CERTIFIED**.

---

# Production Deployment Preparation — 2026-12-14 (safe local work)

**Mode:** local configuration/code preparation and validation only. **No deployment, DNS, Cloudflare, credentials, hosted migrations, Realtime publication changes, commits or pushes were performed.** `177486d` remains the latest local commit; owner changes (push Edge Function, iOS entitlements) remain uncommitted and preserved.

## 1. Production build and deployment configuration validation

- `npm run build` → **PASS** (current `dist/index.html` + hashed assets + manifest).
- `bash deploy/cloudrun/verify-deployment-config.sh` → **PASS** (after adding pool/env checks; full audit passes).
- `python3 deploy/cloudrun/verify-env-names.py` → **PASS**: **25 required env names present, 3 Secret Manager refs** (`bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key`), `unsafe_vite_secret_names=[]`; prints names/classifications only, **no values read or displayed**.
- Full unit suite: **1,085 tests — 1,084 passed, 0 failed, 1 skipped**; `npm run lint` → **PASS**.
- Existing Cloud Run path is the smallest cutover: one service (`bookourspace-api`) whose Dockerfile serves the SPA `dist/` and Express API same-origin; no reverse proxy/rewrite needed when the domain routes to Cloud Run. Alternatively static SPA + `VITE_WEB_API_ORIGIN`/CORS remains documented but larger.

## 2. Supavisor transaction vs session pooling — reconciled

| Consumer | Recommended mode | Evidence |
|---|---|---|
| Cloud Run Express API (`BOS_LISTINGS_DATABASE_URL`) | **Transaction pooler 6543** | Code audit: all request-path JWT/role state uses `set_config(..., true)`/`SET LOCAL`; `providerListingRepository` combined role/JWT set is transaction-local; visibility locking uses `pg_advisory_xact_lock`; no session-level state or prepared statements in request paths. Hosted Supavisor advertises `aws-0-ap-south-1.pooler.supabase.com:6543`, `pool_mode=transaction`. |
| AI maintenance runner (`scripts/phase3-ai-maintenance-runner.mjs`) | **Session/direct 5432 required** | It pins a client and uses session-level `pg_try_advisory_lock`/`pg_advisory_unlock`; transaction pooling could strand the lock on another backend. Separate CLI process, not the API service — must use a session/direct connection. |
| API with session pooler 5432 | Compatible alternative | Works if owner's existing secret is 5432; confirm effective Supavisor pool size in dashboard (`default_pool_size`/`max_client_conn` are null in API). |

- `deploy/env.production.example` now documents transaction pooler 6543 for the API, session/direct 5432 for maintenance, and bounded pool sizing.
- `deploy/cloudrun/service.yaml` adds `BOS_PG_POOL_MAX=8`: `maxScale=2` × 8 = **≤16 API backend connections**, below the hosted 60 direct cap and configurable within the Supabase pooler limit. No secret/pool/credential was changed.

## 3. Realtime client cleanup (local code; publication unchanged)

No hosted `supabase_realtime` membership, RLS, auth, rate limiting or payment code was altered.

- `src/lib/supabaseClient.ts` (`subscribeToRlsChanges`):
  - Removed dead listeners for unpublished tables `enquiries`, `reviews`, `user_module_configs`.
  - Removed global `seat_locks` listener (high-churn; `loadRlsData` does not consume seat locks; no other client consumer found).
  - Retained published/consumed tables: `listings`, `bookings`, `notifications`, `profiles`, `platform_config_versions`.
  - Coalesces event bursts with a 750 ms debounce instead of one full-data refresh per row; timer cleared on unsubscribe.
- `src/lib/deliveryTrackingClient.ts`: removed the unpublished `service_bookings` listener; adaptive polling in `useDeliveryTracking` remains the supported status path. Tracking tables (`service_tracking_locations`, `service_tracking_events`, `service_delivery_profiles`) remain filtered by `booking_id`.
- `src/lib/liveEdit/realtime.ts` and `src/lib/stayDiscoveryData.ts`: unique channel topic per subscription (`live-edit-listings-<seq>`, `platform-module-flags-changes-<seq>`) to avoid fixed-topic collisions.
- New regression test `tests/realtime-client-cleanup.test.mjs`; live-edit/tracking tests pass: **14/14** targeted; full suite above.

## 4. Cloud Run resource/probe review (no resource changes)

- Config: **1 vCPU / 512 MiB**, `minScale=0`, `maxScale=2`, `containerConcurrency=20`, timeout 300s, CPU throttling + startup CPU boost, gen2. Startup probe `GET /health/live` (initial 5s, 5s period, 24 failures ≈120s max); liveness `GET /health/live` (process-only); no Cloud Run readinessProbe (unsupported). Production Express refuses to listen until PostgreSQL initializes; `/api/health` is the DB-readiness check for operators/load tests. Verified by `verify-deployment-config.py`.
- Pool: `BOS_PG_POOL_MAX=8` added; no other limit changed.
- **Capacity observation:** local higher-load runs needed multi-CPU GBs of Node memory; the current 1 vCPU/512 MiB × max 2 ceiling is likely the first bottleneck at high concurrency, and the hosted DB is Micro. This cannot be resolved by config changes alone; an approved hosted load test is required before changing resources or claiming capacity. No paid infrastructure was added.

## 5. Cutover/rollback preparation

Created [`deploy/cloudrun/CUTOVER_AND_ROLLBACK.md`](</Users/aa/Downloads/bookourspace-react/deploy/cloudrun/CUTOVER_AND_ROLLBACK.md>) and linked it from `deploy/cloudrun/README.md`:

- Smallest cutover: deploy existing Cloud Run SPA+API service → resolve `status.url` → set `APP_URL` → public invoker only if approved → owner-approved Cloudflare/DNS or Cloud Run domain mapping → post-deploy verification. Alternative split-origin path documented.
- Rollback: shift traffic to previous Cloud Run revision; restore prior Cloudflare origin/DNS and purge cache; optional R-6 `DROP INDEX` SQL (extension untouched); Realtime publication re-add SQL if separately changed; verify with same checks. No DB migration is part of the cutover.
- Post-deploy verification commands: `/health/live`, `/api/health`, `/api/marketplace/listings`, `/api/auth/me` 401 JSON + `no-store`, unknown `/api` JSON 404, current app HTML (not “Coming soon”), manifest/assets immutable/cache headers, public vs private cache headers, Cloudflare HIT/MISS and auth bypass, DB connections, RLS regression, login/logout.
- `deploy/cloudrun/verify-env-names.py` validates required env names/secret refs without values; `verify-deployment-config.py` now also checks bounded pool config and transaction-pooling guidance.

## 6. Outstanding owner approvals

- **Deployment:** GCP project/billing/window, approved SHA/image, Secret Manager values and IAM, `APP_URL`, invoker policy, rollback authority, backup/recovery confirmation, hosted load test approval.
- **DNS/Cloudflare:** cutover target/records/TTL, origin rollback, cache rules (public-only), purge policy, auth/private bypass; no DNS/Cloudflare change yet.
- **R-6:** approve/apply [R-6 scalability indexes](</Users/aa/Downloads/bookourspace-react/docs/release/approvals/R-6-SCALABILITY-INDEXES-REVIEW-DRAFT.md>) separately; no index applied.
- **Realtime:** owner decision on hosted publication trimming (candidate `service_category_config*`; confirm `seat_locks`/`bookings`/`notifications`/`profiles`); client cleanup above is ready to deploy; no publication change yet.
- **Secrets/limits:** confirm Supavisor effective pool size, compute (Micro), egress/cached egress/MAU; decide resource sizing only after hosted evidence.

**Production readiness is NOT claimed.** Production remains on the stale Coming Soon static page with API 404; no deployment, DNS, Cloudflare, migration, publication or credential change has occurred. Local code/config preparation is validated and ready for owner-approved execution; local changes remain uncommitted per the no-commit/no-push rule.
