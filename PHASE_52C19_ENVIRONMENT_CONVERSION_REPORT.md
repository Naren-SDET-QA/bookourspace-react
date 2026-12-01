# PHASE 52C.19 — Environment conversion report

Date: 2026-12-01 (UTC)
Owner decision: hosted project `obkfgxjzlscungkhbyvq` is PRODUCTION. Local Mac PostgreSQL and React are DEVELOPMENT. No second Supabase project. No additional subscription.

## Architecture (implemented)

| Environment | Target | Project ID |
|---|---|---|
| Production | Hosted Supabase Mumbai `ap-south-1` | `obkfgxjzlscungkhbyvq` (preserved) |
| Development | Loopback PostgreSQL `127.0.0.1:55442/bookourspace_dev` and local Supabase `http://127.0.0.1:55421` | `local` |

Retired refs remain refused: `ezrxykyocgbolpaebnqx` (Stockholm), `sfoizxarbljhldmkgsma` (previous Mumbai).

## Conversion actions

- Production guard now treats `obkfgxjzlscungkhbyvq` as the only acceptable production project. A different hosted ref fails closed.
- Client resolver refuses to allowlist the production project as development. A hosted production URL requires `VITE_SUPABASE_PRODUCTION_PROJECT_ID=obkfgxjzlscungkhbyvq`.
- `.env.example` is a local-development template (`project ID local`, loopback URL, listings DSN on port 55442).
- Untracked `.env.local` was rewritten to local services. Hosted URL, production project allowlist, and server-side Supabase secret keys were removed from that file. Values are not reproduced here.
- Unit-test runner strips inherited hosted URLs/secrets and pins local Supabase variables.
- Playwright webServer declares the hosted project as production for OAuth URL inspection and uses a synthetic publishable key. It does not allowlist production as development.
- Local `scripts/dev-with-stays-db.sh` refuses a non-loopback `BOS_LISTINGS_DATABASE_URL`.

## Hosted identity (live, 2026-12-01)

- Project name: React
- Status: `ACTIVE_HEALTHY`
- Region: `ap-south-1`
- PostgreSQL: 17.11.0.011
- Organization: Babu, plan **pro**
- Edge Functions: none (`[]`)
- Storage buckets: `bos-public-media`, `bos-private-documents`, `bos-private-profile-media` (all non-public)

## Local Supabase stack

`supabase/config.toml` expects API port 55421 and DB port 55422. Port 55422 is already bound by an unrelated Docker restore container (`supabase_db_r8_chain_20261029`). Local Auth/Storage were **not** started, to avoid a port collision and to avoid creating paid infrastructure.

Local listings PostgreSQL **is** listening on `127.0.0.1:55442`. The React client stays disabled until a local publishable key replaces the `.env.example` placeholder (`supabase-dev-preflight` currently FAIL for that placeholder, which is the intended fail-closed state).

## Cost

No new Supabase project. No plan change. No PITR addon. No Cloud Run API enablement. No IPv4/custom-domain addon.
