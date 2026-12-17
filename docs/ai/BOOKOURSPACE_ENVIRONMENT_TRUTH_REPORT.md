# BookOurSpace Environment Truth Report

## Correct classification

- Local Mac application: DEVELOPMENT.
- Local PostgreSQL 17/pgvector and Ollama: DEVELOPMENT.
- Hosted Supabase `obkfgxjzlscungkhbyvq` (`React`, Mumbai): PRODUCTION.
- Hosted development/staging Supabase project: NONE.

## Configuration inspection

Configuration was inspected with values redacted. `.env` and `.env.local` point the browser Supabase URL at the hosted production project, while `.env.local` points `BOS_LISTINGS_DATABASE_URL` at loopback PostgreSQL. This mixed configuration is a production-access hazard for local browser auth/storage and must not be used for test accounts or test sessions.

The repository contains explicit production guards and local-safety helpers. Local database test scripts clear hosted database selectors and require loopback targets. No hosted endpoint was contacted during this validation.

## References inspected

Application Supabase client/configuration, server production guard, PostgreSQL persistence policy, local safety shell helpers, migration installers, backup/preflight scripts, hosted assessment scripts, and AI tests were inspected. Hosted scripts are operator-gated and were not executed.

## Safety conclusion

Ordinary local PostgreSQL tests are protected by loopback-only safety checks. The local browser Supabase URL still requires operational discipline because it names production; local Auth infrastructure is not available in this workspace. Do not run local account/session/RLS tests until a loopback Supabase Auth stack or approved disposable local Auth substitute exists.
