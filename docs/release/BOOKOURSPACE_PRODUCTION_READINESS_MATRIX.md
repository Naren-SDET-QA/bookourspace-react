# BookOurSpace — Production Readiness Matrix

**Phase:** 67 · **Updated:** 2026-12-13 · **Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking` · **Production Supabase:** `obkfgxjzlscungkhbyvq` (ap-south-1)
**Overall verdict:** **CONDITIONALLY READY** — repository remediation is complete; named external gates remain.

Legend: **REPO PASS** = verified in this repository by a command in the Phase 67 report.
**EXTERNAL** = cannot be verified from the repository and is not claimed as done.
**ACCEPTED RISK** = deliberately deferred with rationale.

| # | Area | Repository state | Evidence (Phase 66) | External gate / owner |
|---|---|---|---|---|
| 1 | TypeScript correctness | **REPO PASS** | `npx tsc --noEmit` → exit 0 | — |
| 2 | Lint / static analysis | **REPO PASS** | `npm run lint` → exit 0 (ESLint pinned as a devDependency) | — |
| 3 | Unit / API / DB test suite | **REPO PASS** | `npm test` → 974 tests, 973 pass, 0 fail, 1 skipped (disposable PostgreSQL 17 applies baseline + 96 migrations) | — |
| 4 | Production web build | **REPO PASS** | `npm run build` → exit 0, clean `dist/` | Hosting deploy approved separately |
| 5 | Browser artifact secret scan | **REPO PASS** | `node scripts/check-client-bundle-secrets.mjs` → PASS, 220 artifacts | — |
| 6 | Dependency vulnerabilities | **REPO PASS** | `npm audit` → 0 vulnerabilities (info/low/moderate/high/critical) | Re-run on release cut |
| 7 | Secret scanning (history) | **REPO PASS** | gitleaks 8.30.1 full history: 409 commits, 0 findings with reviewed `.gitleaks.toml` (122 reviewed false positives suppressed by exact path allowlist) | — |
| 8 | Authentication (web) | **REPO PASS (local)** | Auth/identity tests pass; production boot fails closed without a valid Supabase public configuration; local-dev sign-in is loopback-only and rejects proxy-forwarded requests | Hosted Google OAuth client, redirect allowlist and Auth page URL — **Supabase/Google owner** |
| 9 | Authorization / role enforcement | **REPO PASS (local)** | Access-control, negative-gap, RLS and admin tests pass; suspended-admin fallback closed | **Hosted RLS/ACL verification — Supabase owner/DBA** |
| 10 | API validation, rate limiting, errors | **REPO PASS** | Case-variant `/API` bypass closed; limiter/no-store/preview gates normalised; error handler returns generic codes | Edge WAF/rate limits if used — hosting owner |
| 11 | Booking / availability / pricing | **REPO PASS (local)** | SQL integration tests; booking-money guard; idempotency conflict check | Hosted migration apply — **Supabase owner** |
| 12 | Payments / Razorpay | **REPO PASS (code)** | Webhook raw-body HMAC, checkout HMAC + server fetch, amount binding, partial-refund settlement fixed, refund authority re-checked | Live Razorpay keys/webhook, provider-side payment + refund evidence — **Finance/Payments owner** |
| 13 | Payment/verification RLS | **REPO PASS** | Client INSERT/UPDATE on `bookings` revoked; trigger rejects payment/QR/money writes outside server contexts | Hosted grants/triggers verified after migration apply |
| 14 | Supabase configuration | **REPO PASS** | Production target resolves without a dev allowlist; local dev refuses the production project; DSN must match the declared project | Hosted project identity/ownership confirmation — **Supabase owner** |
| 15 | Storage access | **REPO PASS (policies)** | Storage policy tests pass; private/public bucket separation asserted | Hosted bucket/policy/object verification — **Supabase owner** |
| 16 | Secrets handling | **REPO PASS** | `.env` untracked; `.env.example` placeholders refused in production; no secrets in `dist/`; local `.env` no longer baked into builds | Secret Manager provisioning — **Owner/DevOps** |
| 17 | React frontend security | **REPO PASS** | No HTML injection sinks; postMessage origin checks; dev-only login chunk removed from production; static host headers added | Hosting header verification — **Web hosting owner** |
| 18 | Android / Capacitor config | **REPO PASS (config)** | Signing path, Capacitor sync, camera permission, version parameterisation, artifact verification corrected | Protected `android-release` environment + 5 signing secrets — **GitHub admin** |
| 19 | Android signed AAB | **EXTERNAL** | Local `bundleRelease` PASS for versionCode 7/versionName 1.0.7 with web assets bundled, but the AAB is **unsigned**; `npm run release:readiness` → 12 PASS, 1 BLOCKED. Signature/fingerprint verification requires the protected workflow. | Run protected workflow, verify fingerprint — **Release/keystore owner** |
| 20 | Play Console internal testing | **EXTERNAL** | Not attempted | Play Console declarations, testers, internal track — **Play Console admin** |
| 21 | CI/CD reliability | **REPO PASS** | PostgreSQL provisioned in CI checks; unpinned scanner removed; actions pinned to SHAs; Dependabot added | GitHub environment protection — **GitHub admin** |
| 22 | Migrations | **REPO PASS (packaged)** | Manifest PASS (baseline + 96, unique versions, SHA-256); pending validator PASS (12 reviewed files); new migrations re-applied twice without error and guards re-verified | **Hosted apply remains unauthorized** — owner/DBA window |
| 23 | Backup / PITR | **EXTERNAL** | — | Owner accepted daily RPO (24h); PITR not approved; isolated restore rehearsal still required — **Supabase owner/DBA** |
| 24 | Logging / monitoring / health | **REPO PASS** | `/health/live` process-only; `/api/health` DB readiness; safe error logging | Cloud monitoring/alerting + rollback revision — **DevOps owner** |
| 25 | Rollback readiness | **REPO PASS (procedure)** | Migration rollback/forward plan; deployment rollback documented in Phase 66 report §8 | Runbook execution approved separately |
| 26 | Privacy / legal pages | **REPO PASS (pages)** | Legal pages served at canonical routes | Published external account-deletion URL for Play — **Product/Legal** |
| 27 | AI / Ollama optionality | **REPO PASS** | AI routes fail closed without provider; core discovery/booking/payment independent | Optional local Ollama only |
| 28 | GCP / Cloud Run | **OUT OF SCOPE** | Not touched | — |

## Execution gates (must all be true before customer traffic)

1. Owner confirms Supabase production project ownership and authorizes the security inspection.
2. Hosted RLS, Storage, RPC, grants and migration parity verified with evidence.
3. Temporary-login-role incident disposition and authorized credential rotation recorded.
4. Backup/PITR posture accepted and an isolated restore rehearsal passes.
5. GitHub `android-release` environment, reviewers and five signing secrets exist; signed AAB verified.
6. Play Console internal-testing declarations completed and tester install verified.
7. A production deployment window, rollback authority and change ticket exist.

Until gates 1–4 are evidenced, the production verdict remains **NO-GO for customer traffic**, even though the repository is complete.

## Phase 67 commits (local only, not pushed)

| Commit | Summary |
|---|---|
| `c4f8c70` | Application security: production Supabase resolver/boot gate, local auth + proxy hardening, canonical API paths, booking/payment authority, UPI exposure, bundle env isolation |
| `78c96cb` | Database integrity: booking money guard, partial-refund settlement, bounded refund/claim amounts, 12-file pending set |
| `aeafe45` | CI/release: Android signing workflow, fingerprint/checksum verification, pinned actions, gitleaks CLI, PostgreSQL in CI, static headers, camera permissions |
| `8972508` | Migration idempotency test for the three new forward migrations |
| `09527c4` | Phase 66 report, matrix, owner register and handoffs |
| Final docs commit | Phase 67 final report |

No commit was pushed. External gates in this matrix remain unverified.
