# BookOurSpace — Production Test Evidence

## Commands run in this session

| Command | Result | Notes |
|---|---|---|
| `npm run lint` (`tsc --noEmit`) | PASS (0 errors) | |
| `npm test` (`node tests/run-unit-suite.mjs`) | PASS (596 pass, 1 skipped, 0 fail) | Skipped test not counted as pass |
| `node scripts/check-client-bundle-secrets.mjs` | PASS (220 artifacts) | After `dist/` present |
| `bash supabase/tests/check_env_secrets.sh` | PASS | `.env`, `.env.local` clean |
| `npm run migration:preflight` | Requires loopback target; refuses hosted by design | Safety control verified |

## Additional test suites available (not all run this session)

- `npm run test:unit` — tsx test runner
- `npm run e2e` — Playwright chromium
- `npm run test:db` — local Supabase validation
- `npm run test:db:pg` — PG integration
- `npm run test:db:pg-payments` — PG payment E2E
- `npm run test:db:pg-admin` — PG admin E2E
- `npm run cap:android:debug` / `npm run cap:ios:debug` — native builds

## Blocked tests

- Database/RLS integration against production Supabase: BLOCKED (no hosted writes/tests).
- Browser E2E against production origin: BLOCKED (hosting not deployed).
- Android/iOS release (signed) builds: BLOCKED (signing unavailable).
- Dependency audit / secret scan full: local bundle scan PASS; `npm audit` not run this session (optional).

## Verdict

**PASS** for local gates run; hosted/E2E/signed-build evidence remains BLOCKED. No destructive tests performed.