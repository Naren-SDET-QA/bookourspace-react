# BookOurSpace — Task 1: Canonical Migration Repository Discovery

Date: 2026-12-01 (Asia/Kolkata)

## Verdict

**CONFIRMED.** The canonical React repository is `/Users/aa/Downloads/bookourspace-react`.

Evidence:

- Remote is `https://github.com/Naren-SDET-QA/bookourspace-react.git`.
- The README identifies the BookOurSpace React full-stack marketplace and hosted Supabase project `obkfgxjzlscungkhbyvq`.
- The README identifies the project URL as `https://obkfgxjzlscungkhbyvq.supabase.co`.
- The checkout contains the React application, `package.json`, `src/`, E2E tests, Supabase configuration, migration tests, recovery documentation, and 86 current migration SQL files.
- The committed `HEAD` contains 84 migration files. Their version set matches all 84 non-baseline versions in the hosted ledger exactly.
- The two additional current working-tree migration files are untracked and are not yet part of `HEAD`.
- It is actively maintained: `HEAD` was committed on 2026-12-01 at 09:46:07 +05:30.

## Git identity and state

| Field | Evidence |
|---|---|
| Repository | `/Users/aa/Downloads/bookourspace-react` |
| Remote | `https://github.com/Naren-SDET-QA/bookourspace-react.git` |
| Branch | `feat/universal-gps-tracking` |
| HEAD | `c2740d4c1f8a05c865973cf846a0020e29801818` |
| HEAD subject | `docs: record Phase 52C.20 identity blockers` |
| HEAD time | `2026-12-01T09:46:07+05:30` |
| Working tree | Dirty: 208 changed/untracked entries reported by `git status --short` |
| Migration-specific state | `supabase/MIGRATION_MANIFEST.json` and `supabase/migrations.sha256` modified; two migration SQL files untracked |

No branch switching, reset, clean, stash, pull, push, migration, or hosted write was performed.

## Exact migration directory

`/Users/aa/Downloads/bookourspace-react/supabase/migrations`

Current working-tree SQL file count: **86**.

Committed `HEAD` SQL file count: **84**.

The current working-tree files are listed below in version order. This is the exact filename inventory; no credentials or secret values are included.

## Full ordered migration inventory

```text
20261101000002_marketplace_modules_and_stay_inventory.sql
20261101000003_fix_provider_contact_listing_ids.sql
20261101000004_platform_module_realtime.sql
20261101072320_active_admin_marketplace_listing_rls.sql
20261101073937_admin_stay_inventory_safety.sql
20261101075829_app_builder_config_versions.sql
20261101175250_former_local_services_listing_fields.sql
20261103120000_marketplace_foreign_key_indexes.sql
20261103130000_provider_listing_idempotency.sql
20261103171437_provider_registration_workflow.sql
20261103173631_venue_booking_inventory.sql
20261103175957_venue_dynamic_categories_timezone_dst.sql
20261103180000_services_booking_lifecycle.sql
20261103190000_stay_checkout_and_payment_intents.sql
20261103200000_class_batches_and_enrollment.sql
20261103201000_stay_confirmation_actor_authorization.sql
20261103210000_pg_booking_lifecycle.sql
20261103211000_services_schedule_and_verified_payments.sql
20261103220000_pg_payment_lifecycle.sql
20261103233000_venue_booking_disputes.sql
20261103234000_venue_payment_provider_binding.sql
20261103240000_stay_checkout_pay_after_service_without_vpa.sql
20261103250000_pg_admin_disputes_invoices.sql
20261104100000_profiles_private_access.sql
20261104110000_google_profile_provision_rpc.sql
20261104120000_admin_provider_activation_rpc.sql
20261104130000_pg_razorpay_raw_body_settlement.sql
20261104140000_restrict_profile_self_insert_columns.sql
20261104150000_live_edit_audit_trail.sql
20261104160000_super_admin_role_management.sql
20261104170000_provider_listing_ownership_guards.sql
20261104180000_booking_idempotency_per_user.sql
20261104190000_active_admin_authorization.sql
20261104200000_complete_foreign_key_indexes.sql
20261104210000_restrict_definer_execution.sql
20261104220000_live_edit_backend_security.sql
20261105000000_class_batches_role_scoped_read_policies.sql
20261105010000_service_reviews_public_policy.sql
20261105020000_universal_live_builder.sql
20261105030000_platform_settings_persistence.sql
20261105040000_universal_media_assets.sql
20261105050000_builder_entity_rollback.sql
20261105060000_builder_registry_read_policies.sql
20261105101329_hosted_security_advisor_corrections.sql
20261105102436_public_provider_profile_projection.sql
20261105102913_live_builder_foreign_key_indexes.sql
20261105114000_super_admin_bootstrap_audit.sql
20261105115000_security_definer_execute_hardening.sql
20261105120000_builder_registry_rls.sql
20261105120100_super_admin_bootstrap_guards.sql
20261105130000_media_finalization.sql
20261105140000_media_anon_policy_split.sql
20261105150000_server_media_byte_validation.sql
20261105160000_media_published_listing_visibility.sql
20261105163924_profile_media_and_account_closure.sql
20261105170000_stay_discovery_filters.sql
20261105180000_stay_host_inventory_controls.sql
20261105210000_stay_requests_fees_profiles.sql
20261105220000_restore_pg_hostel_property_type.sql
20261106010000_stay_razorpay_and_verified_upi.sql
20261106120000_stay_owner_onboarding_approval.sql
20261106130000_stay_booking_guest_contacts.sql
20261106174309_security_advisor_forward_fixes.sql
20261107032340_authenticated_rpc_security_boundary_audit.sql
20261107051930_restrict_service_provider_schedule_access.sql
20261107121500_user_favorites_grants.sql
20261107183158_india_location_catalog_search.sql
20261107201500_allow_demo_booking_preview.sql
20261108090000_india_location_directory.sql
20261108120000_movies_showtimes_only.sql
20261108130000_movies_showtimes_dates.sql
20261108140000_distributed_api_rate_limits.sql
20261108150000_superadmin_module_visibility.sql
20261111190000_universal_delivery_tracking.sql
20261111200000_dynamic_service_category_builder.sql
20261111210000_service_document_storage_access.sql
20261112010000_business_ownership_phase1.sql
20261112020000_business_ownership_phase2_backfill.sql
20261112030000_business_ownership_phase3_rls.sql
20261112040000_business_ownership_phase4_rls.sql
20261112050000_business_ownership_phase5_transfer.sql
20261112060000_public_read_admin_helper_isolation.sql
20261127155114_revoke_api_role_truncate.sql
20261127170000_business_backfill_review_server_only.sql
20261129100000_application_session_revocations.sql
20261130120000_advertisement_campaigns.sql
```

## Hosted-project correspondence

The hosted project `obkfgxjzlscungkhbyvq` was read through the Supabase CLI migration inventory. It returned 85 ledger entries: the baseline `00000000000000` plus 84 timestamped migrations through `20261127170000`.

Comparison against the canonical repository's committed `HEAD`:

| Comparison | Result |
|---|---:|
| Hosted timestamped versions missing from `HEAD` | 0 |
| `HEAD` timestamped versions absent from hosted ledger | 0 |
| Hosted baseline `00000000000000` | Ledger-only baseline; no local SQL file expected |
| Current working-tree local-only versions | `20261129100000`, `20261130120000` |
| Duplicate hosted versions | 0 observed |

This establishes that the earlier apparent local/hosted mismatch is explained by the two untracked working-tree migrations versus the hosted ledger stopping at `20261127170000`, plus the hosted baseline row. It does not authorize applying either local-only migration.

## Other candidates and worktrees

| Candidate | Git identity / state | Migration evidence | Assessment |
|---|---|---|---|
| `/Users/aa/Downloads/bookourspace-react` | React remote; `feat/universal-gps-tracking`; HEAD `c2740d4`; dirty | 86 current SQL files; 84 committed files | **Canonical** |
| `/Users/aa/Downloads/bookourspace-aistudio-final` | Same React remote; `master`; HEAD `88f1c53`; clean | 73 SQL files; older 2026-11-09 snapshot | Older React snapshot, not canonical |
| `/Users/aa/Downloads/bookourspace-movies-upi` | Same React remote; `feat/movies-upi-payment`; HEAD `4526d11`; one status entry | No migration directory; older feature checkout | Feature checkout, not canonical |
| `/Users/aa/.config/freebuff-desktop/local-projects/458aa7a1-79b9-4067-9fa3-0818464b48a4` | No remote; `main`; HEAD `878fd2e`; clean | No migration directory; frontend-only snapshot | Not canonical |
| `/Users/aa/Desktop/BookMySpace` | Remote `https://github.com/Naren-SDET-QA/bookmyspace.git`; `main`; HEAD `fc35976`; Git index inspection timed out | 16 SQL files; Flutter `pubspec.yaml`, `supabase_flutter`, Firebase | Separate Flutter project; not the React hosted migration source |

The canonical repository also has many registered worktrees and local branches. Read-only inventory found migration counts ranging from 1 to 113. The current canonical worktree has 86 files, while older or partial worktrees contain subsets or historical supersets. No alternate worktree has stronger evidence of being the actively maintained React source for the hosted project than `/Users/aa/Downloads/bookourspace-react`.

Notable registered worktrees include:

- `/Users/aa/Downloads/bookourspace-react` — 86 current migration files, current branch and latest HEAD.
- `/Users/aa/Downloads/bookourspace-react/.agents/worktrees/merge-all-committed-branches` — 111 files, historical merge worktree.
- `/Users/aa/Projects/bookourspace-aistudio/.worktrees/phase5e-main` — 113 files, historical phase worktree.
- `/Users/aa/Projects/bookourspace-aistudio/.worktrees/agent1-security` — 84 files, review worktree.
- `/Users/aa/Downloads/bookourspace-codex` — 1 file, partial feature worktree.

These were inspected only through Git/worktree metadata and file inventories. No worktree was changed or checked out.

## Required next action

Use `/Users/aa/Downloads/bookourspace-react` as the canonical source for the next reconciliation phase. Preserve its current dirty state. Before any production migration approval, separately review and authorize the two untracked local-only migrations:

- `20261129100000_application_session_revocations.sql`
- `20261130120000_advertisement_campaigns.sql`

Do not apply them or alter the hosted migration ledger as part of Task 1.

## Final fields

- **VERDICT:** CONFIRMED
- **CANONICAL REPOSITORY:** `/Users/aa/Downloads/bookourspace-react`
- **MIGRATION DIRECTORY:** `/Users/aa/Downloads/bookourspace-react/supabase/migrations`
- **MIGRATION FILE COUNT:** 86 current working-tree SQL files; 84 committed at `HEAD`
- **GIT STATE:** `feat/universal-gps-tracking` at `c2740d4c1f8a05c865973cf846a0020e29801818`, dirty with 208 changed/untracked entries overall
- **NEXT REQUIRED ACTION:** Review and independently authorize the two local-only migrations before any Production migration; preserve all existing worktree changes.
