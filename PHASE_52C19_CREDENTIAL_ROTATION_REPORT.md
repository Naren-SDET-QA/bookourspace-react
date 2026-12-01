# PHASE 52C.19 — Credential rotation report

Date: 2026-12-01 (UTC)
Rule: no secret values in this file.

## What was rotated or isolated in this phase

| Secret | Action | Result |
|---|---|---|
| Hosted Supabase URL / project ID in `.env.local` | Removed; replaced with loopback `local` | DONE |
| Hosted publishable/anon key in `.env.local` | Replaced with `.env.example` placeholder | DONE (local client disabled until a local key is issued) |
| `SUPABASE_SECRET_KEY` / service-role in `.env.local` | Removed from the local file | DONE |
| `cli_login_postgres` password | Expired 2026-11-29; DROP blocked | PARTIAL (see LOGIN report) |
| Unit-test process env | Hosted URLs/secrets stripped by `tests/run-unit-suite.mjs` | DONE |

## What was **not** rotated (blocked, not fabricated)

| Secret | Why it was not rotated | Owner action |
|---|---|---|
| Hosted database password | Rotation would break Keychain `bos-production-backup`, any Cloud Run secret, and dashboard clients until every consumer is updated. Cloud Run project was not identified. | Dashboard → Database → reset password, then update Keychain and Secret Manager in one window |
| Supabase secret / service-role keys | Hosted dashboard only; not rotated here | Rotate in dashboard; store in Secret Manager `supabase-secret-key`; never `VITE_` |
| Razorpay live key/secret/webhook | Not present in `.env.local`. Keychain item is **BookOurSpace Razorpay Test** | If any live key was ever pasted into chat/logs, rotate in Razorpay dashboard. Keep test keys for local |
| Resend / Gmail | Local `.env.local` still holds a Resend key for dev test mail (`RESEND_SEND_ENABLED=0`) | Rotate if that key was exposed; keep send gates off until billing is confirmed |
| WhatsApp / Evolution | Local development credentials remain in `.env.local` | Rotate Meta token if exposed; Evolution is loopback-only |
| Google OAuth client secret | Lives in hosted Supabase Auth provider settings, not Vite | Rotate in Google Cloud + Supabase Auth if LOGIN/CLI incident scope is treated as broader compromise |
| Google Cloud deploy credentials | Active gcloud account `monapatisravya28@gmail.com` has BookMySpace projects, not a verified `bookourspace-api` project | Sign in as the BookOurSpace GCP owner before any deploy or Secret Manager write |

## Storage of production secrets

Intended store: Google Secret Manager (`bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key`) as documented in `deploy/cloudrun`. That store was **not** updated: the Cloud Run project was not identified, and enabling Cloud Run APIs on unrelated projects was refused.

`.env.example` contains names and placeholders only.

## LOGIN incident overlap

The leaked CLI dump password is not the database password. Database password rotation remains recommended as defence in depth because earlier sessions recorded unrotated exposed DB passwords, but it is an owner dashboard action.
