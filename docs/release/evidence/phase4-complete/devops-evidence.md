# Phase 4 complete — DevOps local deployability evidence

- UTC timestamp: `2026-12-15T08:50:03Z`
- Worktree: `/Users/aa/Downloads/bookourspace-react`
- HEAD: `94e0cf6` (`Add no-GCP Edge gateway and P0.4 service lifecycle RPC`)
- Scope: local config and tooling checks only
- Not run: `wrangler deploy`, `gcloud deploy`, `supabase functions deploy`, DNS changes, git commit/push, public tunnels, iOS archive/sign, Gradle assemble

## Result: BLOCKED (Cloudflare CLI)

Repository Cloudflare Pages files are present. Production env templates cover Node fail-closed boot keys with placeholders (no live hostnames invented). Android static tests pass. iOS `xcodebuild -list` succeeds. **`wrangler` is not on PATH and is not installed in this project**, so Pages secret put / Pages deploy cannot be executed from this machine.

## 1. Cloudflare Pages files and Wrangler

| Path | Present | Notes |
|---|---|---|
| `wrangler.toml` | yes | `name = "bookourspace-pages"`, `pages_build_output_dir = "dist"`. Comments instruct `wrangler pages secret put BOOKOURSPACE_API_ORIGIN` only after owner approval. No secret values committed. |
| `functions/api/[[path]].ts` | yes | Fail-closed proxy: missing/invalid `BOOKOURSPACE_API_ORIGIN` → HTTP 503 `API_ORIGIN_NOT_CONFIGURED`. HTTPS origin only. No HMAC, DB, or Razorpay secrets in the worker. |
| `public/_headers` | yes | `nosniff`, referrer policy, geolocation self; `/api/*` `no-store`; hashed assets long-cache. |
| `public/_redirects` | yes | `/api/*` splat 200 (Functions first); SPA `/* /index.html 200`. |

```
$ which wrangler
wrangler not found
```

`npx --no-install wrangler --version` cancelled (`wrangler` not in local `node_modules`; not listed in `package.json`). **BLOCKED** for Wrangler operations.

## 2. Production env template vs fail-closed boot

Sources:

- `deploy/env.production.example`
- `deploy/cloudrun/service.yaml`
- `deploy/native/env.production.example` (native Vite bake only)
- Boot gates in `server.ts` + `src/server/persistencePolicy.ts`

Placeholders only (`__CANONICAL_HTTPS_API_URL__`, `__SECRET_MANAGER_ONLY__`, `${APP_URL}`, Secret Manager names). No live Cloud Run or API URLs recorded here.

| Key | Fail-closed at Node boot? | `env.production.example` | `service.yaml` | Gap |
|---|---|---|---|---|
| `APP_URL` | **Yes** — `PRODUCTION_APP_URL_REQUIRED` / `…_HTTPS_REQUIRED` / `…_INVALID` | `__CANONICAL_HTTPS_API_URL__` | `${APP_URL}` (apply-time) | Template present. Live value still operator-filled after first revision. |
| `BOS_LISTINGS_DATABASE_URL` | **Yes** — `AUTHORITATIVE_JSON_STORE_DISABLED_IN_PRODUCTION` plus TLS/loopback policy | `__SECRET_MANAGER_ONLY__` | `secretKeyRef: bos-listings-database-url` | Template present. Runtime secret not verified in this check. |
| `BOS_SERVER_HMAC_SECRET` | **Yes** — `BOS_SERVER_HMAC_SECRET_REQUIRED` / `…_IS_PLACEHOLDER` (≥32 chars, not example text) | `__SECRET_MANAGER_ONLY__` | `secretKeyRef: bos-server-hmac-secret` | Template present. Runtime secret not verified in this check. |
| Razorpay `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | **No (boot).** Payment routes fail closed at request time (`RAZORPAY_NOT_CONFIGURED` / `RAZORPAY_WEBHOOK_NOT_CONFIGURED`, HTTP 503). | Placeholders present (`__SERVER_SIDE_RAZORPAY_KEY_ID__`, `__SECRET_MANAGER_ONLY__`) plus public `VITE_RAZORPAY_KEY_ID` | **Commented out** (go-live requires Secret Manager names `razorpay-key-id`, `razorpay-key-secret`, `razorpay-webhook-secret`) | Cloud Run YAML does not wire Razorpay until owner uncomments after secrets exist. Online pay stays 503. |
| `VITE_NATIVE_API_ORIGIN` | **No (API boot).** Native/Vite bake-time. Release workflow and native validator fail closed if unset. | Commented placeholder only (`# VITE_NATIVE_API_ORIGIN=__CANONICAL_HTTPS_API_URL__`) | Absent (correct for the API container) | Assigned key in `deploy/native/env.production.example`. Not set for a production native rebuild until a canonical HTTPS API origin exists. |
| `BOOKOURSPACE_API_ORIGIN` | **No (Node boot).** Pages Functions 503 until set. | Was absent as a documented key; comment + commented placeholder added this run | Absent (Pages, not Cloud Run) | Still unset as a live Pages secret (Wrangler BLOCKED). |

Also documented on the Node boot path (not in the five-key list, but required for production listen): exact `NODE_ENV=production`; `assertProductionSupabaseEnvironment()`; optional `BOS_TRUST_PROXY_HOPS` (invalid value fails boot). `BOS_TRUST_PROXY_HOPS` is a placeholder in the env example and **not** in `service.yaml`.

## 3. Android (non-destructive)

- `android/` exists.
- `android/app/build.gradle` present (`android/app/build.gradle.kts` not present).
- `android/gradlew` is mode `100644` (not executable); repo convention is `bash ./gradlew`. Gradle `tasks --offline` was **not** run (tests preferred).

Commands:

```
$ python3 deploy/cloudrun/verify-deployment-config.py
PASS: deployment configuration audit complete
exit 0
```

```
$ node --test tests/android-release-workflow.test.mjs tests/native-release-config.test.mjs tests/native-provider-config.test.mjs
tests 15, pass 15, fail 0
exit 0
```

```
$ npx tsx --test tests/native-release-config.test.mjs tests/native-provider-config.test.mjs
tests 7, pass 7, fail 0
exit 0
```

`verify-deployment-config.py` was re-run after the env-template comment edit; still **PASS**.

## 4. iOS (list only)

```
$ which xcodebuild
/usr/bin/xcodebuild

$ xcodebuild -version
Xcode 26.6
Build version 17F113

$ xcodebuild -project ios/App/App.xcodeproj -list
```

Exit 0. Package graph resolved (Capacitor local SPM + ionic-team packages). No archive, no signing.

| | |
|---|---|
| Targets | `App`, `AppUITests` |
| Build configurations | `Debug`, `Release` |
| Shared schemes listed | `AppUITests`, Capacitor plugin schemes (`CapacitorApp`, `CapacitorBrowser`, …), `CapApp-SPM` |

**Note:** there is no shared `App` scheme under `ios/App/App.xcodeproj/xcshareddata/xcschemes/` (only `AppUITests.xcscheme`). Listing succeeded; a later archive would need a scheme, which this check did not create.

## 5. Local file change this run

`deploy/env.production.example` — comments only:

- Clarified that `VITE_NATIVE_API_ORIGIN` is native bake-time, not Cloud Run boot.
- Documented missing `BOOKOURSPACE_API_ORIGIN` as a commented Pages secret placeholder (`__CANONICAL_HTTPS_API_URL__`).

No real secrets, no live URLs, `handler.ts` untouched.

## Verdict

| Surface | Status |
|---|---|
| Cloudflare Pages **files** | PASS |
| Wrangler CLI | **BLOCKED** (`which wrangler` missing) |
| Node fail-closed placeholders (`APP_URL`, listings DSN, HMAC) | PASS in templates / Secret Manager refs |
| Razorpay on Cloud Run | Intentionally unwired (runtime 503 until secrets + uncomment) |
| `VITE_NATIVE_API_ORIGIN` / Pages `BOOKOURSPACE_API_ORIGIN` | Documented placeholders only; live origin **unset** (not invented) |
| Android static release/native tests | PASS 15/15 and 7/7 |
| Cloud Run static audit | PASS |
| iOS `xcodebuild -list` | PASS (no shared `App` scheme) |

Local deployability: **NO-GO for Pages Wrangler operations**. Config templates for Cloud Run boot keys are present. Native and Pages API origins remain operator-owned after an approved HTTPS API URL exists.
