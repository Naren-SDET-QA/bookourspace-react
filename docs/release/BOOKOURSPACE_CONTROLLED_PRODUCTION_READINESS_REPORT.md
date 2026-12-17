# BookOurSpace — Controlled production readiness report

Date: 2026-12-17  
Policy: `docs/release/BOOKOURSPACE_CONTROLLED_LAUNCH_DECISION.md`  
Target: `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`)  
Decision: **NO-GO**

Scope is owner registration and listing management only. Bookings, inventory
holds, payments and refunds stay disabled. Historical sample-data restoration is
not a launch gate. Hosted writes, migrations, deployments and credential changes
were not performed. Local tests are not treated as hosted verification.

Read-only hosted inspection used Homebrew supabase 3.4
`db query --read-only --remote=obkfgxjzlscungkhbyvq`
(`POST /v1/projects/{ref}/database/query/read-only`). Session identity:
`supabase_read_only_user`, `transaction_read_only=on`. PATH CLI 2.117.0
`migration list` / `db query --linked` were not used.

## Gate matrix

| # | Gate | Status | Evidence | Remaining action |
|---|---|---|---|---|
| 1 | Hosted migration ledger | **VERIFIED** (baseline-marker exception) | Live history 98 rows; head `20261213090000`; 97 local versions applied in order; unknown only installer marker `00000000000000`; 0 duplicates; 0 out-of-order | Treat `00000000000000` as the installer baseline. Do not apply remaining files without a separate R-6 signature |
| 2 | Package compatibility (15-file) | **VERIFIED** locally / **OWNER ACTION REQUIRED** to apply or defer the last two files | `validate_pending_production_migrations.sh` PASS; Services SHA `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4` excluded; 13/15 already on hosted; pending package files `20261214120000`, `20261214130000` (booking/payment RPCs). `R-6-migration-approvals.json` absent | Owner/DBA either signs those two files after recovery `VERIFIED`, or records an explicit deferral for listing-only launch |
| 3 | Auth, RLS, Storage, isolation, API authz | **BLOCKED** for launch | See §Security | Close LOGIN membership; host dual-owner isolation after authorized fixtures; deploy API with fail-closed authz; confirm Google OAuth production config |
| 4 | Registration / listing smoke on approved target | **BLOCKED** | Smoke dry-run `safeToRun: false`; Edge functions `[]`; `VITE_NATIVE_API_ORIGIN` empty; hosted listing writes not authorized. Local: Google OAuth contract 12/12; module-gate 28/28 | Owner-approved Edge/Pages origin, then hosted register → login → owner onboarding → listing CRUD/media smoke |
| 5 | Sample-record classification and deletion protection | **OWNER ACTION REQUIRED** | Live classified set in §Sample. No DB rule prevents bulk delete | Record the classified set in the owner register; forbid bulk delete/wipe; keep `bos-media-test-20261105` until a cleanup ticket |
| 6 | Environment separation and deploy config | **BLOCKED** | Shared prod+dev project (owner 2026-12-04). Functions `[]`; wrangler absent; Pages origin unset; Google OAuth/Maps `NOT_CONFIGURED`; Razorpay `NOT_CONFIGURED` | Approve deployment window and environment inventory; keep demo flags false |
| 7 | Deployment rollback and post-deploy smoke | **BLOCKED** | No deployment. `phase5-production-smoke.mjs --dry-run` unsafe. A28 unsigned | Named rollback owner, window, and smoke after deploy |
| 8 | Recovery plan before real customer data | **OWNER ACTION REQUIRED** | WAL-G 8/8 COMPLETED; PITR excluded; R-5 `ACCEPT_DAILY_RPO`; R-3 PREPARED/blank. Historical restore is not a launch gate | Owner approves no-cost strategy: selected WAL-G timestamp, restore owner, verifier, window, cleanup. R-3 execution stays gated |
| — | Bookings / holds / payments / refunds disabled | **BLOCKED** | Hosted `platform_module_flags.allow_online_booking=true` for `hotels`, `pg`, `function_hall`, `services`. Anon can EXECUTE quote RPCs. Booking tables exist with 0 rows. Razorpay unset. Edge API not deployed | Owner sets those flags false (hosted write, separate approval) **and** keeps API fail-closed. Do not deploy checkout routes |

Baseline preserved: **104 local / 98 hosted / 5 local-only / 7 pending / 15 hosted-package**. PostgreSQL 17.11. PITR excluded. Uncommitted work preserved. No commit or push.

## 1. Hosted ledger (live)

| Item | Value |
|---|---|
| Method | Homebrew 3.4 `--read-only --remote=obkfgxjzlscungkhbyvq` |
| Rows | 98 (including `00000000000000`) |
| Head | `20261213090000_bind_stay_property_listing_ownership` |
| Applied matching local | 97 |
| Pending local versions | `20261214120000`, `20261214130000`, `20261215100000`, `20261215123000`, `20261215123100`, `20261215124000`, `20261216100000` |
| 15-file package on hosted | 13 (through `20261213090000`) |
| 15-file package still pending | `20261214120000_service_booking_transition_rpc`, `20261214130000_legacy_payment_ledger_rpc` |
| Local-only (never in 15-file apply) | 5 files including Services `20261216100000` |

`migration_history_reconcile.mjs` exits 1 because it flags `00000000000000` as unknown. That marker is the installer baseline, not drift. Apply order of the 97 file versions is a prefix of the local manifest.

## 2. Security (live read-only)

| Check | Result |
|---|---|
| Server | PostgreSQL 17.11, database `postgres` |
| Session | `supabase_read_only_user`, `transaction_read_only=on` |
| Public tables | 94; RLS on 94; RLS off 0; force RLS 2 |
| Storage tables | 10; RLS on 10 |
| Buckets | `bos-public-media`, `bos-private-documents`, `bos-private-profile-media` — all `public=false` |
| Storage objects | 2 |
| Auth users / profiles | 8 / 8 (1 super admin, 1 admin, 1 provider, 6 customers) |
| Listings / stay_properties / media_assets | 0 / 0 / 1 |
| Booking/payment rows | `bookings`, `service_bookings`, `venue_bookings`, `payment_intents`, `stay_allocations`, `pg_payment_claims` all 0. `stay_bookings` relation absent |
| Anon REST | `listings`/`stay_properties`/`class_batches` HTTP 200 `[]`; `media_assets` 401 (no anon SELECT); `venue_spaces` PGRST205 (table absent) |
| `cli_login_postgres` | `rolcanlogin=false`, `rolvaliduntil=2026-12-17 04:39:32+00`, **still member of `postgres`**, 0 sessions |
| `bos_recovery_readonly` | Present, `rolcanlogin=true` |
| `bookourspace_ads_server` | Present, `rolcanlogin=false` |
| Anon EXECUTE SECURITY DEFINER | 12 routines, including `stay_price_quote`, `venue_quote`, `stay_listing_is_publicly_bookable` |

LOGIN incident remains **OPEN**: NOLOGIN and zero sessions are not enough while `postgres` membership remains (R-4 field 8). Dual-owner listing isolation was not exercised on hosted data (catalog empty; writes unauthorized).

Local only (not hosted verification): Google OAuth contract 12/12; Edge contract 4/4; 281 locally-verified routes / 0 hosted-verified; `runtime-authorization-route-modules` and `dev-demo-session-policy` failed to load `src/server/persistencePolicy`.

## 3. Feature restrictions

Policy requires bookings, holds, payments and refunds disabled at the API
boundary.

Hosted `platform_module_flags` (SQL and anon REST):

| module_key | is_enabled | allow_online_booking |
|---|---|---|
| services | true | **true** |
| hotels | true | **true** |
| pg | true | **true** |
| function_hall | true | **true** |
| classes | true | false |
| movies | true | false |
| ecommerce | false | false (truncated REST row matches SQL) |

Local module-gate tests (28/28) force movies checkout off and fail closed on
missing flags. That does not override hosted flags. Razorpay is
`NOT_CONFIGURED` in this workspace (503 fail-closed if those routes run). Edge
`api-gateway` is not deployed (`functions list` `[]`), so checkout is not live
on Pages/Edge. Deploying the gateway while four modules allow online booking
would violate the launch policy.

## 4. Sample records (classified this session)

| Record | Classification | Protection |
|---|---|---|
| `media_assets` `1739b44f-3a47-4d0f-a1fd-0e42a2088747` parent `bos-media-test-20261105` | Tagged 2026-11-05 media test; privacy public / ready; no listing row | Anon SELECT denied; owner must not bulk-delete Storage |
| 2 `storage.objects` rows | Companion bytes for that test (historical 148357-byte pair) | Bucket not public; object bytes are outside pg_dump |
| 8 Auth users / 8 profiles | Existing sample/test identities; 1 Super Admin | Do not wipe Auth as a “cleanup” |
| Listings / stays / bookings | 0 rows | Nothing to restore; historical restore is not a launch gate |

No `payload.demo` listing rows exist. Production bundles must keep
`VITE_ENABLE_DEMO_DATA=false`. There is still no database trigger/policy that
blocks a privileged bulk delete of the classified test media.

## 5. Deployment, smoke, recovery

- Edge functions deployed: **0**. `wrangler` absent.
- Native origin empty (fail-closed). Release-readiness 12 PASS / 1 CI-only BLOCKED. No `key.properties`.
- Smoke dry-run: `safeToRun: false` (origin, session, confirm unset).
- WAL-G physical backups remain the no-cost recovery path; PITR stays excluded. R-3 fields 1–9 blank. Isolated restore was not executed.

## Owner actions that still block GO

1. Set `allow_online_booking=false` on `hotels`, `pg`, `function_hall`, `services` (separate hosted-write approval), or refuse to deploy any booking/payment route.
2. Sign or explicitly defer the two remaining 15-file migrations (`20261214120000`, `20261214130000`). Keep Services excluded.
3. Complete LOGIN incident R-4 field 8 (`cli_login_postgres` still in `postgres`).
4. Approve Edge/Pages window, origin, secrets, smoke list and named A28 rollback.
5. Run hosted registration/listing/media smoke on that origin.
6. Record sample-record classification and a no-bulk-delete rule.
7. Approve the no-cost recovery strategy (WAL-G timestamp, restore owner, verifier, window, cleanup) before accepting customer data. Do not treat R-3 as done.

Production remains **NO-GO**.
