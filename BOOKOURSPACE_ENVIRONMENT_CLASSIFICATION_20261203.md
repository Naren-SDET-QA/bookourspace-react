# BookOurSpace environment classification

Date: 2026-12-03  
Repository: `/Users/aa/Downloads/bookourspace-react`  
Owner decision (this session): `obkfgxjzlscungkhbyvq` is **DEVELOPMENT ONLY** and contains no production data. A separate Supabase production project will be created later at launch. Do not create or pay for one now.

## Classification

| Environment | Identity | Status |
| --- | --- | --- |
| Hosted development | Supabase `obkfgxjzlscungkhbyvq` (ap-south-1 / Mumbai) | **CONFIRMED DEVELOPMENT.** Safe local implementation, testing, schema/RLS validation, and local integration continue against this target and against loopback PostgreSQL. |
| Local development | Loopback PostgreSQL + `npm run dev:local` + `BOS_LOCAL_DEV_AUTH=1` | **SUPPORTED** for listings, bookings, and role testing. |
| Production Supabase | Dedicated project, not Mumbai | **NOT CREATED / DEFERRED BY OWNER.** This is not an unidentified existing production target. |
| Production GCP / Cloud Run | Dedicated project, service, region, revision | **NOT CREATED / DEFERRED.** Local gcloud has no production project. Do not enable Cloud Run APIs on BookMySpace projects. |

`src/server/supabaseProductionGuard.ts` keeps `obkfgxjzlscungkhbyvq` in `DEVELOPMENT_SUPABASE_PROJECT_REFS`. `NODE_ENV=production` still requires a dedicated `BOS_PRODUCTION_SUPABASE_PROJECT_ID` and still refuses this development ref. Leave that variable unset until a production project exists.

## Allowed now

- Local implementation, tests, disposable PostgreSQL, and loopback `dev:local`.
- Schema/RLS validation on throwaway clusters.
- Hosted **read-only** inspection of the development project after MCP/CLI auth, without treating it as production.
- Closing development defects and security issues in this worktree.

## Forbidden until a later, scoped owner yes

- Create a new Supabase project or incur extra paid resources for production.
- Deploy to production, set `NODE_ENV=production` against Mumbai, or fill production credentials.
- Hosted SQL/migrations, role changes, credential rotation, Cloud Run, billing, store publish.
- `supabase db push`, CLI 2.117.0 `dump --dry-run` against the linked project, or changing `cli_login_postgres`.
- Git stage/commit/push/reset/stash/discard without separate approval.

Hosted development writes still need `APPROVE HOSTED DEV REBUILD` (or a later per-action yes). Confirming the project is development does not authorize writes.

## Production-only integrations

Leave SMS, push, live Razorpay, production HMAC/DSN, and native release signing disabled or mocked. Owner INCLUDE/DEFER for SMS and Push remains open; both stay deferred.

## Verdict

- **Local / development testing:** GO.
- **Hosted development writes:** NO-GO until a scoped approve.
- **Production launch:** NO-GO — production environment not created.


---

## Addendum — 2026-12-04 (owner decision supersedes)

The owner has since confirmed that `obkfgxjzlscungkhbyvq` is used for **both** production and development. Statements above that describe it as development-only, or that expect a separate production project, are superseded. See `src/server/supabaseProductionGuard.ts` and `deploy/env.production.example` for the enforced configuration.
