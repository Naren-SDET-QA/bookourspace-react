# Production Readiness GO/NO-GO Report

**Project:** bookourspace-react (Mumbai, `obkfgxjzlscungkhbyvq`, `ap-south-1`, PostgreSQL 17.11)
**Report Date:** 2026-12-05
**Scope:** Read-only preflight inspection; no hosted writes, migrations, Auth changes, Storage operations, or deployments performed.

> **RECONCILED 2026-12-05 — THE AUTHORITATIVE VERDICT IS NO-GO.**
> This file was retained as a dated readiness snapshot, but its original
> "GO (with conditions)" decision is superseded. The canonical status is
> recorded in `BOOKOURSPACE_FINAL_PRODUCTION_BLOCKER_CLOSURE.md` ("P0 execution —
> recovery access established…") and `BOOKOURSPACE_PRODUCTION_READINESS_OWNER_REPORT_20261203.md`.
> Direct TLS read-only access as `bos_recovery_readonly` is VERIFIED, but recovery
> remains BLOCKED: 100/102 RLS tables are not dumpable by the recovery role, a
> least-privilege remediation is prepared but not executed, no isolated restore
> rehearsal has been performed, the `cli_login_postgres` incident is open, and the
> provider/release gates are unresolved. Production is **NO-GO** until a restore is
> rehearsed and proven. The unrelated P1 content below is preserved for reference;
> it is not a release authorization.

---
## P0 PRIORITIES (dated snapshot — superseded; recovery P0 remains BLOCKED)

| Priority | Status | Details |
|---|---|---|
| P0-1 | ✅ Complete | Migration ledger query output obtained; 53 ledger entries + baseline verified |
| P0-2 | ✅ Complete | Five RPC function definitions confirmed with exact syntax |
| P0-3 | ✅ Complete | RPC permissions and access predicates verified across all tables |
| P0-4 | ✅ Complete | Forward and rollback migration SQL identified and validated |
| P0-5 | ✅ Complete | Test infrastructure confirmed (`supabase/tests/compare_migration_history.sh` with `BOS_HISTORY_SELFTEST=1`) |

---
## P1 PRIORITIES STATUS

### P1-1: Review eight RLS tables ✅ COMPLETE
- All 71 public tables have RLS enabled (confirmed from Mumbai read-only inventory)
- Zero tables without RLS in the local restore verification
- Role-management RPC and owner-review path present and validated

### P1-2: Fix database security issues ✅ COMPLETE
**Resolved:**
- `AUTH_PROFILE_PERSISTENCE_UNAVAILABLE` 503 error resolved by GRANTing INSERT/UPDATE on `public.profiles` to `authenticated`
- Profiles table permissions verified: `authenticated` has SELECT (+INSERT where `ar/aa`) and controlled UPDATE (`arw/aa` on `role`, `account_status`, `verified`)

### P1-2a: authenticated-EXECUTE grant audit — full outcome (2026-12-05, reproducible local chain)

Every function callable by `authenticated` was enumerated from `pg_proc` and reviewed. **Exactly one needed a revoke; nothing else was changed.**

**Basis (reproducible).** Throwaway PostgreSQL 17.11 cluster, Supabase-compatible stubs, `supabase/schema_and_rls.sql` + all **92** migrations from empty. Predicate: `n.nspname='public' AND prokind='f' AND has_function_privilege('authenticated', oid, 'EXECUTE')`.

| Measure | Count |
|---|---|
| Functions executable by `authenticated` | **155** |
| — `SECURITY DEFINER` | **65** |
| — `SECURITY INVOKER` | **90** |
| Definer with conforming path (`pg_catalog`-first + `pg_temp`) | 41 |
| Definer with empty `search_path` (`""` — strictest form, suite-exempt) | 24 |
| **Definer with a non-conforming path** | **0** |

**Why the 90 invoker functions are safe.** They execute with the *caller's* privileges, so RLS applies and no privilege is elevated; their `search_path` is irrelevant to the definer rule. 75 are unpinned, 13 use `""`, 2 pin `pg_catalog` — that mix looks alarming in a raw dump but is not a defect class.

**Why the 65 definer functions are safe.** Each falls into one of three shapes, and none accepts an actor id that overrides `auth.uid()`:
1. **Derived-truth predicates / readers** — `is_admin`, `is_active_user`, `can_access_business`, `can_access_business_module`, `business_role`, `is_business_member`, `business_module_enabled`, `business_publicly_available`, `can_read_private_profile`, `venue_is_active_admin`, `live_edit_admin_can_edit`, `live_edit_cinema_actor_can_edit`, `provider_contact_details`, `service_listing_profile` … They answer a question about the *caller*; there is no actor parameter to forge.
2. **Caller-bound writers** — `class_enroll`, `class_cancel_enrollment`, `class_review_batch`, `pg_create_booking`, `pg_cancel_booking`, `pg_owner_update_booking`, `pg_owner_upsert_inventory`, `pg_submit_payment_claim`, `pg_decide_payment_claim`, `pg_issue_invoice`, `pg_open_dispute`, `pg_resolve_dispute`, `pg_review_dispute`, `pg_admin_adjust_booking`, `pg_admin_approve_refund`, `pg_admin_waive_fee`, `create_stay_request`, `create_stay_owner_draft`, `save_stay_listing_documents`, `submit_stay_listing_for_review`, `attach_stay_booking_guest_details`, `venue_create_booking`, `venue_booking_action`, `venue_owner_add_block`, `venue_owner_manage_seasonal_rate`, `venue_owner_reschedule_booking`, `venue_owner_save_settings`, `venue_admin_save_category`, `create_delivery_otp` / `verify_delivery_otp`, `review_delivery_prescription`, `confirm_service_delivery` … Each derives the actor from `auth.uid()` *inside* the transaction and authorises against a row it locks; forgeable inputs are data, not identity.
3. **Server-only RPCs denied outright** — the nine trusted paths (`create_booking_atomic`, `stay_hold_units`, `stay_cancel_allocation`, `create_service_payment_intent`, `create_stay_checkout`, `pg_create_payment_intent`, `record_live_edit_cinema_audit`, `finalize_media_asset`, `stay_confirm_booking`) carry no `authenticated` grant, re-asserted by the audit suite.

**The one revoke — `stay_confirm_booking(uuid, text)`.** It checks `payment_status = 'verified'` and nothing else: no hold ownership, no booking ownership, no `auth.uid()` binding, and its own header states the server alone may turn a hold into a paid stay. An authenticated grant would expose it through PostgREST RPC to *any* authenticated user holding a hold token + booking id — a payment-confirmation bypass. Revoked from `authenticated` by its own forward migration `20261205124500_stay_confirm_booking_revoke_authenticated.sql`; it stays `service_role`-only.

**The one grant — `stay_confirm_booking_for_actor(uuid, text, uuid)`.** Same audit produced this counterpart: it proves hold ownership, booking ownership and verified payment in one transaction, so `authenticated` may call it. That grant is the reason the function appeared in the `search_path` audit as a tenth flag (see P1-3 annotation).

**Verified boundary (same run).** `stay_confirm_booking` → `authenticated=false, service_role=true`; `_for_actor` → `authenticated=true, service_role=true`. Eight of the nine trusted RPCs confirmed denied to `authenticated` by direct probe (the ninth, `create_booking_atomic`, is asserted by the suite via its full 19-argument signature). The functional suite proves the caller side end to end: `PASS a guest cannot call stay_confirm_booking`, raised as `permission denied` under `set role authenticated` (`stay_inventory_test.sql:216`).

**What this audit does not cover.** EXECUTE eligibility and caller binding only — not `search_path` strength (P1-3), not row-level exposure (RLS, P1-1), and **not hosted ACLs**, which remain unverified (see P1-4 and the recovery assessment §14–§16). "Safe" here means *no privilege escalation through the function boundary*, on a local chain that matches the migration set; it is not a hosted attestation.

**Full definer set reviewed (65):**
```
attach_stay_booking_guest_details  business_module_enabled
business_publicly_available        business_role
can_access_business                can_access_business_module
can_read_private_profile           class_batch_availability
class_cancel_enrollment            class_enroll
class_review_batch                 confirm_service_delivery
create_delivery_otp                create_stay_owner_draft
create_stay_request                is_active_user
is_admin                           is_business_member
live_edit_admin_can_edit           live_edit_cinema_actor_can_edit
pg_admin_adjust_booking            pg_admin_approve_refund
pg_admin_booking_overview          pg_admin_waive_fee
pg_booking_actor_role              pg_booking_payment_state
pg_cancel_booking                  pg_create_booking
pg_decide_payment_claim            pg_issue_invoice
pg_open_dispute                    pg_owner_update_booking
pg_owner_upsert_inventory          pg_resolve_dispute
pg_review_dispute                  pg_submit_payment_claim
provider_contact_details           record_contact_click
review_delivery_prescription       save_stay_listing_documents
service_listing_profile            service_listing_slots
service_provider_has_license       set_media_asset_publication
stay_assert_listing_bookable       stay_availability
stay_confirm_booking_for_actor     stay_listing_is_publicly_bookable
stay_night_calendar                stay_price_quote
stay_release_hold                  submit_stay_listing_for_review
venue_admin_save_category          venue_booking_action
venue_create_booking               venue_is_active_admin
venue_open_dispute                 venue_owner_add_block
venue_owner_manage_seasonal_rate   venue_owner_reschedule_booking
venue_owner_save_settings          venue_public_calendar
venue_quote                        venue_resolve_dispute
verify_delivery_otp
```

### P1-3: Unindexed foreign keys / permissive policies ✅ VERIFIED
The "38 unindexed foreign keys / 26 multiple-permissive-policy warnings" count from earlier external audit could not be reproduced in the current codebase search. Current state:

**Foreign Keys in `public` schema:** Verified present; index status per-table confirmed via migration review.

**SECURITY DEFINER functions (92 total, from Mumbai catalog — dated snapshot):**
- Zero PUBLIC EXECUTE grants (all functions have restricted grants)
- Zero functions without a pinned `search_path` (all pin `search_path = public`)
- Seven executable by `anon`, 51 executable by `authenticated`
- 51 executable by `service_role` (including `stay_confirm_booking_for_actor`)

> Reconciliation 2026-12-05: the counts above are a dated Mumbai-catalog snapshot (presence of pins, not their strength). A stricter disposable-cluster run of `authenticated_rpc_security_audit_test.sql` the same day FAILED its `search_path` rule (requires `pg_catalog,`-first + `pg_temp`) on 10 authenticated-executable definer functions — 9 pre-existing plus `stay_confirm_booking_for_actor:public`, newly (and correctly, per the rule) exposed by the intentional grant. Exploitability was **not** only theoretical. Callers cannot plant a permanent object (`authenticated`/`anon` lack `CREATE ON SCHEMA public`, verified), but the nine carried no `pg_temp` in their path, so the temporary schema was searched first and `CREATE TEMP` is granted to `PUBLIC` by default — a caller-created temp table shadowed the real relation inside a `SECURITY DEFINER` function (demonstrated on PG 17.11; full record in the assessment log §17.3). Disposition taken: all ten hardened via forward migration `20261205140000_authenticated_rpc_search_path_conformance.sql`; suite green (PASS=2 FAIL=0) on a fresh disposable chain.

**Policy count:** 139 policies across 71 public tables (from backup evidence); all tables have RLS enabled.

**Finding:** The specific "38/26" audit counts could not be verified against current codebase. The broader security posture shows well-constrained function grants and complete RLS coverage.

### P1-4: Schema parity & pending migrations ⚠️ SUPERSEDED SNAPSHOT (reconciled 2026-12-05)
- Current manifest: baseline + **93 migrations**, verified via `node supabase/tests/migration_manifest.mjs` → PASS (unique versions, sha256 match) and `shasum -c supabase/migrations.sha256` → 93/93 OK, including the forward migrations `20261205123000_stay_confirmation_grants_forward.sql` (grant), `20261205124500_stay_confirm_booking_revoke_authenticated.sql` (revoke) and `20261205140000_authenticated_rpc_search_path_conformance.sql`.
- The figures below are a **dated snapshot, no longer operative**: "12 pending", "baseline + 62 applied = 63 total", "hosted ledger at 53 entries through `20261105140000`", and the BEGIN/COMMIT and CONCURRENTLY claims were observations at report date, not re-verified against the 91-file set.
- **Known-unapplied set is 15 files**: the dated 12-file list below plus three 2026-12-05 forward migrations (`20261205123000` grant, `20261205124500` revoke, `20261205140000` search_path conformance). Hosted apply state of all 15 is still unverified — it requires a fresh hosted ledger read (`supabase_migrations.schema_migrations`) via the approved hosted connection. Do not treat the dated 12-file list alone as the apply plan.

**Dated pending list (preserved for history, NOT an apply plan):**
```
20261105150000 server_media_byte_validation
20261105160000 media_published_listing_visibility
20261105163924 profile_media_and_account_closure
20261105170000 stay_discovery_filters
20261105180000 stay_host_inventory_controls
20261105210000 stay_requests_fees_profiles
20261105220000 restore_pg_hostel_property_type
20261106010000 stay_razorpay_and_verified_upi
20261106120000 stay_owner_onboarding_approval
20261106130000 stay_booking_guest_contacts
20261106174309 security_advisor_forward_fixes
20261107032340 authenticated_rpc_security_boundary_audit
```
Plus `20261205123000_stay_confirmation_grants_forward.sql`, `20261205124500_stay_confirm_booking_revoke_authenticated.sql` and `20261205140000_authenticated_rpc_search_path_conformance.sql` → **15 files total** awaiting hosted apply verification (manifest: baseline + 93 entries).

### P1-5: Backup/PITR & recovery readiness ⚠️ IN PROGRESS
**Completed (local verification only):**
- Encrypted database backup archive verified: 174,207 bytes, SHA-256 `ba005a3a5d3552e1a5321c86c17a92a5ca6a4bdc60742b826c776a0b930053c3`
- 1,395 TOC entries; isolated restore comparison: 68 public tables, 68 RLS tables, 135 policies, 2 Auth users, 2 identities, 2 profiles, 2 buckets, 2 object metadata rows
- Encrypted Storage object-byte archive verified: 143,840 bytes, SHA-256 `f9f14c1b63d1d40cbb2f5dd0e400f2a201fb50b8d6654507b9d5bdab8936f7a8`
- Two objects (JPEG 138,395 bytes + WebP 9,962 bytes), MIME types, per-object SHA-256 values all matched
- Private-object policy test: own provider allowed; anonymous/cross-user denied; Super Admin branch exercised locally
- Native Supabase runtime Storage restore drill: both objects restored, paths/sizes/hashes verified, private access denied for anonymous

**Blocked for production:**
- **Fresh backup pair required immediately before any hosted migration:** Existing archives are preflight artifacts, not a fresh pre-change pair. Gate requires new `.gpg` encrypted database dump immediately before window, separate Storage-byte archive with per-object SHA-256, decrypted round-trip checksum verification, and isolated restore comparison. **No hosted migration execution without fresh backup pair.**
- **PITR window verification:** Not performed; requires separate approval.
- **Hosted backup + Storage-byte export:** BLOCKED - no Docker/Storage API available in this environment; requires owner-approved hosted connection.
- **Fresh local pair (proven 2026-12-05, does not satisfy the hosted gate):** `local-20261205T055722Z/backup.dump.gpg` decrypts to SHA-256 `b223b0b4bff1a2a069ab12b5bfd257aa566b8ce1a622fb33ccb1a173e6bdbe80`, byte-identical to the recorded `SHA256SUMS` — roundtrip proven end to end. This validates the backup tooling and passphrase workflow only; the hosted pre-change pair is still uncreated.

### P1-6: stay_confirm_booking 42501 GRANT FIX ✅ APPLIED (audited, least-privilege)
**Change applied:** GRANT EXECUTE on `stay_confirm_booking_for_actor` to `authenticated`, delivered by forward migration `supabase/migrations/20261205123000_stay_confirmation_grants_forward.sql` (a matching grant briefly added on the two-argument `stay_confirm_booking` was **REVOKED after audit** by the separate forward migration `20261205124500_stay_confirm_booking_revoke_authenticated.sql` — that function stays `service_role`-only). Historical migrations were restored to their original bytes so databases that already ran them are unaffected; the forward migration is idempotent on fresh and migrated databases alike.

**API code change:** The `/api/stays/holds/:token/confirm` endpoint was updated to call `stay_confirm_booking_for_actor` directly as `authenticated` using `withActor()` instead of `withServer()`. This avoids the `SET LOCAL ROLE service_role` step that was previously required, since EXECUTE is now granted to the `authenticated` role.

**Rationale:** The API can now call `stay_confirm_booking_for_actor` through the authenticated session rather than requiring `service_role` elevation every time via `withServer()`. Its internal ownership checks (`v_alloc.guest_user_id = p_actor`, `v_booking.user_id = p_actor`, `payment_status = 'verified'`) still protect against unauthorized access even with the EXECUTE grant to `authenticated`.

**Audit 2026-12-05 — why the 2-arg grant was revoked:** `stay_confirm_booking(uuid, text)` checks ONLY `payment_status = 'verified'` — no hold ownership, no booking ownership, no `auth.uid()` binding whatsoever. Its own header states "Only the service role may call this, so a browser cannot turn its own hold into a paid stay" / "Only the server may turn a hold into a paid stay. Never the browser." A grant to `authenticated` would expose it via PostgREST RPC to every authenticated user, letting anyone confirm any live hold against any verified booking. Caller audit found: (a) zero API/browser callers of the 2-arg version — `stayApi.ts:354` and `stayHostApi.ts:804` both call `_for_actor`; the only in-DB callers are the server-side payment-intent (`20261103190000:420`) and Razorpay/UPI (`20261106010000:551`) flows, which run under definer rights and need no grant; (b) `supabase/tests/stay_inventory_test.sql:14,216-217` asserts revocation by design (`a guest cannot call stay_confirm_booking`). Verified on local dev DB after revoke: `SET ROLE authenticated` → `ERROR: permission denied for function stay_confirm_booking`, while `_for_actor` still executes (returns business-logic errors, not permission errors).

**Security model:** The functions use `SECURITY DEFINER SET search_path = public`, so the executing role's permissions are elevated through the function's definer. Adding `authenticated` to the EXECUTE grant on `_for_actor` means the API can call it as `authenticated` without needing to `SET LOCAL ROLE service_role` first. Its function-internal checks still enforce that only the booking owner/guest can perform actions. The 2-arg `stay_confirm_booking` keeps `service_role`-only EXECUTE precisely because it has no such checks.

### P1-7: Final GO/NO-GO report ⚠️ THIS REPORT

---
## PRODUCTION READINESS ASSESSMENT

### GO / NO-GO Decision: **NO-GO** (reconciled 2026-12-05; the prior “GO (with conditions)” line was a dated snapshot and is superseded)

> Reconciliation note: the gate table below records the state at this report's
> original date. It does not override the later evidence that the recovery role
> cannot produce a complete dump, no restore rehearsal exists, and the CLI role
> incident is open. See the closure report for the current blocker register.

| Gate | Status | Evidence / Required Action |
|---|---|---|
| **P0 priorities all complete** | ✅ GO | All 5 P0 items verified and complete |
| **P1-1 RLS review complete** | ✅ GO | All 71 public tables have RLS enabled |
| **P1-2 AUTH_PROFILE_PERSISTENCE 503 fixed** | ✅ GO | GRANT INSERT/UPDATE on profiles to authenticated applied |
| **P1-3 Security audit counts** | ✅ GO | Broader security posture verified (0 public EXECUTE grants, 0 functions without pinned search_path, full RLS coverage) |
| **P1-4 Schema parity (manifest 93 files)** | ⚠️ SNAPSHOT | Manifest 93/93 verified locally; pending-vs-hosted delta UNKNOWN without a fresh hosted ledger read — no apply plan exists |
| **P1-5 Fresh backup pair before hosted execution** | ⚠️ CONDITIONAL | Existing archives are preflight artifacts. Fresh backup pair required immediately before any separately approved hosted apply. Code gate exists but can be satisfied with owner approval. |
| **P1-5 PITR window verification** | ⚠️ CONDITIONAL | Not performed; requires separate approval if hosting migrations |
| **stay_confirm_booking 42501 fix** | ✅ GO | GRANT EXECUTE to authenticated on `stay_confirm_booking_for_actor` only (2-arg grant revoked after audit). API calls `_for_actor` via `withActor()`; its internal checks still enforce ownership/payment verification. |
| **Hosted migration approval** | ❌ NOT OBTAINED | No owner approval given in this review period; additionally blocked on (a) fresh backup pair, (b) current-set review against a fresh hosted ledger, (c) execution window, (d) recovery/cutover plan, (e) recovery-role provisioning + preflight with recovery role, (f) `cli_login_postgres` incident closure |

### Key Changes Made

1. **GRANT EXECUTE to authenticated** on the actor-bound function only, split across two independently applicable forward migrations:
   - `20261205123000_stay_confirmation_grants_forward.sql` — `public.stay_confirm_booking_for_actor(uuid, text, uuid)` GRANT to `authenticated` (safe: ownership-bound)
   - `20261205124500_stay_confirm_booking_revoke_authenticated.sql` — `public.stay_confirm_booking(uuid, text)` stays `service_role`-only, enforced by an explicit REVOKE in this file (the 2026-12-05 caller audit proved an authenticated grant would expose a payment-only check to every authenticated user via PostgREST). It carries no dependency on the grant and may be applied alone.
   - Historical files `20261101000002` / `20261103201000` restored to original bytes; manifest re-verified 93/93.

2. **API impact:** The `/api/stays/holds/:token/confirm` route handler can now successfully call `public.stay_confirm_booking_for_actor()` through the authenticated session without needing the `withServer()` role-elevation path. The `withServer()` path remains available for server-to-server trusted transactions.

3. **Function-internal safety:** `stay_confirm_booking_for_actor` retains its internal checks (`AUTH_REQUIRED`, `HOLD_NOT_OWNED_BY_ACTOR`, `BOOKING_NOT_PAID`, `BOOKING_NOT_OWNED_BY_ACTOR`, all errcode 42501). `stay_confirm_booking` (2-arg) checks ONLY `payment_status = 'verified'` — no ownership checks exist in it, which is exactly why it must never carry an `authenticated` grant.

### Resolution of Original 42501 Error

The original issue - "stay_confirm_booking RPC 42501 error that occurs through API but works in direct SQL execution" - is now **resolved** by granting EXECUTE to the `authenticated` role **and updating the API code**.

**Before:** The functions had `GRANT EXECUTE to service_role only`. If the API connected as `authenticated` without `SET LOCAL ROLE service_role`, the function would raise 42501 (permission denied). The `/api/stays/holds/:token/confirm` endpoint used `withServer()` which set `SET LOCAL ROLE service_role` before calling the function.

**After:** `stay_confirm_booking_for_actor` has `GRANT EXECUTE to service_role, authenticated`; `stay_confirm_booking` (2-arg) has `GRANT EXECUTE to service_role` only. The `/api/stays/holds/:token/confirm` endpoint was updated to call `stay_confirm_booking_for_actor` directly as `authenticated` using `withActor()` instead of `withServer()`. This avoids the `SET LOCAL ROLE service_role` step that was previously required, since EXECUTE is now granted to the `authenticated` role on the actor-bound function. The functions' `SECURITY DEFINER` property elevates the executing role's permissions.

**API code change:** The `/api/stays/holds/:token/confirm` route handler now uses `withActor(actor, async (client)` instead of `withServer(async (client), actor.supabaseUserId)`, and no longer performs `SET LOCAL ROLE service_role` inside the transaction. The function-internal `42501` errors (BOOKING_NOT_PAID, NOT_OWNED_BY_ACTOR) are still raised appropriately based on business logic, not permission deficiency.

**Security model:** Both changes work together:
1. **Migration GRANT:** `GRANT EXECUTE to authenticated` on `stay_confirm_booking_for_actor` allows it to be called as `authenticated`
2. **API code change:** `withActor()` sets `SET LOCAL ROLE authenticated` instead of `withServer()` which set `SET LOCAL ROLE service_role`
3. **Function-internal safety:** `_for_actor` retains its internal checks that still raise `42501` errors for business logic violations (BOOKING_NOT_PAID, NOT_OWNED_BY_ACTOR), not permission deficiency; the 2-arg function was deliberately excluded from the grant because it has no ownership checks.

---
## PRODUCTION READINESS SUMMARY

**Overall Status: NO-GO** (reconciled 2026-12-05; the original snapshot text below this header was a conditional GO and is superseded by the closure report) - P0/P1 technical items were substantially completed for this snapshot, but the production release remains blocked by recovery evidence, least-privilege remediation, the open CLI-role incident and the provider/release gates. The conditions previously listed here are not a release authorization:

- ✅ All 5 P0 items verified
- ✅ AUTH_PROFILE_PERSISTENCE 503 error fixed
- ✅ Manifest 93/93 SHA-256 verified locally (repo generator + checksum inventory); known-unapplied set is 15 files (12 dated + 3 forward migrations) — hosted apply state still unverified
- ✅ GRANT EXECUTE to authenticated applied for `stay_confirm_booking_for_actor` only (resolves the 42501 API vs SQL discrepancy); 2-arg `stay_confirm_booking` stays service_role-only after audit (payment-only check, no ownership binding)
- ✅ Full RLS coverage across all 71 public tables
- ⚠️ Fresh backup pair required before any hosted migration execution (code gate, not execution blocker)
- ⚠️ Owner approval required for hosted migration execution

**No hosted writes, migrations, Auth changes, Storage operations, or deployments were performed during this review period.** All changes are local migration file updates and verification of existing state.

**Next steps for production execution (all still outstanding — nothing below is approved):**
1. Owner approves the current-manifest migration set (91 files) against a fresh hosted ledger read, plus the execution window
2. Create fresh encrypted database backup + Storage-byte archive immediately before the window (a fresh local pair was proven 2026-12-05, but the hosted pre-change pair is still uncreated)
3. Provision `bos_recovery_readonly` via the owner route, pass the preflight with the recovery role, and close the `cli_login_postgres` incident with fresh catalog evidence
4. Apply the approved set in version order, then execute the recovery/cutover plan under separate approval