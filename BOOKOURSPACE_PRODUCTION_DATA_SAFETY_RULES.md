# BookOurSpace production data safety rules

Supabase and any configured hosted PostgreSQL are treated as production until the project owner establishes otherwise from authoritative evidence. A repository label, project reference, local env file, publishable key, or development allowlist is not proof that writes are safe.

## Absolute boundaries for local setup and validation

- Do not deploy, package/release, alter cloud settings, change OAuth providers/redirect allowlists, rotate credentials, run migrations, or change database policies/schema as part of local setup.
- Do not create fake users, profiles, listings, bookings, inventory, payments, refunds, webhook events, or other production data.
- Do not run seed scripts, E2E suites, migration tests, or browser journeys against a hosted target. Do not assume a test name implies a disposable database.
- Do not submit application forms or save settings while a browser/native app points to hosted Supabase or a hosted backend. Reads and writes may use different services.
- Do not put database passwords, service-role/secret keys, OAuth client secrets, payment/webhook secrets, HMAC secrets, or any server credentials in `VITE_*`, React code, generated client assets, tracked files, screenshots, logs, chat, or shared packages.
- Do not change/clean/reset/stash/commit/push existing Git work as a validation shortcut.

## Safer validation hierarchy

1. Prefer static inspection and offline checks such as `npm run supabase:preflight`.
2. Use a browser preview with dotenv loading disabled and no inherited hosted credentials for UI smoke checks. This is now verified to keep `.env`/`.env.local` values out of client assets: with `BOS_DISABLE_ENV_FILE_LOADING=1`, Vite exposes no `VITE_*` keys and the hosted Supabase project reference never reaches the browser.
3. Use the unit runner only after verifying it isolates hosted markers and provisions its own disposable loopback PostgreSQL. The current `npm test` runner does this; tests may still deliberately modify the disposable cluster.
4. Use `npm run dev:local` only when wanting its local seeded fixture database. It applies migrations and inserts demo/location/E2E fixtures into its local `.local/stays-db` cluster, enables demo booking, and persists the cluster between runs. It is not automatically destroyed on app exit.
5. Before any future E2E/database integration run, inspect its config, child environment, and scripts and confirm the DB URL is loopback/disposable. Never trust only the command name.
6. Do not run hosted OAuth/payment test suites or scripts named `migration:apply`, `install_*_migrations`, `seed:*`, or test suites requiring an explicitly configured remote DB in this task.

## Credential/data hygiene

- `.env` and `.env.local` are ignored; keep them local. `.env.example` must contain placeholders only and no usable secrets.
- The browser may receive the Supabase URL and publishable/anon key; these are public credentials, not authorization to bypass RLS. All privileged Supabase and database credentials remain server-side.
- Never print complete environment contents. Safe inspection should emit only presence/absence, variable names, and carefully redacted target host/project metadata.
- A production-like app may trigger side effects through UI actions (emails, notifications, payment intents, audit records, OAuth identity creation) even if the operator does not expect them. Keep such actions out of smoke tests.
- Remove/avoid generated bundles containing secrets; do not package `.env` files.

## Project identity (owner-confirmed, shared project)

One Supabase project, `obkfgxjzlscungkhbyvq`, serves **both** production and development. Database, Auth, Storage and project configuration are shared; local PostgreSQL is the local data plane.

Because the same database holds both environments, isolation is logical only. Every hosted write therefore needs its own scoped approval, a verified restore point, and a rollback plan. A shared project makes privileged credentials more dangerous, not less: never place a service-role or secret key in client code, and never assume a row belongs to "just development".

SMS and Push remain **disabled** by owner decision.
