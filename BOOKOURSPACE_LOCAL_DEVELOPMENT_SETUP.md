# BookOurSpace local development setup (Mac)

**Scope:** run the existing React + Vite + Express + Capacitor project locally. This guide does not deploy, migrate, seed, reconfigure hosted Supabase/Auth, or create a Flutter app.

## Verified configuration and important uncertainty

- This is a React/TypeScript + Vite application served with Express, with Capacitor Android and iOS projects retained. `npm run dev` starts the Express server with Vite middleware; default port is **3000** (override with `PORT`).
- `capacitor.config.ts` sets app id `com.bookourspace.app`, web output `dist`, Android scheme `https`, and iOS scheme `capacitor`.
- The existing ignored `.env` and `.env.local` files both select Supabase project reference `obkfgxjzlscungkhbyvq`. Their values were not disclosed. The key/config values pass local metadata checks; that does not prove the cloud role or key ownership.
- **Project role is unresolved.** The runtime production guard classifies `obkfgxjzlscungkhbyvq` as development and rejects it as production unless an explicit production project override exists. Other repository reports call it production. This guide does not override that guard or label the project production. Treat it as a configured hosted target with unverified role; do not use it for writes until an operator independently resolves its role and confirms the intended behavior.
- The repository's current local Supabase setup notes contain stale claims (including that env files are absent and no compatible target exists). This file and the companion connection/safety notes record the current observed local metadata; they do not make cloud changes.

## Install and inspect locally

From the repository root:

```bash
npm install
npm run supabase:preflight
npm run lint
npm run build
```

`npm run supabase:preflight` is an offline check: it reads `.env.local` directly and prints project-reference/status information and errors, never the key. It does not prove remote project ownership, remote schema, network reachability, or that writes are safe.

## Start the web app

### Isolated local startup (recommended for browsing)

This prevents both Express dotenv loading and Vite's client-side `.env` loading of `.env.local` / `.env`. Start without inherited Supabase credentials if possible. The frontend then has no configured hosted Supabase target and should fail closed for live Supabase; server-backed features may use the local compatibility behavior. No database seeding is performed by this command.

> This isolation relies on a one-line change made to `vite.config.ts` during this setup: `envDir` becomes `false` when `BOS_DISABLE_ENV_FILE_LOADING=1`, so Vite cannot read the env files behind the server's back. With the variable unset, Vite keeps its default behavior. Revert that line if you prefer the upstream behavior.

```bash
BOS_DISABLE_ENV_FILE_LOADING=1 npm run dev
```

Open `http://localhost:3000`. Stop with Ctrl-C. If the port is occupied, choose another explicitly, e.g. `PORT=3010 BOS_DISABLE_ENV_FILE_LOADING=1 npm run dev`.

> The process environment takes precedence over dotenv. If your shell already exports `VITE_SUPABASE_*`, `BOS_LISTINGS_DATABASE_URL`, or other service settings, unset them for isolated startup. Do not print or paste their values into logs/chat.

### Existing hosted Supabase config (read-only use only)

The regular command loads `.env.local` and `.env` (unless `BOS_DISABLE_ENV_FILE_LOADING=1`). It will expose the configured public Supabase URL/key to the browser and may enable hosted Auth/data paths. Use only for explicitly read-only exploration while the project role is unresolved:

```bash
npm run supabase:preflight
npm run dev
```

Do not submit forms, change profiles/settings, save App Builder configuration, create listings/bookings, or invoke payment/refund flows against the hosted target. Some actions may be implemented through the Express/PostgreSQL backend rather than Supabase's browser client. See [production connection notes](BOOKOURSPACE_LOCAL_PRODUCTION_SUPABASE_CONNECTION.md) and [data safety rules](BOOKOURSPACE_PRODUCTION_DATA_SAFETY_RULES.md).

## Local database options

The normal `npm run dev` does **not** automatically start the local stays PostgreSQL harness. The repository provides `npm run dev:local`, but it initializes a local PostgreSQL cluster, applies schema/migrations, inserts demo/location rows, and upserts E2E cinema fixtures; it also enables demo booking. Use it only when you deliberately want that disposable local fixture environment, after reviewing `scripts/dev-with-stays-db.sh`. It is not a safe way to validate production data and is not needed for basic web startup.

The general `npm test` runner starts a disposable local PostgreSQL cluster, applies migrations in that temporary cluster, and runs the tests with hosted project markers removed from the child environment. It is designed to keep test database writes local; still inspect any newly introduced test/scripts before running them. Do not use database, E2E, seed, migration-apply, OAuth-against-hosted, or payment suites against a real Supabase project.

## Capacitor local builds

Capacitor packages the Vite build from `dist`. Native API requests need `VITE_NATIVE_API_ORIGIN` set at build time to the BookOurSpace API origin (not Supabase). Local HTTP is accepted only for loopback aliases (`localhost`, `127.0.0.1`, `[::1]`, Android emulator `10.0.2.2`); remote origins must be HTTPS. The server CORS allowlist is `BOS_NATIVE_APP_ORIGINS`, defaulting to `capacitor://localhost` and `https://localhost`.

For local simulator/emulator work, set `VITE_NATIVE_API_ORIGIN` only to the local API server you intend to use, and ensure the server has the matching CORS origins. Do not guess a remote API origin. Builds can bake environment values into client assets; never supply server secrets through any `VITE_*` variable.

```bash
npm run cap:android:debug
npm run cap:ios:debug
```

Android requires Android SDK/Gradle tooling. iOS Simulator requires Xcode and an available iOS simulator SDK. Both scripts build the web assets and sync the native project before compiling. These commands modify generated `dist` and native sync/build outputs; review `git status` before/after and do not clean or reset existing work.

Both debug scripts are now verified end-to-end on this Mac: iOS with Xcode 26.5 / iOS 26.5 simulator SDK, Android with the SDK at `android/local.properties` → `~/Library/Android/sdk` (compile/target SDK 36, min SDK 24). The Android build writes `android/app/build/outputs/apk/debug/app-debug.apk`.

The repository tracks `android/gradlew` as mode `100644`, so `./gradlew` cannot execute (`Permission denied`). Rather than change a tracked file mode, `package.json` now invokes the wrapper through the shell:

```json
"cap:android:debug": "npm run build && cap sync android && cd android && bash ./gradlew assembleDebug"
```

`npm run cap:android:debug` therefore works unchanged for callers. If you prefer to restore the conventional executable bit instead (`chmod +x android/gradlew`), that is a separate, git-visible decision.

## OAuth

Browser OAuth uses the configured Supabase Auth provider and browser callback path `/auth/callback`; native callback parsing accepts only `com.bookourspace.app://auth/callback`. Local redirects must already be authorized by the hosted Auth project. This task does not change Google/Supabase OAuth configuration. Avoid starting a hosted sign-in flow unless you intend to contact that Auth service; do not create test users.

## Before committing

This worktree carries a large amount of pre-existing work. Stage by explicit path only, never with `git add -A` / `git add .` / `git commit -a`, and never with `reset`, `clean`, `stash`, or `checkout -- .`. The step-by-step commit-safety checkpoint, including the exact commands and the expected diff shape, is in [the validation record](BOOKOURSPACE_LOCAL_DEVELOPMENT_VALIDATION.md#commit-safety-checkpoint).
