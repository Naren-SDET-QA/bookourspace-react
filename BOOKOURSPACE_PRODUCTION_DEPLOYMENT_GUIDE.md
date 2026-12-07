# BookOurSpace — Production Deployment Guide (prepared, not executed)

**Date:** 2026-11-25
**Status:** package and runbook only. **Nothing in this document has been executed against a hosted or production environment.**

---

## 1. Build artefact

```
npm ci                 # lockfile is package-lock.json (bun.lock also present)
npm run lint           # = tsc --noEmit
npm run build          # = vite build → dist/
```

Verified in this mission: `npm run lint` exit 0, `npm run build` exit 0 (Vite 8, ~1 s, warning only about chunks > 500 kB).

Deploy `dist/` behind the Node/Express runtime in `server.ts` (`npm start`), which serves the API and the built SPA. Alternative: any static host for `dist/` plus the API service; the app requires the API for auth, listings and bookings.

## 2. Environment variable **names** (values stay in the owner's secret store)

Server-side:

```
APP_URL
BOS_LISTINGS_DATABASE_URL            # authoritative PostgreSQL connection
BOS_SERVER_HMAC_SECRET
BOS_BOOKING_QR_SECRET
BOS_STRICT_PRODUCTION_MODE
BOS_ALLOW_REMOTE_DEVELOPMENT_DATABASE
BOS_NATIVE_APP_ORIGINS
BOS_PAYMENT_SANDBOX
BOS_PAYMENT_SANDBOX_SECRET
BOS_CINEMA_POS_KEY
CINEMA_POS_API_URL
NPCI_LIVE_WEBHOOK_SECRET
PSP_REFUND_API_URL
RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET
SUPABASE_SECRET_KEY                  # server only — never in VITE_*
GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
GOOGLE_MAPS_PLACES_API_KEY
GEMINI_API_KEY
EMAIL_PROVIDER / EMAIL_FROM / GMAIL_USER / GMAIL_APP_PASSWORD
WHATSAPP_PROVIDER / WHATSAPP_ACCESS_TOKEN / WHATSAPP_BUSINESS_ACCOUNT_ID
WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_API_VERSION / WHATSAPP_TEMPLATE_NAME / WHATSAPP_TEMPLATE_LANG
BOS_UPI_MERCHANT_NAME / BOS_UPI_MERCHANT_VPA
BOS_GSTIN / BOS_GST_LEGAL_NAME / BOS_GST_SAC_CODE / BOS_GST_PLACE_OF_SUPPLY
BOS_GST_SUPPLIER_ADDRESS / BOS_GST_IGST / BOS_GST_INVOICE_REQUIREMENTS_VERIFIED
BOS_GST_LEGAL_NAME / BOS_GST_SUPPLIER_VERIFIED / BOS_GST_TAX_RULES_VERIFIED
BOS_GOOGLE_MAPS_TERMS_READY
```

Client (public, bundled at build time — never put a secret in these):

```
VITE_SUPABASE_URL
VITE_SUPABASE_PROJECT_ID
VITE_SUPABASE_DEVELOPMENT_PROJECT_ID
VITE_SUPABASE_PUBLISHABLE_KEY        # or VITE_SUPABASE_ANON_KEY
VITE_GOOGLE_CLIENT_ID
VITE_RAZORPAY_KEY_ID
VITE_NATIVE_API_ORIGIN
VITE_ENABLE_DEMO_DATA                # must be false/absent in production
```

Rules: `VITE_*` values are public; `SUPABASE_SECRET_KEY`, `BOS_LISTINGS_DATABASE_URL` and every provider secret must exist only server-side. `.env.example` documents the full set.

## 3. Supabase project configuration checklist

- [ ] Confirm the target project **ref** and region with the owner (in-tree development ref: `obkfgxjzlscungkhbyvq`, `ap-south-1`) — production identity is currently **unknown**.
- [ ] Auth: Google provider enabled for the target project; authorised redirect URLs include `APP_URL` and the native callback.
- [ ] Storage: buckets and visibility captured/verified (media suite assumes private originals + public derivatives).
- [ ] RLS enabled on every table listed in `BOOKOURSPACE_SECURITY_TEST_REPORT.md` §3.
- [ ] `SECURITY DEFINER` functions: pinned `search_path`, minimum grants.
- [ ] Migration ledger reconciled **before** any push (see §4).
- [ ] Backups/restore point verified **before** any schema change.

## 4. Migration execution package

Contents: `supabase/schema_and_rls.sql`, `supabase/backfill_existing_google_profiles.sql`, `supabase/migrations/*.sql` (82), `supabase/MIGRATION_MANIFEST.json`, `supabase/migrations.sha256`.

Steps (owner-approved only):

1. `node supabase/tests/migration_manifest.mjs` → must print `PASS manifest verified: baseline + 82 migrations`.
2. `bash supabase/tests/run_local_validation.sh` on a clean PostgreSQL 17.11 → must exit 0.
3. Reconcile the hosted ledger read-only (`comparing migration history`, `supabase/tests/migration_history_reconcile.mjs`) and enumerate pendings.
4. Take/verify a restore point (encrypted archive + decrypt-verify rehearsal).
5. Apply in ascending version order with stop-and-verify between files (two pending files commit early inside the file).
6. Re-run the §5 smoke checks; record actual query output.
7. `migration repair` is **forbidden**; a failed step means stop, verify, report.

## 5. Smoke test plan (after deploy)

1. `GET /` renders the marketplace shell, header, module tabs; no console errors.
2. Anonymous browsing: PG, Classes, Halls, Stays, Services, Movies each return listings.
3. Google sign-in → profile visible → sign-out clears session.
4. Customer booking path (synthetic account) → request created, owner sees it.
5. Owner approval path → status transitions; unauthorized approve returns 403.
6. Offline payment claim + QR verification.
7. Admin console loads; App Builder publish/rollback.
8. `/api/*` private routes return 401/403 without a session/business context.
9. Mobile 390×844: no horizontal overflow.

## 6. Rollback

* Application: redeploy the previous `dist/` + server revision (immutable artefact).
* Database: restore the verified pre-migration archive; **do not** run ad-hoc down-migrations.
* If a migration fails mid-file: stop, capture state, verify which statements committed, and escalate — do not `migration repair`.

## 7. Security checklist (must all be true)

- [ ] No secret in `VITE_*`, `dist/`, or the repository.
- [ ] `BOS_STRICT_PRODUCTION_MODE=true`; demo data disabled.
- [ ] Private API routes require a session; mutations additionally check origin.
- [ ] Business-scoped routes require `x-business-id` and server-side membership.
- [ ] RLS verified on the target project (two-account isolation spot check).
- [ ] Webhook signatures enforced (Razorpay/NPCI/payment provider).
- [ ] Rate limiting enabled and shared across instances.
- [ ] Media: originals private, derivatives public only when published.

## 8. Release notes (this mission)

* Classes Style-3 cards now expose `View <course>` to assistive tech and show live-batch count and starting fee.
* Classes filter selects have proper accessible names.
* Style-3 course detail exposes the standard `class-detail-modal` contract.
* `npm run dev:local` / `npm run e2e` start on machines with no locale set.
* Demo catalogue gains a Mumbai PG listing; the E2E contracts were aligned with the shipped Style-3 UI.
* Twelve icon-only controls (close/back/voice/clear/send) now expose explicit accessible names; the chat send button is named on phone widths too.
* `supabase/MIGRATION_MANIFEST.json` review record now attests all 82 migrations (was 73).

---

## R4 note (2026-11-25)

Pre-deploy evidence to re-check: `npm run lint`, `npm test` (477 tests), `bash supabase/tests/run_local_validation.sh` (82 migrations + §5k security suite), `npm run build`, and the full Chromium suite (163 collected). The direct-API/cross-business suite now runs inside the DB harness, so a green rehearsal covers server-side authorization without a browser. Hosted steps in §1–§6 remain blocked until the owner clears the five gates in `BOOKOURSPACE_FINAL_GO_NO_GO.md`.
