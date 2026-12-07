# Local connection to the configured Supabase project

## Owner-confirmed architecture (2026-12-03, revised)

| Environment | Backend |
|---|---|
| Development | local PostgreSQL for data, plus the shared hosted Supabase project for Auth/Storage |
| Production | the **same** Supabase project **`obkfgxjzlscungkhbyvq`** (Mumbai, ap-south-1) |

The owner confirmed that one Supabase project serves **both** production and development. Database, Auth, Storage and project configuration are shared. There is **no Supabase-project-level isolation** and no second project is created; GCP / Cloud Run remains out of scope.

What this changes in code:

- `src/server/supabaseProductionGuard.ts` no longer lists `obkfgxjzlscungkhbyvq` as a development reference. Production still requires an explicit `BOS_PRODUCTION_SUPABASE_PROJECT_ID`, still refuses disagreeing variables, and now **allows** the shared project to be designated development in the same process — that is the architecture, not a mistake.
- `.env.example` documents the shared project; `deploy/env.production.example` declares `obkfgxjzlscungkhbyvq` explicitly.
- Legacy (`ezrxykyocgbolpaebnqx`) and retired (`sfoizxarbljhldmkgsma`) projects remain denied as production targets.

Isolation is now **logical, not physical**: the same database holds development and production rows. That raises the bar for every write, so all hosted mutations still need scoped approval and a verified restore point.

## Safe local checks

```bash
npm run supabase:preflight
```

This is offline and does not contact Supabase. It reads the local `.env.local` file directly, checks explicit URL/project-id/development-allowlist/key syntax and agreement, but cannot prove project role, actual cloud key association, remote reachability, schema compatibility, OAuth configuration, RLS, or permissions. Its PASS output is configuration validation, not authorization to write hosted data.

For a local React preview that deliberately avoids loading dotenv files:

```bash
BOS_DISABLE_ENV_FILE_LOADING=1 npm run dev
```

Ensure the current shell does not have inherited `VITE_SUPABASE_*` or server database credentials. Without explicit frontend config, Supabase remains disabled. This setting prevents server dotenv file loading and, because `vite.config.ts` maps it to `envDir: false`, also stops Vite from loading `.env`/`.env.local` into `import.meta.env`. Process environment variables still take precedence.

Verified locally: with the flag set, Vite resolves `envDir=false`, exposes zero client `VITE_*` keys, and its dev transform of `src/lib/supabaseClient.ts` contains neither the project reference nor `supabase.co`; with the flag unset, the same module does contain them. The isolated preview therefore does not ship the hosted Supabase URL/key to the browser.

## If an operator confirms the intended project role

Use these steps only after independently confirming whether the target is production or development and approving the corresponding use:

1. Keep all values in ignored `.env.local` (or a secret manager); never paste them into source, client-safe docs, Git, or a Drive package.
2. Use only a Supabase **publishable** key or legacy **anon** key in `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY`. Never use `sb_secret_*`, `service_role`, a database URL/password, or any privileged key in `VITE_*`.
3. Keep the explicit `VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, and `VITE_SUPABASE_DEVELOPMENT_PROJECT_ID` consistent for a deliberately designated development target. Never put a production project in the development allowlist.
4. For server persistence, the application uses `BOS_LISTINGS_DATABASE_URL`; Supabase pooler traffic must use TLS. This server credential is not a frontend setting. Do not set it to a hosted database for this local task without explicit operational authorization and read/write impact review.
5. Run preflight again and inspect only its non-secret status output. The preflight does not connect to Supabase.
6. Review `src/server/supabaseProductionGuard.ts` and `src/server/postgresPool.ts` before changing server environment. Production has additional `APP_URL`, HTTPS, database TLS, and Supabase project-separation gates.

## Browser and native networking

- Browser Supabase Auth/data uses the public configured target. Hosted Auth callbacks depend on hosted redirect configuration; this setup does not modify it.
- Native `/api/*` calls require `VITE_NATIVE_API_ORIGIN` baked at build time. It must be the BookOurSpace API origin, never a Supabase origin. No fallback is selected when absent.
- Native API calls attach the app's session bearer token where available. API CORS reads the exact comma-separated `BOS_NATIVE_APP_ORIGINS` allowlist; defaults are `capacitor://localhost` and `https://localhost`.
- Remote native API hosts must be HTTPS. HTTP is accepted only for named loopback/emulator aliases. Do not set an unknown remote origin.

## Not performed

No cloud metadata fetch, schema query, OAuth login, Supabase Auth change, migration, key rotation, database write, deployment, or production configuration change is authorized or performed by these local notes.

## Production remediation plan for `obkfgxjzlscungkhbyvq`

All steps below are ordered. **R0–R3 are read-only and need no hosted write approval** beyond access; **W1–W6 are hosted writes and each needs its own scoped approval.** Nothing in this plan has been executed.

### Phase R — read-only verification (no mutation)

| ID | Action | Success criteria |
|---|---|---|
| R0 | Confirm the operator can reach the project read-only: `supabase projects list`, then `BOS_RECOVERY_CHECK_ONLY=1 bash supabase/recovery/logical_recovery_preflight.sh` (config-only, no connection), then the preflight without the flag. | Project `obkfgxjzlscungkhbyvq` linked, `ap-south-1`; preflight prints `PASS` with TLS verified and `transaction_read_only=on`. |
| R1 | Run `supabase/recovery/production_assessment_readonly.sql` (section 2) or paste it in the SQL editor: `select version, name from supabase_migrations.schema_migrations order by version;` | 85 local-known rows reconciled against the **88**-file manifest; exactly 3 absent: `20261129100000`, `20261130120000`, `20261201000000`. |
| R2 | Same script, sections 3–4 and 6–7: tables, RLS flags, per-table policy counts, `pg_policies` rows, extensions. | Differences vs the local 87-migration build are enumerated and classified as expected/history or real drift. |
| R3 | Same script, section 5: every `SECURITY DEFINER` function with owner, `proconfig` (search path) and `has_function_privilege` for `anon`/`authenticated`/`service_role`. Confirm the reported **12 anon- and 64 authenticated-executable** functions. | Each of the 12 is either (a) intended public RPC with pinned `search_path`, or (b) queued for a revocation migration. |

The CLI login-role incident blocks R1–R3 today: `cli_login_postgres` cannot log in (SQLSTATE 28000). It must be resolved by Supabase Support/owner evidence before any later phase, and it is the reason the ledger was only readable earlier through the connector API.

### Phase W — hosted writes (each separately approved)

| ID | Change | Risk | Rollback | Success criteria |
|---|---|---|---|---|
| W0 | Backup: verify PITR window and take an on-demand backup or logical dump before W1. | Backup itself is read-heavy; no schema change. | Not applicable. | A restore point newer than the first write, with a tested restore path on a disposable target. |
| W1 | Apply `20261129100000_application_session_revocations.sql`. | Creates a private table with forced RLS; a partial apply would leave session revocation half-wired. | Drop the table and its policies (safe: no data yet). | Table, policy, grants and RPC present; local revocation suite still passes. |
| W2 | Apply `20261130120000_advertisement_campaigns.sql`. | Creates a NOLOGIN role, grants it to `postgres`, adds tables/sequence/RLS. | Revoke membership, drop objects in dependency order; no campaign data exists yet. | Role attributes and membership match the migration; ads projection reads only published rows. |
| W3 | Apply `20261201000000_pin_catalog_function_search_paths.sql`. | Rewrites five helper signatures' `search_path`; no transaction wrapper in the file. | Restore the recorded prior settings individually. | All five functions carry the pinned search path; bodies unchanged. |
| W4 | RLS/grants reconciliation for any drift found in R2 (separate migration per finding). | Policy changes can silently widen access. | Restore the dumped policy definitions. | `pg_policies` and grants match the reviewed target set. |
| W5 | Resolve the residual `cli_login_postgres` role: confirm attributes/membership, then remove or restore per Support guidance. | This role is the incident subject; a wrong change could lock out tooling. | Recreate only from the Support-provided definition. | Role is `NOLOGIN`, has no unexpected memberships, and the incident is closed in writing. |
| W6 | Credential rotation: service-role key, any provider secrets evidenced in R3/R2. | Rotating without updating every consumer breaks the app. | Old versions remain valid until every consumer is switched and verified. | New versions active, old versions retired, no consumer failing. |

### Sequencing rules

1. No W step starts before R1–R3 are complete for that object and W0 has a verified restore point.
2. W1–W3 are applied one at a time, each followed by the matching local harness and a catalog re-check — never as a batch.
3. SMS and Push stay disabled (owner decision); no provider configuration is part of this plan.
4. GCP / Cloud Run is out of scope: nothing here deploys, and `deploy/cloudrun/*` templates are untouched.
