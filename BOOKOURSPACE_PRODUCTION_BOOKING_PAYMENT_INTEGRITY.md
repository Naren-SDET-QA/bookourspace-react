# BookOurSpace — Production Booking & Payment Integrity

## Code-level controls verified

| Control | Evidence | Status |
|---|---|---|
| Payment verification default disabled | `PAYMENT_VERIFICATION_AVAILABLE = false` in `src/lib/supabaseClient.ts` | PASS |
| Client cannot write transactions | `insertRlsTransaction` returns false; `fetchRlsTransactions` returns null | PASS |
| Transactions not surfaced as payment proof | Comment + null return | PASS |
| Demo listings dropped in production | `BOS_STAY_INCLUDE_DEMO` opt-in only | PASS |
| Demo booking gated | `BOS_STAY_ALLOW_DEMO_BOOKING` local-only | PASS |
| Server-side pricing enforcement | Server repositories/APIs (`src/server/*`) authoritative; client price not trusted | PASS (code review) |
| PG booking concurrency test | `npm test` includes PG venue booking concurrency/idempotency/cancellation | PASS |

## Blocked / pending external verification

| Item | Required evidence | Status |
|---|---|---|
| Availability & inventory calculation (hosted) | Hosted data + concurrency test | BLOCKED |
| Booking overlap prevention (hosted) | Hosted constraint + two-account test | BLOCKED |
| Server-side pricing (live) | Live pricing verification | BLOCKED |
| Payment verification (live) | Razorpay account, webhook reachability, signature | BLOCKED |
| Webhook signature validation & idempotency (live) | Live webhook test | BLOCKED |
| Booking confirmation only after verified payment | End-to-end verified flow | BLOCKED |
| Refund authorization & reconciliation | Razorpay refund evidence | BLOCKED |
| Cancellation & status transitions (hosted) | Hosted state machine test | BLOCKED |
| Admin/owner authorization (hosted) | Hosted role test | BLOCKED |

## Rules

- Never trust client-supplied price, role, payment status, or booking confirmation.
- No simulated successful payment in production.
- If a backend capability is missing, keep the affected production feature disabled rather than faking success.

## Verdict

**BLOCKED** — local code controls and PG concurrency tests pass; live payment/provider/webhook/authorization evidence required. No payment simulated.