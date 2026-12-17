# Phase 4 payments evidence (fail-closed + stay intent read)

Captured UTC: `2026-12-15T08:50:12Z`  
Scope: local confirmation only. No Razorpay live API calls, no real payments, no key values printed, no commits, no migration edits, no Edge route additions, `handler.ts` not edited.

## 1. Provider preflight (`node scripts/provider-config-preflight.mjs`)

Offline, secret-free. Statuses only:

| Provider | Status |
|---|---|
| razorpay | NOT_CONFIGURED |
| google-oauth | NOT_CONFIGURED |
| google-maps | NOT_CONFIGURED |
| transactional-email | PASS |

Summary: `PASS=1 FAIL=0 BLOCKED=0 NOT_CONFIGURED=3` (exit 0).

Razorpay is not configured in this workspace, so live checkout must remain closed. Production offering still requires keys plus webhook secret (`stayRazorpayReady`).

## 2. Focused tests

Command:

```
npx tsx --test \
  tests/stay-razorpay-signature.test.mjs \
  tests/payment-settlement-safety.test.mjs \
  tests/refund-claim-amount-bounds.test.mjs \
  tests/stay-payment-status.test.mjs \
  tests/legacy-payment-ledger-contract.test.mjs
```

Totals: **35 tests, 14 pass, 16 fail, 5 skipped.**

### Passed (fail-closed / contract / presentation)

- `legacy-payment-ledger-contract.test.mjs`: additive owner-gated ledger; event identity/ownership/amount/currency/replay/append-only; RPCs `search_path`/definer-only; payment endpoints use ledger RPCs only in explicit postgres mode.
- `stay-razorpay-signature.test.mjs`: webhook HMAC over raw body; checkout HMAC covers `order_id|payment_id`; production Stays Razorpay offered only with keys **plus** webhook secret; test keys refused in production.
- `stay-payment-status.test.mjs`: Razorpay Test Mode recognized without claiming paid; absent/failed/unavailable/database-unready capabilities rejected; `pending` / `pending_verification` unpaid; processing unpaid; failed/expired/refunded non-success; **only `verified` presents payment success**; Pay at Hotel remains a separate option.

### Skipped (no local PostgreSQL URL)

`tests/refund-claim-amount-bounds.test.mjs` uses `test.skip` when `BOS_LISTINGS_DATABASE_URL` is unset:

- dispute cannot approve more than collected amount
- dispute may approve a refund within collected amount
- offline payment claim cannot exceed booking total
- offline payment claim within booking total is accepted

One additional skip in `payment-settlement-safety.test.mjs`: administrator listing review is PostgreSQL-only.

### Failed (environment, not a live payment)

All **16** failures are `payment-settlement-safety.test.mjs` cases that spawn `server.ts`. The child process exited before listen:

- `[postgres] startup connectivity check failed: ECONNREFUSED`
- `[server] startup failed: BOS_LISTINGS_DATABASE_UNAVAILABLE`

Live Supabase is disabled; no local listings database. The process **fail-closes** instead of serving unverified payment APIs. Isolated JSON-store assertions (UTR pending, no client-flag bypass, movies paid/pay-later refused) were **not re-executed** in this workspace because the server no longer starts without PostgreSQL.

## 3. Stay intent read (frontend uses implemented Edge GET)

`src/lib/stayCheckoutClient.ts` `fetchStayIntent` calls **GET** `/api/payments/intents/:intentId` (id URL-encoded). It does not call `/api/services/payment-intents/:id`.

```ts
export function fetchStayIntent(intentId: string): Promise<StayIntentStatus | ApiFailure> {
  return request<StayIntentStatus>(`/api/payments/intents/${encodeURIComponent(intentId)}`);
}
```

That route is registered on Edge (`supabase/functions/api-gateway/handler.ts` allowlist includes `GET /api/payments/intents/:intentId`). Gateway tests cover owner/admin scope, 401 anonymous, 404 other-user, and `paid: true` only when status is `verified` (or `refunded` after a verified capture). `handler.ts` was not modified in this pass.

`src/lib/edgeFrontendContracts.ts` **does not** list `GET /api/payments/intents/:intentId` as a backend dependency (already removed; implemented locally). `tests/frontend-edge-api-integration.test.mjs` asserts the key is absent. Remaining handoff entries were left unchanged; no API fields invented.

## 4. UPI screenshot is never treated as paid

`src/lib/stayPaymentStatus.ts` has **no screenshot / UTR / client-proof branch**. Presentation:

| Input | Result |
|---|---|
| `verified` and online available | `state: 'verified'` |
| `verified` but online unavailable | `unavailable` (not paid) |
| `processing` or `verificationInProgress` | processing; booking remains unpaid |
| `created`, `pending`, `pending_verification`, empty | pending unpaid |
| `failed` / `expired` / `refunded` | failed; not marked / not considered paid |
| anything else | pending unpaid |

Existing tests in `tests/stay-payment-status.test.mjs` lock that mapping. Checkout copy (`StayCheckoutPanel`) states Verified UPI is confirmed only after provider settlement, **never from a screenshot or UTR**.

## 5. Payment options remain on capabilities types

`StayPaymentCapabilities` still exposes Direct UPI, Pay After Service, and Razorpay:

- `upi: boolean` (plus `upiQr` / `upiSandbox` / `upiViaCheckout`)
- `payAfterService: boolean`
- `razorpay?: boolean`

Checkout/request unions remain `'upi' | 'pay_after_service' | 'razorpay'` on `StayCheckoutResult`, `createStayCheckout`, and `createStayRequest`. UI still offers Verified UPI, Razorpay, and Pay at Hotel (`pay_after_service`).

## Verdict

| Check | Result |
|---|---|
| Provider preflight (no secrets) | razorpay/google-oauth/google-maps **NOT_CONFIGURED**; transactional-email **PASS** |
| Signature / status / ledger tests | **PASS** |
| Refund amount-bound tests | **SKIP** (no `BOS_LISTINGS_DATABASE_URL`) |
| Isolated settlement-safety HTTP tests | **FAIL to start** — postgres refuse / `BOS_LISTINGS_DATABASE_UNAVAILABLE` (fail-closed; not live-verified here) |
| Frontend stay intent GET | **Confirmed** against implemented Edge GET |
| Contracts GET intent handoff | **Absent** (implemented; not re-added) |
| Screenshot as paid | **Never** in `stayPaymentStatus.ts` + tests |
| UPI / Pay After Service / Razorpay types | **Retained** |

Live Razorpay settlement was not exercised. Re-run `payment-settlement-safety.test.mjs` and `refund-claim-amount-bounds.test.mjs` only against a disposable local PostgreSQL with no live provider keys.
