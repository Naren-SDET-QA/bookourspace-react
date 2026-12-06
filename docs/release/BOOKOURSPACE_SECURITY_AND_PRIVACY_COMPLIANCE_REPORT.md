# BookOurSpace Security and Privacy Compliance Report

Phase 35 · React web + Express API · local verification only

## Security controls reviewed and observed

| Control | Evidence |
| --- | --- |
| Session guards and role routing | `tests/auth-frontend-guards.test.mjs`, `tests/auth-session-race.test.mjs` in the 50-test focused suite — pass |
| Authentication contracts | `tests/authentication-security.test.mjs` — pass |
| Admin/privileged authorization | `tests/admin-authorization.test.mjs`, `tests/runtime-authorization-route-modules.test.mjs` — pass |
| Negative authorization (denial) cases | `tests/authorization-negative-gaps.test.mjs` — pass |
| Account closure request binding and recent-auth requirement | `tests/account-closure-api.test.mjs` — pass (hosted RPC effects unverified) |
| Rate limiting | `src/server/distributedApiRateLimit.ts` present and wired in server routes |
| Security headers | `server.ts`: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP `frame-ancestors 'self'`, HSTS when secure |
| Secret exposure | No `VITE_*` variable carries secret/service/password/HMAC material; only `.env.example` is tracked |
| Client-trusted authority | Roles and ownership are checked server-side; browser state is not authoritative for privileged access |
| Media/upload validation | `mediaInputGuard`, `mediaImageInspection`, media upload tests in the unit suite |
| Webhook/payment verification | Existing payment verification code paths unchanged; no live payment was executed |

## Privacy surfaces

| Item | State |
| --- | --- |
| Cookie/privacy banner | Present (`Privacy choices` dialog) with “Essential only” and “Allow campaign tags”; choice stored locally; UTM capture limited to campaign tags |
| Privacy policy | **Missing content.** The in-app screen states the official notice “is being prepared for publication” |
| Terms and conditions | **Missing content.** Same placeholder screen |
| Refund/cancellation policy text | **Missing content** (linked text exists in an unused settings component) |
| Account deletion (in-app) | Present: Profile → Delete Account, CLOSE confirmation, honest failure message, server-authoritative closure request |
| Account deletion (web resource) | **Missing.** Google Play requires a web link for users who have uninstalled the app |
| Data retention disclosure | Not published; the delete screen states that booking/payment/audit records are retained |
| Analytics/tracking | No third-party analytics script observed; UTM tags are captured locally and are consent-gated |
| Location permission | Browser geolocation only, requested on user action; `Permissions-Policy: geolocation=(self)` |
| Support contact | `support@bookourspace.in` shown in the legal screen shell |

## Store-distribution requirements (separate from web compatibility)

The product is a React web app with a PWA manifest/service worker and optional Capacitor shells. Web compatibility does not imply store approval. If App Store or Google Play distribution is pursued, the following are required and currently lack evidence:

1. **Apple 5.1.1(v)** — apps supporting account creation must let users initiate deletion in-app. The in-app path exists; hosted deletion effects and Sign in with Apple token revocation (if used) are unverified.
2. **Google Play account deletion** — requires both an in-app path (present) and an external web resource (missing), with the URL entered in Play Console, plus completed Data safety answers.
3. **Apple 5.1.1** privacy disclosures, purpose strings and privacy policy URL — privacy policy content missing, so the App Store privacy URL cannot be completed.
4. **Google Play Data safety and target API level** — not assessed; the native projects are out of scope for this phase.
5. **PWA vs packaged app** — the same codebase is served as a website and can be wrapped; store review applies to the packaged build, not to this audit.

Sources: Apple Developer — App Review Guideline 5.1.1(v) and the account-deletion guidance page; Google Play Console Help — User Data “Account Deletion Requirement” and “Understanding app account deletion requirements”.

## Not verified

- Hosted RLS policies, grants, function privileges, deployed secrets.
- Authentication against hosted Supabase, email/phone verification delivery, session revocation across devices in production.
- Payment, refund, settlement and webhook behaviour against a real provider.
- Penetration testing, dependency CVE review, CSP hardening beyond `frame-ancestors`.

LOGIN incident status is unchanged: `POSSIBLE WRITE — UNRESOLVED`. The India location importer remains frozen.

## Internal environment safety and remediation — Phase 6 (2026-12-01)

Scope: the hosted Supabase project `obkfgxjzlscungkhbyvq` as an internal shared environment, under read-only rules (no hosted SQL write, migration, role/Auth/Storage change, rotation or deployment). Full evidence is in `BOOKOURSPACE_INTERNAL_ENVIRONMENT_AUDIT.md`.

| Control | Evidence this phase | Result |
| --- | --- | --- |
| Production/development boundary | `src/server/supabaseProductionGuard.ts` denies the shared ref under `NODE_ENV=production` and requires a distinct production project; client config fails closed; Cloud Build fails on the development ref | PASS, with an unresolved classification conflict (see below) |
| Local-only privilege switching | `/api/auth/local-dev/session` returns 404 in production or without the local-dev flag | PASS |
| Public registration | Email sign-in/sign-up/OTP throw by design; no `resetPasswordForEmail`; hosted `smtp_host=null`, `mailer_autoconfirm=false` | PASS — Google-only, no open signup |
| Role login state (read-only) | `cli_login_postgres`, `anon`, `authenticated`, `service_role` all `rolcanlogin=false`; no unexpected membership | PASS to observe; incident **OPEN** |
| Service-key exposure | No `VITE_*` secret; consumers only server-side (`server.ts:1998`, `:2004`, `mediaValidationApi.ts:39`, `accountClosureApi.ts`, Secret Manager `secretKeyRef`) | PASS; rotation plan written, not executed |
| Authorization and negative cases | `auth-entrypoints` (15 journeys), `auth-role-and-session`, `local-dev-roles`, `authorization-negative-gaps` | PASS |
| RLS and private storage | 92 public tables all RLS-enabled; 3 private buckets; local RLS and storage isolation suites | PASS locally; hosted policy state observed read-only |
| Migration safety | Both pending migrations applied on disposable PostgreSQL 17.11; `20261129100000` is **not idempotent** | PASS locally; hosted apply not performed |
| Restore capability | 8 completed backups, PITR disabled, no restore drill run | **UNPROVEN** — release blocker |
| Regression (listings, search, booking, inventory, payments, admin ops, unauthorized access) | Playwright Chromium suites plus unit/DB suites | PASS |

Two test-side defects were corrected in this phase and are documented in the audit (§5). No authorization, RLS, storage or payment logic was changed, and no check was weakened to obtain a pass.

The LOGIN incident status is **unchanged and still OPEN**: the role was re-provisioned (`rolvaliduntil` moved to 2026-12-01 04:47:01+00) rather than dropped, so the incident is not remediated. The India location importer remains frozen.
