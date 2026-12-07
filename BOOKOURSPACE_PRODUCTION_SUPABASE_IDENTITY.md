# BookOurSpace — Production Supabase Identity

Owner decision 2026-12-03: `obkfgxjzlscungkhbyvq` is **DEVELOPMENT ONLY**. A production Supabase project is **NOT CREATED / DEFERRED**. See `BOOKOURSPACE_ENVIRONMENT_CLASSIFICATION_20261203.md`.

## Development target (confirmed)

- Project reference: `obkfgxjzlscungkhbyvq`
- Region (documented): `ap-south-1` (Mumbai)
- PostgreSQL version (documented by prior phase): 17.11
- Role: development. Contains no production data.
- Source of reference: `.env.example`, `BOOKOURSPACE_PHASE15_SUPABASE_SECURITY_CLOSURE.md`, `supabase/tests/mumbai_readonly_identity_preflight.sh` (expected pooler host `aws-0-ap-south-1.pooler.supabase.com`, user `postgres.obkfgxjzlscungkhbyvq`)

## Verification status

| Item | Evidence available locally | Status |
|---|---|---|
| Project ref + region | Documented in `.env.example` and prior reports | BLOCKED (hosted read not performed this session) |
| Database version + schema | Prior phase reports only | BLOCKED |
| Auth configuration | Client resolver + `.env.example` redirect URIs | BLOCKED |
| Storage buckets + policies | Migrations reference buckets; hosted inventory not read | BLOCKED |
| Deployed Edge Functions | Prior inventory reported "No Edge Functions returned" | BLOCKED |
| Production client config | `src/lib/supabaseConfig.ts` (no implicit target; public keys only) | PASS (code-level) |

## Critical constraint

The development project ref (`obkfgxjzlscungkhbyvq`) is the value in `.env.example` and `VITE_SUPABASE_DEVELOPMENT_PROJECT_ID`. The production env template (`deploy/env.production.example`) still requires a *dedicated* production project ref when production is later created. Do not set `BOS_PRODUCTION_SUPABASE_PROJECT_ID` to Mumbai. Do not create that production project now.

## Required owner evidence before any hosted change

1. Authenticated read-only Supabase dashboard/CLI output showing project ref, region, DB version.
2. Auth providers (Google) enabled state and exact redirect/callback URLs.
3. Storage bucket list and policy definitions.
4. Edge Function list (or confirmed none).
5. Migration ledger (`supabase_migrations.schema_migrations`) version list.
6. Backup/PITR status.

## Owner actions

- Provide read-only hosted evidence (redacted) for the items above.
- Confirmed 2026-12-03: `obkfgxjzlscungkhbyvq` is development-only. Production is deferred.
- Do not run commands that could recreate the temporary CLI login role; use the secured named-service flow in `supabase/tests/mumbai_readonly_identity_preflight.sh`.

## Verdict

**Development target confirmed.** Production identity is **not created / deferred**, not blocked on finding an existing production project. No hosted writes were performed.