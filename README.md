# BookOurSpace — Final Full Repository

Full-stack BookOurSpace marketplace for PGs, Classes, Function Halls, Home Services, Stays and Movies — with server-authoritative bookings, admin controls, Style 1/2/3 layouts and the dynamic Classes course detail sheet.

This `main` branch is the **complete repository**: application, server, tests, e2e, Android/iOS Capacitor projects, deployment configuration and Supabase migrations.

## Google AI Studio

Import **Naren-SDET-QA/bookourspace-react → main** into a **new** AI Studio app. AI Studio imports a snapshot and does not sync an existing app.

Add in **AI Studio → Settings → Secrets** when server-backed routes are needed:

- `BOS_LISTINGS_DATABASE_URL` — Supabase Mumbai pooler URL with `sslmode=verify-full`
- `BOS_ALLOW_REMOTE_DEVELOPMENT_DATABASE=1` — explicit opt-in for remote DEV DB
- `BOS_DEVELOPMENT_DATABASE_PROJECT_ID=obkfgxjzlscungkhbyvq`
- `BOS_DEVELOPMENT_DATABASE_HOST=aws-0-ap-south-1.pooler.supabase.com` — approved pooler host
- `BOS_SERVER_HMAC_SECRET` — 64+ random characters
- `SUPABASE_SECRET_KEY` — server-only
- `VITE_SUPABASE_URL=https://obkfgxjzlscungkhbyvq.supabase.co`
- `VITE_SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq`
- `VITE_SUPABASE_DEVELOPMENT_PROJECT_ID=obkfgxjzlscungkhbyvq`
- `VITE_SUPABASE_PUBLISHABLE_KEY` — public publishable/anon key

## Local Supabase development safety

The hosted project `obkfgxjzlscungkhbyvq` in `ap-south-1` is shared by
Development and Production. Local development and automated tests must use
local Supabase or loopback PostgreSQL only; they must not use hosted customer
data.

Run the local application with the disposable loopback database:

```sh
npm run dev:local
```

Run focused local isolation tests with Docker and synthetic data:

```sh
bash supabase/tests/local_safety_contract_test.sh
bash supabase/tests/run_local_auth_isolation.sh
bash supabase/tests/run_local_storage_isolation.sh
bash supabase/tests/run_local_supabase_realtime_e2e.sh
```

These entry points reject hosted Supabase URLs, clear inherited hosted
database selectors, force local project identifiers, and use only loopback
endpoints. Hosted migrations, backups, and read-only checks are separate,
explicitly approved operations.
- `GEMINI_API_KEY` — usually injected by AI Studio

Then `npm install` and `npm run dev`. The development frontend preview starts without
PostgreSQL; readiness reports unavailable until a database is configured. Production
still fails closed without PostgreSQL and the server HMAC secret.

Demo fixtures are **off by default**, including in the AI Studio `/app/applet`
preview, so that build shows real data from the configured database. To preview
sample content deliberately, set `VITE_ENABLE_DEMO_DATA=true` together with
`VITE_AI_STUDIO_DEMO=true` (or rely on local `DEV` mode); fixture cards are marked
as samples and must never be treated as inventory.

## Full local development

```bash
npm install
npm run dev:local   # starts the bundled local PostgreSQL workflow
npm run lint
npm run build
npm test            # unit/API tests
npm run e2e         # Playwright Chromium
```

`npm run dev` starts the server directly. Set `BOS_LISTINGS_DATABASE_URL` for
server-backed development routes, or use `dev:local` on a developer machine.

## Native

```bash
npm run cap:sync
npm run cap:open:android
npm run cap:open:ios
```

Android/iOS source is included. Release signing keys, `android/local.properties`, keystores and store credentials are intentionally not committed.

## Included

- Complete `src/`, `server.ts`, `public/`
- Style 1/2/3 and dynamic Classes detail
- `tests/`, `e2e/`, Playwright config
- Android and iOS Capacitor projects (source only)
- `deploy/` Cloud Run/native production configuration
- Full `supabase/` migrations and test tooling
- `scripts/`, `patches/`, AI Studio metadata

## Security

Never put a database password, HMAC secret, service-role key or `sb_secret_` value in any `VITE_*` variable. Only public client IDs/URLs belong there.
