# BookOurSpace — Production Credential Remediation

## Inventory of credential consumers (values never recorded)

| Consumer | Location | Type | Status |
|---|---|---|---|
| Supabase public client | `src/lib/supabaseClient.ts` via `resolveSupabaseEnvironment` | Public publishable/anon key only | PASS (no secret) |
| Supabase server DB URL | `.env.local` / server env (`BOS_LISTINGS_DATABASE_URL`) | Server-only, TLS | PASS (env scan clean) |
| Supabase secret/service role | Server env (`SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY`) | Server-only fallback | Server-only (never VITE_) |
| Razorpay | Server env (`RAZORPAY_KEY_ID/SECRET/WEBHOOK_SECRET`) + frontend key id | Server secret + public key id | Configured via env only |
| Google OAuth | Supabase Auth dashboard (not in repo) | Provider-managed | BLOCKED (verification) |
| Google Maps Places | Server env `GOOGLE_MAPS_PLACES_API_KEY` | Server-only | BLOCKED (key restrictions/terms) |
| Transactional email | `BOS_TRANSACTIONAL_EMAIL_PROVIDER` (default `none`) | Server-only | Fail-closed default |
| WhatsApp (Meta) | Server env `WHATSAPP_ACCESS_TOKEN` | Server-only | BLOCKED (provider config) |
| HMAC signing | `BOS_SERVER_HMAC_SECRET` / `BOS_BOOKING_QR_SECRET` | Server-only | BLOCKED (rotation if incident) |
| Cinema POS / PSP | Server env (`BOS_CINEMA_POS_KEY`, `NPCI_LIVE_WEBHOOK_SECRET`) | Server-only | BLOCKED (provider config) |
| Backup keychain | `BOS_BACKUP_KEYCHAIN_SERVICE` (macOS Keychain) | OS secret store | PASS (design) |

## Rotation determination

No credential rotation was performed in this session. Rotation is required only where actual incident evidence exists. The historical CLI login-role incident was classified POSSIBLE WRITE — UNRESOLVED; its resolution requires read-only verification of current role state before deciding whether rotation is needed. No evidence in this session establishes that any production credential was exfiltrated or misused.

## Rotation sequence (to execute only after owner approval)

1. Identify affected provider and all consumers (from inventory above).
2. Prepare rotation in provider console; do not disable old credential until new one is deployed.
3. Store new value in secure secret storage (env/secret manager/keychain), never in source, `.env.example`, reports, or Drive packages.
4. Deploy consumer updates.
5. Verify old credential rejected where safely testable (read-only / sandbox only).
6. Record completion evidence without secret values.

## Rules enforced

- No production secret in React/Vite variables, source code, reports, or packages.
- Editing an env file is not evidence of rotation.
- No secret value printed, committed, bundled, or exposed.

## Verdict

**BLOCKED** — no rotation performed; rotation readiness documented. Any rotation requires provider-controlled action and owner approval.