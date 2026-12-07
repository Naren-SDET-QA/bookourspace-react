# BOOKOURSPACE AGENT 2 — Release readiness

Date: 2026-11-30  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0` on `feat/universal-gps-tracking`  
Mode: local config and build evidence. **No Cloud Run deploy, no `gcloud run`, no git push.**

**Verdict: NOT PRODUCTION READY.** Local package (TypeScript, Vite, disposable Postgres, Cloud Run YAML) is green. Hosted identity, ledger, PITR, credentials, and a live API origin remain owner-gated.

---

## 1. Cloud Run configuration (static)

`python3 deploy/cloudrun/verify-deployment-config.py` this session: **PASS: deployment configuration audit complete**.

| Check | Result |
|---|---|
| Service | `bookourspace-api`, labels `environment: production` |
| Region (docs/templates) | `asia-south1` |
| minScale / maxScale | 0 / 2 |
| CPU throttling | true |
| IAM | YAML does not grant `allUsers` |
| Startup probe | `/api/health` (Postgres readiness) |
| Liveness / Docker HEALTHCHECK | `/api/live` (process only) |
| Secrets | `bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key` |
| Demo/sandbox flags | all `0` / `false` |
| Native CORS | exact `capacitor://localhost,https://localhost` |
| Email | `BOS_TRANSACTIONAL_EMAIL_PROVIDER=none` |
| Session revocation | `BOS_DURABLE_SESSION_REVOCATION=1` |
| Dockerfile | non-root `nodejs`, `tsx server.ts`, no `.env` copy |
| `cloudbuild.yaml` | build-only (no `gcloud run deploy`) |
| APP_URL | `${APP_URL}` placeholder |
| Production Supabase | substitution `REPLACE_WITH_PRODUCTION_SUPABASE_PROJECT_REF`; startup guard refuses Mumbai |

Live Cloud Run / GCP project: **UNVERIFIED**. Continuation recorded `gcloud config get-value project` as `(unset)`. Canonical HTTPS API URL must come from `gcloud run services describe … status.url` after an approved deploy (`deploy/POST_DEPLOY.md`). First revision may use `https://bootstrap.invalid` only.

---

## 2. Environment separation

| Env | Rule | Status |
|---|---|---|
| Local | loopback Postgres / `BOS_POSTGRES_LOCAL_TEST_MODE` | used for harness |
| Mumbai `obkfgxjzlscungkhbyvq` | **development** | `supabaseProductionGuard` refuses it when `NODE_ENV=production` |
| Production Supabase | dedicated `BOS_PRODUCTION_SUPABASE_PROJECT_ID` | **unset** |
| Rejected refs | `sfoizxarbljhldmkgsma`, `ezrxykyocgbolpaebnqx` | must not be targeted |

HMAC, database URL, and secret key stay in Secret Manager / gitignored env. They are not `VITE_` variables.

---

## 3. Build and test evidence (this session unless noted)

| Gate | Result |
|---|---|
| `npm run lint` (`tsc --noEmit`) | **PASS** exit 0 |
| `npx vite build` | **PASS** vite 8.3.8, 2802 modules, ~1.3s; chunk-size advisory only (`index` 514 kB) |
| `npx tsx --test` legal + email + Razorpay ready | **13 pass / 0 fail** |
| `run_local_validation.sh` | **ALL CHECKS PASSED** (see Postgres report) |
| Manifest / installer `--plan` | **PASS** baseline + 86 |
| History selftest | **PASS** (no hosted) |
| Cloud Run verify | **PASS** |
| Playwright legal pages (Chromium, legal-only origin 47999) | **1 passed** |
| Full Chromium Playwright | **153 passed / 30 skipped / 0 failed** on port **47547** — continuation 2026-11-30, not re-run after Agent 2 payment/legal edits |
| `npm test` full | **541 tests, 521 pass, 0 fail, 20 skip** — continuation, not re-run after Agent 2 edits |

Tooling: Node v26.7.0, npm 11.19.0, Playwright ^1.63.0, Vite ^8.3.0.

Skipped Playwright cases remain environment-gated (`_stay2_cloud_smoke`, `stays-real`, services restart, venue booking, AI Studio SafeImage, etc.).

---

## 4. Production API endpoints (reference only, not probed live)

Documented server routes (do not invent a `*.run.app` host):

- Liveness `GET /api/live`
- Readiness `GET /api/health`
- Stays Razorpay webhook `POST /api/stays/payments/razorpay/webhook`
- PG Razorpay webhook `POST /api/pg/payments/razorpay/webhook`
- Generic Razorpay `POST /api/payments/razorpay/webhook`
- Legal `/privacy` `/terms` `/refund-policy` `/account-deletion`
- Mail status `GET /api/mail/status` (no secrets)

No production origin was called. Movies ticket checkout remains `410`. Generic payment intent remains `503`.

---

## 5. Remaining release blockers

1. Dedicated production Supabase project identity missing.
2. Hosted Mumbai ledger not re-read (MCP `auth_required`). Last snapshot: 85 rows, 2 pending files. Historical 73-row model is stale.
3. LOGIN incident **POSSIBLE WRITE — UNRESOLVED**.
4. Credential rotation **OPEN**.
5. Hosted backup/PITR unauthorized; last development `.gpg` 2026-11-25.
6. Cloud Run not deployed; `APP_URL` placeholder; GCP project unset.
7. Classes / venues / movies lack live PSP; services Razorpay adapter absent (now not advertised).
8. Transactional email unwired from booking flows (fail-closed).
9. Stay admin refund policy ≠ stay cancel quote (disclosed in `/refund-policy`).
10. Independent legal counsel has not certified T&C/privacy/refunds.
11. Dirty worktree preserved (do not reset/clean). HEAD unchanged at `6c3fb058`.
12. Full `npm test` / Chromium suite not re-run after this session’s payment and legal edits.

None of these was “fixed” by deploying. Local fail-closed payment and legal copy are in the worktree only until the owner commits.

---

## 6. What may ship after owner gates

Ship the **application build and migration package** to a staging/dev target after backup + live ledger reconcile. Production remains **NO-GO**.
