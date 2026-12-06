# BookOurSpace — Phase 52C.19 Deployment Readiness

**Date:** 2026-12-01
**Scope:** Cloud Run / GCP identity, deployment configuration, runtime secrets, integrations, cutover preconditions
**Status:** **BLOCKED** — no production Cloud Run identity exists to verify, and cutover preconditions are not met.

---

## 1. Headline

| Item | Status |
|---|---|
| Local Cloud Run configuration audit | **PASS — 47/47 checks** |
| Cloud Run apply safety (approval gate) | **PASS — fixed this phase** |
| Production GCP project identified | **NO** |
| Cloud Run service / revision / image verified | **NO** |
| Runtime service account / IAM verified | **NO** |
| Secret Manager versions verified | **NO** |
| Health checks / logs / rollback target | **NO** |
| Firestore/DB connectivity from the deployed revision | **NO** |
| Deployment executed | **NO — not attempted** |

The configuration that *would* be deployed is sound and independently audited. There is no confirmed target to deploy it to.

---

## 2. Cloud Run configuration audit — PASS (47/47)

`deploy/cloudrun/verify-deployment-config.py` was executed under a throwaway venv supplying `PyYAML` (which the system `python3` lacks — see §5). It reported **47 PASS, 0 FAIL**, ending with `PASS: deployment configuration audit complete`, exit 0.

Grouped findings:

**Scaling and availability**
- `minScale = 0`, `maxScale = 2`, CPU throttling enabled, ingress configured.
- Service YAML **does not grant public invoker** (IAM controls invocation, not the manifest).

**Health**
- Startup probe uses PostgreSQL readiness at `/api/health`.
- Liveness probe uses process-only `/api/live`.
- No unsupported Cloud Run `readinessProbe`.

**Secrets — Secret Manager only**
- `bos-listings-database-url`
- `bos-server-hmac-secret`
- `supabase-secret-key`
- `APP_URL` remains a deploy-time placeholder (not baked into the image).

**Production safety flags**
- Demo data disabled; `BOS_STAY_INCLUDE_DEMO=0`; `BOS_STAY_ALLOW_DEMO_BOOKING=0`.
- `BOS_LOCAL_DEV_AUTH=0`; `BOS_PAYMENT_SANDBOX=0`; `BOS_UPI_SANDBOX=0`; `BOS_VENUE_PAYMENT_SANDBOX=0`.
- Transactional email **fails closed** until secrets exist.
- Durable session revocation enabled for production.

**Container hardening**
- Runs non-root; startup command configured; production mode in image; **no env file copied into the image**.

**CORS**
- Native CORS origins are exact — no wildcard.

**Supabase separation guards** (the charter's core requirement)
- No `VITE_` database/server secret in any deployment file.
- No deployment file names a development Supabase project.
- Production env template **requires** an explicit production project ref and derives the URL from that ref.
- `service.yaml` takes the project ref from a substitution and passes `BOS_PRODUCTION_SUPABASE_PROJECT_ID`, hard-coding no Supabase host.
- `cloudbuild.yaml` requires an explicit production project substitution and **refuses a development project ref**.
- Native release build refuses a development project ref.
- **Production startup validates Supabase separation before listening.**

**Build integrity**
- `cloudbuild.yaml` is build-only; no assumed Cloud Run hostname anywhere in configs.
- `deploy/POST_DEPLOY.md`, `deploy/env.production.example`, `deploy/native/build-production.sh` present.

---

## 3. Apply wrapper — regression fixed this phase

`deploy/cloudrun/apply-service.sh` previously ran `python3 verify-deployment-config.py` **before** the owner-approval gate.

- **Root cause:** system `python3` has no `PyYAML` → `ModuleNotFoundError: No module named 'yaml'` → exit 1. That exit fired *before* the "apply not authorized" refusal, so a dependency failure masked a security refusal. `tests/production-readiness-harness.test.mjs` correctly failed (baseline 535/1).
- **Fix:** approval gate first; `validate-apply-substitutions.sh` and `verify-deployment-config.py` run only after approval and fail closed via `fail` (exit 2).
- **Verified:** harness 5/5 pass; full suite restored to 536 pass / 0 fail / 20 skipped.
- **Why it matters for deployment:** a wrapper that exits non-zero for the wrong reason is indistinguishable from an authorized failure under CI. The gate must be the first thing that can refuse.

`deploy/CHECKLIST.md` independently declares service `bookourspace-api`, region `asia-south1`, marked **"PREPARED — do not execute without separate approval"**. No deployment was attempted.

---

## 4. Google Cloud identity — BLOCKED

Reconnaissance could not find a usable production target.

| Check | Result |
|---|---|
| `gcloud` auth account | `monapatisravya28@gmail.com` |
| Active project | **none configured** |
| `bookmyspace-42c8e` ("BookMySpace") | Cloud Run API **not enabled** — only `bigquerystorage`, `runtimeconfig`, `sql-component`, `storage` |
| `gen-lang-client-0546443421` ("bookMySpace") | only `appengine.googleapis.com` — no Cloud Run |

**Implication:** no project with `run.googleapis.com` enabled means there is no Cloud Run service, no revision, no deployed image, no runtime service account, no IAM binding, no Secret Manager version in use, and no health-check history to inspect. Every item in charter §7 that depends on a live deployment is therefore unverifiable, not merely unverified.

**Not done:** no project created, no API enabled, no service created, no resource provisioned. The charter forbids creating new projects/services/paid resources.

**Required from the owner (A7):** the intended GCP project ID, plus read-only visibility to Cloud Run, Artifact Registry, Cloud Build, IAM/service accounts, Secret Manager metadata, Logging/Monitoring, Service Usage and billing status.

---

## 5. Supabase Auth configuration — FAIL (deployment-blocking)

Read-only provider API (`/v1/projects/{ref}/config/auth`):

| Field | Value | Assessment |
|---|---|---|
| `site_url` | `http://localhost:3000` | **FAIL** |
| `uri_allow_list` | `http://localhost:3000/**` | **FAIL** |
| `additional_redirect_urls` | `null` | **FAIL** |
| `external_google_enabled` | `true` | configured, client `512021402640-…` |
| `mailer_autoconfirm` | `false` | confirmation required |
| `smtp_host` | `null` | **FAIL** — default SMTP |
| `rate_limit_email_sent` | `2` / hour | **FAIL** |
| `security_captcha_enabled` | `false` | advisory |
| `jwt_exp` | `3600` | reasonable |
| `security_update_password_require_reauthentication` | `false` | advisory |

**Impact on deployment:** a deployed Cloud Run revision pointed at this project would issue confirmation, reset and OAuth redirects to `localhost`. Real customers cannot complete sign-up or recovery. No amount of deployment configuration fixes this — it is hosted Auth configuration (approval A2).

**Edge Functions:** provider API returns `[]` — none deployed. No function deployment step, no unauthenticated function surface.

---

## 6. Integration readiness

| Integration | Configuration state | Runtime evidence |
|---|---|---|
| Supabase (server) | Secret Manager refs asserted by audit | **not verified** — no revision |
| Razorpay orders | server-side creation + verification in code | **NO provider evidence** |
| Razorpay webhooks | HMAC-SHA256, raw body, length-guarded `timingSafeEqual`, 401 on mismatch, `eventId` + `payloadHash` idempotency | code-level only |
| Refunds | server-authorized, reconciled in code | **NO provider evidence** |
| Transactional email | fail-closed until secrets exist (by design) | **would fail closed in production today** |
| Storage | 3 private buckets, 8 policies | hosted config verified |
| CORS | exact origins | not verified against a live revision |

**Email is a specific deployment hazard:** the audit confirms email *fails closed*. That is the correct safety posture, but it means production email does not work until SMTP secrets are configured (A4). Failing closed is a blocker that announces itself; failing open would be worse.

---

## 7. Post-deploy verification that would be required (not performed)

None of the following has been run, because nothing is deployed:

1. Deployed revision serves `/api/live` and `/api/health` successfully.
2. `/api/health` reports the PostgreSQL dependency healthy from inside the VPC/connector path.
3. Auth sign-up → confirmation email → login → logout on the real production origin.
4. Google OAuth return lands on the production origin (depends on A2).
5. One real paid order: provider order created, webhook received, signature verified, booking confirmed once (idempotency observed on redelivery).
6. One real refund: authorized, executed, reconciled against the provider ledger.
7. Storage upload → re-signed read → restricted-file denial for a second account.
8. Session revocation effective within the enforced window.
9. CORS preflight from the production origin only.
10. Logs and error rates sane; rollback target recorded.

---

## 8. Required approvals for deployment

| ID | Approval | Owner |
|---|---|---|
| A1 | Confirm `obkfgxjzlscungkhbyvq` is production, and stop development writes to it | Release owner |
| A2 | Production origin(s) for Auth `site_url` / `uri_allow_list` + Google OAuth redirect URIs | Security owner |
| A3 | Recovery decision (PITR, or written ≤24 h RPO acceptance + ledger reconciliation) | DB owner |
| A4 | SMTP provider + credentials into the secret store | Security owner |
| A5 | Apply the two pending migrations (after A3) | DB owner |
| A6 | `DROP ROLE cli_login_postgres`; rotate legacy JWT secret | Security owner |
| A7 | Name the GCP project + grant read-only Cloud Run/IAM/Secret Manager visibility | Cloud owner |
| A8 | Razorpay ledger export for one real order and refund | Release owner |
| A9 | Final deployment authorisation + post-deploy smoke window | Release owner |

---

## 9. Gate table

| Gate | Status | Evidence | Next action |
|---|---|---|---|
| Deployment config audit | **PASS** | 47/47 checks, exit 0 | none |
| Secret Manager references | **PASS** | 3 refs asserted, no inline secrets | confirm versions exist in the real project |
| Non-root / hardening | **PASS** | audit assertions | none |
| No public invoker | **PASS** | service YAML | confirm IAM binding after A7 |
| CORS exactness | **PASS** | audit assertion | verify against live origin post-deploy |
| Demo/sandbox disabled | **PASS** | 6 flags asserted | none |
| Supabase separation guards | **PASS** | 8 assertions incl. refuse-dev-ref | none |
| Apply approval gate | **PASS (fixed)** | ordering fix, exit 2, harness 5/5 | none |
| **GCP project identity** | **BLOCKED** | no project with `run.googleapis.com` | A7 |
| **Deployed revision / image** | **BLOCKED** | nothing deployed in any visible project | A7, A9 |
| **Runtime SA / IAM** | **BLOCKED** | no service exists to inspect | A7 |
| **Secret Manager versions** | **BLOCKED** | cannot confirm versions without the project | A7 |
| **Health / logs / rollback** | **BLOCKED** | no revision | A7 |
| **Auth production origin** | **FAIL** | `site_url=localhost:3000` | A2 |
| **Production email** | **FAIL** | no SMTP; fails closed | A4 |
| **Payment provider evidence** | **BLOCKED** | no provider access | A8 |
| Post-deploy smoke tests | **NOT RUN** | nothing deployed | after A9 |

**Deployment verdict: NO-GO.** The deployable artefact is well-configured and its apply path is now fail-safe. The release cannot proceed because there is no verified production Cloud Run target, the login origin is pointed at a laptop, email fails closed, and no payment has been proven against the provider.
