# PHASE 52C.19 — Deployment report

Date: 2026-12-01 (UTC)

## Cloud Run investigation

Active gcloud account: `monapatisravya28@gmail.com`.

Accessible projects: `bookmyspace-42c8e`, `gen-lang-client-0546443421`, `numeric-pilot-455916-n2`, plus three “My First Project” IDs. None listed a `bookourspace-api` service.

`gcloud run services list` against those projects returned `SERVICE_DISABLED` for `run.googleapis.com`. The Cloud Run Admin API was **not** enabled (would be a paid/API-activation action on unidentified projects).

**Result: BLOCKED.** The correct GCP project for `bookourspace-api` in `asia-south1` is not visible to this account. No image, revision, IAM, domain, or Secret Manager verification was possible. No deploy was attempted.

Prepared-but-not-deployed tree remains `deploy/cloudrun/` (minScale 0, maxScale 2, health checks, Secret Manager names). Canonical `APP_URL` is still unknown (`status.url` not fetched).

## Application / backend verification in this phase

Verified by live hosted metadata and local unit tests, not by a production HTTP deploy:

| Area | Evidence | Status |
|---|---|---|
| Auth configuration (code) | Production guard + client resolver lock | PASS (unit) |
| Hosted Auth population | 8 users, Google+email | REVIEW before launch |
| Listings / inventory | Hosted listings = 0 | Empty catalogue |
| Booking / payments / webhooks / refunds | No production HTTP host; Razorpay live keys not in local env | BLOCKED on deploy |
| Email | Resend send gates off (`RESEND_SEND_ENABLED=0`, billing unconfirmed) | NO-GO for prod mail |
| Media | One tagged test asset; buckets private | Test data remains |
| Legal pages | `LegalPolicies` is wired in `App.tsx` as a **draft** (“must be completed… before publication”) | NO-GO for legal publish |
| Edge Functions | Management API `[]` | None to verify |

## Native / HTTPS

`VITE_NATIVE_API_ORIGIN` remains empty until a verified Cloud Run URL exists. Native production bake stays blocked.
