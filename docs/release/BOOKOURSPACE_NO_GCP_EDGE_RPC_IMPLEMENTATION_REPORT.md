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
