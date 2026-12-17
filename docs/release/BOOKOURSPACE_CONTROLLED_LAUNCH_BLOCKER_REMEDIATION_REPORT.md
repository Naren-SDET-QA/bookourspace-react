# BookOurSpace — Controlled launch blocker remediation

Date: 2026-12-17  
Baseline: `docs/release/BOOKOURSPACE_CONTROLLED_PRODUCTION_READINESS_REPORT.md`  
Policy: `docs/release/BOOKOURSPACE_CONTROLLED_LAUNCH_DECISION.md`  
Target: `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`)  
Decision: **NO-GO**

Read-only hosted inspection used Homebrew supabase 3.4
`db query --read-only --remote=obkfgxjzlscungkhbyvq`
(`POST /v1/projects/{ref}/database/query/read-only`). Session:
`supabase_read_only_user`, `transaction_read_only=on`. PATH CLI 2.117.0 was
not used. No hosted writes, role changes, migrations, deployments, credential
changes, PITR, commit, or push. Local tests are not hosted verification.

Baseline preserved: **104 local / 98 hosted / 5 local-only / 7 pending / 15 hosted-package**.
Services exclusion SHA-256 `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`.
All 15 package checksums unchanged. `R-6-migration-approvals.json` remains absent.

## Status matrix

| # | Item | Status | Remaining action |
|---|---|---|---|
| 1 | LOGIN `cli_login_postgres` investigation | **VERIFIED** | Cleanup SQL prepared; do not execute |
| 1b | LOGIN cleanup | **OWNER ACTION REQUIRED** | Provider/`supabase_admin` runs R-4 after independent verification |
| 2 | Four `allow_online_booking=true` rows | **VERIFIED** | Hosted write not executed |
| 2b | Flag remediation | **OWNER ACTION REQUIRED** | Separate approval to apply `platform_module_flags_listing_only_remediation.sql` |
| 3 | `20261214120000` / `20261214130000` | **VERIFIED** (recommend **DEFER**) | Owner records deferral; do not create R-6 |
| 4 | Owner registration / listing / media implementation | **VERIFIED** locally | Hosted Edge remains empty |
| 4b | Hosted Edge/Pages deploy | **BLOCKED** | Separate deploy approval; keep booking routes fail-closed |
| 4c | Owner A vs B isolation tests | **FIXED** (local) | Hosted dual-owner proof still needs authorized fixtures |
| 5 | Shared prod/dev project | **VERIFIED** | Keep local Mac PostgreSQL as the development data plane; no second project |
| 5b | Deploy / rollback / smoke | **BLOCKED** | A28 unsigned; origin empty; flags still allow booking |
| 6 | Sample-record classification | **VERIFIED** | Do not delete the classified set |
| 6b | Bulk-delete safeguards | **FIXED** (local, unapplied) | Owner records the no-bulk-delete rule; hosted trigger apply is a later write |
| — | Production launch | **NO-GO** | Mandatory gates below remain open |

## 1. LOGIN security incident — VERIFIED / OWNER ACTION REQUIRED

### Live catalog (2026-12-17, Homebrew 3.4 `--read-only`)

| Attribute | `cli_login_postgres` |
|---|---|
| oid | 20321 |
| LOGIN | **false** (`rolcanlogin=false`) |
| INHERIT | false |
| SUPER / CREATEDB / CREATEROLE / REPLICATION / BYPASSRLS | all false |
| `rolconnlimit` | -1 |
| `rolvaliduntil` | `2026-12-17 04:39:32.807809+00` (expired) |
| password hash | **present** (`password_null=false`) — hash not printed |
| Membership | **member of `postgres`**, grantor `supabase_admin`, ADMIN=false, INHERIT=false, **SET=true** |
| Owned relations / table ACLs / routine ACLs / `pg_shdepend` / role settings / sessions | **0** |

Related roles (same query, hashes not printed): `bos_recovery_readonly` LOGIN with password present, connection limit 2; `bookourspace_ads_server` NOLOGIN, password null.

### Creation and persistence

The role is a **persistent CLI leftover**, not a scheduled temporary role. CLI 2.117.0
`v1.createLoginRole` with `read_only:false` minted it (first documented around
2026-11-29). `rolvaliduntil` has been extended since then (now 2026-12-17 04:39:32Z),
so the leftover was re-minted or extended. Repository code does not depend on it.

### Login access

While NOLOGIN holds, the role cannot authenticate, even with a stored password.
If LOGIN is restored, `SET ROLE postgres` is possible (`SET=true`). Expired
`rolvaliduntil` is additional containment, not closure. R-4 field 8 still requires
role **absent**, or **NOLOGIN + zero `postgres` memberships + zero sessions**.
Password-present is an extra finding versus older “hash NULL” notes; treat the
hash as live until Phase B sets `PASSWORD NULL`.

### Safe cleanup plan (not executed)

Prepared file: `supabase/recovery/cli_login_postgres_cleanup_plan.sql`  
Independent queries: `supabase/recovery/cli_login_postgres_independent_verification.sql`

1. Re-run the independent verification as `supabase_read_only_user`. Confirm 0 sessions.
2. Provider/`supabase_admin` (available `postgres` historically returned SQLSTATE 42501):
   arm `bos.cli_login_cleanup_approved=yes`, then NOLOGIN, `CONNECTION LIMIT 0`,
   `PASSWORD NULL`, **`REVOKE postgres FROM cli_login_postgres`**.
3. Separate arm `bos.cli_login_drop_approved=yes` then `DROP ROLE`.
4. Postcheck: role absent, or NOLOGIN + 0 `postgres` memberships + 0 sessions.

The older `role_membership_containment.sql` statement
`REVOKE cli_login_postgres FROM postgres` is the **opposite grant** and must not
be used for this incident. Do not alter or drop the role without a new explicit
authorization. R-4 remains PREPARED; field 8 stays blank.

## 2. Booking/payment restrictions — VERIFIED / OWNER ACTION REQUIRED

Live `platform_module_flags` rows with `allow_online_booking=true` (exactly four):

| module_key | is_enabled | allow_contact_owner | allow_online_booking | requires_owner_approval | booking_approved_at |
|---|---|---|---|---|---|
| `function_hall` | true | true | **true** | true | null |
| `hotels` | true | true | **true** | true | null |
| `pg` | true | true | **true** | true | null |
| `services` | true | true | **true** | true | null |

Untouched: `classes` false; `movies` false; `ecommerce` false and `is_enabled=false`.
All seven rows `updated_at=2026-11-04 21:38:38.657973+00`. Booking tables remain 0 rows.
Razorpay is `NOT_CONFIGURED`. Edge functions remain `[]`, so checkout is not live on
Pages/Edge. Deploying the gateway while these four flags stay true would violate
listing-only policy.

Prepared SQL (not executed):
`supabase/recovery/platform_module_flags_listing_only_remediation.sql`

- Preconditions: exactly those four keys true; no other module true; session writable.
- Forward: set `allow_online_booking=false` on those four keys only; keep `is_enabled`.
- Rollback: set those four keys back to true.
- Dual-arm refused. Read-only session refused.

Do not execute hosted writes until a separate explicit approval names this file.

## 3. Migration package — VERIFIED, recommend DEFER

| Version | File | SHA-256 | Purpose | Depends on | Recommendation |
|---|---|---|---|---|---|
| `20261214120000` | `service_booking_transition_rpc.sql` | `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1` | Adds audit columns on `service_booking_events` and SECURITY DEFINER `service_booking_transition_for_actor`; **GRANT EXECUTE to `authenticated`** | Hosted `service_bookings` / `service_booking_events` (already present); package predecessor `20261213090000` (applied) | **DEFER** for listing-only launch |
| `20261214130000` | `legacy_payment_ledger_rpc.sql` | `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb` | Additive legacy payment tables + SECURITY DEFINER RPCs; RLS on; **EXECUTE to `service_role` only** | Payment JSON/legacy cutover (A32/A33), not listing CRUD | **DEFER** for listing-only launch |

Evidence for deferral:

- Controlled-launch policy disables bookings, holds, payments and refunds.
- `20261214120000` widens authenticated booking-lifecycle surface (`accept`/`reject`/`start`/`complete`/`reschedule`/`cancel`).
- `20261214130000` introduces a payment ledger even with browser writes revoked.
- Hosted head is already `20261213090000`; listing ownership bind is applied.
- Local-only Services RPC `20261216100000` SHA `056a0f18…` stays excluded.
- `validate_pending_production_migrations.sh` still pins all 15 checksums.
- This session did not apply migrations and did not create R-6.

Owner action: record an explicit deferral of these two files for listing-only
launch. A later booking/payment enablement still needs recovery `VERIFIED` plus
a new checksum-tied R-6. Do not treat deferral as an apply signature.

## 4. Registration and listing management — VERIFIED local / BLOCKED hosted / FIXED tests

### Why hosted Edge functions are empty

`supabase functions list` is `[]` because **nothing was ever deployed**. Local
source exists at `supabase/functions/api-gateway` (`Deno.serve` in `index.ts`).
`supabase/config.toml` has no `[functions]` block. Phase 25/26 treated Node/Express
as the canonical backend and left Edge as an owner decision. The CLI guard still
forbids `functions deploy`. `wrangler` is absent locally. Pages
`functions/api/[[path]].ts` returns `API_ORIGIN_NOT_CONFIGURED` until secrets exist.

### Minimum Edge/Pages implementation (already in tree)

Listing-only routes already implemented in `api-gateway`:

| Method | Route | Authz |
|---|---|---|
| POST | `/api/provider/registrations` | authenticated registration submit |
| GET | `/api/provider/listings` | `l.owner_id = auth.uid()` (or business membership) |
| POST | `/api/provider/listings` | provider/admin; insert `owner_id` = caller |
| PATCH | `/api/provider/listings/:id` | `FORBIDDEN_NOT_LISTING_OWNER` before UPDATE |
| DELETE | `/api/provider/listings/:id` | archive; same owner check (row preserved) |
| POST | `/api/media/finalize` | `media_assets.owner_id = auth.uid()` else 404 |
| GET | `/api/auth/me`, POST `/api/auth/logout` | session |

Keep undeployed or fail-closed for listing-only: checkout, holds, payment intents,
webhooks, `booking-command`. Hosted flags must be false before any booking route
is reachable.

Pages minimum secrets (not set in this session):

- `BOOKOURSPACE_API_ORIGIN=https://obkfgxjzlscungkhbyvq.supabase.co`
- `BOOKOURSPACE_EDGE_FUNCTION_PATH=/functions/v1/api-gateway`
- `BOOKOURSPACE_EDGE_PROXY_SECRET` (≥16 chars, shared with Edge)

Edge secrets (names only): `BOS_EDGE_DATABASE_URL` (transaction pooler),
`BOS_SERVER_HMAC_SECRET` (≥32), `BOS_EDGE_PROXY_SECRET`,
`BOS_EDGE_RUNTIME_ENV=production`, exact allowed origins. Do not set Razorpay
secrets for this launch. `VITE_ENABLE_DEMO_DATA=false`. Google OAuth production
client remains **OWNER ACTION REQUIRED**.

### Implementation plan (not executed)

1. Owner signs listing-only deploy for function `api-gateway` on this ref only.
2. Confirm the four module flags are false **or** booking routes stay 503.
3. Set Edge/Pages secrets by name; JWT verify matches the reviewed proxy-secret path.
4. `supabase functions deploy api-gateway --no-verify-jwt` only after the CLI guard is waived for that ticket.
5. Point Pages origin at `https://<ref>.supabase.co` with the function path.
6. Smoke: register → login → provider onboarding → listing create/edit/archive → media upload/finalize. Dual-owner isolation with authorized fixtures.

### Isolation tests added this session (local only)

- `tests/owner-listing-media-isolation.test.mjs` — source contracts plus owner A vs B read/edit/delete/media.
- `supabase/functions/api-gateway/remaining-routes.test.ts` — owner B finalize of owner A media returns 404 and issues no media UPDATE/DELETE.

Hosted dual-owner isolation remains unproven (`listings=0`; writes unauthorized).

## 5. Environment separation and release — VERIFIED / BLOCKED

Owner decision 2026-12-04: `obkfgxjzlscungkhbyvq` is the **shared production + development**
project. Do not create a second project and do not add infrastructure spend.

### Development isolation without extra spend

| Plane | Rule |
|---|---|
| Local Mac PostgreSQL (`127.0.0.1` loopback, e.g. `:55440`) | Development data plane for listing/media work |
| Hosted Mumbai | Treat as production target when `BOS_PRODUCTION_SUPABASE_PROJECT_ID=obkfgxjzlscungkhbyvq` |
| `npm run dev` | Must not use hosted DSN; strip `.supabase.co` / pooler URLs in test runners |
| Demo | `VITE_ENABLE_DEMO_DATA=false` in any production bundle; demo merge is local-only |
| CLI | Homebrew 3.4 `--read-only` for catalog; never PATH 2.117.0 `db query --linked` / `dump --dry-run` |
| Apply | `install_mumbai_migrations.sh` only after ref-equal approvals; never `supabase db push` |

`assertProductionSupabaseEnvironment` already refuses designating the shared ref
as development in `NODE_ENV=production`. Keep that guard.

### Deployment procedure (prepared, not executed)

1. Named operator, window, rollback owner, smoke owner (A28 fields).
2. Confirm flags: four booking modules `allow_online_booking=false`, or refuse to deploy booking routes.
3. Build from the approved SHA: `npm ci && npm run build`. Record `dist/` checksums.
4. Deploy Edge `api-gateway` then Pages origin/secrets. Health: `GET /api/auth/me` unauthorized → 401; configured origin no longer `API_ORIGIN_NOT_CONFIGURED`.
5. Do not deploy Cloud Run/GCP. Do not enable Razorpay.

### Rollback

- Pages: previous `dist/` bundle (checksum recorded).
- Edge: previous function revision, or delete the function to return inventory `[]` (fail-closed Pages 503 if origin still set — prefer restoring the prior revision).
- Database: no migration in this launch; flag rollback is the four-row SQL above.
- No PITR. WAL-G physical restore remains the no-cost recovery path and is still unrehearsed (R-3 blank).

### Post-deploy smoke (listing-only)

| # | Check | Expected |
|---|---|---|
| 1 | Home / module hubs | Render; no demo banner |
| 2 | Google register/login | Production OAuth client |
| 3 | Owner listing create | 201 `pending_approval` |
| 4 | Owner edit/archive own listing | 200 |
| 5 | Owner B edit/delete/finalize A | 403/404 |
| 6 | Media upload + finalize own asset | ready; Storage prefix = caller UUID |
| 7 | Booking/checkout/payment | 403/409/503 fail-closed |
| 8 | Module flags REST | four launch modules `allow_online_booking=false` |

Smoke dry-run today: `safeToRun: false`. Hosted smoke is **BLOCKED**.

## 6. Sample-data protection — VERIFIED / FIXED (unapplied)

### Classified set (live 2026-12-17). Do not delete.

| Record | Classification |
|---|---|
| Auth/profile `887f5e06-e06d-4bee-a5a2-081f6cbd32ec` | Super Admin, Google, gmail domain, active |
| Auth/profile `1b1a1ed6-c53b-4de2-a7b8-f95bbb09f6a4` | Provider, email, outlook domain, active |
| Auth/profile `054f934b-9735-4a60-a598-3ad1c84a4829` | Customer, Google, gmail, active |
| Auth/profile `0b9efa02-150d-409d-b38e-7dbeb2df5565` | Customer, Google, gmail, active |
| Auth/profile `0bb430f4-d86a-43cc-8d9f-8398cbc30b21` | Customer, Google, gmail, active |
| Auth/profile `45fb3b1c-b701-4fd3-a168-eb0d85ae036d` | Customer, Google, gmail, active |
| Auth/profile `a979701c-8821-4ce2-8ae1-a1139ee4a158` | Customer, Google, gmail, active |
| Auth/profile `c9693d02-09e3-4fca-99cb-c445488155e1` | Customer, email, `bookourspace.local`, active |
| `media_assets` `1739b44f-3a47-4d0f-a1fd-0e42a2088747` | Tagged test `bos-media-test-20261105`; services; public/ready; no listing row |
| Storage original 138395 bytes | `887f5e06-…/services/provider_listing/1739b44f-…/original-ec263ce3fce94b09.jpg` |
| Storage variant 9962 bytes | `…/w320-ec263ce3fce94b09.webp` |

8 Auth users / 8 profiles, two Storage objects, one media test record. Listings/bookings/payments: 0.
Do not bulk-delete Auth, Storage, or media as “cleanup”. Do not replace these objects
in place. Historical restore of sample listings is not a launch gate.

Prepared unapplied guard: `supabase/recovery/sample_record_protection.sql`
(BEFORE DELETE triggers; inert unless `bos.sample_protection_apply_approved=yes`).
This session did not apply it and did not delete sample records.

## Owner actions that still block GO

1. Apply (separate write approval) or keep undeployed: set the four module flags false.
2. Record deferral of `20261214120000` and `20261214130000`; keep Services excluded; do not invent R-6.
3. Provider cleanup of `cli_login_postgres` (correct `REVOKE postgres FROM cli_login_postgres`, then DROP); fill R-4 field 8 from a new catalog.
4. Approve listing-only Edge/Pages window, secrets, smoke owner and A28 rollback.
5. Hosted register → listing CRUD/media smoke and dual-owner fixtures.
6. Record the classified sample set and the no-bulk-delete rule in the owner register.
7. Approve the no-cost WAL-G recovery strategy before customer data (R-3 stays gated).

Production remains **NO-GO**.
