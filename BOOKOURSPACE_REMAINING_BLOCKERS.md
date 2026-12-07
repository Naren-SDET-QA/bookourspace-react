# BookOurSpace Remaining Blockers

Date: 2026-12-03  
Repository: `/Users/aa/Downloads/bookourspace-react`

Owner decision 2026-12-03: `obkfgxjzlscungkhbyvq` is **DEVELOPMENT ONLY** (no production data). Production is **NOT CREATED / DEFERRED**, not an unidentified live target. Canonical record: `BOOKOURSPACE_ENVIRONMENT_CLASSIFICATION_20261203.md`.

Local Fast Track gates remain **READY FOR LOCAL TESTING**. Production launch remains **NO-GO** because production does not exist yet. See `BOOKOURSPACE_PRODUCTION_READINESS_OWNER_REPORT_20261203.md` for MCP, skills, disposable PostgreSQL evidence, and the Super Admin empty-audit honesty fix.

## Does not block local testing

- TypeScript, Vite production build, disposable Node suite (592 passed / 0 failed / 1 skipped).
- `test:db` ALL CHECKS PASSED.
- Chromium E2E 157 passed / 31 skipped / 0 failed, plus local-dev-roles 5/5 after Owner/Admin cases.
- Firefox E2E 158 passed / 1 flaky (retry pass) / 31 skipped / 0 failed.
- WebKit E2E 158 passed / 32 skipped / 0 failed.
- Stay payments, services API, PG integration, PG payments, PG admin (after Style 3 locator repair), services UI, local Realtime 7/7.
- Customer / Owner / Admin / Super Admin can be exercised via `BOS_LOCAL_DEV_AUTH=1` against loopback PostgreSQL.
- Production Node still refuses Mumbai (`DEVELOPMENT_SUPABASE_PROJECT_REFS`) when `NODE_ENV=production`. Leave `BOS_PRODUCTION_SUPABASE_PROJECT_ID` unset until a production project exists.

## Next development blocker

**Hosted development schema/ledger is behind the local migration chain.** Loopback `dev:local` + HMAC roles are the supported development path. Hosted Mumbai Auth (Vite `.env.local`) does not share identity with loopback listings/bookings. Aligning hosted development schema still needs `APPROVE HOSTED DEV REBUILD`; it is not authorized by the development-only decision.

Smallest safe action until that approve: keep `npm run dev:local` with `BOS_LOCAL_DEV_AUTH=1` and the four local HMAC roles. Do not apply hosted SQL.

## Blocks production launch (deferred — environment not created)

These are launch gates for a future production project. They do not block local/development work.

1. **Hosted development Google OAuth live proof** — not run. Browser tests intercept authorize URLs. Real Google against Mumbai Auth needs an approved development account. This is development work, not production.
2. **Hosted development schema alignment** — local chain applied 86 files on the disposable harness; hosted Mumbai history remains behind. Still requires `APPROVE HOSTED DEV REBUILD`. No hosted SQL was applied.
3. **Hosted RLS with real Auth JWTs** — Super Admin `/api/super-admin/*` still requires `x-supabase-access-token` plus `is_current_user_super_admin` when not using local-dev. Local-dev PostgreSQL fallback is development-only.
4. **Live payments/refunds** — Razorpay/UPI sandbox and signature tests passed locally. Provider-verified live settlement was not run (production-only; keep disabled).
5. **`cli_login_postgres` on the development project** — not re-queried and not altered. Keep NOLOGIN. DROP/rotation remains owner-gated. Do not run Supabase CLI 2.117.0 `dump --dry-run` against the linked project.
6. **Mixed hosted development Auth vs loopback listings** — `.env.local` Vite client still targets hosted Mumbai Auth; listings/bookings use loopback PostgreSQL. Local UI testing uses HMAC roles. Hosted Google will not attach to loopback bookings.
7. **Opt-in Chromium/Firefox/WebKit journeys** — venue authenticated UI, movies-showtimes, Stay 2 cloud smoke, production-hosted GET, and related specs still skip unless their env flags or Google fixtures are supplied.
8. **Firefox flake** — Halls signed Storage URL assertion passed on retry. Treat as a timing flake, not a closed defect.
9. **Native Android/iOS runtime** — not run in this Fast Track.
10. **Dirty working tree** — 200+ modified/untracked paths preserved. Release integration still needs an owner review of unrelated GPS/admin/UI work.

## Stopped on purpose

- Hosted migrations, role SQL, credential rotation, deployments, commits, and pushes.
- Signing `migration-deployment-policy.json` or setting `BOS_MIGRATION_OWNER_AUTHORIZATION`.
- Weakening fail-closed payment, RLS, or production-guard tests.
- `npm run test:db:mumbai-oauth` (hosted).
