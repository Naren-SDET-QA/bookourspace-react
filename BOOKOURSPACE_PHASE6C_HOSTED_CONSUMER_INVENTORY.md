# BookOurSpace Phase 6C — Hosted Consumer Inventory

Date: 2026-12-01
Project: `obkfgxjzlscungkhbyvq`

## Exact credential identity

**BLOCKED:** existing redacted evidence does not identify an affected JWT value, secret-manager version, creation timestamp or active version. The only repository candidates are the server-only names `SUPABASE_SECRET_KEY` and legacy `SUPABASE_SERVICE_ROLE_KEY`. Treat neither as confirmed “the affected credential” until the owner/provider supplies non-secret metadata.

## Read-only repository inventory

| Surface | Evidence | Status |
|---|---|---|
| React browser | publishable/anonymous variables only; no service-role consumer | VERIFIED locally |
| Node backend | `SUPABASE_SECRET_KEY` / legacy `SUPABASE_SERVICE_ROLE_KEY` read server-side for bounded operations | VERIFIED in source; deployed state unknown |
| Cloud Run template | `SUPABASE_SECRET_KEY` maps to Secret Manager name `supabase-secret-key`; database/HMAC use separate secret names | VERIFIED in template |
| Cloud Run revisions/IAM | no authenticated GCP metadata available; `gcloud` target unavailable | BLOCKED |
| CI/CD | GitHub Actions runs local safety and secret scans; no service-role payload reference in repository | PARTIALLY VERIFIED; hosted bindings unavailable |
| Supabase Edge Functions | no `supabase/functions` source tree present | BLOCKED / provider inventory required |
| Flutter/native | native templates contain public Supabase values only; no service-role name found | VERIFIED in repository; external CI/build unknown |
| Local tests/admin scripts | synthetic/disposable `service_role` fixtures and local safety variables | VERIFIED test-only; not hosted |
| External operators/backups | outside repository and unavailable | BLOCKED |

## Required owner/provider evidence

Read-only Cloud Run service/revision metadata, Secret Manager secret names/version references and IAM bindings; CI/CD secret names/bindings/log metadata; Supabase Edge Function names/configuration; Flutter/native CI variables; backup/operator consumers. Do not retrieve secret payloads.

