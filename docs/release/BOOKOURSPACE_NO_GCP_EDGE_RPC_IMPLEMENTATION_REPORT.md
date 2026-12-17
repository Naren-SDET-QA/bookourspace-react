# BookOurSpace — No-GCP Edge Function / RPC Implementation Report

**Date:** 2026-12-14 (Asia/Kolkata)  
**Baseline:** 287-route no-GCP map (`docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md`) and the existing owner Cloudflare Pages boundary (`functions/api/[[path]].ts`, `wrangler.toml`, `public/_redirects`, `public/_headers`, `tests/cloudflare-pages-contract.test.mjs`).  
**Scope:** implement and test a prioritized, server-authoritative Supabase Edge Function + existing PostgreSQL RPC gateway for authentication, booking, inventory, payment and webhooks. **No deployment, DNS, production secret configuration, hosted migration, or browser-side business logic was added.**

## Final status

| Layer | State |
|---|---|
| **Locally implemented & tested** | **PASS** — 13 prioritized routes; Deno unit tests 17/17; Node contract tests updated; 13/13 implemented routes exist in the 287-route map |
| **Hosted production** | **NO-GO** — no Edge Function deployed, no Pages env/secret changed, no live verification, and 274/287 routes remain unresolved. Do not point production `/api/*` at this gateway until at least the routes required for the release are implemented and live-verified |

## 1. Implemented routes (13/287)

| # | Method & route | Auth / authorization | Data path (existing RPC/query) | Idempotency / integrity |
|---:|---|---|---|---|
| 1 | `GET /api/auth/me` | Supabase Auth Bearer token verified via `/auth/v1/user`; profile read under authenticated RLS (`auth.uid()`); active profile + role check | `public.profiles` own row; no custom HMAC session minted | Returns canonical claims/user; `cache-control: no-store`; **does not return legacy Express `sessionToken`** (see unresolved auth cutover) |
| 2 | `POST /api/auth/logout` | Supabase Auth token; calls Supabase `/auth/v1/logout`; idempotent no-token response | Supabase Auth logout | Fails closed 503 `SESSION_REVOCATION_UNAVAILABLE` if auth logout is unavailable; does not revoke legacy Express HMAC tokens |
| 3 | `POST /api/pg/bookings` | Google Supabase user; active `customer` profile; validation matches `pgBookingRepository` | `public.pg_create_booking(...)` in authenticated transaction; conditional `business_id` link in same tx via local `service_role` with the verified `sub` | Client idempotency key 8–128 chars; RPC owns uniqueness/replay; `replayed` → 200 else 201 |
| 4 | `POST /api/venue-bookings` | Google Supabase user; active `customer`; pay-at-venue by default; online modes only in explicitly enabled non-production sandbox | `public.venue_create_booking(...)` in authenticated tx | UUID idempotency key; RPC atomic conflict/quote handling; `idempotent` → 200 else 201 |
| 5 | `PUT /api/provider/pg/listings/:listingId/inventory` | Active `provider` or `admin` profile; payload limits mirror repository | `public.pg_owner_upsert_inventory(...)` in authenticated tx; rupees → paise server-side | Transactional RPC; list/room validation before call |
| 6 | `GET /api/stays/:listingId/availability` | Public; optional authenticated user; **anon RLS** when anonymous | `public.stay_room_types`/`stay_properties`/`listings` visibility query + `public.stay_availability(...)` | Date validation; demo inventory allowed only when explicit non-production flag; `cache-control: no-store` |
| 7 | `POST /api/stays/:listingId/holds` | Authenticated active customer/provider/admin; room/listing ownership + visibility checks under RLS | `public.stay_hold_units(...)` with transaction switched to `service_role` while preserving verified `sub` (mirrors Express) | Hold RPC atomic inventory lock; no units → 409; no room → 404; 15-minute default hold |
| 8 | `POST /api/stays/holds/:token/confirm` | Authenticated actor; RPC proves hold ownership, booking ownership, verified payment and listing ownership (`stay_confirm_booking_for_actor`) | `public.stay_confirm_booking_for_actor(...)` in authenticated tx + allocation read | Actor-bound RPC; expired/foreign → 409/403; idempotent after success |
| 9 | `POST /api/stays/holds/:token/release` | Authenticated actor; RPC enforces ownership | `public.stay_release_hold(...)` | Returns 404 when no active hold; no response leakage |
| 10 | `POST /api/pg/bookings/:id/payment-intent` | Active `customer`; payment mode `upi`/`pay_after_service`/`razorpay`; merchant VPA/name and Razorpay readiness from server env | Profile check, then local `service_role` tx preserving verified `sub`; Razorpay order created server-side from DB total; `public.pg_create_payment_intent(...)` | Idempotency key 8–128 chars; RPC owns replay/conflict; browser never supplies amount or provider reference; Razorpay server call uses DB total in paise |
| 11 | `POST /api/services/bookings/:id/payment-intent` | Authenticated active `customer`; UUID booking; merchant values and idempotency validated | Authenticated transaction → `public.create_service_payment_intent(...)` | RPC owns service-booking ownership, amount and replay/conflict semantics; no client-supplied amount |
| 12 | `POST /api/pg/payments/razorpay/webhook` | HMAC-SHA256 over exact raw request body with `RAZORPAY_WEBHOOK_SECRET`; constant-time compare; fail-closed 503 when unset | Service-role tx → `public.pg_razorpay_settle_verified_payment(...)` | Stable `razorpay:<event>:<paymentId>` event id + signature hash; RPC replay-safe; unsupported events 202 ignored; failed/refund events mapped; no user subject |
| 13 | `POST /api/pg/payments/provider-webhook` | Sandbox-only (`BOS_EDGE_RUNTIME_ENV != production`, `BOS_PAYMENT_SANDBOX=1`, secret ≥16 chars) + canonical `x-bos-signature` HMAC | Service-role tx → `public.pg_settle_verified_payment(...)` + intent status read | Event id + payload hash passed to RPC; replay-safe; missing intent 404; production always 503 fail-closed |

All route handlers use **existing reviewed RPCs**; no new SQL migration or DDL was added. All user transactions set transaction-local `request.jwt.claims`, `request.jwt.claim.sub/role` and `SET LOCAL ROLE authenticated`/`anon`; `service_role` is used only inside the specific transaction after explicit profile/ownership checks (and carries the verified `sub` where the RPC needs `auth.uid()`), or after raw-body webhook HMAC verification. Errors are mapped to safe HTTP codes without raw SQL detail.

## 2. Security and operational controls preserved

- **RLS / authorization:** transaction-local claims + `SET LOCAL ROLE` mirror `server.ts`; existing RPCs retain their actor/profile/ownership/idempotency/ledger logic; no browser-side booking/payment logic; no privilege GRANT changes.
- **Rate limiting:** mirrors `src/server/distributedApiRateLimit.ts` policies (auth 20/60s, booking/payment 120/60s, default 300/60s) using HMAC-derived bucket hash and the existing `private.consume_api_rate_limit` RPC; fails closed 503 when `BOS_SERVER_HMAC_SECRET` is missing/short or limiter store fails; returns `RateLimit-*` and `Retry-After`.
- **Webhooks:** exact raw-body HMAC verification before service-role settlement; no settlement on missing/invalid signature; unsupported Razorpay events acknowledged without mutation; production blocks sandbox provider webhook.
- **CORS / proxy:** allowlist only (`BOS_EDGE_ALLOWED_ORIGINS`/`BOS_WEB_APP_ORIGINS`/`BOS_NATIVE_APP_ORIGINS`), no wildcard; Pages proxy remains fail-closed, strips upstream `set-cookie`, derives `x-bos-client-ip` from `cf-connecting-ip`; optional `BOOKOURSPACE_EDGE_FUNCTION_PATH` only accepts `/functions/v1/<name>` and requires the origin to end in `.supabase.co`.
- **Secrets:** `BOS_EDGE_DATABASE_URL` (Supavisor transaction pooler; target restricted to Supabase hosts or loopback for local tests), `BOS_SERVER_HMAC_SECRET`, optional `BOS_UPI_MERCHANT_VPA`/`BOS_UPI_MERCHANT_NAME`, `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET`/`RAZORPAY_WEBHOOK_SECRET`, `BOS_PAYMENT_SANDBOX`/`BOS_PAYMENT_SANDBOX_SECRET`, `BOS_EDGE_RUNTIME_ENV`, allowed origins. **No secret values are in the repository or Pages proxy.**
- **No GCP/OpenAI/paid additions:** no `run.app`/Google APIs/OpenAI; uses existing Supabase Pro Edge Functions/Postgres and existing RPCs only. No new infrastructure.
- **Bounded request handling:** 1 MiB JSON / 512 KiB webhook body caps; unknown `/api/*` returns JSON `API_ROUTE_NOT_FOUND`; wrong method 405; no-store on all responses.

## 3. Test evidence (new)

| Check | Command | Result |
|---|---|---|
| Gateway unit tests | `deno test --allow-env supabase/functions/api-gateway/gateway.test.ts` | **17 passed, 0 failed** — includes service payment-intent validation, customer transaction context and reviewed RPC invocation |
| Runtime integration (disposable PostgreSQL 17.11) | `node scripts/no-gcp-edge-integration.mjs` | **1 passed, 0 failed** — real `/auth/v1/user` mock + actual DB transaction/claims/RLS for `/api/auth/me`, anon availability query, service-role `private.consume_api_rate_limit` |
| Contract + owner Pages tests | `node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/cloudflare-pages-contract.test.mjs` | **6 passed, 0 failed** — implemented routes subset of 287; RPCs exist in migrations; no DDL/GCP/OpenAI; proxy fail-closed + edge-path/cf-IP guards |
| Type-check / lint | `deno check supabase/functions/api-gateway/index.ts`; `npm run lint` | **PASS** |
| Coverage generation | `node scripts/generate-no-gcp-edge-coverage.mjs` | **287 map routes; 13 implemented (all in map); 274 unresolved** → `docs/release/evidence/no-gcp/edge-rpc-coverage.json` |

No existing audit or completed test suite was rerun; no hosted operation was performed.

## 4. Unresolved routes (274/287)

Full unresolved inventory: `docs/release/evidence/no-gcp/edge-rpc-coverage.json` (each route with source/classification); canonical map: `docs/release/BOOKOURSPACE_NO_GCP_API_ROUTE_MAPPING.md`.

| Classification | Unresolved count | Examples / release priority |
|---|---:|---|
| Server-authoritative Edge Function/RPC required | 179 | `/api/auth/google/authenticate`, `/api/auth/phone/*`, `/api/auth/session`, `/api/auth/protected/:routeTarget`, `/api/bookings/atomic`, `/api/payments/create-intent`, `/api/payments/webhook*`, `/api/payments/razorpay/*`, `/api/stays/checkout`, `/api/stays/payments/razorpay/*`, `/api/services/**`, `/api/classes/**`, `/api/provider/**`, `/api/admin/**`, `/api/super-admin/**` |
| Supabase Edge Function/RPC or Pages-compatible implementation required | 80 | `/api/marketplace/listings*`, `/api/marketplace/categories`, `/api/login-branding`, `/api/live-page-config*`, `/api/movies/*`, `/api/seats/*`, `/api/builder/*`, `/api/notifications*`, `/api/pg/listings/:listingId/inventory` (read), `/api/services/listings/*`, `/api/venues/*`, `/api/stays/search`, wishlists |
| Cloudflare Pages/health-compatible | 10 | `/api/health`, `/api/health/live`, `/api/live`, `/api/ready`, agent/public config endpoints |
| Supabase/RPC or authenticated Pages-compatible read | 5 | `/api/service-catalog*`, `/api/movies/inventory`, `/api/stays/search` reads |

**Important cutover constraint:** because the gateway intentionally returns JSON 404 for unimplemented routes (no SPA fallback), `BOOKOURSPACE_EDGE_FUNCTION_PATH` must **not** point production `/api/*` at `api-gateway` until all routes required by the release are implemented (or Pages routes per-prefix between the gateway and another approved API origin). The current Pages proxy remains unchanged/fail-closed by default.

## 5. Exact owner actions / decisions

1. **Approve Supabase Edge Function deployment** of `api-gateway` on the existing Supabase Pro project (`no GCP`, no paid add-on): deploy the function (e.g., approved Supabase CLI deploy) and configure Function secrets: `BOS_EDGE_DATABASE_URL` (Supabase transaction-pooler URI, port 6543, owner/postgres role — this is the direct-DB claim/role model), `BOS_SERVER_HMAC_SECRET` (≥32 chars; same reviewed secret source as existing rate-limit HMAC), `BOS_EDGE_RUNTIME_ENV=production`, optional `BOS_EDGE_ALLOWED_ORIGINS`, and only the payment/provider values actually approved (`BOS_UPI_MERCHANT_VPA`, `BOS_UPI_MERCHANT_NAME`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, sandbox vars only outside production). Do not create new providers.
2. **Configure Pages after approval:** set `BOOKOURSPACE_API_ORIGIN=https://<production-ref>.supabase.co` and `BOOKOURSPACE_EDGE_FUNCTION_PATH=/functions/v1/api-gateway`; deploy Pages and verify `/api` routing. Keep the old fail-closed state until required routes are covered.
3. **Decide authentication cutover:** the gateway verifies **Supabase Auth Bearer tokens** and calls Supabase Auth logout; it does **not** mint or revoke the legacy Express HMAC session (`x-bos-session-token` / `bos_session_token_v1`) and the login-issuing routes (`/api/auth/google/authenticate`, `/api/auth/phone/*`, `/api/auth/session`) are unresolved. Either (a) approve frontend migration to Supabase Auth tokens and implement login routes on the Edge gateway, or (b) approve a carefully reviewed legacy-HMAC compatibility layer in the gateway; do not cut over production login before one path is live-verified.
4. **Prioritize/approve remaining 275 routes and cutover scope:** at minimum, keep `/api/auth/*`, `/api/payments/*` legacy webhooks/create-intent, `/api/bookings/atomic`, `/api/stays/checkout`, `/api/services/*`, `/api/marketplace/listings*`, `/api/live-page-config*`, `/api/notifications*` covered before pointing Pages at the gateway. Report/coverage JSON is the work queue.
5. **Provider webhook configuration (owner-supplied, no values here):** Razorpay/UPI webhook URL points to Pages or Supabase function endpoints; secrets must match existing reviewed values; verify live/test-mode separation; provider webhook must not use sandbox in production.
6. **Trusted IP / direct invocation review:** Pages derives `x-bos-client-ip` from `cf-connecting-ip`; direct calls to the public Supabase function could spoof `x-forwarded-for` (handler prefers `cf-connecting-ip` then `x-bos-client-ip` then `XFF`). Owner should restrict direct invocation/CORS and confirm rate-limit identity semantics for native clients.
7. **Live production verification after deployment (mandatory gate):** auth/me valid+invalid+inactive, RLS negative tests (cross-user booking/hold/payment denial), booking/hold/confirm/release, inventory upsert, payment intent (server amount/idempotency), Razorpay/provider webhook valid/invalid/replay, rate-limit 429/Retry-After, CORS allow/deny, and no 5xx over an approved smoke window. Hosted status remains **NO-GO** until this passes.
8. **Non-Edge gates unchanged:** R-6 migration package/approval, API/Pages deployment, DNS/Cloudflare cutover/cache rules, Realtime publication decision, hosted load/usage evidence remain separate owner decisions; no hosted migrations or production secrets/config were changed.

## 6. Files added/changed (uncommitted; no commits/pushes)

- `supabase/functions/api-gateway/handler.ts`, `runtime.ts`, `index.ts`, `gateway.test.ts`, `integration.test.ts`
- `functions/api/[[path]].ts` — additive optional Edge Function path + trusted client-IP header; existing fail-closed origin proxy and owner tests preserved
- `tests/no-gcp-edge-gateway-contract.test.mjs`
- `scripts/generate-no-gcp-edge-coverage.mjs`, `scripts/no-gcp-edge-integration.mjs`
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json`
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md`

Owner changes (push Edge Functions, R-6 artifacts, native/iOS/Android and other uncommitted work) were preserved. No commits or pushes were made.

---

# P0 Expansion — Supabase Auth Cutover, New Routes, Proxy Trust & Booking/Stay Flows (2026-12-14, follow-up)

This section supersedes the earlier “12/287” counts. **No hosted deployment, migration, DNS, credential change or Pages cutover occurred.** Owner changes (including concurrently added `supabase/functions/booking-command/`, `supabase/functions/admin-command/`, the service payment-intent route) were preserved and integrated where compatible.

## A. Supabase Auth cutover (frontend + server guard)

- `src/lib/supabaseClient.ts`: `authenticateWithGoogleServer` now validates the **Supabase access token** by calling `GET /api/auth/me` with `Authorization: Bearer <supabase access token>`; it stores that Supabase token as the application bearer token and **does not mint a legacy Express HMAC session**. `AUTH_PROFILE_INACTIVE` is handled as blocked. `authenticateWithPhoneServer` now uses the same Supabase token path instead of `/api/auth/phone/authenticate`. `buildAuthHeaders` uses the stored verified Supabase token.
- `src/context/MarketplaceContext.tsx`: Google popup/redirect + native PKCE + email magic-link + phone OTP flows all converge on Supabase Auth sessions; the sync helper validates the Supabase token through `/api/auth/me`; blocked/inactive handling updated; comments reflect no legacy HMAC minting.
- `GET /api/auth/protected/:routeTarget` added to the Edge gateway using server-derived profile role (`customer`/`provider`/`admin`) and active-status checks; `marketplace` stays public; `admin_console`/`provider_portal` role rules match the existing server contract. `verifyProtectedRouteAccess` now works against the Edge gateway.
- **No legacy HMAC compatibility layer was introduced.** Legacy Express routes `/api/auth/google/authenticate`, `/api/auth/phone/authenticate`, `/api/auth/session` are no longer required by the new frontend flow; `/api/auth/google/url` remains a fallback only when Supabase OAuth URL generation fails and is unresolved on the Edge gateway. Owner should retire or explicitly review those legacy routes; live Supabase Auth login/refresh/logout is **not yet verified** (owner + deployment gate).

## B. New routes implemented in `api-gateway` (20 new; total 33/287)

| Group | Routes |
|---|---|
| Auth guard | `GET /api/auth/protected/:routeTarget` |
| Health | `GET /api/health/live`, `GET /api/live`, `GET /api/health`, `GET /api/ready` — liveness is process-only; readiness runs `select 1`; both bypass rate limiting and the Pages proxy secret (direct health probes allowed) |
| Public config | `GET /api/modules` (`platform_module_flags`, anon RLS); `GET /api/live-page-config` (published config only; no draft/admin metadata; `otaSync` envelope) |
| Marketplace | `GET /api/marketplace/listings` (keyset cursor `(updated_at desc,id)`, filters, limit ≤500, approved public media merged, sensitive/private-storage fields sanitized, public cache headers); `GET /api/marketplace/listings/:id` (active-only; 404 opacity); `GET /api/marketplace/categories` (active counts) |
| Notifications | `GET /api/notifications` (authenticated; role/recipient visibility + RLS; `read_by` mapping; no campaigns); `POST /api/notifications/read` (own/broadcast/admin update via RLS; `read_by` JSON update); `POST /api/notifications/clear` (non-admin deletes only own-addressed rows; admin may clear under `public.is_admin()`) |
| Services | `GET /api/services/payment-config` (env-only; Razorpay advertised false); `GET /api/services/listings/:id/profile` (`service_listing_profile`); `GET /api/services/listings/:id/availability` (`service_listing_slots` + date validation); `GET /api/services/listings/:id/reviews` (`service_reviews` published only) |
| Booking atomicity | `POST /api/bookings/atomic` — active Google customer; server-derived listing title/provider/total (client amount ignored); `pg_advisory_xact_lock` on listing/date/slot; duplicate confirmed-slot check; `create_booking_atomic` under local `service_role` with verified `sub`; idempotency replay returns 200. **Fail-closed limits:** `pay_qr`/payment-required returns 402 `PAYMENT_PROVIDER_NOT_CONFIGURED`; movie/seat requests return 410 `MOVIES_V1_DISPLAY_ONLY` (trusted provider verification and movie seat flows remain unresolved) |
| Stay checkout | `POST /api/stays/checkout` — active account; guest name/Indian-mobile/email validation + guest email must equal signed-in profile email; listing/owner/lifecycle/demo gate; server quote; `pay_after_service` supported; `razorpay`/`upi` require configured Razorpay readiness and create the order server-side (effective mode `razorpay`; direct UPI QR adapter remains unresolved); `create_stay_checkout` under local `service_role` with verified `sub`; guest details attached via `attach_stay_booking_guest_details` under authenticated role; idempotency/replay from RPC |
| Stay webhook | `POST /api/stays/payments/razorpay/webhook` — raw-body HMAC; `payment.captured`/`qr_code.credited`/`payment.failed`/`refund.processed`; refunds keyed by unique refund id; `settle_stay_provider_event` under service role; ignored events 202; fail-closed when unconfigured |

Existing 13 routes (incl. concurrently added `POST /api/services/bookings/:id/payment-intent`) remain. Coverage: **33/287 implemented (all in map); 254 unresolved** (172 server-authoritative, 72 Edge/Pages, 5 live-page-config writes/health-compatible, 5 authenticated reads) — `docs/release/evidence/no-gcp/edge-rpc-coverage.json`.

## C. Direct Edge invocation, IP trust and CORS boundary

- New shared secret `BOS_EDGE_PROXY_SECRET` (≥16 chars): every **non-health** gateway request must carry `x-bos-edge-proxy-secret`; direct Supabase Edge Function invocation returns **403 `DIRECT_INVOCATION_FORBIDDEN`**; missing gateway secret configuration returns **503 `EDGE_PROXY_SECRET_NOT_CONFIGURED`**. Health probes (`/api/health/live`, `/api/live`, `/api/health`, `/api/ready`) remain reachable without the proxy secret.
- Cloudflare Pages proxy (`functions/api/[[path]].ts`) now requires `BOOKOURSPACE_EDGE_PROXY_SECRET` in Edge-function mode, sends it only to the approved Supabase origin, derives `x-bos-client-ip` only from `cf-connecting-ip`, and keeps the existing origin-only fail-closed mode when `BOOKOURSPACE_EDGE_FUNCTION_PATH` is unset.
- Gateway rate-limit IP subject now trusts **only** `x-bos-client-ip` set after the proxy-secret check; spoofed `cf-connecting-ip`, `x-forwarded-for` and direct caller headers are ignored. CORS remains exact allowlist only (`BOS_EDGE_ALLOWED_ORIGINS`/web/native), no wildcard; direct cross-origin calls are additionally blocked by the proxy secret.
- **Other Edge Functions not covered:** `register-device-token`, `send-push-notification`, concurrently added `booking-command`, and `admin-command` do not share the gateway proxy secret/IP boundary; `booking-command`/`admin-command` are direct user-JWT RPC dispatchers. They were preserved; owner must review/align direct-invocation, CORS and rate-limit boundaries before production exposure (do not claim gateway protections cover them).

## D. New local verifications (no live evidence claimed)

| Check | Result |
|---|---|
| Gateway Deno unit suite (`deno test --allow-env supabase/functions/api-gateway/gateway.test.ts`) | **25/25 pass** — includes prior 18 + proxy/direct-invocation/health/IP, auth guard, public config/marketplace, notifications, services, atomic booking, stay checkout, stay webhook, existing 12-route tests |
| Disposable PostgreSQL 17.11 runtime integration (`node scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** — proxy-secret enforcement (direct 403, health 200), real authenticated claims/RLS `/api/auth/me`, anon availability query, service-role rate-limit RPC |
| Node contract + owner Pages + frontend auth tests (`node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/cloudflare-pages-contract.test.mjs tests/auth-frontend-guards.test.mjs tests/auth-session-race.test.mjs`) | **25/25 pass** |
| `deno check supabase/functions/api-gateway/index.ts`; `npm run build`; `npm run lint` | **PASS** |
| Coverage (`node scripts/generate-no-gcp-edge-coverage.mjs`) | 33/287 implemented; 254 unresolved |

No existing audit or previously completed test suite was rerun; no hosted operation was performed.

## E. P0 status and remaining P0 gaps

**P0 is not fully verified and production remains NO-GO.** Locally implemented P0 coverage is 33 routes; live verification is absent and these P0 items remain unresolved:

1. **Live auth:** Supabase Google OAuth/SMS configuration, redirect allowlist, access-token refresh, logout revocation, live profile/role/account-status checks; `/api/auth/google/url` fallback; owner decision to retire legacy auth issuance routes.
2. **Booking atomicity:** payment-required atomic bookings (`pay_qr`, movie seats, trusted provider verification), live concurrency/idempotency evidence.
3. **Stay payments:** direct UPI QR creation path, `POST /api/stays/payments/razorpay/verify` (checkout signature + provider fetch), cancellation/refund flows, live Razorpay order creation.
4. **Payment webhooks/refunds:** legacy `/api/payments/*` and `/api/payments/razorpay/*`, `/api/payments/webhook*`, fee/refund authorization routes (`/api/payments/intents/:intentId/refund`), services/venue webhooks; live provider signature/replay evidence.
5. **Inventory/admin:** PG inventory read (`GET /api/pg/listings/:listingId/inventory`), venue/class/service booking writes, admin/super-admin authorization and audit-trail routes; review `admin-command`/`booking-command` direct invocation boundaries.
6. **Public/config:** `GET /api/login-branding`, marketplace media/cursor live behavior, live-page-config write/admin operations, other public/authenticated reads.
7. **Live security/concurrency/recovery/E2E:** auth/RLS negatives, duplicate booking/slot concurrency, webhook replay, rate-limit 429, CORS/direct-invocation, recovery evidence, hosted load and end-to-end journeys.

## F. Exact owner actions

1. **Deploy approval:** approve Supabase Edge Function `api-gateway` on existing Supabase Pro (no GCP/OpenAI/paid add-on); configure Function secrets: `BOS_EDGE_DATABASE_URL` (Supabase transaction pooler 6543, owner/postgres role), `BOS_SERVER_HMAC_SECRET` (≥32 chars), `BOS_EDGE_PROXY_SECRET` (≥16 chars, shared with Pages), `BOS_EDGE_RUNTIME_ENV=production`, `BOS_EDGE_ALLOWED_ORIGINS`, and only approved payment/service values (`RAZORPAY_*`, `BOS_UPI_MERCHANT_VPA`/`NAME`, `BOS_SERVICES_UPI_*`).
2. **Pages stay disabled until verified:** do not set `BOOKOURSPACE_EDGE_FUNCTION_PATH`/`BOOKOURSPACE_EDGE_PROXY_SECRET`/`BOOKOURSPACE_API_ORIGIN` for production until auth + required P0 routes are implemented and live-verified. When approved, configure matching `BOOKOURSPACE_API_ORIGIN=https://<production-ref>.supabase.co`, `BOOKOURSPACE_EDGE_FUNCTION_PATH=/functions/v1/api-gateway`, `BOOKOURSPACE_EDGE_PROXY_SECRET`.
3. **Auth live verification:** configure Supabase Auth Google/phone providers and redirect URLs; deploy frontend containing the Supabase token cutover; verify login, refresh, logout, blocked/inactive denial, provider/admin role routing; decide retirement of legacy `/api/auth/google/authenticate`, `/api/auth/phone/*`, `/api/auth/session`, and fallback `/api/auth/google/url`.
4. **Review other Edge Functions:** `register-device-token`, `send-push-notification`, `booking-command`, `admin-command` need direct-invocation/CORS/rate-limit/authorization review before production exposure.
5. **P0 route authorization:** approve implementation order for remaining P0 gaps in §E (booking payment-required, stay UPI/verify/refund, legacy payment webhooks/refunds, admin/audit, inventory reads).
6. **Provider/secret setup:** owner-supplied Razorpay/UPI/service provider values and webhook URLs; no secrets were configured.
7. **Live verification gate:** execute §E checks against the deployed gateway; require live evidence for every route before marking complete. Hosted migrations, deployment, DNS and credential changes remain gated by explicit approval; **production NO-GO until live verification passes.**

## G. Files changed in this P0 expansion (uncommitted; no commits/pushes)

- `supabase/functions/api-gateway/handler.ts`, `gateway.test.ts`, `integration.test.ts`, `runtime.ts`/`index.ts` (proxy trust/health/routes)
- `functions/api/[[path]].ts` (Pages proxy secret + trusted client IP; additive)
- `src/lib/supabaseClient.ts`, `src/context/MarketplaceContext.tsx` (Supabase Auth cutover)
- `tests/no-gcp-edge-gateway-contract.test.mjs`, `tests/auth-frontend-guards.test.mjs`
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json`
- Report updated here. Owner/concurrent changes (including `booking-command`, `admin-command`, service payment-intent route) preserved.

---

# P0.2–P0.6 Batch — Stay/Services/Venue Payments, Admin PG Authorization & Edge Function Review (2026-12-14, follow-up)

This section supersedes the earlier “33/287” count. **No deployment, hosted migration, DNS, credential change, Pages cutover or commit/push occurred.** Existing 33 routes and owner/concurrent changes were preserved; 11 routes were added (total **44/287**).

## A. P0.1 — payment-required atomic booking and movie seats (BLOCKED, fail-closed)

- Existing 44-route gateway keeps `POST /api/bookings/atomic` pay-later only (server-derived listing price, advisory slot lock, duplicate check, `create_booking_atomic`); `pay_qr`/payment-required returns 402 `PAYMENT_PROVIDER_NOT_CONFIGURED`, movie/seat requests return 410 `MOVIES_V1_DISPLAY_ONLY`.
- **Blocker confirmed by SQL inspection:** `public.hold_movie_seats_atomic` is explicitly `revoke all ... from public, anon, authenticated, service_role` (hosted security-advisor correction); Movies V1 is hard-disabled (410); and there is no reviewed PostgreSQL RPC/table binding for legacy booking payment intents (the `payment_intents` table only supports `stay_booking|service_booking|subscription`, not legacy atomic booking). Completing P0.1 safely requires an owner-approved migration/RPC design (seat-hold/booking payment-intent binding + trusted provider settlement) and live provider verification. **No security boundary was weakened to fake completion.**

## B. P0.2 — stay verification, cancellation and refunds (partial)

| Route | Implementation / limits |
|---|---|
| `POST /api/stays/bookings/:bookingId/cancel` | Authenticated active profile; local `service_role` tx with verified `sub`; `stay_cancel_booking($1,$2)`; 404/403/200 quote-only response (`refundPolicy`, `refundPaise`) |
| `POST /api/stays/payments/razorpay/verify` | Auth; Razorpay readiness; verifies Checkout HMAC `${orderId}|${paymentId}`; ownership/order match on `payment_intents`; server-side Razorpay payment fetch (status captured, order/amount match) or explicit sandbox; `settle_stay_provider_event`; fail-closed 401/409/503 |
| `POST /api/stays/checkout` | Already implemented (`pay_after_service` + server-created Razorpay order; guest attachment) |
| `POST /api/stays/payments/razorpay/webhook` | Already implemented (raw-body HMAC, refund-id event keying, provider-event settlement) |

**Still unresolved:** direct UPI QR creation, immediate admin stay refund (`POST /api/payments/intents/:intentId/refund`, provider refund API/policy), `stay_cancel_booking` live evidence and post-cancel refund settlement.

## C. P0.3 — legacy payment webhooks and refund authorization (partial)

- Already implemented: `/api/pg/payments/razorpay/webhook`, `/api/pg/payments/provider-webhook`, `/api/stays/payments/razorpay/webhook`.
- Added: `POST /api/admin/pg/bookings/:id/approve-refund` (admin + `is_current_user_super_admin()`; `pg_admin_approve_refund`; reason/amount validation).
- **Still unresolved:** legacy JSON-era `/api/payments/razorpay/webhook`, `/api/payments/webhook`, `/api/payments/webhook-settle`, `/api/payments/verify-upi`; immediate stay/service refund routes; services/venue provider refunds; reconciliation and refund audit live evidence.

## D. P0.4 — services and venue payment/webhook flows (partial)

| Route | Implementation |
|---|---|
| `POST /api/services/payments/sandbox/webhook` | Non-prod sandbox only; canonical HMAC `eventId|intentId|eventType|amountPaise|providerPaymentId`; `payment.failed` update, `refund_service_payment`, `settle_service_payment` under service role |
| `POST /api/venue-payments/sandbox/webhook` | Test/sandbox only; raw-body HMAC `x-bos-sandbox-signature`; UUID validation; payload SHA-256; `venue_settle_verified_payment($1..$7)` under service role |
| `POST /api/venue-bookings/:id/payment-intent` | Google customer; sandbox online only; trusted service-role tx with verified `sub`; owner/pending/hold-expiry checks; provider/mode match; `venue_payment_intents` insert/replay |

Already existing: `POST /api/services/bookings/:id/payment-intent` (owner/concurrent addition). **Still unresolved:** `POST /api/services/bookings` creation/refund routes, `POST /api/services/bookings/:id/actions|confirm-delivery|otp|verify-otp|tracking|review`, venue booking actions/disputes/reschedule, service/venue provider webhook routes beyond sandbox, live provider evidence.

## E. P0.5 — admin/super-admin authorization and audit routes (partial)

Implemented with server-derived current profile role; money operations additionally require `public.is_current_user_super_admin()`:

- `GET /api/admin/pg/bookings` → `pg_admin_booking_overview` (limit 1–500)
- `GET /api/admin/pg/audit` → `pg_admin_audit` (optional `bookingId`, limit 1–200; admin only)
- `GET /api/pg/bookings/:id/audit-trail` → `stay_audit_events` for active authenticated parties
- `POST /api/admin/pg/bookings/:id/adjust` → `pg_admin_adjust_booking` (`cancel|check_in|check_out`, reason required)
- `POST /api/admin/pg/bookings/:id/waive-fee` → admin + super-admin; `pg_admin_waive_fee`
- `POST /api/admin/pg/bookings/:id/approve-refund` → admin + super-admin; `pg_admin_approve_refund`

**Still unresolved:** admin/super-admin users/roles/status, service-catalog, venue/class/booking admin actions, disputes/claims, invoices, platform policies/modules writes, builder/audit verification, super-admin database/reporting routes.

## F. P0.6 — review of the four independently exposed Edge Functions

Reviewed read-only; **not modified** (owner/concurrent work preserved):

| Function | Auth / behavior | Findings / required owner action |
|---|---|---|
| `register-device-token` | Supabase user JWT via `admin.auth.getUser`; token-hash dedupe/remove; service key for DB | No proxy secret, rate limit or CORS allowlist; directly invokable with a valid user token; add gateway/rate-limit/CORS posture or restrict invocation before production |
| `send-push-notification` | User JWT + active admin profile check; fails closed until FCM/APNs configured | No proxy secret/rate limit/CORS; provider adapter absent (fails closed); review direct-invocation boundary |
| `booking-command` | User-JWT RPC dispatcher for `create_stay_checkout`, `pg_create_booking`, `pg_create_payment_intent`, `stay_hold_units` | **Authorization mismatch:** after the security-boundary migration, `create_stay_checkout`, `pg_create_payment_intent` and `stay_hold_units` are revoked from `authenticated` and granted only to `service_role`; a user-scoped client cannot execute three of the four advertised operations (only `pg_create_booking` is authenticated-granted). No proxy secret/rate limit/CORS. Do not expose as the production API; replace with gateway/actor-bound RPCs or remove dead operations |
| `admin-command` | User-JWT RPC dispatcher for `pg_admin_adjust_booking`, `pg_admin_approve_refund`, `platform_admin_save_module_settings` | `platform_admin_save_module_settings` is revoked from `authenticated` (not callable with this client); `pg_admin_*` remain SQL-role-gated. Uses token user id as `p_actor`; no proxy secret/rate limit/CORS. Needs alignment with gateway auth/audit and removal/refactor of the dead operation |

## G. Verification (new)

| Check | Result |
|---|---|
| Gateway Deno tests (`deno test --allow-env supabase/functions/api-gateway/gateway.test.ts`) | **29/29 pass** — prior 25 + stay cancel/verify, services/venue sandbox webhooks, venue payment intent, admin PG routes |
| Disposable PostgreSQL 17.11 integration (`node scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** |
| Node contract + Pages + frontend auth tests | **25/25 pass** |
| `deno check`; `npm run lint`; `npm run build` | **PASS** |
| Coverage (`node scripts/generate-no-gcp-edge-coverage.mjs`) | **44/287 implemented (all in map); 243 unresolved** — 161 server-authoritative, 72 Edge/Pages, 5 config/health writes, 5 reads |

## H. P0 status and exact owner actions

**P0 is still NOT fully verified; hosted production remains NO-GO.** Local coverage is 44/287; no live evidence exists.

1. **P0.1 decision:** approve a new migration/RPC for movie seat holds + payment-required atomic booking (or confirm Movies V1 remains display-only); do not re-enable `hold_movie_seats_atomic` or book seats without a reviewed payment-intent binding.
2. **P0.2:** approve UPI QR adapter and immediate stay refunds (`/api/payments/intents/:intentId/refund`) using reviewed provider APIs/idempotency; live Razorpay verify/cancel/refund evidence.
3. **P0.3:** decide migration/retirement of legacy `/api/payments/*` webhooks and immediate service refunds; align legacy event ids/refund authorization with PostgreSQL ledger.
4. **P0.4:** implement remaining service booking creation/actions/refund and venue actions/reschedule/disputes; keep sandbox webhooks non-production-only.
5. **P0.5:** implement remaining admin/super-admin routes with current-profile + super-admin checks and audit; verify `admin-command` alignment.
6. **P0.6:** review/refactor `register-device-token`, `send-push-notification`, `booking-command`, `admin-command` for proxy/rate-limit/CORS boundaries and remove or gate non-executable operations.
7. **Deployment gates unchanged:** do not deploy gateway or enable Pages until auth + required P0 routes are live-verified; owner must confirm production target, approve R-6/migrations and recovery evidence first. Hosted migrations, deployment, DNS and credentials remain gated by explicit approval. **Production stays NO-GO until live verification passes.**

---

# P0 Continuation — Admin/Venue/Class Routes, Edge Function Boundary Alignment & Route Status (2026-12-14, follow-up)

**Product decision applied:** Movies V1 is display-only. Movie payments and paid/held movie-seat booking are **intentionally disabled**, not pending work; no SQL permission was changed. **No hosted deployment/migration/DNS/credentials/Pages cutover; no commits/pushes.** Existing 44 routes and concurrent owner changes preserved.

## A. Route coverage and status classification (from implementation evidence)

`node scripts/generate-no-gcp-edge-coverage.mjs` → `docs/release/evidence/no-gcp/edge-rpc-coverage.json`:

| Status | Count | Notes |
|---|---:|---|
| Locally implemented + locally verified | **53** | All 53 have gateway/contract tests; **0 hosted verified** |
| Intentionally disabled (Movies V1 display-only) | **6** | `POST /api/seats/hold`, `GET /api/seats/locks`, `POST /api/seats/release`, `POST /api/movies/bookings/:id/cancel`, `GET /api/movies/my-bookings`, `GET /api/movies/inventory` — server remains 410/permission-denied; not pending |
| Pending | **228** | 151 server-authoritative, 68 Edge/Pages, 5 config/health writes, 4 reads |
| Hosted verified | **0** | No live production verification; **NO-GO** |

Movies V1 display-only routes are explicitly excluded from the pending count. `POST /api/bookings/atomic` is locally implemented for non-movie `pay_later`; its movie/seat branch is intentionally disabled (410).

## B. Newly implemented routes (9; total 53/287)

| Route | Behavior / RPC |
|---|---|
| `GET /api/admin/users` | current active admin profile; profiles list (id/email/name/phone/role/status/verified/city) |
| `PATCH /api/admin/users/:id/role` | maps `customer|provider|admin` → `demote|set_provider|promote`; `manage_user_access`; audited reason ≥5 |
| `PATCH /api/admin/users/:id/status` | maps `active|suspended|blocked|pending_verification` → `activate|suspend|block|require_verification`; `manage_user_access`; audited reason |
| `PATCH /api/admin/users/:id/verify` | `verify|unverify`; `manage_user_access`; audited reason |
| `POST /api/venue-bookings/:id/actions` | authenticated actor; action allowlist; `admin_override` requires admin + reason; `venue_booking_action` |
| `PATCH /api/provider/venue-bookings/:id/reschedule` | provider/admin; timestamp validation; `venue_owner_reschedule_booking` |
| `POST /api/venue-bookings/:id/disputes` | authenticated actor; reason 10–2000; `venue_open_dispute` |
| `POST /api/admin/venue-disputes/:id/resolve` | current admin; resolution 10–2000; `venue_resolve_dispute` |
| `POST /api/classes/enrollments/:id/cancel` | active account; UUID validation; `class_cancel_enrollment`; refund quote returned |

All use transaction-local JWT claims and existing reviewed RPCs; no new SQL migration was added. `manage_user_access` and RPC-side checks derive authority from `auth.uid()`/profile; Edge pre-checks current admin role.

## C. P0.6 — Edge Function boundary alignment (implemented)

New shared guard `supabase/functions/_shared/edge-boundary.ts` enforces: `x-bos-edge-proxy-secret` (direct invocation 403; unset 503), exact CORS origin allowlist (no wildcard; OPTIONS 204/403), trusted `x-bos-client-ip` only, Bearer-token presence, and DB-backed rate limiting via `private.consume_api_rate_limit` as `service_role` (owner DSN); fail-closed 503 on limiter/DB errors.

Applied to all four independently exposed functions without removing existing server-side auth or owner tests:
- `register-device-token` — boundary + 120/60 rate limit; existing user-JWT/token-hash/remove/upsert logic retained.
- `send-push-notification` — boundary + 60/60; existing user + active-admin check and fail-closed provider retained.
- `booking-command` — boundary + 120/60; **only `pg_create_booking` remains executable** (authenticated grant). `create_stay_checkout`, `pg_create_payment_intent`, `stay_hold_units` return **403 `OPERATION_REQUIRES_GATEWAY`** because they are service-role-only after the security-boundary audit; use `api-gateway`.
- `admin-command` — boundary + 120/60; `pg_admin_adjust_booking`/`pg_admin_approve_refund` remain SQL-role-gated with `p_actor` bound to the verified token user; `platform_admin_save_module_settings` returns **503 `OPERATION_REQUIRES_SERVICE_TRANSACTION`** (revoked from `authenticated`). Fixed a local type error in `p_amount_paise` (strict number coercion, no string acceptance).

New `tests/edge-boundary-contract.test.mjs` verifies guard invariants and all four function alignments. Scoped CORS headers are returned by the guard on preflight/errors; same-origin Pages traffic requires no browser CORS.

## D. Verification results (local; no live evidence)

| Check | Result |
|---|---|
| Gateway Deno suite (`deno test --allow-env …/gateway.test.ts`) | **31/31 pass** |
| Disposable PostgreSQL 17.11 integration (`scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** |
| Node contracts (no-GCP gateway, Pages, Edge boundary, booking/admin commands, push, auth frontend/session, Supabase Auth cutover) | **36/36 pass** |
| `deno check` (`_shared/edge-boundary.ts` + all four aligned functions) | **PASS** |
| `npm run lint`, `npm run build` | **PASS** |
| Coverage | **53 implemented/locally verified, 6 intentionally disabled, 228 pending, 0 hosted verified** |

## E. Remaining P0 gaps and exact owner actions

1. **P0.2 stay:** immediate admin stay refund (`POST /api/payments/intents/:intentId/refund`) with provider refund/idempotency policy, direct UPI QR creation, and live Razorpay verify/cancel/refund evidence.
2. **P0.3 legacy payments:** `/api/payments/razorpay/webhook`, `/api/payments/webhook*`, `/api/payments/verify-upi` use the legacy JSON store; migrating safely needs an owner-approved ledger migration/RPC and replay tests. Reconciliation/refund audit live evidence absent.
3. **P0.4 services/venue:** service booking creation/actions/OTP/confirm-delivery/refund routes; venue blocks/settings/seasonal-rate/admin categories/public calendar; live provider webhooks.
4. **P0.5 admin:** class batch review, service-catalog draft/publish/rollback/enable, venue category/admin setup, module/policy writes (service-role RPC path), PG claims/disputes/invoices, builder audit verification and super-admin audit routes.
5. **P0.1 non-movie paid atomic booking:** movie flows are intentionally disabled; legacy non-movie `pay_qr` still has no reviewed DB payment-intent binding — owner must confirm it is out of scope or approve a migration/RPC.
6. **P0.6:** review `_shared/edge-boundary.ts` deployment requirements (`BOS_EDGE_DATABASE_URL`, `BOS_SERVER_HMAC_SECRET`, `BOS_EDGE_PROXY_SECRET`, allowed origins) and ensure each function is invoked only through Pages/proxy; live verification of rate limits, CORS, direct-invocation denial and command operations.
7. **Release gates:** keep gateway/Pages disabled until live Auth, security, recovery, concurrency and E2E verification pass; confirm production target, R-6/migration approvals and recovery evidence first. **Production NO-GO.**

## F. Service delivery continuation — 2026-12-14

Added three service delivery routes to the existing shared gateway:

- `POST /api/services/bookings/:id/otp` — customer-only OTP creation through `create_delivery_otp`.
- `POST /api/services/bookings/:id/verify-otp` — provider/admin-only verification through `verify_delivery_otp`.
- `POST /api/services/bookings/:id/confirm-delivery` — provider/admin-only confirmation through `confirm_service_delivery`.

Each route validates UUIDs, binds the transaction to the verified Supabase subject, derives roles from the current profile, and delegates ownership/status/expiry/replay rules to existing security-definer RPCs. Movie routes remain intentionally disabled.

Evidence:

```text
deno test --allow-env supabase/functions/api-gateway/gateway.test.ts
33 passed, 0 failed

node --test tests/no-gcp-edge-gateway-contract.test.mjs
4 passed, 0 failed

node scripts/generate-no-gcp-edge-coverage.mjs
287 total; 56 locally implemented/verified; 6 intentionally disabled; 225 pending; 0 hosted verified
```

No hosted migration, deployment, DNS, credential change, commit or push was performed. Remaining service creation/actions/refunds, venue administration, class review/catalog, legacy payment migration and provider/runtime gates remain unresolved where no complete reviewed Edge/RPC equivalent is proven.

## G. P0.2 payment/refund verification — 2026-12-14

The requested P0.2 routes were already present in the current owner implementation and were preserved; no duplicate implementation was added:

- `POST /api/stays/checkout` creates server-priced direct UPI QR data in approved sandbox mode, uses Razorpay QR/order fallback only when configured, and calls the reviewed checkout RPC.
- `POST /api/stays/payments/razorpay/verify` verifies checkout HMAC, binds the intent to the authenticated owner, checks provider order and amount, and settles through `settle_stay_provider_event`.
- `POST /api/stays/payments/razorpay/webhook` verifies raw-body HMAC and uses refund-id event keys for replay-safe settlement.
- `POST /api/payments/intents/:intentId/refund` enforces active admin authorization, payment ownership/state, server-derived refund windows/amounts, provider idempotency and pending/failure handling.
- `POST /api/services/bookings/:id/refund` is admin-only, sandbox-gated, server-priced and delegates to `refund_service_payment`.

Focused Deno tests cover UPI QR creation, Razorpay fallback, signature/order/amount checks, refund eligibility, full/partial/no-refund outcomes, duplicate/refunded states, admin denial, provider pending/failure/timeout, Razorpay idempotency headers, service refund ownership/status and provider replay paths.

Evidence from the current working tree:

```text
deno test --allow-env supabase/functions/api-gateway/gateway.test.ts
36 passed, 0 failed

node scripts/no-gcp-edge-integration.mjs
1 passed, 0 failed

node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/cloudflare-pages-contract.test.mjs tests/edge-boundary-contract.test.mjs
8 passed, 0 failed

deno check supabase/functions/api-gateway/index.ts
PASS
npm run lint
PASS
npm run build
PASS — existing >500 kB chunk warnings remain

node scripts/generate-no-gcp-edge-coverage.mjs
287 total; 58 locally implemented/verified; 6 intentionally disabled; 223 pending; 0 hosted verified
```

The coverage manifest is based on the generated route evidence, not a readiness claim. No hosted payment, refund, migration, deployment or provider credential was used. Production remains **NO-GO** pending hosted verification.

---

# Stay Refunds & Service Refunds Batch (2026-12-14, follow-up)

**Status:** locally implemented/verified only; **0 hosted verified; production NO-GO.** No hosted migrations, deployment, DNS, credentials, Pages cutover, commits or pushes. All 56 prior routes and concurrent owner changes preserved; 2 routes added (**58/287**).

## A. New routes implemented

| Route | Behavior / security |
|---|---|
| `POST /api/payments/intents/:intentId/refund` | Admin-only (current profile re-derived in tx before disclosing provider readiness); locks intent `for update`; rejects already-refunded/duplicate, unverified and non-refundable states; server-derived check-in window (≥48h full, ≥24h half, otherwise 409 `NO_REFUND_DUE`); provider payment reference required; Razorpay refund uses stable `X-Razorpay-Idempotency-Key: stay-refund:<intentId>` and checks payment id/amount/INR/status; `pending` → 202 without marking refunded; `processed` → `settle_stay_provider_event` with canonical refund event id; sandbox → signed `refund_stay_payment` under service role; timeout/5xx fail closed 502; no duplicate settlement. |
| `POST /api/services/bookings/:id/refund` | Admin-only; sandbox-only (fail-closed 503 otherwise); rejects non-verified payments and completed jobs (`COMPLETED_JOB_REFUND_REQUIRES_PROVIDER`); full server-derived refund in paise; signed `refund_service_payment` under service role; duplicate/refunded → 409; invalid UUID 404. |

### Stay direct UPI QR
`POST /api/stays/checkout` now supports direct UPI QR creation in `upi` mode using the reviewed provider boundary:
- Sandbox: server-minted `qr_sandbox_*` + `upi://pay?...` only when sandbox and merchant VPA are configured.
- Live: only when Razorpay is ready and `BOS_UPI_QR_ENABLED=1`; server calls `POST /api.razorpay.com/v1/payments/qr_codes` with server-computed amount; `qrId`/`imageUrl` flow into `create_stay_checkout`; QR provider failure falls back to Razorpay Checkout order when ready, otherwise fails closed.
- Verified amounts, guest ownership, listing gate, `create_stay_checkout`, guest attachment and existing razorpay verify/webhook HMAC boundaries remain unchanged.

## B. Tests added/run (local)

| Check | Result |
|---|---|
| Gateway Deno suite (`gateway.test.ts`) | **36/36 pass** — adds UPI QR sandbox/live/fallback, stay refund admin/eligibility/duplicate/pending/provider-failure/timeout, cross-user verify 404, service refund admin/sandbox/duplicate/completed/unverified |
| Disposable PostgreSQL 17.11 integration (`scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** |
| Node/Pages/frontend contracts (36 tests) | **36/36 pass** |
| `deno check` gateway + shared boundary + four aligned functions | **PASS** |
| `npm run lint`, `npm run build` | **PASS** |
| Coverage (`edge-rpc-coverage.json`) | **58 locally implemented/locally verified; 6 intentionally disabled; 223 pending; 0 hosted verified** |

Security guarantees covered by tests: current-admin enforcement; cross-user intent lookup 404; full/half/no-refund eligibility; duplicate refund rejection; provider idempotency key; pending provider refund not settled; provider 5xx/timeout fail-closed; no client-supplied amounts; refund RPCs remain service-role-only; webhook raw-body HMAC/replay/idempotency preserved; RLS/transaction-local claims preserved.

## C. Blockers / migration requirements

1. **Service lifecycle actions** (`accept`, `reject`, `start`, `complete`, `reschedule`, `cancel`): repository uses a multi-step direct-SQL state machine; no single reviewed RPC exists. Requires an owner-approved migration adding a `SECURITY DEFINER` actor-bound service-booking transition RPC (ownership, status, OTP/delivery, medicine/licence, audit); not implemented by bypassing boundaries. Existing customer/provider/admin confirm-delivery and OTP routes from the current baseline remain supported.
2. **Live refund/UPI providers:** stay Razorpay/QR and service refunds are locally sandbox/mock tested; live Razorpay account QR enablement, refund API behavior and webhook settlement require owner credentials and live verification. Service refund currently sandbox-only by design (`REFUND_PROVIDER_NOT_CONFIGURED` in production until a reviewed live adapter exists).
3. **P0.3 legacy payments:** `/api/payments/razorpay/webhook`, `/api/payments/webhook*`, `/api/payments/verify-upi` still rely on the legacy JSON store; needs owner-approved ledger migration/RPC and replay tests.
4. **Non-movie paid atomic booking:** still fail-closed pending a reviewed payment-intent binding RPC/migration. Movies V1 remains display-only; all six movie routes intentionally disabled.
5. **Remaining P0.4/P0.5:** service booking create/actions, venue blocks/settings/seasonal/admin categories/calendar, admin class/catalog/venue/module/policy/PG-claim/dispute routes, builder/super-admin audit verification.

## D. Route counts and next priority

- Total map: **287**; locally implemented/verified: **58**; intentionally disabled (Movies V1): **6**; pending: **223**; hosted verified: **0**.
- **Next implementation priority:** (1) add reviewed service-booking transition RPC/migration (unblocks service cancellation/actions); (2) P0.3 legacy payment ledger/RPC + immediate service/venue live refund adapters; (3) remaining admin catalog/venue/claims/policy routes; (4) live deployment verification only after owner approves target, migrations/R-6, recovery evidence and provider credentials. **Production remains NO-GO.**

## E. Files changed this batch (uncommitted)

- `supabase/functions/api-gateway/handler.ts` — stay UPI QR, stay refund, service refund, 2 routes
- `supabase/functions/api-gateway/gateway.test.ts` — focused refund/UPI/authorization/duplicate/provider-failure tests
- `tests/no-gcp-edge-gateway-contract.test.mjs` — 58-route count/RPC coverage
- `scripts/generate-no-gcp-edge-coverage.mjs` (regenerated) + `docs/release/evidence/no-gcp/edge-rpc-coverage.json` — status/coverage update
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md`

---

# P0.4 — Atomic Service Booking Lifecycle RPC (2026-12-14, follow-up)

**Status:** locally implemented and verified against disposable PostgreSQL 17.11; **owner approval required before any hosted migration**; **hosted verified: 0; production NO-GO.** No hosted migration/deploy/DNS/credentials/Pages cutover/commit/push. Existing 58 routes, owner changes and all six intentionally disabled movie routes preserved.

## A. Migration and RPC design (local only)

New migration: `supabase/migrations/20261214120000_service_booking_transition_rpc.sql` — header explicitly marks **OWNER APPROVAL REQUIRED**.

- **Audit columns:** nullable `action` (constrained to `accept|reject|start|complete|reschedule|cancel`) and `reason` added to existing `service_booking_events`; existing event inserts remain compatible.
- **Slot normalizer:** `public.service_booking_normalize_slot_key(text)` (immutable, fixed `search_path = ''`, revoked from public/anon/authenticated) reproduces canonical `HH:MM` keys.
- **RPC:** `public.service_booking_transition_for_actor(p_booking_id uuid, p_action text, p_reason text, p_scheduled_date date, p_time_slot text) returns jsonb`
  - `SECURITY DEFINER`, `set search_path = ''`, explicit schema qualification.
  - Actor comes only from `auth.uid()`; active profile and role are re-derived from `public.profiles`; no client actor/role/status/payment fields.
  - Locks booking `FOR UPDATE`; checks customer/provider/admin ownership; rejects cross-user and cross-provider access.
  - State graph: `requested→accepted|rejected|cancelled`, `accepted→in_progress|cancelled`, `in_progress→completed|cancelled`; reschedule preserves status; completed cannot be cancelled; customer/provider cancellation limited to requested/accepted; admin may cancel non-completed.
  - Prerequisites: admin-approval workflow; medicine/pharmacy licence; expired request restriction; OTP consumption when delivery confirmation + OTP enabled; delivery confirmation; prescription verification; required verified documents.
  - Reschedule: future date, `HH:MM` normalization, max-advance validation, `service_listing_slots` availability, canonical/legacy slot conflict checks and unique-index handling.
  - Idempotent replay: duplicate action already in target state (or identical reschedule) returns `idempotent: true` with no duplicate audit row.
  - Cancellation/rejection never mutates payment status; returns `refundEligible` for verified payment intents; refund remains a separate admin operation.
  - Audit row records actor id/role, action, from/to status, reason, note and timestamp; returned with `auditEventId`.
  - Grants: `revoke all ... from public, anon`; `grant execute ... to authenticated` only. Helper is not exposed.
- **Defense in depth:** existing booking transition, delivery, documents/medicine and tracking triggers remain active and constrain the same updates.

## B. Gateway integration

Added `POST /api/services/bookings/:id/actions` (route 59) calling the RPC with transaction-local JWT claims. Gateway validates only action/reason/reschedule inputs, ignores client-supplied actor/role/status/payment fields, maps RPC failures to safe HTTP codes and returns `{ok, booking, idempotent, action, fromStatus, toStatus, actorRole, refundEligible, auditEventId}`. Existing OTP, verify-OTP, confirm-delivery, payment-intent and refund routes were not changed.

## C. Verification

| Check | Result |
|---|---|
| Disposable PostgreSQL 17.11 service lifecycle integration (`node scripts/no-gcp-service-lifecycle-integration.mjs`) | **1/1 pass (6 steps)** |
| Stock disposable PostgreSQL integration (`node scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** (migration chain applies cleanly) |
| Gateway Deno suite (`gateway.test.ts`) | **37/37 pass** |
| Node/Pages/frontend/contract suites (incl. new RPC contract) | **39/39 pass** |
| `deno check` gateway, shared boundary, four aligned functions | **PASS** |
| `npm run lint`, `npm run build` | **PASS** |
| Coverage | **59 locally implemented/locally verified; 6 intentionally disabled; 222 pending; 0 hosted verified** |

Integration scenarios: authorization and cross-user/cross-provider denial; every permitted transition; invalid transitions; reschedule availability/conflicts; concurrent accept vs reject (exactly one winner, one audit row); concurrent reschedule to one slot; idempotent duplicate action/cancel; OTP expiry/wrong/correct, delivery confirmation, medicine licence/prescription and document prerequisites; expired booking; explicit transaction rollback; cancellation preserving `payment_status='settled'` and refund eligibility; admin refund composition with duplicate-refund rejection and processed refund event.

**Rollback evidence:** an explicit `BEGIN … accept RPC … ROLLBACK` left booking `requested` with zero audit rows; rejected transitions/conflicting reschedules left state and audit unchanged; concurrent/duplicate losers did not append audit rows.

## D. Owner approval required and remaining blockers

1. **Owner approval of migration `20261214120000_service_booking_transition_rpc.sql`** (audit columns, helper, RPC logic, grants) before any hosted migration; recommend local/hosted-stage rehearsal and live verification plan.
2. After approval, migrate the Express `ServiceBookingRepository.transition` path to the RPC so one authoritative transition boundary exists; currently it still uses multi-step SQL while the gateway route uses the reviewed RPC.
3. Live provider verification remains outstanding for stays/services/venue; P0.3 legacy payment webhooks/UPI verification still require a ledger migration/RPC; non-movie paid atomic booking remains fail-closed pending payment-intent RPC.
4. Remaining P0.4/P0.5 routes: service booking create/payment-claim/review/cancel variants beyond actions, venue blocks/settings/seasonal/admin categories/calendar, admin class/catalog/venue/module/policy/PG claim/dispute and builder/super-admin audit routes.
5. **Next priority:** owner review + approval of this migration and transaction-boundary switchover; then P0.3 legacy ledger/RPC; then remaining P0.4/P0.5 read/admin routes. **Production remains NO-GO; hosted verified stays 0.**

## E. Files changed this milestone (uncommitted)

- `supabase/migrations/20261214120000_service_booking_transition_rpc.sql` (new, owner-approval-gated)
- `supabase/functions/api-gateway/service-lifecycle.integration.test.ts` (new)
- `scripts/no-gcp-service-lifecycle-integration.mjs` (new)
- `tests/service-booking-transition-rpc-contract.test.mjs` (new)
- `supabase/functions/api-gateway/handler.ts` (route, error map)
- `supabase/functions/api-gateway/gateway.test.ts` (route tests, count 59)
- `tests/no-gcp-edge-gateway-contract.test.mjs` (count/RPC markers)
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json` (regenerated)
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md`

---

# P0.4 Transaction-Boundary Consolidation + P0.3 Legacy Payment Ledger (2026-12-14, follow-up)

**Status:** locally implemented and verified against disposable PostgreSQL 17.11; **owner approval required before any hosted migration or endpoint cutover**; **hosted verified: 0; production NO-GO.** No hosted migration, deployment, DNS, credential, Pages cutover, commit or push occurred. All 59 existing routes, owner changes and the six intentionally disabled Movies V1 routes were preserved.

## A. Express service lifecycle boundary consolidation

**Caller inventory:** the only Express caller of `ServiceBookingRepository.transition` is `src/server/serviceBookingApi.ts` → `POST /api/services/bookings/:id/actions`. No other repository method or route calls `transition`; `confirmDelivery`, OTP and payment-claim methods do not transition booking status (they mutate delivery/payment state only).

**Change:** `ServiceBookingRepository.transition` no longer performs the multi-step `SELECT … FOR UPDATE` / validation / `UPDATE service_bookings` / `appendEvent` sequence. Inside the existing transaction it:

1. Keeps the existing `requireActiveProfile` check (verified Google identity, active profile, session-role match) and existing `BOOKING_NOT_FOUND` UUID guard.
2. Calls `public.service_booking_transition_for_actor($1::uuid,$2,$3,$4::date,$5)` with only the action, reason and reschedule fields. Actor identity comes from the transaction-local JWT claims (`auth.uid()`), not from the body.
3. Maps RPC failures back to the existing `ServiceBookingRepositoryError` code/HTTP-status semantics (`BOOKING_FORBIDDEN=403`, `BOOKING_STATE_CONFLICT=409`, `CANCELLATION_REASON_REQUIRED=400`, etc.).
4. Re-hydrates the booking through the existing repository query/hydration path, preserving the API response contract `{ ok, booking, idempotent, source }`.

The gateway route already used the same RPC, so Express and Edge now share one atomic transition boundary. The multi-step `UPDATE public.service_bookings SET status` path was removed. Remaining direct `service_bookings` updates in the repository are payment-status annotations only (`declared`/settled/due), not lifecycle transitions.

**Intentional RPC authority differences now applying to Express too:** the RPC enforces `BOOKING_EXPIRED` for stale accept/reject, permits reschedule only from `requested`/`accepted`, and treats an identical reschedule as idempotent without appending another audit row. These match the already-shipped gateway behavior and the reviewed migration; no response field was removed.

## B. P0.3 legacy payment ledger investigation

Inspected legacy endpoints and stores:

- `POST /api/payments/razorpay/webhook` (`src/server/platformApi.ts`): raw-body HMAC, mandatory provider event id, dedupe in `razorpayWebhookEvents`, order→intent lookup, amount/booking-total checks, provider-payment uniqueness (`usedRazorpayPaymentIds`), booking binding, cross-booking settlement refusal, refund bounds and replay keys; writes the JSON compatibility store via load/save.
- `POST /api/payments/webhook`: generic provider webhook fails closed (503 unconfigured, 401 unsigned); it never settles.
- `POST /api/payments/verify-upi` (`server.ts`): signed customer session and owner check, UTR format validation, UTR replay map (`usedUtrs`), records `pending_provider_reconciliation` only while the provider kill switch is off; a legacy verified state must have trusted provider settlement evidence.
- `POST /api/payments/webhook-settle`: always returns 410; customer input cannot mint proof.
- Existing records live in `authoritative-marketplace-store.json` (`paymentIntents`, `usedUtrs`, `usedRazorpayPaymentIds`, `razorpayWebhookEvents`, JSON bookings) with opaque owner/booking ids (`USR-*`, `guest`, `sess-user-*`, `bk-*`).

**Conclusion:** the existing database cannot safely absorb these flows without a new ledger:

- `payment_intents` requires an `auth.users` UUID owner and FK to stay `bookings`; legacy owners/bookings are opaque text records.
- `service_payment_intents` requires a UUID `service_bookings` row; venue intents require venue bookings.
- `payment_provider_events` lacks booking ownership, currency, provider order/payment references and the legacy `payment.authorized` / `refund.processed` event types.
- The JSON store has no row locks, transactional settlement or append-only audit, so concurrent/out-of-order callbacks are not safely serialized.

### Local-only migration and RPC design

New migration: `supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql` — header marks **OWNER APPROVAL REQUIRED**.

- Additive tables only: `legacy_payment_bookings`, `legacy_payment_intents`, `legacy_payment_events`, `legacy_payment_utrs`, `legacy_payment_audit`; existing payment tables and the JSON store are untouched.
- Event identity: `legacy_payment_events.event_id` primary key; provider order/payment uniqueness on intents; append-only triggers on provider events and audit rows.
- Ownership: intents reference legacy bookings; registration requires matching owner and booking total; settlement re-checks intent/booking owner, amount and currency.
- Replay/concurrency: intent/booking rows locked `FOR UPDATE`, event insert uses `ON CONFLICT DO NOTHING`, duplicate events return `replayed: true`, and concurrent captures of one provider payment are constrained to one verified intent.
- Out-of-order/failed callbacks: late `payment.failed`/`payment.authorized` do not downgrade verified state; refunds before verification are refused; oversized/different refunds and amount/currency mismatches fail without durable event/audit rows.
- UTR RPC records reconciliation only and never settles; verified/trusted UTRs are immutable.
- RPCs are `SECURITY DEFINER`, fixed `search_path = ''`, service-role execute only; browser roles have no table grants or policies. No RPC fabricates a verified state during import.
- Explicit idempotent registration RPCs exist for an owner-approved backfill only; **nothing invokes them automatically and no endpoint was rewired**.
- Rollback SQL: `supabase/rollback/20261214_legacy_payment_ledger_rollback.sql` drops only the additive legacy objects.

## C. Verification (local evidence)

| Check | Result |
|---|---|
| New legacy ledger disposable PostgreSQL 17.11 integration (`node scripts/no-gcp-legacy-payment-ledger-integration.mjs`) | **PASS — 13 steps** (registration, capture/audit, duplicate, wrong amount/currency, late/out-of-order, refunds, concurrent duplicate, concurrent shared payment id, transaction rollback, UTR reconciliation, append-only, browser denial, staged migration preservation + rollback) |
| Service lifecycle RPC integration (`node scripts/no-gcp-service-lifecycle-integration.mjs`) | **PASS — 1 test / 6 steps** |
| Migration-chain integration (`node scripts/no-gcp-edge-integration.mjs`) | **PASS — 1 test** (all 99 migrations apply) |
| Gateway Deno suite (`deno test --allow-env supabase/functions/api-gateway/gateway.test.ts`) | **37/37 pass** |
| Express service API lifecycle E2E on disposable PostgreSQL (`tests/services-booking-e2e.test.mjs`) | **6/6 pass** |
| Express services harness (`bash supabase/tests/run_services_e2e.sh`) | Backend service lifecycle **11/12 pass**; migration chain, provider schedule RLS matrix and all server/API assertions passed. The single failure is the browser UI assertion looking for heading `Hire a professional for the job at hand`; the current owner UI renders the Services experience without that heading. No UI or browser code was changed by this milestone. |
| Focused Node/Pages/contract/payment suite (`node tests/run-unit-suite.mjs tests/legacy-payment-ledger-contract.test.mjs tests/service-booking-transition-rpc-contract.test.mjs tests/payment-settlement-safety.test.mjs tests/razorpay-sandbox-webhook.e2e.test.mjs tests/platform-api-contract.test.mjs`) | **55 passed, 1 skipped, 0 failed** |
| Gateway/Pages/edge contracts (`node --test tests/no-gcp-edge-gateway-contract.test.mjs tests/cloudflare-pages-contract.test.mjs tests/edge-boundary-contract.test.mjs tests/service-booking-transition-rpc-contract.test.mjs tests/legacy-payment-ledger-contract.test.mjs`) | **16/16 pass** |
| `deno check` gateway, shared boundary, `booking-command`, `admin-command` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** (existing >500 kB chunk warnings remain) |
| Coverage (`node scripts/generate-no-gcp-edge-coverage.mjs`) | **287 total; 59 locally implemented/verified; 6 intentionally disabled; 222 pending; 0 hosted verified** |

**Rollback/preservation evidence:** explicit `BEGIN … RPC call … ROLLBACK` left intent/booking/event/audit tables unchanged; failed webhook calls inserted no event or audit row; a staged database before `20261214130000` with existing `payment_intents` and `payment_provider_events` rows kept those rows byte-for-byte after applying the new migration, and after running the rollback SQL the prior schema was restored while those existing payment records remained intact.

## D. Owner approval required and remaining blockers

1. **Owner approval required** for `20261214130000_legacy_payment_ledger_rpc.sql` (new ledger schema, event identity/append-only rules, ownership/amount/currency checks, RPC grants, rollback) before any hosted migration. Also confirm whether/when to run an explicit backfill from the legacy JSON store, and approve the rollback rehearsal on the target.
2. **Endpoint cutover is not performed and requires separate approval:** `/api/payments/razorpay/webhook`, `/api/payments/webhook*`, `/api/payments/verify-upi` still use the legacy JSON store. New RPCs are not called by Express or Edge.
3. Existing migration `20261214120000_service_booking_transition_rpc.sql` still requires owner approval before hosted application; Express now calls the same RPC as Edge, but that code path is only locally verified.
4. Live provider verification remains outstanding for stays/services/venue; non-movie paid atomic booking remains fail-closed; legacy Movies routes remain intentionally disabled.
5. Remaining P0.4/P0.5 routes and deployment gates are unchanged. **Production remains NO-GO; hosted verified stays 0.**

## E. Files changed this milestone (uncommitted)

- `src/server/serviceBookingRepository.ts` — Express transition now calls `service_booking_transition_for_actor`; removed multi-step status update path; added error mapping.
- `tests/service-booking-transition-rpc-contract.test.mjs` — verifies Express repository delegates to the RPC and has no direct transition SQL.
- `supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql` (new, owner-approval-gated)
- `supabase/rollback/20261214_legacy_payment_ledger_rollback.sql` (new)
- `scripts/no-gcp-legacy-payment-ledger-integration.mjs` (new)
- `tests/legacy-payment-ledger-contract.test.mjs` (new)
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json` (regenerated; counts unchanged)
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md`

---

# Manifest Drift Resolution + Legacy Payment Ledger Endpoint Cutover (2026-12-14, follow-up)

**Status:** locally verified only; **owner approval required for the two pending migrations and any hosted cutover**; **hosted verified: 0; production NO-GO.** No hosted migration, deployment, DNS, credential change, Pages cutover, commit or push occurred. Canonical service lifecycle, owner changes and Movies V1 display-only behavior were preserved.

## A. Migration manifest drift resolved

**Drift cause:** `supabase/MIGRATION_MANIFEST.json` and `supabase/migrations.sha256` were last re-pinned at **97 migrations** (Phase 68). The two later local-only migrations were never added:

- `supabase/migrations/20261214120000_service_booking_transition_rpc.sql`
- `supabase/migrations/20261214130000_legacy_payment_ledger_rpc.sql`

The manifest verifier reported: `count 97 -> 99`, both files added, and `migration checksum inventory drift`. The pending-migration validator/installer still pinned **13** pending files, which also caused assertions in `migration-approval-validators-consistency.test.mjs` and `production-readiness-harness.test.mjs` to fail on the stale count.

**Manifest update prepared and applied locally (not a hosted approval):**

| Order | Version | Name | Bytes | SHA-256 |
|---|---|---|---|---|
| 99 | `20261214120000` | `service_booking_transition_rpc` | 17763 | `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` |
| 100 | `20261214130000` | `legacy_payment_ledger_rpc` | 32729 | `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` |

The manifest review note now records that these were pinned after local checksum/dependency/ordering/disposable-chain verification and that **owner approval is still required for hosted application**. Historical checksums were not changed; no historical migration file was edited. The pending validator and production installer now list all 15 pending files and pin the exact hashes above; `service_booking_transition_rpc` is checked for its shipped bytes, and the legacy ledger is additionally checked for its `begin;`/`commit;` transaction boundary. No hosted migration was executed.

**Manifest/approval evidence:**

```text
node supabase/tests/migration_manifest.mjs
PASS manifest verified: baseline + 99 migrations, unique versions, sha256 match

shasum -a 256 -c supabase/migrations.sha256
... 99/99 OK (including both 2026-12-14 migrations)

bash supabase/tests/validate_pending_production_migrations.sh
PASS: pending migrations — all 15 files sha256, transaction checks, NOLOGIN role safety, grant/revoke boundaries, search-path conformance, booking money guard, stay property binding, manifest.
Hosted apply remains unauthorized.
```

**Manifest-related test fixes:** updated the reviewed pending count from 13 to 15 in `tests/migration-approval-validators-consistency.test.mjs`; added the two files to the installer preflight list assertion in `tests/production-readiness-harness.test.mjs`; added both files to `supabase/install_production_migrations.sh` and `supabase/tests/validate_pending_production_migrations.sh`. No tests were suppressed.

## B. P0.3 legacy payment endpoints completed (explicit PostgreSQL mode)

Reused the existing `20261214130000_legacy_payment_ledger_rpc.sql` tables and RPCs. No duplicate ledger tables or settlement RPCs were added.

**New server repository:** `src/server/legacyPaymentLedgerRepository.ts`

- Calls only the reviewed service-role RPCs (`register_legacy_payment_booking`, `register_legacy_payment_intent`, `record_legacy_payment_event`, `record_legacy_upi_utr`).
- Runs each operation with `SET LOCAL ROLE service_role` and no user claims, maps ledger failures to safe `LegacyPaymentLedgerError` HTTP codes, and supports reading intent/booking ownership.
- Never writes ledger tables directly.

**Explicit cutover mode:** `BOS_LEGACY_PAYMENT_LEDGER=postgres` enables the ledger path. Unset/JSON mode preserves the existing JSON compatibility path for current local fixtures and rollback. Enabling postgres mode without a database URL fails startup; a configured database is verified before serving. The owner must approve the migration and any explicit backfill before enabling this flag on a hosted target.

**Endpoint wiring:**

- `POST /api/payments/razorpay/webhook` (`src/server/platformApi.ts`) — verifies raw-body HMAC, requires a provider event ID, rejects unsupported event types without ledger writes, computes the raw-body SHA-256, and calls `record_legacy_payment_event`. The RPC enforces intent resolution by provider order/payment, booking ownership, amount/currency, unique provider payment, replay and refund bounds. Ledger settlement is authoritative; the JSON store is updated only as a compatibility projection after the ledger commit.
- `POST /api/payments/razorpay/create-order` — in ledger mode registers the booking snapshot and order intent through the two reviewed registration RPCs before saving the JSON projection; also refuses a booking already verified/refunded in the ledger even if the JSON projection is stale.
- `POST /api/payments/razorpay/verify` — in ledger mode resolves the intent from the ledger, validates session owner/order, and records a deterministic checkout-verify capture event through `record_legacy_payment_event`, preserving the existing verification-token response and replay behavior.
- `POST /api/payments/verify-upi` (`server.ts`) — in ledger mode checks ledger intent ownership and calls `record_legacy_upi_utr`; it records pending reconciliation only, never settles, preserves UTR immutability/duplicate rejection, and keeps the provider-unavailable fail-closed 503 while mirroring the JSON projection.
- `POST /api/payments/webhook` remains fail-closed (503 unconfigured / 401 unsigned); `POST /api/payments/webhook-settle` remains 410. Neither is a settlement bypass.

**Security properties covered by new endpoint integration tests:**

- Raw-body Razorpay signature validation; missing/forged signatures rejected.
- Mandatory provider event identity; duplicate event replay returns `replayed: true` with no second event/audit row.
- Unknown orders/payments refused; wrong amounts and non-INR currencies refused before durable event rows.
- Payment-to-booking ownership and amount binding; one provider payment cannot settle two intents; stale JSON booking state cannot bypass a ledger-settled booking.
- Atomic ledger settlement with event and audit evidence; append-only ledger triggers remain enforced.
- Late `payment.failed` cannot downgrade verified state; refunds are bounded, replay-safe and do not cancel bookings; capture after refund refused.
- Session ownership checks and UTR replay/duplicate controls.

**No automatic backfill:** existing legacy JSON intents are not silently copied. The ledger tables are empty until an owner-approved backfill; old JSON-mode intents are not visible in explicit postgres mode until that backfill is performed. This is an intentional fail-closed cutover requirement.

## C. Verification (local evidence)

| Check | Result |
|---|---|
| Complete React unit suite (`node tests/run-unit-suite.mjs`) | **1,116 tests: 1,115 passed, 1 skipped, 0 failed** — manifest drift failures resolved; no suppressed tests |
| New legacy ledger endpoint integration (`tests/legacy-payment-ledger-endpoints.e2e.test.mjs`) | **6/6 pass** on disposable PostgreSQL 17.11 |
| Legacy ledger DB integration (`node scripts/no-gcp-legacy-payment-ledger-integration.mjs`) | **13/13 steps pass** |
| Payment regression (`payment-settlement-safety`, `razorpay-sandbox-webhook`) | **pass** (included in full suite and focused run) |
| Service lifecycle integration (`node scripts/no-gcp-service-lifecycle-integration.mjs`) | **1 test / 6 steps pass** |
| Migration-chain integration (`node scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** |
| Gateway Deno suite | **37/37 pass** |
| `deno check` gateway + shared boundary + aligned functions | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** — existing >500 kB chunk warnings remain |
| Manifest verifier + checksum inventory | **PASS** — baseline + 99 migrations, unique versions, SHA-256 match |
| Pending migration validator | **PASS** — all 15 pending files pinned; hosted apply remains unauthorized |

**Unrelated `#pg-search` browser timeout investigation:** `#pg-search` is rendered by the current `PGSectionExperience` (`src/components/PGSectionExperience.tsx`), while the legacy `PGDekhoExperience` uses `#pg-search-input`. Browser harnesses in `tests/pg-browser-e2e.mjs` and `tests/pg-admin-browser-journey.e2e.mjs` wait for `#pg-search`; if the route lands on the legacy/fallback experience or the PG section does not mount, that locator times out. This is separate from the manifest and payment changes; no UI or `#pg-search` code was changed, so it remains a follow-up browser-harness investigation.

## D. Owner approval required / remaining state

- **A30:** owner approval of `20261214120000_service_booking_transition_rpc.sql` (`sha256 be0f409…59b1`).
- **A31:** owner approval of `20261214130000_legacy_payment_ledger_rpc.sql` (`sha256 029eb083…e07bb`).
- **A32:** explicit owner-approved legacy JSON payment-record backfill before enabling `BOS_LEGACY_PAYMENT_LEDGER=postgres` on a target with existing legacy intents.
- **A33:** owner-approved hosted cutover/verification plan for the payment endpoints.
- Live provider credentials/verification, deployment and the remaining route work are unchanged. **Hosted verified remains 0; production remains NO-GO.**

## E. Files changed this milestone (uncommitted)

- `supabase/MIGRATION_MANIFEST.json` — re-pinned to 99 migrations with local review note (owner approval still required).
- `supabase/migrations.sha256` — regenerated inventory for 99 migrations.
- `supabase/tests/validate_pending_production_migrations.sh` — 15 pending files + new SHA pins + legacy transaction boundary.
- `supabase/install_production_migrations.sh` — installer preflight list includes both new migrations.
- `tests/migration-approval-validators-consistency.test.mjs` — reviewed pending count 13 → 15.
- `tests/production-readiness-harness.test.mjs` — installer preflight coverage includes both new migrations.
- `src/server/legacyPaymentLedgerRepository.ts` (new)
- `src/server/platformApi.ts` — explicit ledger mode for create-order, verify and Razorpay webhook; JSON projection mirror; error mapping.
- `server.ts` — explicit ledger mode startup gate and verify-upi ledger path.
- `tests/legacy-payment-ledger-endpoints.e2e.test.mjs` (new)
- `tests/legacy-payment-ledger-contract.test.mjs` — updated to assert endpoint cutover uses exactly one canonical ledger RPC migration.
- `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` — A30/A31 exact hashes and A32/A33 gates.
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md`

---

# P0.4/P0.5 Service, Venue and Class Gateway Route Expansion (2026-12-15, follow-up)

**Status:** locally implemented and verified only; **hosted verified: 0; production NO-GO.** No hosted migration, deployment, DNS, credential change, Pages cutover, commit or push occurred. Existing 99-migration manifest/checksum reconciliation, service lifecycle RPC, stay payment/refund, legacy payment ledger and trusted Edge boundary were preserved.

## A. Route coverage and implemented routes

Coverage is now **107/287 locally implemented and tested**, **6 Movies V1 intentionally disabled**, **174 pending**, **0 hosted verified** (`docs/release/evidence/no-gcp/edge-rpc-coverage.json`). This adds **48 routes** over the previous 59.

### P0.4 services (12 new routes)
- `GET /api/services/bookings`
- `GET /api/services/bookings/:id/tracking`
- `POST /api/services/bookings/:id/tracking/location`
- `GET /api/services/earnings`
- `POST /api/services/bookings/:id/payment-claim`
- `GET /api/services/payment-claims`
- `POST /api/admin/services/payment-claims/:id/decision`
- `POST /api/services/bookings/:id/review`
- `GET /api/services/payment-intents/:id`
- `PUT /api/services/provider/schedule`
- `POST /api/services/provider/blackouts`
- `GET /api/services/provider/credentials`

All use the signed transaction-local JWT profile check, ownership/role checks, RLS-scoped reads, reviewed RPCs where available, and append-only booking/payment audit events for claims and decisions. Provider acceptance/rejection and lifecycle actions continue to use the already-reviewed `service_booking_transition_for_actor` route.

### Service catalog (13 new routes)
- `GET /api/service-catalog`, `GET /api/service-catalog/:id`
- `GET /api/admin/service-catalog`, `GET /api/admin/service-catalog/:id`
- `GET /api/admin/service-catalog/audit`
- `GET /api/admin/service-catalog/verifications`
- `GET /api/admin/service-catalog/credentials`
- `POST /api/admin/service-catalog/credentials/:id/decision`
- `POST /api/admin/service-catalog/documents/:id/decision`
- `POST /api/admin/service-catalog/:id/draft`
- `POST /api/admin/service-catalog/:id/publish`
- `POST /api/admin/service-catalog/:id/rollback`
- `POST /api/admin/service-catalog/:id/enabled`

Public reads use anon/RLS; admin reads use authenticated/RLS; mutations call the existing reviewed `service_catalog_*` RPCs under service_role with the verified admin actor. Provider credential review and document review require the existing admin role and audit reasons/notes.

### P0.5 venues (13 new routes)
- `GET /api/venues/categories`, `GET /api/admin/venues/categories`, `PUT /api/admin/venues/categories/:id`
- `GET /api/venues/:listingId/booking-settings`
- `GET /api/venues/:listingId/calendar`
- `POST /api/venues/:listingId/quote`
- `PUT /api/provider/venues/:listingId/booking-settings`
- `GET /api/provider/venues/:listingId/blocks`
- `POST /api/provider/venues/:listingId/blocks`
- `DELETE /api/provider/venues/:listingId/blocks/:blockId`
- `PUT /api/provider/venues/:listingId/seasonal-rate`
- `GET /api/venue-bookings`
- `GET /api/venues/payment-capabilities`

Uses `venue_admin_save_category`, `venue_owner_save_settings`, `venue_owner_add_block`, `venue_owner_manage_seasonal_rate`, `venue_quote`, `venue_public_calendar`, and RLS-scoped settings/category/block/booking reads. Payment capabilities remain honestly non-live and sandbox-only; no PSP adapter was added.

### P0.5 classes (10 new routes)
- `GET /api/classes/listings/:listingId/batches`
- `POST /api/classes/enrollments`
- `GET /api/classes/enrollments`
- `GET /api/provider/classes/enrollments`
- `GET /api/admin/classes/enrollments`
- `PATCH /api/admin/classes/batches/:id/review`
- `GET /api/provider/classes/batches`
- `GET /api/admin/classes/batches`
- `POST /api/provider/classes/listings/:listingId/batches`
- `PATCH /api/provider/classes/batches/:id`

Uses reviewed `class_enroll`, `class_review_batch`, `class_batch_availability`, transactional batch create/update queries, server-derived roles/ownership, and admin audit reasons. Batch creation always starts in `pending_approval`; only the admin review RPC publishes/rejects.

### Remaining service blockers (not claimed verified)
- `POST /api/services/bookings` creation still needs a reviewed atomic RPC or shared normalization; the Express path uses TypeScript catalog normalization and a multi-step repository transaction. Not ported as a weaker path.
- `POST /api/services/provider/credentials` upsert remains pending: the existing schema grants only SELECT/INSERT to authenticated and no reviewed submit RPC; the Express path relies on a privileged direct upsert. No service-role bypass was introduced.

## B. PG browser harness issue fixed

**Experience alignment:** the PG section renders `#pg-search` for Style 1/old and Style 3; Style 2 mounts `PgDekhoExperience`, whose search input is `#pg-search-input`. The pre-existing uncommitted harness change for `tests/pg-browser-e2e.mjs` was preserved and verified: Style 2 uses `#pg-search-input` and its real Search action; Style 1/3 use `#pg-search` and the real Filters/Under ₹5,000/Clear all controls.

**Additional harness fix:** `tests/pg-browser-journey.e2e.mjs` booked the default same-day move-in, then asserted an unpaid cancellation. Same-day move-ins are intentionally outside the online cancellation window, so the test hit the real `PG_CANCELLATION_CLOSED` policy. The harness now fills a future move-in date and waits for the real inventory response before reserving; no assertion was weakened and no arbitrary timeout was added.

**Browser results:**
- `bash supabase/tests/run_pg_payment_e2e.sh` → **PASS**; PG browser journey **57/57 checks**, cross-engine browser journey **6/6 Chromium checks** (Style 1, Style 2, owner inventory, mobile/tablet/desktop). Firefox/WebKit binaries are not installed and remain reported as BLOCKED, not silently passed.
- `bash supabase/tests/run_pg_admin_e2e.sh` → **PASS**; PG admin browser journey **37/37 checks** in Chromium mobile and desktop. Firefox/WebKit not installed (BLOCKED).
- No `#pg-search` timeout occurred; current React UI behavior was preserved.

## C. Verification evidence

| Check | Result |
|---|---|
| New P0 route disposable PostgreSQL 17.11 integration (`node scripts/no-gcp-p0-routes-integration.mjs`) | **1 test / 4 steps pass** covering service, catalog, venue and class route groups |
| Full React unit suite (`node tests/run-unit-suite.mjs`) | **1,116 tests: 1,115 passed, 1 skipped, 0 failed** |
| Gateway Deno suite (`deno test --allow-env supabase/functions/api-gateway/gateway.test.ts`) | **37/37 pass** |
| Migration-chain integration (`node scripts/no-gcp-edge-integration.mjs`) | **1/1 pass** |
| Service lifecycle integration (`node scripts/no-gcp-service-lifecycle-integration.mjs`) | **1 test / 6 steps pass** |
| Legacy payment ledger integration (`node scripts/no-gcp-legacy-payment-ledger-integration.mjs`) | **13/13 steps pass** |
| PG payment E2E + browser journeys | **PASS** — phase1 59/59, phase2 5/5, browser 57/57, cross-engine 6/6 Chromium |
| PG admin E2E + browser journey | **PASS** — admin browser 37/37 Chromium mobile/desktop; Razorpay phase 21/21 |
| Node/Pages/Edge contracts | **16/16 pass** |
| `deno check` gateway + shared boundary | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** — existing chunk-size warnings remain |
| Migration manifest / checksum inventory | **PASS** — baseline + 99 migrations, 99/99 checksums |
| Pending migration validator | **PASS** — 15 pending files pinned; hosted apply remains unauthorized |

## D. Files changed this milestone (uncommitted)

- `supabase/functions/api-gateway/handler.ts` — 48 new routes, handlers, route table, error mapping, RLS-scoped reads and reviewed RPC dispatch.
- `supabase/functions/api-gateway/gateway.test.ts` — route inventory expectation updated to 107; all 37 tests pass.
- `supabase/functions/api-gateway/p0-routes.integration.test.ts` (new) — disposable PostgreSQL integration for the new service/catalog/venue/class route groups.
- `scripts/no-gcp-p0-routes-integration.mjs` (new) — disposable PostgreSQL runner.
- `tests/no-gcp-edge-gateway-contract.test.mjs` — implemented route count updated to 107.
- `tests/pg-browser-journey.e2e.mjs` — future move-in date before reservation so cancellation asserts the real policy.
- `tests/pg-browser-e2e.mjs` — preserved existing uncommitted Style 2 `#pg-search-input` alignment; no further edit this milestone.
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json` — regenerated: 107/287 implemented, 6 disabled, 174 pending, 0 hosted.
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md`

## E. Remaining route counts and approvals

- **287 total; 107 locally implemented/verified; 6 Movies V1 intentionally disabled; 174 pending; 0 hosted verified.**
- No new migrations were created and manifest/checksum pins were not altered this milestone.
- **A30–A33 approvals remain outstanding** (service transition RPC, legacy payment ledger RPC, explicit legacy backfill, hosted payment endpoint cutover). No hosted migration, deployment or production enablement occurred. **Production remains NO-GO.**

---

# Phase 2.1 — Route Reconciliation and Route-Level Evidence Closure (2026-12-15)

**Status:** reconciliation complete; no new routes implemented; **hosted verified: 0; production NO-GO.** Working tree preserves all owner and prior-milestone changes.

## A. Exact previous/current route-set comparison

Baseline commit inspected: `94e0cf6`.

| Set | Previous (`HEAD 94e0cf6`) | Current working tree | Delta |
|---|---:|---:|---:|
| Implemented routes | 59 | 107 | **+48** |
| Registered `ROUTES` dispatch entries | 55 | 103 | +48 |
| Health routes handled before dispatch | 4 | 4 | 0 |
| Removed routes | — | 0 | 0 |
| Replaced/renamed routes | — | 0 | 0 |
| Duplicate method+path registrations | — | 0 | 0 |
| Intentionally disabled Movies V1 | 6 | 6 | 0 |
| Pending routes | 222 | 174 | **−48** |
| Hosted verified | 0 | 0 | 0 |

The four health routes (`GET /api/health`, `GET /api/health/live`, `GET /api/live`, `GET /api/ready`) are intercepted by `healthResponse` before the `ROUTES` loop; they remain part of `IMPLEMENTED_ROUTES`, which explains **103 registered route entries + 4 pre-dispatch health routes = 107**.

**Mathematical reconciliation:**

```text
59 previous implemented routes + 48 genuinely new unique routes = 107 current implemented routes
222 previous pending routes − 48 newly implemented unique routes = 174 current pending routes
107 implemented + 6 intentionally disabled + 174 pending = 287 total route-map entries
```

The earlier message's “previous 107” is the final count **after** the 48 additions, not a separate pre-addition baseline. Adding 48 again would be double-counting; the verified difference is **59 → 107**, not **107 → 155**.

**New route breakdown (all 48 unique, none previously registered):**

- Services: **12** routes (booking list/tracking/earnings/claims/review/payment-intent/provider schedule/blackouts/provider credential read).
- Service catalog: **13** routes (public catalog reads, admin catalog reads, credential/document review, draft/publish/rollback/enable).
- Venues: **13** routes (categories, public/provider settings, calendar, quote, blocks, seasonal rate, booking list, payment capabilities).
- Classes: **10** routes (public batches, enrollment create/list, admin review, provider/admin batch management).

The previous report's service-catalog heading was corrected from 14 to **13**; the group totals are `12 + 13 + 13 + 10 = 48`.

Full per-route comparison and evidence are recorded in:

- `docs/release/evidence/no-gcp/p0-route-evidence.json`
- `docs/release/evidence/no-gcp/P0_ROUTE_EVIDENCE_MATRIX_20261215.md`

## B. Route-level verification added

The existing `p0-routes.integration.test.ts` positive steps already exercised all 48 routes. This phase added route-level negative and authorization evidence rather than new route code:

- **Positive route coverage:** all 48 routes are invoked against disposable PostgreSQL 17.11 with real transaction-local JWT claims, RLS roles and reviewed RPC/transaction boundaries.
- **Unauthenticated negative contracts:** **40** protected routes each asserted to return **401** without a session.
- **Public negative contracts:** all **8** public routes asserted for invalid public use:
  - unknown catalog/category/listing → 404,
  - invalid calendar/quote input → 400,
  - wrong HTTP method on public paths → 405.
- **Role-denial contracts:** **33** wrong-role checks across service/provider/admin boundaries → 403.
- **Ownership/RLS negative contracts:** cross-customer/cross-provider assertions for service booking lists, tracking, claims, reviews, payment-intent lookup, provider credentials, venue settings/blocks/seasonal rates/booking visibility, and class batch/enrollment scoping. Also verified that a pending class batch is not publicly visible before admin review.
- **Mutation boundary checks:** all 48 new routes have their reviewed RPC or transaction boundary recorded in the evidence matrix; no route uses a browser-supplied role, owner, amount, payment status, or client-derived authority.

**Insufficient-evidence routes:** after this closure, **none of the 48 reported additions remain insufficient** for the route-level criteria; all 48 are locally verified. No new route was promoted without positive and negative evidence. The two previously documented implementation gaps remain **pending, not verified**:

1. `POST /api/services/bookings` — complex service-catalog normalization and multi-step booking creation need a reviewed atomic RPC; not added as a weaker gateway path.
2. `POST /api/services/provider/credentials` — current schema grants only authenticated SELECT/INSERT and has no reviewed submit/upsert RPC; not implemented via a privileged bypass.

## C. Coverage manifest and test results

Coverage regenerated from the current registered route set:

```text
287 total; 107 locally implemented/locally verified; 6 intentionally disabled; 174 pending; 0 hosted verified
```

Final verification:

| Check | Result |
|---|---|
| P0 route disposable PostgreSQL integration | **1 test / 5 steps pass** — positive + auth/role/public/ownership negatives |
| Full React unit suite | **1,116 tests: 1,115 passed, 1 skipped, 0 failed** |
| Gateway Deno suite | **37/37 pass** |
| Migration-chain integration | **1/1 pass** |
| Service lifecycle integration | **1 test / 6 steps pass** |
| Legacy payment ledger integration | **13/13 steps pass** |
| Node/Pages/Edge contracts | **8/8 pass** in the contract subset; full prior contract set remains pass |
| `deno check` gateway + shared boundary | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** — existing chunk-size warnings remain |
| Migration manifest / checksums | **PASS** — baseline + 99 migrations, 99/99 checksums |
| Pending migration validator | **PASS** — 15 pending files pinned; hosted apply remains unauthorized |

PG browser journeys were not changed or rerun in this reconciliation phase; the last recorded local evidence remains the prior pass (PG browser journey 57/57, cross-engine Chromium 6/6, admin browser 37/37, with Firefox/WebKit unavailable and reported as BLOCKED).

## D. Files changed this phase (uncommitted)

- `supabase/functions/api-gateway/p0-routes.integration.test.ts` — added route-level authentication, role, public-validation and ownership/RLS negative contracts; positive route coverage preserved.
- `supabase/functions/api-gateway/handler.ts` — `venueQuote` input validation added before the RPC so malformed public quotes return `400 INVALID_VENUE_QUOTE` rather than a database cast error; no route added and no authorization weakened.
- `docs/release/evidence/no-gcp/p0-route-evidence.json` (new) — per-route evidence matrix for all 48 additions.
- `docs/release/evidence/no-gcp/P0_ROUTE_EVIDENCE_MATRIX_20261215.md` (new) — human-readable route matrix.
- `docs/release/evidence/no-gcp/edge-rpc-coverage.json` — regenerated from the current route set.
- `docs/release/BOOKOURSPACE_NO_GCP_EDGE_RPC_IMPLEMENTATION_REPORT.md` — reconciliation and evidence report; corrected service-catalog group count.

## E. Final blockers / approvals

- No new migrations, grants or route implementations were added.
- **A30–A33 approvals remain outstanding**; no hosted migration, deployment, DNS, credential change, Pages cutover, commit or push occurred.
- **Hosted verified remains 0. Production remains NO-GO.**

## P0.6 — First safe Stay/PG read-only routes (2026-12-15)

Three routes were added after route-specific security review; no mutation, payment, inventory write, migration or grant was introduced:

| Route | Boundary | Evidence |
|---|---|---|
| `GET /api/stays/:listingId/calendar` | Anonymous transaction invoking reviewed `stay_night_calendar`; bounded date validation and public listing checks remain in PostgreSQL | Gateway unit + disposable PostgreSQL invalid-range/missing-listing checks |
| `GET /api/stays/:listingId/reviews` | Anonymous RLS-scoped read, published rows only, bounded result set | Gateway unit + disposable PostgreSQL empty-result check |
| `GET /api/pg/payment-capabilities` | Read-only environment projection; live settlement remains disabled without reconciliation | Gateway unit + disposable PostgreSQL wrapper execution |

The PG inventory read, stay room-types, stay search and stay quote routes remain pending because they need additional route-specific public/owner data-boundary evidence. The current manifest is **287 total, 110 locally implemented and verified, 171 pending, 6 intentionally disabled, 0 hosted verified**. The P0 evidence matrix records 51 routes including these three additions.

Focused verification: gateway **40/40 pass**; P0 disposable PostgreSQL integration **1 test / 6 steps pass**; `deno check` and Edge contract tests pass. Existing PG browser wrapper code was not modified.

## P0.10 — Stay lifecycle fixture repair and room-type read (2026-12-15)

The disposable fixture previously inserted an approved stay directly and was rejected by `guard_stay_listing_lifecycle()` with `STAY_LIFECYCLE_PROTECTED`. The fixture now uses `create_stay_owner_draft`, creates room/unit inventory, saves required documents, submits for review, and calls `review_stay_listing(..., 'approve', ...)` as the Super Admin. No production lifecycle rule was changed.

`GET /api/stays/:listingId/room-types` was added as a read-only Edge route. It uses an anon/authenticated transaction, requires the existing published/verified/approved listing boundary, and projects only `id`, `name`, `base_price_paise`, `max_adults`, `max_children`, and `amenities`.

Evidence: gateway **41/41 pass**; disposable PostgreSQL P0 integration **1 test / 7 steps pass**, including the lifecycle-created listing and P0.8 room-type assertions; `tsx --test tests/stay-postgres-runtime.test.mjs` **18/18 pass**; `deno check` pass. Coverage is now **287 total, 111 locally implemented and verified, 170 pending, 6 intentionally disabled, 0 hosted verified**. Production remains NO-GO.

## P0.11 — Bounded Stay Search Edge read (2026-12-15)

Added `GET /api/stays/search` using a bounded Edge contract: destination, check-in/check-out, guests, sort and pagination. The handler uses authenticated/anonymous transaction context, the approved listing/public-provider gate, scalar `stay_availability` counts, room-type-derived paise pricing, a maximum page size of 48 and an explicit public response allowlist. No service-role access, migration, grant or mutation was introduced.

Evidence: gateway **42/42 pass**; disposable PostgreSQL P0 integration **1 test / 10 steps pass**, including approved visibility, capacity filtering, scalar availability, pricing, pagination and six concurrent searches; Edge contract suite **4/4 pass**; `deno check` pass. Coverage is now **287 total, 112 locally implemented and verified, 169 pending, 6 intentionally disabled, 0 hosted verified**.
