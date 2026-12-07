# BookOurSpace — Local React + Capacitor Configuration

## Verified

| Item | Evidence | Status |
|---|---|---|
| One React + TypeScript codebase | `package.json`, `src/`, `vite.config.ts` | PASS |
| Capacitor Android + iOS | `@capacitor/android`, `@capacitor/ios` 8.6.0; `capacitor.config.ts` | PASS |
| Capacitor appId/appName/webDir | `com.bookourspace.app` / `BookOurSpace` / `dist` | PASS |
| Android scheme HTTPS / iOS scheme capacitor | `capacitor.config.ts` | PASS |
| Env files ignored by Git | `.gitignore` | PASS |
| Safe env template exists | `.env.example` (placeholders only) | PASS |
| Public-only client Supabase keys | `supabaseConfig.ts` refuses secret/service-role/DB URL | PASS |
| No service-role in browser bundle | `check-client-bundle-secrets.mjs` PASS | PASS |
| Native API origin config | `VITE_NATIVE_API_ORIGIN` documented (set at native build time) | PASS (template) |
| OAuth callback/deep-link consistency | Documented in `.env.example` + code | PASS (code review) |
| Error handling/logging | Supabase client logs config errors only; no secret values | PASS (code review) |

## Mac startup & validation commands

```bash
# Install
npm install

# Typecheck
npm run lint

# Unit/integration tests
npm test

# Production build
npm run build

# Bundle secret scan
node scripts/check-client-bundle-secrets.mjs

# Env secret scan
bash supabase/tests/check_env_secrets.sh

# Dev server (local)
npm run dev
# or with stays DB:
npm run dev:local

# Capacitor sync + native builds
npm run cap:sync
npm run cap:android:debug
npm run cap:ios:debug
```

## Production (native) build requirements

- `NODE_ENV=production`
- `APP_URL=https://<canonical-api-host>`
- `VITE_NATIVE_API_ORIGIN=https://<canonical-api-host>` (baked at native build time)
- `BOS_LISTINGS_DATABASE_URL=<Mumbai pooler URI>?sslmode=require`
- TLS terminator in front of Node server
- No `.env` with secrets committed (gitignored)

## Verdict

**PASS** (local configuration) — production deployment still gated by hosted blockers in the master register.