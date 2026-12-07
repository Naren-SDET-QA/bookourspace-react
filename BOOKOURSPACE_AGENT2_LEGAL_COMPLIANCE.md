# BOOKOURSPACE AGENT 2 — Legal and compliance

Date: 2026-11-30  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`  
Copy source: `src/lib/legalDocuments.ts` (updated 30 November 2026)  
Contact: `support@bookourspace.in`

**Verdict: public T&C, privacy, refund, and account-deletion pages exist and match server engines more closely than listing marketing strings. Independent counsel has not certified this text. Counsel review remains an owner gate.**

Older `BOOKOURSPACE_FINAL_RELEASE_BLOCKERS.md` RB-03 “legal placeholders” is **stale**.

---

## 1. Surfaces

| Document | Paths | App |
|---|---|---|
| Privacy | `/privacy`, `/privacy/`, `/legal/privacy` | Profile → Privacy Policy |
| Terms | `/terms`, `/terms/`, `/legal/terms` | Profile → Terms |
| Refunds | `/refund-policy`, `/refunds`, `/legal/refund-policy` | Profile → Cancellation and Refunds; footer `noddyyData.ts` |
| Account deletion | `/account-deletion`, `/delete-account`, `/legal/account-deletion` | Profile → Delete Account; Play/App Store web URL |

`registerLegalPages` serves HTML without auth. Nav includes Refunds.

Cookie / UTM consent: `src/lib/privacyConsent.ts` (`bos_privacy_consent_v1`). Native WebView skips the banner. Choice is `essential` or `analytics`. Privacy notice states no third-party ad pixels; sponsored creatives are first-party without click/impression tracking.

---

## 2. Terms of Use

Covers marketplace role (providers supply the stay/class/hall/service), Google-only accounts, bookings confirmed only after the server records them, screenshots/UTR not payment, Razorpay when configured, pay-at-hotel unpaid until host confirms, demo listings not inventory, refund pointer to `/refund-policy`, listing-level policy text informational until the server quote agrees, listing/conduct, Indian-law liability limit, contact.

---

## 3. Privacy Notice

Processes Google identity, profile fields, bookings, payment identifiers (no card PAN), GPS only on helper/picker, HMAC sessions, essential cookies/UTM. Processors named: Google, Supabase, Cloud Run when deployed, Razorpay when paying online. Closure revokes sessions and removes profile contact; booking/payment/audit retained. Super Admin cannot self-close. Counsel disclaimer present.

Account-deletion page matches `close_account_server`: type CLOSE, recent Google sign-in, email path for uninstalled apps, retention of financial records. Profile `deleteCopy` (en/te/hi) matches that behaviour.

---

## 4. Refund and cancellation (aligned this session)

Copy now follows engines, not listing cards (“100% refund 15 days”) or builder `refundWindowDays: 7`.

- **Stays:** listing policy flexible / moderate (default) / strict / non_refundable + free-cancellation hours (default 48, 12:00 IST). Moderate 100/50/0. Flexible 100 or 0. Strict 168h/48h. Non-refundable 0. Paid cancel releases inventory and returns a **quote**. Super Admin stay refunds currently use a **48/24/0** table and can differ from the listing quote (disclosed).
- **Classes:** `FREE_CANCELLATION_48H` 100%, `STANDARD_CANCELLATION_24H` 75%, `LATE_CANCELLATION_UNDER_24H` 50%, `CANCELLATION_WINDOW_CLOSED` 0%. Online capture not configured; live enrollments pay-at-institute or free.
- **PG:** no cancel on/after move-in; verified 48/24/0; bed held until Super Admin refund.
- **Venues:** recorded policy, default 48h at 100%; `refund_pending`; no production PSP.
- **Services:** cancel only requested/accepted; no hours table; production refunds unavailable.
- **Movies:** discovery-only; no ticket refund offered.

Terms point at `/refund-policy`.

---

## 5. Consent and disclosures

- Cookie banner for web; skipped in native WebView.
- Legal HTML states counsel has not certified the text.
- Movies UI (`MoviesShowtimes`, wallet FAQ) already says no seats/tickets/payments/refunds.
- Super Admin / GST invoice only with `BOS_GSTIN` and verified/collected payment (not restated as a consumer tax invoice in confirmation mail).

Still owner-gated: Indian counsel sign-off, Grievance Officer if required for a production DPDP notice, GSTIN on live invoices, Play/App Store privacy questionnaire against this copy.

---

## 6. Tests

`npx tsx --test tests/legal-pages.test.mjs`: privacy/terms/refunds/deletion, 48 hours, `LATE_CANCELLATION_UNDER_24H`, discovery-only, routes `/refund-policy` and `/refunds` **PASS**.

Chromium `e2e/legal-pages.spec.ts` against a legal-only loopback (`E2E_BASE_URL=http://127.0.0.1:47999`): **1 passed** (Privacy heading, Refunds link, `/refund-policy` `FREE_CANCELLATION_48H`). Server was local Express `registerLegalPages` only; not production.

---

## 7. Local corrections

- Added `refund-policy` document and routes (prior turn + this turn engine-accurate stays/PG/classes/venues/services).
- Profile settings row + locale labels + `deleteCopy` retention language.
- Footer Refund Policy href `/refund-policy`.
