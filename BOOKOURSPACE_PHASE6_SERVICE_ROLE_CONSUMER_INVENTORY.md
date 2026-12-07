# BookOurSpace Phase 6 — Service-Role Consumer Inventory

Values were not read or printed.

| Consumer | Path/configuration | Variable/name | Purpose | Status |
|---|---|---|---|---|
| React browser | `src/lib/supabaseConfig.ts`, Vite config | publishable/browser variables only | public Supabase client | VERIFIED locally; no service-role value allowed |
| Node server | `server.ts` and server modules | `SUPABASE_SECRET_KEY`, legacy `SUPABASE_SERVICE_ROLE_KEY` | bounded account-closure/media/trusted server operations | source verified; deployed runtime unknown |
| Cloud Run | `deploy/cloudrun/service.yaml` | `SUPABASE_SECRET_KEY` via Secret Manager | server runtime privileged client | template verified; active revision/IAM unknown |
| Production templates | `.env.example`, `deploy/env.production.example` | server-only secret names | documented configuration contract | placeholders only; no values inspected |
| CI/CD | `.github/workflows`, deploy scripts | secret names/substitutions | build/deploy configuration | no confirmed payload consumer; hosted bindings unavailable |
| Flutter/native | `deploy/native/*`, `src/mobile/*` | publishable Supabase variables | client Auth/API configuration | no service-role consumer found in inspected repository |
| Edge Functions | repository `supabase/functions` | none found | provider runtime | UNKNOWN: no primary Edge Function tree found |
| Local tests | `supabase/tests/*`, test harnesses | synthetic/local service-role fixtures | disposable database administration | test-only; not hosted |
| External operators/backups | provider/GCP/password manager | unavailable | possible out-of-repository consumers | BLOCKED |

## Inventory gaps

Cloud Run active revisions, Secret Manager versions/IAM, CI/CD secret bindings, external operators, Flutter build environment, Edge Functions and provider-side service-role consumers require owner-authorized read-only inspection. No credential value should be retrieved.

