# BookOurSpace — Production Readiness Matrix

**Phase:** 68 · **Updated:** 2026-12-13 · **Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking` · **Production Supabase:** `obkfgxjzlscungkhbyvq` (ap-south-1)
**Overall verdict:** **CONDITIONALLY READY** — repository remediation and the complete applicable
Chromium suite are done; named external gates remain.

Legend: **REPO PASS** = verified in this repository by a command in the Phase 68 report.
**EXTERNAL** = cannot be verified from the repository and is not claimed as done.
**ACCEPTED RISK** = deliberately deferred with rationale.

| # | Area | Repository state | Evidence (Phase 68) | External gate / owner |
|---|---|---|---|---|
| 1 | TypeScript correctness | **REPO PASS** | `npx tsc --noEmit` → exit 0 | — |
| 2 | Lint / static analysis | **REPO PASS** | `npm run lint` → exit 0 (pinned ESLint + Supabase CLI guard) | — |
| 3 | Unit / API / DB test suite | **REPO PASS** | `npm test` → **1003 tests, 1002 pass, 0 fail, 1 skipped** (disposable PostgreSQL 17, baseline + 97 migrations) | — |
| 4 | Production web build | **REPO PASS** | `npm run build` → exit 0, clean `dist/` | Hosting deploy approved separately |
| 5 | Browser artifact secret scan | **REPO PASS** | `node scripts/check-client-bundle-secrets.mjs` → PASS, 220 artifacts | — |
| 6 | Dependency vulnerabilities | **REPO PASS** | `npm audit` → 0 vulnerabilities | Re-run on release cut |
| 7 | Secret scanning (history) | **REPO PASS** | gitleaks 8.30.1: full-history scan PASS (420 commits at gate time), 0 findings with reviewed `.gitleaks.toml` | — |
| 8 | Authentication (web) | **REPO PASS (local)** | Auth/identity tests pass; local-dev sign-in is development/test-only, loopback-only and rejects proxy-forwarded requests; production boot fails closed | Hosted Google OAuth client, redirect allowlist — **Supabase/Google owner** |
| 9 | Authorization / role enforcement | **REPO PASS (local)** | Access-control, negative-gap, RLS and admin tests pass; suspended-admin fallback closed; showtime authority now re-read from `profiles` | **Hosted RLS/ACL verification — Supabase owner/DBA** |
| 10 | API validation, rate limiting, errors | **REPO PASS** | Canonical `/api` prefix, strict native/web CORS, no-store, bounded body, generic errors, bounded 5xx text (`publicErrorMessage`), explicit `BOS_TRUST_PROXY_HOPS` proxy identity | Edge WAF/rate limits if used — hosting owner |
| 11 | Booking / availability / pricing | **REPO PASS (local)** | SQL integration tests; booking-money guard; idempotency conflict checks; all totals computed in PostgreSQL | Hosted migration apply — **Supabase owner** |
| 12 | Payments / Razorpay | **REPO PASS (code)** | Webhook HMAC, checkout HMAC + server fetch, amount binding, partial-refund settlement, bounded refund/claim amounts, UPI sandbox-only | Live Razorpay keys/webhook, provider-side evidence — **Finance/Payments owner** |
| 13 | Payment/verification RLS | **REPO PASS** | Client INSERT/UPDATE/DELETE on `bookings` revoked (anon/authenticated/PUBLIC); trigger rejects payment/QR/money writes outside server contexts | Hosted grants/triggers after migration apply |
| 14 | Supabase configuration | **REPO PASS** | Production target resolves without a dev allowlist; local dev refuses the production project; DSN must match the declared project | Hosted project identity/ownership — **Supabase owner** |
| 15 | Storage access | **REPO PASS (policies)** | Storage policy tests pass; private/public bucket separation asserted | Hosted bucket/policy verification — **Supabase owner** |
| 16 | Secrets handling | **REPO PASS** | `.env` untracked; placeholders refused in production; no secrets in `dist/`; gitleaks full history PASS | Secret Manager provisioning — **Owner/DevOps** |
| 17 | React frontend security | **REPO PASS** | No HTML injection sinks; postMessage origin checks; dev-only login chunk removed from production; OAuth return hash allowlist | Hosting header verification — **Web hosting owner** |
| 18 | Android / Capacitor config | **REPO PASS** | Package `com.bookourspace.app`, version parameterisation + fail-closed release guard, camera/mic/location permissions backed by feature code, FileProvider cache-only, no cleartext; **`android-release` environment created** with deployment branch policies (`main`, tag `v*`) and the 5 signing secrets + 3 public variables | `VITE_NATIVE_API_ORIGIN`, required reviewers (second GitHub account) and workflow publication on the approved release ref — **owner/GitHub admin** |
| 19 | Android signed AAB | **REPO + CI PASS** | New 4096-bit upload key; local signed AAB `versionCode 10 / 1.0.10`; **protected workflow run `49123555044` succeeded**, CI artifact SHA-256 `c72cc89f…40ce`, certificate `d149dcec…6480`, `jar verified`, manifest verified by bundletool. Three CI integrity defects fixed (excluded source file, PG17 client, JDK 25). | Production `VITE_NATIVE_API_ORIGIN` + Play upload — **owner** |
| 20 | Play Console internal testing | **EXTERNAL** | Not attempted | Play declarations, testers, internal track — **Play Console admin** |
| 21 | CI/CD reliability | **REPO + CI PASS** | PostgreSQL **17** provisioned from PGDG in both workflows; Java 21 for Gradle; pinned actions; Dependabot; serial Chromium with 45-min budget; dedicated local-UI suite; release-readiness 12 PASS / 1 BLOCKED locally (fail-closed); protected signing workflow verified (run `49123555044`) | Required reviewers — **GitHub admin** |
| 22 | Migrations | **REPO + HOSTED PASS** | Manifest PASS (baseline + 97); **all 13 pending migrations applied to hosted** in the owner-authorized 2026-12-13 window; hosted ledger now 98 entries = baseline + 97 (pending 0); postflight verified triggers, booking grants, stay-property binding, session revocations, ad projection, search-path pinning, 94/94 RLS and 177 policies | Record the owner change ticket/signature in the register — **owner/DBA** |
| 23 | Backup / PITR | **PASS under R-5** | 8/8 daily physical backups COMPLETED (newest 2026-12-13T02:38Z); WAL-G 7,970 archived / 0 failed (last 13:32Z); isolated logical restore rehearsal PASS with identical row counts on all 92 tables; **PITR intentionally disabled — R-5 `ACCEPT_DAILY_RPO` closed as accepted, not reopened** | None (decision closed); RPO ≤ 24 h and provider-assisted RTO documented |
| 24 | Logging / monitoring / health | **REPO PASS** | `/health/live` process-only; `/api/health` DB readiness; bounded error logging | Cloud monitoring/alerting + rollback revision — **DevOps owner** |
| 25 | Rollback readiness | **REPO PASS (procedure)** | Migration rollback/forward plan; deployment rollback documented | Runbook execution approved separately |
| 26 | Privacy / legal pages | **REPO PASS (pages)** | Legal pages served at canonical routes | Published external account-deletion URL for Play — **Product/Legal** |
| 27 | AI / Ollama optionality | **REPO PASS** | AI routes fail closed without a provider; quick-book input bounded; core discovery/booking/payment independent | Session/quota policy for `/api/ai/quick-book` — **Product/Security** |
| 28 | GCP / Cloud Run | **OUT OF SCOPE** | Not touched | — |
| 29 | Full Chromium E2E | **REPO PASS** | Serial run (one worker, no retries): complete applicable suite, **0 failures** — see the Phase 68 report §3.4 | Hosted deployment smoke test — **Production owner** |
| 30 | Dedicated local sign-in UI | **REPO PASS** | `npm run e2e:local-ui` passes; also runs in CI | — |
| 31 | Startup runtime mode | **REPO PASS** | `BOS_NODE_ENV_INVALID` fail-closed for deployed/database-backed processes; regression test spawns the real server | Deployment config — **DevOps owner** |
| 32 | Proxy / rate-limit identity | **REPO PASS** | `BOS_TRUST_PROXY_HOPS` validated at boot; distinct proxied clients get distinct buckets | Set the real hop count — **DevOps owner** |
| 33 | Stay inventory authorization | **REPO PASS (local)** | New pending migration binds property↔listing ownership; RLS proof test rejects foreign insert and re-point | Hosted apply + hosted RLS verification |

## Execution gates (must all be true before customer traffic)

1. ~~Owner confirms Supabase production project ownership and authorizes the security inspection.~~ **DONE** — identity/read access verified 2026-12-13; owner signature still to be recorded.
2. ~~Hosted RLS, Storage, RPC, grants and migration parity verified with evidence.~~ **DONE** — see §22 and `BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md`.
3. **OPEN** — login-role incident is contained (NOLOGIN, expired, no objects) but its password hash and `postgres` membership remain; drop not yet authorized.
4. **PARTIAL** — daily backups + WAL archiving verified and the isolated restore rehearsal passed; **PITR is disabled**.
5. **PARTIAL** — `android-release` environment, policies and the 5 signing secrets exist and a signed AAB was produced locally; `VITE_NATIVE_API_ORIGIN`, required reviewers and the protected workflow run remain.
6. **BLOCKED** — Play Console access is not available.
7. **BLOCKED** — no deployment target/window/change ticket.
8. **OPEN** — approved release range/publication target not designated (no push authorized).
9. **OPEN** — deployment must set `NODE_ENV=production` and the real `BOS_TRUST_PROXY_HOPS`.

Until gates 3–6 are evidenced, the production verdict remains **NO-GO for customer traffic**,
even though the repository and hosted schema are now verified.

## Phase 69 final status (2026-12-13)

| Area | Status | Evidence |
|---|---|---|
| Repository validation | **PASS** | clean `npm ci`; tsc/lint/build/audit; 1002/1003 tests; full Chromium; scans; migration manifest/validator; release readiness 12/1 fail-closed |
| PITR / backups | **CLOSED AS ACCEPTED** | R-5 addendum: 8/8 backups, WAL healthy, logical restore PASS, PITR disabled |
| Incident role | **CREDENTIAL CLOSED; HYGIENE BLOCKED** | NOLOGIN, expired, no password hash, no grants/objects; drop requires `supabase_admin` (not available) |
| Hosted security parity | **VERIFIED** | 94/94 RLS, 177 policies, money guards, booking revokes, stay binding, ledger 98 |
| Signed AAB | **PASS** | protected workflow run `49123555044`; artifact SHA-256 `c72cc89f…40ce`, cert `d149dcec…6480`, version 10/1.0.10 |
| Production API origin | **BLOCKED** | public hosts are a static landing page with no API (404 on `/api/health`); not guessed |
| GitHub reviewers | **BLOCKED** | single-account repo; wait-timer + branch policies accepted |
| Play internal testing | **BLOCKED** | no Play service-account credentials |
| Deployment | **NOT AUTHORIZED** | owner-executed; runbook prepared; no target/window/ticket |

## Phase 68 commits (local only, not pushed)

| Commit | Summary |
|---|---|
| `1f1482d` | Phase 68 zero-blocker closure: Chromium contract fixes, security hardening (runtime mode, proxy identity, stay inventory RLS, error exposure, showtime authority, Android), pending migration #13, tests and release documentation (68 files, +2454/−292) |
| `f06e18a` | Phase 69 final remediation report, validation evidence, R-5/R-3 addenda, owner handoffs (documentation only) |
| `eb9a7aa` | Signed AAB + protected environment, hosted verification report, workflow verification fixes, readiness docs |
| `f428ced` | Prior Phase 67 metadata commit (base for Phase 68) |

No commit was pushed. External gates in this matrix remain unverified.
