# BookOurSpace Remediation Changelog

Date: 2026-12-01  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Scope: Fast Track complete remediation for **local testing**. No commits, pushes, hosted SQL, role changes, or credential rotation.

## Safety

- Existing dirty and untracked files were left in place.
- No `git reset`, `clean`, `stash`, commit, or push.
- No hosted Supabase migrations, SQL role changes, or deployments.
- `cli_login_postgres` was not touched.
- Security tests and fail-closed production guards were not weakened to obtain passing results.
- Destructive PostgreSQL suites run only on throwaway loopback clusters, never on `127.0.0.1:55440/bookourspace_dev` or hosted Mumbai.
- Isolated Realtime E2E used `supabase start --workdir` on a throwaway directory (API `127.0.0.1:60400`). The linked Mumbai project was not used.

## Application

### Local-dev authentication and Super Admin scope (`server.ts`)

- `SessionClaims` now includes optional `scope: 'super_admin'`.
- `POST /api/auth/local-dev/session` still 404s in production and unless `BOS_LOCAL_DEV_AUTH=1`.
- Requested roles: `customer`, `provider` (Owner), `admin`, `super_admin`. Unknown values map to `customer`.
- Super Admin selection requires `profiles.is_super_admin is true`. A customer email cannot escalate.
- Admin selection prefers `role = 'admin'` and does **not** attach Super Admin scope.
- Super Admin (or email of a Super Admin profile) attaches HMAC `scope: 'super_admin'`.
- `verifySuperAdmin` still prefers a Google JWT + `is_current_user_super_admin` RPC. When that token is absent, **and** `NODE_ENV !== production` **and** `BOS_LOCAL_DEV_AUTH=1`, it re-reads `profiles.is_super_admin` on loopback PostgreSQL. Production never takes that path.

### Local-dev UI (`src/components/SupabaseAuthModal.tsx`)

- Local development sign-in now offers Customer, Owner, Admin, and Super Admin.
- Roles are requested from the server. The browser does not grant a role locally.
- Test ids: `local-dev-signin-customer`, `local-dev-signin-provider`, `local-dev-signin-admin`, `local-dev-signin-super-admin`.

### Local seed (`scripts/seed-stays-demo.ts`)

- Adds ordinary admin `demo.ordinary.admin@bookourspace.local` (`is_super_admin = false`) beside the existing Super Admin demo host, so Admin vs Super Admin can be distinguished on a fresh local catalog. Existing databases with stay rows already present are not rewritten.

## Test infrastructure

- `tests/lib/disposable-postgres.mjs` — throwaway cluster; refuses shared ports 55440/55442 and `bookourspace_dev` as admin targets.
- `tests/run-unit-suite.mjs` — default `npm test`. Strips hosted Supabase URLs from the child env, points `BOS_LISTINGS_DATABASE_URL`, location/ads/session-revocation test DSNs at the disposable cluster, and clears `BOS_LOCAL_DEV_AUTH` unless a test sets it.
- `package.json` `"test": "node tests/run-unit-suite.mjs"`; `"test:unit"` remains the no-cluster Node runner.
- Playwright webServer sets `BOS_LOCAL_DEV_AUTH=1` and `VITE_BOS_LOCAL_DEV_AUTH=1` on the isolated port.

## New / updated tests

- `tests/local-dev-session.test.mjs` — Customer/Owner/Admin/Super Admin HMAC binding; Super Admin overview 200 vs customer/admin 403; Super Admin + customer email → 404.
- `tests/authentication-security.test.mjs` — local-dev route 404 unless opted in; child env clears inherited `.env.local` DSN and local-dev flags.
- `tests/authorization-negative-gaps.test.mjs` — Super Admin request requires `is_super_admin`.
- `tests/auth-frontend-guards.test.mjs` — modal offers four roles without client-side grant.
- `e2e/local-dev-roles.spec.ts` — four buttons; Owner and Customer cannot open Ad Management; Admin opens the console without Super Admin scope; Super Admin can.
- `tests/pg-admin-browser-journey.e2e.mjs` — Style 3 card locators (`View` / `View & book`), `#pg-search`, `bos_entry_choice_v1=signed-in`, Escape then Bottom Navigation **My Bookings**, a11y names checked while the availability panel is mounted.

## Files touched in this Fast Track

Modified: `package.json`, `playwright.config.ts`, `scripts/seed-stays-demo.ts`, `server.ts`, `src/components/SupabaseAuthModal.tsx`, `tests/auth-frontend-guards.test.mjs`, `tests/authentication-security.test.mjs`, `tests/authorization-negative-gaps.test.mjs`, `tests/pg-admin-browser-journey.e2e.mjs`.

Added: `tests/lib/disposable-postgres.mjs`, `tests/run-unit-suite.mjs`, `tests/local-dev-session.test.mjs`, `e2e/local-dev-roles.spec.ts`, plus the four Fast Track reports.

`server.ts` and several tests were already dirty before this session. Only the authentication, Super Admin, test-runner, role E2E, and PG admin browser-journey hunks above were added here. Unrelated user work was not reverted.
