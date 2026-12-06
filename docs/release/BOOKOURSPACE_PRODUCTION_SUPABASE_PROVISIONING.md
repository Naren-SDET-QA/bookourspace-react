# Production Supabase provisioning requirements

Status: **PREPARED — PROJECT NOT CREATED**  
Date: 2026-11-30  
This packet does **not** create a Supabase project, copy Mumbai, or invent a project reference.

## Identity rule

Mumbai `obkfgxjzlscungkhbyvq` is **development**. Production Node refuses it (`PRODUCTION_SUPABASE_TARGET_IS_DEVELOPMENT`). A dedicated production project must exist before Cloud Run, hosted migrations, or production E2E.

Do not fill `BOS_PRODUCTION_SUPABASE_PROJECT_ID` until the owner supplies the real ref. Never guess a ref.

## Owner must provision (dashboard)

1. New Supabase project, name distinct from development `React`.
2. Region: `ap-south-1` unless the owner records a different production region.
3. PostgreSQL 15+ (local rehearsal is 17.11; match major version when possible).
4. Record the 20-character project ref. Confirm it is **not** in `DEVELOPMENT_SUPABASE_PROJECT_REFS` (`obkfgxjzlscungkhbyvq`, `ezrxykyocgbolpaebnqx`, `sfoizxarbljhldmkgsma`).
5. Pause: owner writes the ref into Secret Manager / envsubst only, never into git.

## Auth

- Google provider enabled; email/password and phone **off** unless the owner changes product policy.
- Site URL = production `APP_URL` (HTTPS Cloud Run URL after first revision).
- Redirect: `https://<production-ref>.supabase.co/auth/v1/callback` plus `https://<APP_HOST>/auth/callback` and Capacitor `com.bookourspace.app://auth/callback`.
- Do not copy development Auth users.

## Database and Storage

- Apply schema only through a production installer after backup/PITR, never `supabase db push`.
- Storage buckets `bos-public-media` and `bos-private-documents` (not public), plus private profile media if the chain requires it.
- RLS enabled on every public table; ads role `bookourspace_ads_server` **NOLOGIN**; session revocations in `private`.
- Pooler: session mode port 5432, user `postgres.<production-ref>`, `sslmode=require`.
- Database password stored only in Secret Manager `bos-listings-database-url`. Do not reuse the development password.

## PITR and backup

- Enable PITR before the first production apply.
- Record retention days and region.
- Encrypted `pg_dump` is additive; it is not PITR.

## Application wiring (after the ref exists)

Set the same ref in:

- `BOS_PRODUCTION_SUPABASE_PROJECT_ID`
- `SUPABASE_PROJECT_ID` / `VITE_SUPABASE_PROJECT_ID`
- `SUPABASE_URL` / `VITE_SUPABASE_URL` = `https://<ref>.supabase.co`
- Cloud Run envsubst `SUPABASE_PROJECT_ID`
- Cloud Build `_VITE_SUPABASE_PROJECT_ID`

Disagreeing values fail closed.

## Not done

No production project was created. No production ref is recorded here.
