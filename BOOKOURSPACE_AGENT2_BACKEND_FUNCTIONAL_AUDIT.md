# BOOKOURSPACE AGENT 2 — Backend functional audit

Date: 2026-11-30  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`  
Scope: `server.ts`, `src/server/*`, related SQL. No hosted writes.

**Overall:** Stays / PG / Venues / Services / Classes money paths fail closed more often than they fail open. Production completeness is uneven. Movies are discovery-only. Several adapters are unfinished.

The truncated deliverable name `BOOKOURSPACE_AGENT2_BACKEND_FUNCTIONAL_A` is this file.

---

## Verdict by area

| Area | Verdict | Why |
|---|---|---|
| Booking & inventory | **PASS** stays/PG/venues/services/classes; **FAIL** movie ticket sales | Postgres RPCs hold inventory. Movies V1 is `410 MOVIES_V1_DISPLAY_ONLY`. |
| Payment & refund | **PASS** fail-closed with unfinished adapters | Razorpay/UPI/sandbox gated. UTR/screenshot never settles. |
| Server-side pricing | **PASS** Postgres modules; **FAIL** JSON `/api/bookings/atomic` | JSON `pay_later` stores `body.totalAmount` (production JSON store 503). |
| Owner & customer | **PASS** with policy defects | Stay cancel quote vs Stay admin refund disagree. Services have no hours table. |
| Validation / concurrency | **PASS** after local webhook fix | Auth, UUID, idempotency, `FOR UPDATE`, 409. Raw-body fallback removed. |
| Unfinished production | **FAIL** completeness | No general fail-open on money. Classes/venues/movies lack live PSP. |

---

## 1. Booking and inventory

**Stays.** Quote `GET /api/stays/:listingId/quote` → `stay_price_quote`. Checkout `POST /api/stays/checkout` → `create_stay_checkout` (idempotency ≥ 8). Cancel `stay_cancel_booking`. Demo inventory only if `NODE_ENV !== 'production'` and `BOS_STAY_ALLOW_DEMO_BOOKING=1`.

**PG.** `pg_create_booking`; beds under SQL exclusion; `23505` → `IDEMPOTENCY_CONFLICT`.

**Venues.** Default production path `pay_at_venue`. Online `razorpay`/`upi` only when `NODE_ENV==='test'` and `BOS_VENUE_PAYMENT_SANDBOX=1` with secret ≥ 16.

**Services.** Amount from listing/category, not client. Slot uniqueness `uniq_service_booking_active_slot` → 409. GPS/OTP/delivery routes exist.

**Classes.** Fee from batch `online_fee`/`offline_fee`. `paymentMode=online` always `ONLINE_PAYMENT_PROVIDER_NOT_CONFIGURED`. Live enrollments are `pay_at_institute` or `free`.

**Movies.** Showtimes only. Atomic movie booking `410`. JSON cancel remains for leftover local-store bookings and only for `pay_later`.

Local validation: 64 stay functional checks, two-guest concurrency with `SEAT_TAKEN_BY_ANOTHER_GUEST`, classes 26 SQL + HTTP enroll/cancel, venue concurrency, PG inventory — all PASS on disposable PG.

---

## 2. Payment and refund

Already safe:

- `TRUSTED_PAYMENT_PROVIDER_CONFIGURED = false`. Generic `POST /api/payments/create-intent` is 503. `webhook-settle` is 410.
- UTR submit records reconciliation with `verified: false`.
- Stay sandbox requires `BOS_PAYMENT_SANDBOX=1`, non-production, secret ≥ 16.
- Stay live keys require webhook secret (`stayRazorpayReady`).
- Pay after service: `payment_status='pay_later'`; host collect sets `collected_offline`, not `verified`.
- Production JSON stores throw.

Locally fixed this session:

1. **PG live Razorpay** now refuses order creation unless `pgRazorpayReady` (test key, sandbox, or webhook secret ≥ 16). Capabilities advertise Razorpay only with sandbox or webhook.
2. **Services `/api/services/payment-config`** reports `razorpay.configured: false` (no live order/webhook adapter).
3. **Stay and PG webhooks** return `RAW_WEBHOOK_BODY_REQUIRED` when `req.rawBody` is missing. No `JSON.stringify` re-hash.
4. **Service provider transactions** `SET LOCAL ROLE service_role` and JWT claims, matching Stays. `settle_service_payment` / `refund_service_payment` are `service_role` only.

Remaining unfinished:

- Classes: no PSP; cancel is a quote.
- Venues: `VERIFIED_ONLINE_PAYMENT_UNAVAILABLE` in production.
- Movies: paid JSON cancel `REFUND_PROVIDER_NOT_CONFIGURED`.
- Stay sandbox `fetchStayRazorpayPayment` returns `amount: 0` (checkout verify uses DB amount for `pay_sandbox_`).
- Stay **admin** refund (`POST /api/payments/intents/:intentId/refund`) still uses hardcoded 48/24/0 hours and ignores listing `cancellation_policy`. Aligning that to `stay_cancel_booking` is a product change; legal copy now discloses the split.
- `/api/bookings/cancellation-quote` still reads the JSON store (`LATE_CANCELLATION_50_PERCENT`), not module RPCs.
- `sendTransactionalEmail` is not called from booking confirmation (see email report).

---

## 3. Server-side pricing vs client amounts

Postgres modules compute paise in SQL or from listing rows:

- Stays: client amount never used; Razorpay order from `stay_price_quote`.
- PG: `bookings.total_paise`.
- Venues: `venue_quote`.
- Classes: batch fee.
- Services: `computeServiceBookingAmount`.

JSON atomic `pay_later` still stores `Number(body.totalAmount) || 0`. Production hits `assertJsonStoreAllowed` and 503s. Local `BOS_ENABLE_LOCAL_JSON_COMPATIBILITY=1` would still accept client totals.

---

## 4. Owner and customer workflows

| Module | Customer | Owner | Admin | Notes |
|---|---|---|---|---|
| Stays | checkout, cancel quote | approve, cancel, check-in/out, collect PAS | refund intent | paid cancel **releases inventory** immediately |
| PG | book, pay, cancel | owner actions, claim | super_admin waive/refund | paid cancel **holds bed** until refund |
| Venues | book, cancel, dispute | accept/reject/complete | resolve | refund_pending only |
| Services | book; cancel if requested/accepted | accept/reject/start/complete | sandbox refund | no dispute table |
| Classes | enroll, cancel quote | roster, pause | review batch | no money movement |
| Movies | unpaid JSON cancel | provider cancel if owner | admin cancel | discovery-only live |

---

## 5. Validation, errors, concurrency, idempotency

- Google + UUID session on money routes (`authProvider === 'google'` for stays actor).
- Idempotency: stays ≥ 8; PG 8–128; services ≥ 8; classes UUID; venues UUID.
- Seat/slot: PG exclusion, venue `23P01`, service unique slot, stay `INSUFFICIENT_AVAILABILITY`.
- Stay refund `for update of pi`.
- Timing-safe HMAC.
- Express `verify` captures `rawBody` in `server.ts`. Handlers now fail closed if it is absent.

---

## 6. Refund windows actually encoded

Times at **12:00 Asia/Kolkata** on stay/PG check-in unless noted. Builder `refundWindowDays: 7` is unused by engines.

**Stays cancel quote** (`stay_cancel_booking`): host `cancellation_policy` ∈ {flexible, moderate, strict, non_refundable}, `cancellation_free_hours` default 48 (0–720).

| Policy | Window | Refund |
|---|---|---|
| non_refundable | any | 0% |
| flexible | ≥ free hours (default 48) | 100%; else 0% |
| strict | ≥ 168h / ≥ 48h / else | 100% / 50% / 0% |
| moderate (default) | ≥ free hours / ≥ 24h / else | 100% / 50% / 0% |

**Stays admin refund:** ≥48h 100%, ≥24h 50%, else 0. Ignores listing policy.

**PG:** cannot cancel on/after move-in; paid ≥48h 100%, ≥24h 50%, else 0; inventory held until refund.

**Classes:** ≥48h 100% `FREE_CANCELLATION_48H`; ≥24h 75% `STANDARD_CANCELLATION_24H`; >0 50% `LATE_CANCELLATION_UNDER_24H`; ≤0 0% `CANCELLATION_WINDOW_CLOSED`.

**Venues:** default `{"free_cancel_hours":48,"refund_percent":100}`. No 50% band.

**Services:** cancel only from requested/accepted. No hours table. Production refund 503.

---

## 7. Local corrections applied

| File | Change |
|---|---|
| `src/server/pgPaymentsApi.ts` | `pgRazorpayReady`; live orders need webhook |
| `src/server/pgAdminApi.ts` | raw webhook body required |
| `src/server/stayPayments.ts` | raw webhook body required |
| `src/server/serviceCommerceApi.ts` | `SET LOCAL ROLE service_role` on provider txs |
| `src/server/serviceBookingApi.ts` | do not advertise Razorpay |
| `tests/pg-razorpay-ready.test.mjs` | new |

Not changed (product, not a silent fix): Stay admin 48/24 table; Stay paid-cancel inventory release vs PG hold; JSON atomic client totals; wiring mail into checkout.

---

## 8. Owner-gated (do not do here)

- Mumbai apply of money RPCs
- Live Razorpay keys + webhook secret
- Classes/Venue/Movies PSP
- Production service refunds
- Dedicated production Supabase project
