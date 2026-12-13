# BookOurSpace — Production Deployment & Rollback Runbook

**Status:** PREPARED, NOT EXECUTED. Deployment is owner-controlled (gate E9/A28).
**Applies to:** the owner-approved release commit on `release/phase68-candidate`
(currently `8b67ea1` + workflow-verification commits) and the `dist/` web build from that commit.
**Hosted data:** `obkfgxjzlscungkhbyvq` (production), migrations at baseline + 97.

> This runbook does not authorize a deployment. Fill the owner-controlled fields below,
> record them in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`, then execute.

## 1. Owner-controlled inputs (must be filled before a window opens)

| Field | Value |
|---|---|
| Web hosting target (static SPA) | _owner to provide_ |
| API/server hosting target (Express) | _owner to provide_ (GCP/Cloud Run remains out of scope) |
| Approved release commit SHA | _owner to designate_ |
| Production canonical `APP_URL` (HTTPS) | _owner to provide_ |
| `VITE_NATIVE_API_ORIGIN` (Android API origin) | _owner to provide_ |
| Change ticket ID | _owner to provide_ |
| Deployment window (start/end, timezone) | _owner to provide_ |
| Named operator(s) | _owner to provide_ |
| Rollback authority (name + role) | _owner to provide_ |
| Smoke-test owner | _owner to provide_ |

## 2. Pre-deployment checks (all must pass)

1. **Repository state:** the deployed SHA equals the approved SHA; `git status` shows no
   unreviewed changes. Record `git rev-parse HEAD`.
2. **Gates:** `npm run lint`, `npm test` (1002/1003, 1 env skip), `npm run build`,
   `npm audit`, bundle secret scan, gitleaks — all green at the approved SHA.
3. **Hosted schema:** migrations are baseline + 97 (`supabase_migrations.schema_migrations` = 98
   entries, pending 0); the postflight in
   `docs/release/BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md` §5 still holds.
4. **Configuration (fail-closed):**
   - `NODE_ENV=production` (exact) — a deployed process with any other value aborts at startup.
   - `BOS_TRUST_PROXY_HOPS` set to the real proxy hop count.
   - `BOS_LISTINGS_DATABASE_URL` points at `obkfgxjzlscungkhbyvq`; `BOS_SERVER_HMAC_SECRET`
     is a ≥32-char non-placeholder secret; `APP_URL` is the canonical HTTPS origin.
   - `VITE_ENABLE_DEMO_DATA=false`, `VITE_BOS_LOCAL_DEV_AUTH=0`, sandbox flags unset.
5. **Backup:** confirm a fresh provider physical backup completed before the window
   (today’s daily backup pattern is 02:38Z; a manual backup can be requested in the dashboard).
6. **Payment provider:** Razorpay live keys/webhook endpoint configured and a test event
   acknowledged by the payments owner (not part of this repository’s evidence).
7. **Rollback readiness:** previous web bundle and API revision kept; `dist/` checksum recorded.

## 3. Deployment steps

1. Build the web bundle from the approved SHA: `npm ci && npm run build`.
   Record `shasum -a 256 dist/assets/* | sort` in the change record.
2. Deploy the API/server revision first (health checks must pass):
   - start with the production env above;
   - confirm boot log shows the resolved runtime mode and no database-free preview line.
3. Verify API readiness: `GET /health/live` → 200; `GET /api/health` → 200 (DB ready).
4. Deploy the web bundle to the static target; keep the previous bundle for rollback.
5. Android: upload the signed AAB (versionCode 10+ build) to **internal testing** only after
   Play Console access exists; do not promote to production without a separate decision.
6. Purge the CDN/static cache if applicable and verify headers (`CSP`, `X-Frame-Options`,
   `Strict-Transport-Security`, `Cache-Control: no-store` on `/api/*`).

## 4. Smoke tests (record pass/fail per item)

| # | Check | Expected |
|---|---|---|
| 1 | `GET /health/live` | 200 |
| 2 | `GET /api/health` | 200, DB ready |
| 3 | Home page | renders marketplace hub; no demo-fixture banner |
| 4 | Module routing | `#pg`, `#classes`, `#services`, `#venues`, `#stays`, `#movies` render; unknown hash falls back to hub |
| 5 | Google sign-in | redirects to the production OAuth client; callback returns to the app |
| 6 | Session | signed-in profile loads; logout revokes; a revoked token is rejected |
| 7 | Admin | non-admin cannot open `#admin`; an active admin can |
| 8 | Bookings (read-only) | listing/availability endpoints return server-computed prices |
| 9 | Payments | webhook endpoint rejects an unsigned payload; live checkout is not exercised without finance approval |
| 10 | Error handling | a 404/500 returns JSON without stack traces or SQL text |
| 11 | Rate limiting | an anonymous flood on a public route returns 429 with `Retry-After` |
| 12 | Android (internal track) | install from the internal track; app loads bundled assets; camera/mic/location prompts behave |

## 5. Rollback

**Web:** redeploy the previous `dist/` bundle (checksum recorded in §3). No database change.

**API:** redeploy the previous revision. The database stays forward-compatible: the applied
migrations are additive/forward-fix only. Do **not** reverse the booking-money revokes or the
stay-property binding policies — that reopens a security gap. If an application regression
requires a schema change, ship a new forward migration.

**Database recovery (only for data corruption):** restore the latest provider physical backup to
an isolated instance first, verify (see the 2026-12-13 rehearsal method: restore, compare row
counts on all 92 tables, verify 94/94 RLS and the postflight controls), then schedule a
production restore with the DBA. PITR is not enabled (R-5 `ACCEPT_DAILY_RPO`), so the recovery
point objective is up to 24 hours.

**Android:** the internal track can be halted; the upload key is stored in the protected GitHub
environment and the owner’s offline backup.

## 6. Abort criteria

Abort and roll back if any of: readiness fails, a smoke test regresses, authentication breaks,
payment webhooks error, the API logs a startup/config failure, or the error rate exceeds the
pre-window baseline during the observation window (recommended 30 minutes).

## 7. Evidence to record after the window

Deployed SHA, web bundle checksums, API revision, smoke-test results, start/end times, operator,
rollback decision, and any incident. Append to the canonical owner approval register.
