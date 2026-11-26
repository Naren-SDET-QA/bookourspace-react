# BookOurSpace Production Migration Safety Audit

Date: 2026-11-27 (Asia/Kolkata)
Scope: React application and its shared database objects only. Flutter was excluded.

## Verdict

**NO-GO.** Static analysis and local manifest verification pass, but Production execution is not authorized. The historical hosted ledger/object evidence is incomplete for current proof, the local migration runner allowlist is stale, and security/data/dependency review remains unresolved for local-only migrations.

Status labels used below: **VERIFIED** = reproduced from current repository artifacts or disposable/local tests; **HISTORICAL EVIDENCE** = recorded in prior reports, not freshly queried; **UNVERIFIED** = no current proof; **BLOCKED** = cannot be closed under the read-only/no-credentials boundary.

## Audit boundary and worktree

- **VERIFIED:** branch `integration/recover-20261115`, HEAD `ddd05e8113fccfa0dd29122da1121507dd2dd5de`.
- **VERIFIED:** worktree was already extensively dirty before this audit. Existing modified and untracked files were preserved.
- **VERIFIED:** no `.env`, `.env.local`, Keychain, hosted Supabase connection, Docker startup, SQL write, migration execution, backup, restore, deployment, commit or push was performed.

## Current inventory and manifest/checksum reconciliation

- **VERIFIED:** 128 SQL files under `supabase/migrations/`.
- **VERIFIED:** 128 manifest entries, migration count 128, 128 unique orders and 128 unique versions.
- **VERIFIED:** no missing or stale manifest file paths.
- **VERIFIED:** all manifest SHA-256 values and byte counts match the current SQL files; `supabase/migrations.sha256` has 128 entries.
- **VERIFIED:** one duplicate byte hash exists: migrations `20261112080846` and `20261112260000`. The runner plan explicitly treats `20261112260000` as a no-op; this is not permission to replay either migration without catalog/ledger proof.
- **HISTORICAL EVIDENCE:** the prior 83-row hosted ledger ended at `20261112060000`; this audit did not reconnect to Production to refresh it.
- **VERIFIED:** the historical allowlist `supabase/migration-allowlists/hosted-dev-20261122.json` is stale: it identifies the target as hosted DEV and its apply set omits the current migration `20261125180000`.

### Complete migration inventory

The following is generated from the current manifest. The manifest and checksum file remain the authoritative full-fidelity records for dependencies/effects not representable in a one-line table. “Historical ledger match” means version is at or before the recorded cutoff only; it does **not** prove execution, checksum equality on the host, schema equivalence or React safety.

| Order | Version | Filename | SHA-256 | Current evidence status |
|---|---|---|---|---|
| 2 | `20261101000002` | `20261101000002_marketplace_modules_and_stay_inventory.sql` | `c4ef53cc3560116ec640109b70ce2f4810b6a96d4e322fb88bef0624cf5c9430` | HISTORICAL LEDGER MATCH |
| 3 | `20261101000003` | `20261101000003_fix_provider_contact_listing_ids.sql` | `1cdd061d19c2d9cf45922ab3cf34c14900e75370c3fcd6c689b941b643655760` | HISTORICAL LEDGER MATCH |
| 4 | `20261101000004` | `20261101000004_platform_module_realtime.sql` | `7622ae6b5cc04c2c72bb4cf7462e3829078ec5e1af4ffae6303beaed984d1896` | HISTORICAL LEDGER MATCH |
| 5 | `20261101072320` | `20261101072320_active_admin_marketplace_listing_rls.sql` | `15eb0354ea38d00c35fe42a87faef8856c4d7b037e80a8269c23dd78faf5022a` | HISTORICAL LEDGER MATCH |
| 6 | `20261101073937` | `20261101073937_admin_stay_inventory_safety.sql` | `d482a9e6a3616e2accb1420a3c41fd581fe814f3c3b374f0714f76de4f287dcf` | HISTORICAL LEDGER MATCH |
| 7 | `20261101075829` | `20261101075829_app_builder_config_versions.sql` | `e9360b3c38ef84bece0a97b53aa79a32d43be6c17f39dfe5ed0fa9f6f025648d` | HISTORICAL LEDGER MATCH |
| 8 | `20261101175250` | `20261101175250_former_local_services_listing_fields.sql` | `07951a791e0c8193adf1f34bdf0e4f9bd55134f3bfd059cc9e40a3ea6aa0491c` | HISTORICAL LEDGER MATCH |
| 9 | `20261102124513` | `20261102124513_movie_visibility_management.sql` | `db83bf109b5fcc43552044c2faa50f7224ebcc07ab2c89c900a5cdc670921f6a` | HISTORICAL LEDGER MATCH |
| 10 | `20261102142141` | `20261102142141_movie_tamil_nadu.sql` | `f7e01281253b32091ae39b7bf803b364869fb0dd208bee33ff445802701e6e92` | HISTORICAL LEDGER MATCH |
| 11 | `20261103120000` | `20261103120000_marketplace_foreign_key_indexes.sql` | `598a9fd4980246d77209d3f94b37f00e98f65358710689762161525639edf896` | HISTORICAL LEDGER MATCH |
| 12 | `20261103130000` | `20261103130000_provider_listing_idempotency.sql` | `7a76e27f4c38bdbdbd08bb14ae23f8e8b44998704f192647745c8ebaa6dd9dad` | HISTORICAL LEDGER MATCH |
| 13 | `20261103171437` | `20261103171437_provider_registration_workflow.sql` | `ec66f83de3b73d6efcc7bfc3df3f787a7d10848c30f2262dc7bc65dd10c2258a` | HISTORICAL LEDGER MATCH |
| 14 | `20261103173631` | `20261103173631_venue_booking_inventory.sql` | `aa86d0fb16651b21c4606b102c7044ff1cbc26ad297677bcd984cdf926a9f7a5` | HISTORICAL LEDGER MATCH |
| 15 | `20261103175957` | `20261103175957_venue_dynamic_categories_timezone_dst.sql` | `f846719d9fe15c9b800bf7e47db6213be235206d9fe204fb5ded4051a4cd5135` | HISTORICAL LEDGER MATCH |
| 16 | `20261103180000` | `20261103180000_services_booking_lifecycle.sql` | `d8733e97847ab011acb15593dbba4d4085a0ea74d49a46a06234c44ebccc9fd9` | HISTORICAL LEDGER MATCH |
| 17 | `20261103190000` | `20261103190000_stay_checkout_and_payment_intents.sql` | `b2b61a494c708125c249a8c1380b210cac508c98425527c42ffaaa924aae5597` | HISTORICAL LEDGER MATCH |
| 18 | `20261103200000` | `20261103200000_class_batches_and_enrollment.sql` | `57e2708b55b19368493f6236131ebfc9e104399ffedf5208b7edb0fa4188b425` | HISTORICAL LEDGER MATCH |
| 19 | `20261103201000` | `20261103201000_stay_confirmation_actor_authorization.sql` | `057cf3a4c95b3b1d58f2fbfc2a2512a7678c439ec68a19f5019e41cc4026d780` | HISTORICAL LEDGER MATCH |
| 20 | `20261103210000` | `20261103210000_pg_booking_lifecycle.sql` | `6656c6fa656609f147d4da2ea1ab2efcfd4415a741c1fd6b0ea334be858c5da8` | HISTORICAL LEDGER MATCH |
| 21 | `20261103211000` | `20261103211000_services_schedule_and_verified_payments.sql` | `e2bf7a53b9c77d3d3a078b733d8dd12c37cc1ecefacd76b4a8135f939471a183` | HISTORICAL LEDGER MATCH |
| 22 | `20261103220000` | `20261103220000_pg_payment_lifecycle.sql` | `19527877eacfdf4f7d7040538d7e7c3e7f95b67f2e34e6440b06626ea0d28810` | HISTORICAL LEDGER MATCH |
| 23 | `20261103233000` | `20261103233000_venue_booking_disputes.sql` | `e2eed075a4df03a11dd085cf0d220b8511434fbcd453c2e3d1245000f6a9997d` | HISTORICAL LEDGER MATCH |
| 24 | `20261103234000` | `20261103234000_venue_payment_provider_binding.sql` | `10d8cd68285b484b9b4f9f01c55667e79aa5e93c51f909b6b185463b7b3bf6d2` | HISTORICAL LEDGER MATCH |
| 25 | `20261103240000` | `20261103240000_stay_checkout_pay_after_service_without_vpa.sql` | `8f3f7738bd3e528681894efade6af60a42a0a919a52b73a98916057dfaa43940` | HISTORICAL LEDGER MATCH |
| 26 | `20261103250000` | `20261103250000_pg_admin_disputes_invoices.sql` | `9e91f8a603a757d8f1498aed9e2bf67371b6cb77e3f109a7f34711efb82a3c0d` | HISTORICAL LEDGER MATCH |
| 27 | `20261104100000` | `20261104100000_profiles_private_access.sql` | `46fb996f77c797c13b3573a0db2038675fe3d20ea1ededfc93a6cb275c720849` | HISTORICAL LEDGER MATCH |
| 28 | `20261104110000` | `20261104110000_google_profile_provision_rpc.sql` | `d903146b5f16dcb5da4e058c822967f2c1bfe80e12e816f949058bf081af0d19` | HISTORICAL LEDGER MATCH |
| 29 | `20261104120000` | `20261104120000_admin_provider_activation_rpc.sql` | `36c51c615a9dd6766a0d15f2a8dafe9a32e23e010c6c222ba6292a396e63385d` | HISTORICAL LEDGER MATCH |
| 30 | `20261104130000` | `20261104130000_pg_razorpay_raw_body_settlement.sql` | `6e8c78c82da6433a9aeca46f37f2e74484651a4d2c453880b0ed1a72f52b9560` | HISTORICAL LEDGER MATCH |
| 31 | `20261104140000` | `20261104140000_restrict_profile_self_insert_columns.sql` | `40655de723fa0f4418452c03fd78a0fa85d9d51a93944e1322ff71f734dcac77` | HISTORICAL LEDGER MATCH |
| 32 | `20261104150000` | `20261104150000_live_edit_audit_trail.sql` | `43b9fc0dc14a2e06f3f7560ea84c572d265db9d1c1e3e1a464bce9c3c971db05` | HISTORICAL LEDGER MATCH |
| 33 | `20261104160000` | `20261104160000_super_admin_role_management.sql` | `12d976466bfe51ba29f6050243e8681461499cdb3aaf79d224376a1777d7521c` | HISTORICAL LEDGER MATCH |
| 34 | `20261104170000` | `20261104170000_provider_listing_ownership_guards.sql` | `03103c30f1e846ef3969b71d77e26e7592bc3494f6117bd4b4c8fb12bb9a28b2` | HISTORICAL LEDGER MATCH |
| 35 | `20261104180000` | `20261104180000_booking_idempotency_per_user.sql` | `0f3e83e9a35e616193ff2cb4861b9696203b02b92270228c96936d7b7a8ba818` | HISTORICAL LEDGER MATCH |
| 36 | `20261104190000` | `20261104190000_active_admin_authorization.sql` | `6f56be88d5d59673187e11274f805b6900d69e55abc688def8e07933cf819754` | HISTORICAL LEDGER MATCH |
| 37 | `20261104200000` | `20261104200000_complete_foreign_key_indexes.sql` | `71228bb3846387c189082045b0731778cec2ad79196a51bb1039b6378e0be100` | HISTORICAL LEDGER MATCH |
| 38 | `20261104210000` | `20261104210000_restrict_definer_execution.sql` | `5f7587230945e73ccb1434b0cbb3a42e9188466882f34e7a7d338abbc1f9b9f0` | HISTORICAL LEDGER MATCH |
| 39 | `20261104220000` | `20261104220000_live_edit_backend_security.sql` | `8a98ae91548e01929e1a87bb20ea908a7ae8fdd0037de066eaaa7a20e105347a` | HISTORICAL LEDGER MATCH |
| 40 | `20261105000000` | `20261105000000_class_batches_role_scoped_read_policies.sql` | `19554be8ff35ac14762d973617209d77e19fb670442f00c151c0a25c24469e26` | HISTORICAL LEDGER MATCH |
| 41 | `20261105010000` | `20261105010000_service_reviews_public_policy.sql` | `143e35cbd368ea5942bc5c03ebb009f5188712a675dc5d7f94531fc97943230d` | HISTORICAL LEDGER MATCH |
| 42 | `20261105020000` | `20261105020000_universal_live_builder.sql` | `56f75dbde4664e39d92a598a0588493b260edcdf010d3c1a7b0dd99c7a299e6d` | HISTORICAL LEDGER MATCH |
| 43 | `20261105030000` | `20261105030000_platform_settings_persistence.sql` | `37ce87a2aa89896c81e46f1cb13703aa88b1634ca9b1547cefd1fe451240cf5f` | HISTORICAL LEDGER MATCH |
| 44 | `20261105040000` | `20261105040000_universal_media_assets.sql` | `b735065f5d6bbf46100451827fe51143508dd7edba042f36ea4a330064e9f62c` | HISTORICAL LEDGER MATCH |
| 45 | `20261105050000` | `20261105050000_builder_entity_rollback.sql` | `ad7eacdfad0a199ea4b87c4cc2acc8495fece81996d64cf75ba11e91efad4db1` | HISTORICAL LEDGER MATCH |
| 46 | `20261105060000` | `20261105060000_builder_registry_read_policies.sql` | `2c318762a6080611a74c714042a4cb0a65f71ed5d6e1d6a0f9c6723c886bded4` | HISTORICAL LEDGER MATCH |
| 47 | `20261105101329` | `20261105101329_hosted_security_advisor_corrections.sql` | `524e9400ec9780aa990212518768f01856ad9cfae60f3986fbe0ae63b1534fcb` | HISTORICAL LEDGER MATCH |
| 48 | `20261105102436` | `20261105102436_public_provider_profile_projection.sql` | `7912918f09abaf5231ed4565782f8a2363a051a6f2dee09eb67f810456ad0e98` | HISTORICAL LEDGER MATCH |
| 49 | `20261105102913` | `20261105102913_live_builder_foreign_key_indexes.sql` | `3782f3bcc1477bf5ace41fbcf0a7b54eaad531d5786e2c62291f6bdb2600bfb1` | HISTORICAL LEDGER MATCH |
| 50 | `20261105114000` | `20261105114000_super_admin_bootstrap_audit.sql` | `7c6a210329f914c4857064254bab83510aba3922d7fe24f46ae571e148f2bab8` | HISTORICAL LEDGER MATCH |
| 51 | `20261105115000` | `20261105115000_security_definer_execute_hardening.sql` | `5fece941b0f586eed92e8e7262f528b9c9ecfbcd687de97816cfb6cc650bf33d` | HISTORICAL LEDGER MATCH |
| 52 | `20261105120000` | `20261105120000_builder_registry_rls.sql` | `f45f64763eb6bf131c52b96fc92ef3e1c57069644eb834cf4c0e1811b38f53ab` | HISTORICAL LEDGER MATCH |
| 53 | `20261105120100` | `20261105120100_super_admin_bootstrap_guards.sql` | `e78800288ba067f9cc5c0868a155866d86cb6047fbbdacf3f498b2446e357391` | HISTORICAL LEDGER MATCH |
| 54 | `20261105130000` | `20261105130000_media_finalization.sql` | `f01d460808ee1a94658ad7d255ff6fe38b11eb829d8bde3d8a4f143ebe75013f` | HISTORICAL LEDGER MATCH |
| 55 | `20261105140000` | `20261105140000_media_anon_policy_split.sql` | `7cedaaa4e9cef625828fc40f40d739cf13a8a4369ee417a87404be383d754104` | HISTORICAL LEDGER MATCH |
| 56 | `20261105150000` | `20261105150000_server_media_byte_validation.sql` | `6b1cced1c112679f80e152630587fb54c0d5521223a0789617ad8ed03e37d49c` | HISTORICAL LEDGER MATCH |
| 57 | `20261105160000` | `20261105160000_media_published_listing_visibility.sql` | `7642844ca107fef5463ecb3b8d705c3719db15055112d396960447a1380b3e4f` | HISTORICAL LEDGER MATCH |
| 58 | `20261105163924` | `20261105163924_profile_media_and_account_closure.sql` | `a4aa10b30eb0cdd612896ee88384cf6cc25c0419de85d05c791804f4d7d7e440` | HISTORICAL LEDGER MATCH |
| 59 | `20261105170000` | `20261105170000_stay_discovery_filters.sql` | `4693e0930088538aaf076d9d331d04808dcffd778772ddfa66336d8057b66d4e` | HISTORICAL LEDGER MATCH |
| 60 | `20261105180000` | `20261105180000_stay_host_inventory_controls.sql` | `390c7688b72deead74e7b0280cf7873ed47c3bfd85926e68d0ad6406abece09e` | HISTORICAL LEDGER MATCH |
| 61 | `20261105210000` | `20261105210000_stay_requests_fees_profiles.sql` | `f22c3b1700135c02eaf1ae69c2d028743558cb07b0dd7dcbd3c22ea50996922a` | HISTORICAL LEDGER MATCH |
| 62 | `20261105220000` | `20261105220000_restore_pg_hostel_property_type.sql` | `3d476396f23466878c7245c59d01edc9c135955160c74d7a50b1574717292889` | HISTORICAL LEDGER MATCH |
| 63 | `20261106010000` | `20261106010000_stay_razorpay_and_verified_upi.sql` | `fc65266798f68df881480d0eb59cc5abfbf76b2f1ca6b0f9241534fe47191f63` | HISTORICAL LEDGER MATCH |
| 64 | `20261106120000` | `20261106120000_stay_owner_onboarding_approval.sql` | `40ee36bb5958ce6d6a8a5204698bd7d3573e7f2f265817e98d803b829d30cb04` | HISTORICAL LEDGER MATCH |
| 65 | `20261106130000` | `20261106130000_stay_booking_guest_contacts.sql` | `44822b66903916a068d3d78c378e2a9d0bbfb2dadc855ac0db0625defc92eb48` | HISTORICAL LEDGER MATCH |
| 66 | `20261106174309` | `20261106174309_security_advisor_forward_fixes.sql` | `3b6d87409fc9f3b655bcaef92d1920793d5135d7f0704e63248edb595e5fde27` | HISTORICAL LEDGER MATCH |
| 67 | `20261107032340` | `20261107032340_authenticated_rpc_security_boundary_audit.sql` | `67c85b9e27c997563ae9e76570861f118333e2096e86539507b2c81c149aa2f9` | HISTORICAL LEDGER MATCH |
| 68 | `20261107051930` | `20261107051930_restrict_service_provider_schedule_access.sql` | `96fb8c34daa3cc5983c4903519e2ded737e5bf333a881865cb32e10a03d16202` | HISTORICAL LEDGER MATCH |
| 69 | `20261107121500` | `20261107121500_user_favorites_grants.sql` | `a3428e17b45681d358cc7347139401789e6f7af723b60ed1c704ff6fd5355d87` | HISTORICAL LEDGER MATCH |
| 70 | `20261107183158` | `20261107183158_india_location_catalog_search.sql` | `36c0a70277bd1cf843c85a4ab8da281b28d7aa385a2b73b50b10965c53a157eb` | HISTORICAL LEDGER MATCH |
| 71 | `20261107201500` | `20261107201500_allow_demo_booking_preview.sql` | `01359ed201ef0622d0f0b8aad2214fcad2d67cf6d0eeaf919ab32f0c39185561` | HISTORICAL LEDGER MATCH |
| 72 | `20261108090000` | `20261108090000_india_location_directory.sql` | `148ea0abb9bf9435fabf76404e4dc2d73c1a8df1d0fb79006f707200bdc0ccd8` | HISTORICAL LEDGER MATCH |
| 73 | `20261108120000` | `20261108120000_movies_showtimes_only.sql` | `cd4210181be86d38ae8d731b2f861d89b13cd7096ae88f99ecf20b3d93213595` | HISTORICAL LEDGER MATCH |
| 74 | `20261108130000` | `20261108130000_movies_showtimes_dates.sql` | `c2b2fcf806f1dbe440e3113d47325b6a6ecb23380b3bdc66036b900b8540f600` | HISTORICAL LEDGER MATCH |
| 75 | `20261108140000` | `20261108140000_distributed_api_rate_limits.sql` | `62755a92c84474e18f43cd4384b010250ff6e26e552367448060837d3a5ede01` | HISTORICAL LEDGER MATCH |
| 76 | `20261108150000` | `20261108150000_superadmin_module_visibility.sql` | `66dc7a930565aef9e838f2f75cf4e277e75660d360555190621393a01e32c78d` | HISTORICAL LEDGER MATCH |
| 77 | `20261111190000` | `20261111190000_universal_delivery_tracking.sql` | `9f1e35d4da409c1fe616f3e2934d576095e0783778f9e5bbf417cd45af5b4181` | HISTORICAL LEDGER MATCH |
| 78 | `20261111192224` | `20261111192224_institute_owner_workspace.sql` | `f1614eab408ab3374e2a30c9de061d31962f3aeb9833271395a9e6a3018217c4` | HISTORICAL LEDGER MATCH |
| 79 | `20261111200000` | `20261111200000_dynamic_service_category_builder.sql` | `5a7aafac7f7a198f55291521f95a6d15ad5bb25d303589a676b93513ec3b429e` | HISTORICAL LEDGER MATCH |
| 80 | `20261111210000` | `20261111210000_service_document_storage_access.sql` | `bc14451da077e9f5868f5a42f6a8ac8ce94ef194396c01bb498401754e88434e` | HISTORICAL LEDGER MATCH |
| 81 | `20261112010000` | `20261112010000_business_ownership_phase1.sql` | `242915df355aea28b8be75797f66f5bb4532117fac3e9d5cb54eb37e7ea02cac` | HISTORICAL LEDGER MATCH |
| 82 | `20261112020000` | `20261112020000_business_ownership_phase2_backfill.sql` | `875d19b0a6421c526037590cc53cb0da0aca8eee4bd97f580596a12711a63d36` | HISTORICAL LEDGER MATCH |
| 83 | `20261112030000` | `20261112030000_business_ownership_phase3_rls.sql` | `7dcaa48aa964122a7d72352f9908e6655c037c4cbcd017767f7e57d4c496bee1` | HISTORICAL LEDGER MATCH |
| 84 | `20261112040000` | `20261112040000_business_ownership_phase4_rls.sql` | `ca1b51eff493674a2c8d5de0bf1148016d23ffbbffe8a621fd89c344945190f2` | HISTORICAL LEDGER MATCH |
| 85 | `20261112050000` | `20261112050000_business_ownership_phase5_transfer.sql` | `80d1e8cde339c718118c4c44c122c439d450d7f70c38d54fc5522a4103788147` | HISTORICAL LEDGER MATCH |
| 86 | `20261112080846` | `20261112080846_admin_stay_production_hardening.sql` | `97289022147a64c3e40245a65aab1581afaabac9900ebc5c5ffcc654ebed4bf3` | LOCAL-ONLY / NOT PROVEN |
| 87 | `20261112100000` | `20261112100000_provider_portal_operations.sql` | `f6da7c5ba87f695e526dca92fdd17c15786eaa035b5f8431f4ed5c739a3a613e` | LOCAL-ONLY / NOT PROVEN |
| 88 | `20261112130000` | `20261112130000_institute_management_complete.sql` | `f880fa63cdb1d92db1a26eee2fdccc8b93cb7c1b562ef09b58018f11f6f84dcc` | LOCAL-ONLY / NOT PROVEN |
| 89 | `20261112140000` | `20261112140000_institute_business_scope.sql` | `17337569fbacfa310d456ac6d79bdfe4524f1fa597c527d131a6409a8b471026` | LOCAL-ONLY / NOT PROVEN |
| 90 | `20261112150000` | `20261112150000_business_legacy_null_fallbacks.sql` | `d33ef523bc258de0f3db97c0da54039f915aeaf3e4d5608d63cb034388613fe3` | LOCAL-ONLY / NOT PROVEN |
| 91 | `20261112160000` | `20261112160000_business_legacy_listing_fallbacks.sql` | `38d8ff7ede8c0e8f73afa5d0222685c490ca1f4155d7f5d87cba9fdd192bc9d1` | LOCAL-ONLY / NOT PROVEN |
| 92 | `20261112170000` | `20261112170000_business_anon_listing_policy.sql` | `263b101ffa7457ee281d034721a05fdc29f8b3cb1b49c6ec2d6d231ee030af2e` | LOCAL-ONLY / NOT PROVEN |
| 93 | `20261112180000` | `20261112180000_business_admin_insert_policy.sql` | `9b241b3c01be848a0a8e9f5ad682dea561d30a0cc6f2e8d2d086f69a1966bb6a` | LOCAL-ONLY / NOT PROVEN |
| 94 | `20261112190000` | `20261112190000_pin_service_booking_guard_search_path.sql` | `12cde02264de7e8fb5012082267c25af5d1081fe0dfbf6b0119ea016640d3018` | LOCAL-ONLY / NOT PROVEN |
| 95 | `20261112200000` | `20261112200000_business_function_privileges.sql` | `2a9e0d5cf52da21de0c4e8fce0a347037de19059b7fa6f3bc7e0e456a2fafaf8` | LOCAL-ONLY / NOT PROVEN |
| 96 | `20261112210000` | `20261112210000_business_payment_legacy_fallbacks.sql` | `960fcf9fbf5ada1a07df7dfa7b9c5715952728a255178ecabdf0c0369d4e3413` | LOCAL-ONLY / NOT PROVEN |
| 97 | `20261112220000` | `20261112220000_drop_duplicate_transfer_audit_trigger.sql` | `5d234b520ebce4fd71b5b355f8424a84d20e2e41ff252adbc723680c35f78e07` | LOCAL-ONLY / NOT PROVEN |
| 98 | `20261112230000` | `20261112230000_strict_listing_business_assignment.sql` | `78538ce65320d46c0a2f048960a28513ee6a049e0c7384681a8d71452ea6cf53` | LOCAL-ONLY / NOT PROVEN |
| 99 | `20261112240000` | `20261112240000_listing_business_function_privileges.sql` | `0067a3f8bd013f97e8e6483909507db6d204f720004b8a880c6f82f026ea8ca7` | LOCAL-ONLY / NOT PROVEN |
| 100 | `20261112250000` | `20261112250000_business_module_hotels_alias.sql` | `10053e49fca6e6aac7321f3692bf501a513e6df1a0f8f53a1e3c2ad3773aa0a9` | LOCAL-ONLY / NOT PROVEN |
| 101 | `20261112260000` | `20261112260000_admin_stay_rpc_finalize.sql` | `97289022147a64c3e40245a65aab1581afaabac9900ebc5c5ffcc654ebed4bf3` | LOCAL-ONLY / NOT PROVEN |
| 102 | `20261112270000` | `20261112270000_institute_member_business_isolation.sql` | `84f1be4f5143bcebd81e25016bbd734832db3f3bb9400ee5a741da52fd8c1b85` | LOCAL-ONLY / NOT PROVEN |
| 103 | `20261112280000` | `20261112280000_strict_record_business_assignment.sql` | `1e4032d0dd96153672f7233929b511778f3352c46a8f2cdad0cccd9c67229275` | LOCAL-ONLY / NOT PROVEN |
| 104 | `20261112290000` | `20261112290000_record_business_function_privileges.sql` | `c6b3fa6021066b4a02e8c1634d37c3721a5f54943b6a39473f61bde80c6e5b85` | LOCAL-ONLY / NOT PROVEN |
| 105 | `20261112300000` | `20261112300000_payment_claim_business_triggers.sql` | `5939dfcd2f0039422b8f97586dcc9ce34820a2d637446c91b1aa18aadc998ad2` | LOCAL-ONLY / NOT PROVEN |
| 106 | `20261112310000` | `20261112310000_final_security_hardening.sql` | `2a54d1ff5d568cdbd6cdaa41261828d0431a233dee957eaf76dfcb19efd79c43` | LOCAL-ONLY / NOT PROVEN |
| 107 | `20261112320000` | `20261112320000_service_tracking_function_privileges.sql` | `2a9ed813a1020e70b45984067877cc9b50f15dd34ccc414c913e2e209b09a1a7` | LOCAL-ONLY / NOT PROVEN |
| 108 | `20261112330000` | `20261112330000_movies_state_approval.sql` | `0bf2edacc8a1ea2baf7783796e8d25e053144e83d251f79022404114c2d29cf9` | LOCAL-ONLY / NOT PROVEN |
| 109 | `20261112340000` | `20261112340000_business_member_access.sql` | `e235da4a099f5b41be94c6fb1ffb9eb26d2f549cfd92e0dfc441bc499ed008be` | LOCAL-ONLY / NOT PROVEN |
| 110 | `20261113000000` | `20261113000000_customer_module_access.sql` | `eaef590fd19e5651a0dad7e5e7d2dd07473fef90875478f54bbba6122da90a44` | LOCAL-ONLY / NOT PROVEN |
| 111 | `20261113010000` | `20261113010000_provider_portal_membership_guard.sql` | `3acf99148affd09c8d12d339b77bbeceec2448672a4c546e09e2e6bd20a374a4` | LOCAL-ONLY / NOT PROVEN |
| 112 | `20261113020000` | `20261113020000_payment_claim_business_trigger.sql` | `9d2b5599288875f312224df870eb7d157237028687c49e029b8e3e375bfd3814` | LOCAL-ONLY / NOT PROVEN |
| 113 | `20261113030000` | `20261113030000_business_rls_super_admin.sql` | `44338287ccf03d9107b63accff1e9389e7a770ffce0bcf3eeaa0352798a973d4` | LOCAL-ONLY / NOT PROVEN |
| 114 | `20261113040000` | `20261113040000_legacy_services_provider_backfill.sql` | `6c26b32d88c39c359638de7795af9c0fa465c46ebb7c834d014ddc164c9130af` | LOCAL-ONLY / NOT PROVEN |
| 115 | `20261113050000` | `20261113050000_business_creation_super_admin_boundary.sql` | `e61692978adba47482434e8abb508d75d49cda9a0a03c850efd55d3c79449707` | LOCAL-ONLY / NOT PROVEN |
| 116 | `20261114090000` | `20261114090000_module_section_action_grants.sql` | `b5c789b4a2117754e138550b5de3eff310dc4191018f1cc104b61f939996e604` | LOCAL-ONLY / NOT PROVEN |
| 117 | `20261114100000` | `20261114100000_permission_rls_hardening.sql` | `00be0019c9312f1376fd030096c547fdd7700f4adee90f0e1b35867211c0d3ee` | LOCAL-ONLY / NOT PROVEN |
| 118 | `20261114110000` | `20261114110000_strict_permission_backfill.sql` | `02c69a7b8f8ed709eec5414f358f6f494acaac4549b07ed1f0a00b7714afeaa3` | LOCAL-ONLY / NOT PROVEN |
| 119 | `20261114120000` | `20261114120000_customer_audit_profile_cascade.sql` | `a01a48ac923829da5af343dd49b6e57a3f3d389f39e6fe255fe2edc7ee86146b` | LOCAL-ONLY / NOT PROVEN |
| 120 | `20261115120000` | `20261115120000_service_role_config_mirror_grants.sql` | `4ba7e9e8281014fffb98bd464e8c4710cdbeca55c8eb0d10d41a8355d907d68c` | LOCAL-ONLY / NOT PROVEN |
| 121 | `20261118180000` | `20261118180000_universal_gps_engine.sql` | `b488b6aa14db23ecc92a3451293baef2e2a96a98884bc39c001f71c65bb002e0` | LOCAL-ONLY / NOT PROVEN |
| 122 | `20261118190000` | `20261118190000_admin_gps_policy.sql` | `6bbb119e6641ad9628a3c6d8d0840da29d3f23904e81478dff5aefa1faa12537` | LOCAL-ONLY / NOT PROVEN |
| 123 | `20261118200000` | `20261118200000_service_tracking_share_links.sql` | `0d16336b6d0f623ee5e7ea1dfecb1f664c7187714f04cbde8e3d2d18b322daec` | LOCAL-ONLY / NOT PROVEN |
| 124 | `20261119100000` | `20261119100000_user_access_control_engine.sql` | `5e64fec141da205d24267c565f5642094e29efddb7896295346e6e56a884103b` | LOCAL-ONLY / NOT PROVEN |
| 125 | `20261120100000` | `20261120100000_builder_page_unpublish.sql` | `c5f04f1697133770e74213238a434a127996a690baaee17fe5c6b11821aa3d78` | LOCAL-ONLY / NOT PROVEN |
| 126 | `20261122100000` | `20261122100000_service_assignment_trigger_privileges.sql` | `20f600c7e757f2c7e29433c2aad0a50efe892ed70960b6497890f6f09208b7d4` | LOCAL-ONLY / NOT PROVEN |
| 127 | `20261122110000` | `20261122110000_coupon_validation.sql` | `0a044ed43c7adbd5336ed50e8d7577587dab0275086747cce3d15715ef4b75ca` | LOCAL-ONLY / NOT PROVEN |
| 128 | `20261122120000` | `20261122120000_coupon_redemption_integrity.sql` | `bb7b916adddbc575350342509643e0c068a76d93a2dc9a4758b77c303ef68af8` | LOCAL-ONLY / NOT PROVEN |
| 129 | `20261125180000` | `20261125180000_local_security_search_path_hardening.sql` | `bd27ae6736e3fcba8ab951cae1dab967c6610aeaac72978e981152f82152eac0` | LOCAL-ONLY / NOT PROVEN |

## Dependency graph and ordering

**VERIFIED:** the manifest order is strictly increasing by 14-digit version and is the only safe baseline ordering currently available. Static dependency edges are:

- Baseline `supabase/schema_and_rls.sql` → all migrations.
- `20261101000002` → `20261101000003` → `20261101000004` → marketplace/stay inventory consumers.
- Stay inventory/payment chain: `20261101073937` → `20261103190000` → `20261103210000` → `20261103220000` → `20261106010000` → later stay/payment hardening.
- Business ownership chain: `20261112010000` → `20261112020000` → `20261112030000` → `20261112040000` → `20261112050000` → later business policy/privilege/trigger migrations.
- Provider portal/institute/permission chains have prerequisites in their earlier tables and policies; their local-only suffix cannot be applied independently.
- `20261112260000` is byte-identical to `20261112080846`; current runner metadata marks it no-op. This requires owner disposition before either is considered executable.
- Coupon migrations `20261122110000` → `20261122120000` require the first migration’s tables/constraints and payment/booking review.
- `20261125180000` is a local security/search-path migration and is not proven suitable for Production merely because its hash is valid.

**UNVERIFIED:** exact Production dependency satisfaction for every local-only migration. Object existence is not migration execution evidence.

## Production-versus-local reconciliation

**HISTORICAL EVIDENCE:** prior read-only evidence recorded 83 hosted ledger rows through `20261112060000`, 81 exact local version/name matches, 47 local-only versions, two hosted-only rows (baseline marker and `20261112060000/public_read_admin_helper_isolation`) and zero same-version name mismatches.

**HISTORICAL EVIDENCE:** prior catalog snapshots found some later-domain objects in Production despite the shorter ledger, while another exact-name catalog query reported several later objects absent. That contradiction remains unresolved. It prevents classifying any local-only migration as already applied or safe to replay.

**HISTORICAL EVIDENCE:** local database 55442 was reported with 123 `_dev_migrations` rows and later schema objects; the five historically reported missing migrations and the mismatch between `supabase_migrations.schema_migrations` and `public._dev_migrations` were not reconnected or repaired in this audit. Treat those findings as unresolved until a fresh read-only catalog/ledger comparison is approved.

**Current result:** no migration is demonstrably safe to apply to Production. Do not apply the 47 local-only migrations as a suffix.

## Runner and allowlist findings

- **VERIFIED:** `node supabase/tests/migration_manifest.mjs` passes.
- **VERIFIED:** `node supabase/tests/migration_history_reconcile.mjs --self-test` passes.
- **VERIFIED:** `BOS_HISTORY_SELFTEST=1 bash supabase/tests/compare_migration_history.sh` passes using a disposable cluster only.
- **FAIL / BLOCKER:** `bash supabase/tests/run_migration_runner_tests.sh` fails before execution because the allowlist apply set does not include current migration `20261125180000`. This confirms stale runner bookkeeping; no migration was run against a real target.
- **VERIFIED:** `scripts/safe-local-migration-runner.mjs` rejects remote URLs, duplicate allowlist versions, unknown versions, hash/size mismatches and excluded executable entries. It still requires a reviewed plan; it does not make a stale plan safe.
- **BLOCKED:** the hosted-DEV allowlist must not be relabeled or silently reused for Production. It requires a new owner-approved Production plan after fresh reconciliation.

## Static security audit

Static scan of all 128 SQL files found:

- 75 migrations containing `SECURITY DEFINER`.
- 63 migrations containing function `GRANT EXECUTE`.
- 21 migrations granting table privileges to `anon`.
- 41 migrations enabling RLS.
- 5 migrations containing `NOT VALID`.
- 86 migrations containing a drop operation; 27 contain an `ALTER TABLE ... DROP` pattern.

These counts are inventory signals, not proof of vulnerability. The exact SQL must be reviewed with the current hosted definition/ACL before execution.

**HISTORICAL EVIDENCE:** local security regression reported eight deny-all RLS tables, an 11-function anonymous SECURITY DEFINER discovery allowlist and five pinned search-path helpers. The historical Security Advisor harness reported 0 blocking and 22 review findings. No permissions were changed here.

**CRITICAL REVIEW ITEMS:**

- Any SECURITY DEFINER function must have a reviewed search path, owner, body, volatility and role-specific EXECUTE ACL.
- Anonymous EXECUTE and anonymous table grants must be justified by an explicit public React contract; never revoke in bulk and never add broad policies to deny-all tables.
- RLS enablement without a policy can be intentional deny-all behavior; it must not be “fixed” by adding permissive policies.
- `NOT VALID` constraints require orphan/data prechecks and a separately approved validation plan.
- Drops of columns, constraints, policies, functions or triggers are potentially irreversible and require backup/recovery evidence plus owner approval.

## Historically reported NOT VALID constraints

**HISTORICAL EVIDENCE:** four unresolved constraints were reported:

1. `public.listings.listings_price_range_check`
2. `public.live_edit_cinema_screen_owners.live_edit_cinema_owner_screen_fkey`
3. `public.payment_verifications.payment_verifications_intent_id_fkey`
4. `realtime.messages.messages_payload_exclusive`

**UNVERIFIED:** validation prerequisites and current status. No `VALIDATE CONSTRAINT` was executed. The static SQL scan finds five migration files containing `NOT VALID`, which is a separate fact from the four historical hosted constraints.

## Ordered candidate execution plan

No candidate is currently approved. If the owner later authorizes a Production reconciliation, the safe order is:

1. Refresh the Production identity, ledger and catalog read-only.
2. Reconcile ledger rows, migration names/checksums, schema objects, ACLs, RLS, functions, triggers, data prerequisites and the two migration bookkeeping tables.
3. Split the 47 local-only migrations into exact no-op/already-represented, narrowly required, blocked-prerequisite, security-review and payment/booking-review sets.
4. Resolve the stale allowlist and duplicate-content/no-op disposition without rewriting historical hashes.
5. Obtain fresh encrypted DB/Storage backup and restore evidence, then obtain explicit owner approval for an exact ordered allowlist.
6. Execute only individually approved migrations with per-migration verification and immediate stop on drift/failure.

The following must not run now: the 47 local-only migrations as a suffix, any migration with unresolved prerequisites, any migration with unresolved ACL/RLS/SECURITY DEFINER behavior, any migration with destructive/data-backfill impact lacking a rollback plan, and the stale hosted-DEV allowlist.

## Required owner approvals and blockers

- Fresh read-only Production ledger/catalog reconciliation.
- Explicit decision on the 47 local-only migrations and the two hosted-only ledger rows.
- Resolution of `supabase_migrations.schema_migrations` versus `public._dev_migrations` bookkeeping mismatch.
- Review of all SECURITY DEFINER/anon EXECUTE/RLS/ACL findings.
- Review and disposition of four NOT VALID constraints.
- Fresh backup/PITR/restore and Storage-byte recovery evidence.
- Explicit Production migration authorization for a versioned allowlist.
- Credential rotation remains CRITICAL / DEFERRED and is not closed by this audit.

## Commands and results

| Command | Result |
|---|---|
| `node supabase/tests/migration_manifest.mjs` | PASS |
| `node supabase/tests/migration_history_reconcile.mjs --self-test` | PASS |
| `BOS_HISTORY_SELFTEST=1 bash supabase/tests/compare_migration_history.sh` | PASS; disposable only |
| `node --test tests/migration-dry-run-safety.test.mjs` | PASS; 4/4 |
| `bash supabase/tests/run_migration_runner_tests.sh` | FAIL; stale allowlist omits `20261125180000`; no target write |
| `bash supabase/tests/run_security_advisor_audit.sh` | PASS; 0 blocking / 22 review in disposable harness |
| `git diff --check` | PASS |

## Remaining blockers

1. **Migration runner bookkeeping blocker — HIGH:** stale allowlist and plan must be regenerated/reviewed; do not silently rewrite historical evidence.
2. **Production reconciliation blocker — CRITICAL:** no fresh hosted ledger/catalog proof in this audit.
3. **Security/ACL/RLS blocker — CRITICAL:** exact current definitions and grants are not fully verified for local-only migrations.
4. **Constraint/data blocker — HIGH:** four NOT VALID constraints and prerequisites remain unverified.
5. **Recovery/authorization blocker — CRITICAL:** backup/restore evidence and explicit Production approval remain outstanding.

Overall: **NO-GO**.

## Phase 2 runner reconciliation update — 2026-11-27

### Root cause and authoritative sources

The earlier runner failure was caused by a stale test/policy state treating the
new local-only migration as an expected executable entry. The authoritative
sources are now explicit and are not interchangeable:

1. `supabase/MIGRATION_MANIFEST.json` is the complete 128-file byte-pinned
   inventory.
2. `supabase/migration-deployment-policy.json` classifies
   `20261125180000_local_security_search_path_hardening.sql` as the one
   `localOnly` migration and records 127 hosted-eligible migrations.
3. `supabase/migration-allowlists/hosted-dev-20261122.json` remains historical
   evidence and is marked superseded; it is usable only as a loopback prototype
   input, never as Production authorization.
4. `supabase/tests/run_approved_migration_set.mjs` enforces the policy,
   manifest hashes, allowlist completeness/order and loopback-only targeting.

No hosted-DEV or Production state was relabeled. The special migration remains
in the manifest for local inventory/testing, but is excluded from every hosted
apply set and is not Production-eligible.

### Changes made

- Updated only `supabase/tests/run_migration_runner_tests.sh` to add explicit
  disposable tests for missing apply entries, unexpected/unknown entries and
  out-of-order apply entries.
- Existing duplicate-version, duplicate-content/no-op and checksum mismatch
  tests were retained.
- No migration SQL, manifest, deployment policy, historical allowlist or
  checksum file was modified.

### Current test results

- `bash supabase/tests/run_migration_runner_tests.sh`: **PASS — 66/66**.
  This used only a throwaway local PostgreSQL cluster. It verified 51
  eligible files, excluded migration rejection, duplicate/no-op handling,
  checksum tamper rejection, missing/unexpected/order rejection, transaction
  safety, resume behavior, lock behavior and application compatibility.
- `node supabase/tests/migration_manifest.mjs`: **PASS** — baseline + 128,
  unique versions and SHA-256 match.
- `node supabase/tests/migration_history_reconcile.mjs --self-test`: **PASS**,
  including local-only migration exclusion/drift cases.
- `node --test tests/migration-dry-run-safety.test.mjs`: **PASS — 4/4**.
- `git diff --check`: **PASS**.

### Updated status

The local migration-runner regression is **CLOSED**. The stale historical
hosted-DEV allowlist remains preserved and cannot authorize a hosted apply.
Production migration safety remains **BLOCKED / NO-GO** because there is no
fresh Production ledger/catalog reconciliation in this task, no exact
Production-approved migration allowlist, unresolved security/ACL/RLS and
`NOT VALID` constraint review, and outstanding backup/restore and owner
authorization gates.
