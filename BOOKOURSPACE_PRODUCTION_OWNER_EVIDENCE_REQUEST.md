# BookOurSpace — Production Owner-Evidence Request (Consolidated)

Consolidated from all 12 production-readiness deliverables. Every item below is BLOCKED and requires owner-provided, redacted evidence before any hosted change. No secret value may be pasted in chat, committed, bundled, or stored in reports. Evidence must be redacted (project ref, region, versions, role names, policy names, bucket names, provider IDs, counts, timestamps) — never credential values.

Scope: React + TypeScript + Capacitor only. Supabase production backend. Local dev on Mac. No Flutter. No GoDaddy/Google Drive/app-store work (excluded).

Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking` @ `c2740d4` (dirty worktree preserved; no reset/clean/stash/commit performed).

---

## How to use this document

- Owner provides evidence for each item in the "Exact redacted evidence required" column.
- Items are ordered by priority tier. Lower tiers cannot be safely advanced until higher tiers are resolved.
- Status legend: BLOCKED = evidence/action missing; NOT APPLICABLE = excluded by scope.
- No hosted SQL, role, policy, Auth, credential, migration, payment, backup, or provider change may be executed without explicit owner approval recorded in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`.
- No production restore or destructive recovery operation without explicit approval.

---

## Tier 0 — Safety-critical gating (resolve first)

These gate everything else. Do not proceed to Tier 1+ until Tier 0 is closed.

### T0-1. Supabase CLI temporary login-role incident re-verification (P0)

- Source: `BOOKOURSPACE_PRODUCTION_SECURITY_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_CREDENTIAL_REMEDIATION.md`
- Priority: P0 (historical POSSIBLE WRITE — UNRESOLVED)
- Owner: Supabase owner / DBA
- Exact redacted evidence required:
  1. Read-only SQL output confirming whether role `cli_login_postgres` exists (or was cleaned up): `SELECT rolname, rolcanlogin, rolvaliduntil, rolbypassrls FROM pg_roles WHERE rolname = 'cli_login_postgres';`
  2. Grants held by that role (if it exists): `SELECT grantee, table_schema, table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee = 'cli_login_postgres';` (redact sensitive table names if policy requires; counts acceptable)
  3. Function privileges granted: `SELECT grantee, routine_schema, routine_name, privilege_type FROM information_schema.routine_privileges WHERE grantee = 'cli_login_postgres';`
  4. Schema-level privileges: `SELECT nspname, has_schema_privilege('cli_login_postgres', nspname, 'USAGE') FROM pg_namespace;`
  5. Role membership: `SELECT r.rolname AS member, g.rolname AS granted_role FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member JOIN pg_roles g ON g.oid=m.roleid WHERE r.rolname='cli_login_postgres';`
  6. Expiration timestamp and login capability (`rolcanlogin`, `rolvaliduntil`) — redact nothing sensitive; these are control metadata.
  7. Confirmation that no command recreating a privileged login role was run; name the secured named-service flow used instead (`supabase/tests/mumbai_readonly_identity_preflight.sh`).
- Acceptance: role either does not exist, or exists as NOLOGIN with zero grants and a documented cleanup plan. Evidence recorded without secret values.
- Do NOT: recreate the role, run any command that could create a privileged login role, or perform any write.

### T0-2. Production Supabase project identity verification

- Source: `BOOKOURSPACE_PRODUCTION_SUPABASE_IDENTITY.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B1)
- Priority: P0
- Owner: Supabase owner
- Exact redacted evidence required:
  1. Authenticated read-only Supabase dashboard/CLI output showing project ref, region, DB version (redact project ref partially if policy requires; full ref acceptable as non-secret identifier).
  2. Confirmation whether `obkfgxjzlscungkhbyvq` is development-only or also production; if production, document the decision and update `BOS_DEVELOPMENT_DATABASE_PROJECT_ID` / strict mode accordingly.
  3. Auth providers enabled state (Google) and exact redirect/callback URLs (list of URLs, no secrets).
  4. Storage bucket list and policy definitions (bucket names + policy SQL text, no data).
  5. Edge Function list (or confirmed none).
  6. Migration ledger `supabase_migrations.schema_migrations` version list (versions only).
  7. Backup/PITR status (enabled/disabled, retention, plan tier).
- Acceptance: dedicated production project ref confirmed distinct from development allowlist, or documented decision recorded; all 7 sub-items evidenced.

### T0-3. Hosted RLS coverage, table/function privileges, SECURITY DEFINER + search_path

- Source: `BOOKOURSPACE_PRODUCTION_SECURITY_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B2)
- Priority: P0
- Owner: Supabase owner / DBA
- Exact redacted evidence required:
  1. Read-only schema/policy audit: list of all public tables with RLS enabled flag (`relrowsecurity`, `relforcerowsecurity`) from `pg_class`/`pg_tables`.
  2. Policy definitions per table: `SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check FROM pg_policies;` (redact no secrets; these are policy logic).
  3. Table/function privileges: `information_schema`/`pg_proc` read-only audit — `SELECT grantee, table_schema, table_name, privilege_type FROM information_schema.role_table_grants;` and `SELECT grantee, routine_schema, routine_name, privilege_type FROM information_schema.routine_privileges;`
  4. SECURITY DEFINER functions list with `prosecdef` flag and `proconfig` (search_path): `SELECT n.nspname, p.proname, p.prosecdef, p.proconfig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE p.prosecdef;`
  5. Auth/session security: Supabase Auth dashboard read-only evidence (providers, redirect URLs, JWT expiry, refresh token rotation setting).
  6. Role authority consistency: hosted role matrix (admin/provider/customer) — list of roles and their membership in `auth.users` metadata; counts of users per role (no PII).
  7. Storage access policies: bucket/policy read-only audit (`storage.buckets`, `storage.objects` policy list).
  8. Edge Function auth/privileged ops: re-run inventory; confirm none or audit each function's auth handling.
  9. Confirmation that migration `20261201000000_pin_catalog_function_search_paths.sql` (exists locally) is either applied or in the apply plan.
- Acceptance: all public tables have RLS enabled; no SECURITY DEFINER function lacks search_path pinning; privilege audit shows least-privilege; no Edge Function exposes privileged ops without auth.

---

## Tier 1 — Data integrity & migrations

### T1-1. Production migration ledger reconciliation

- Source: `BOOKOURSPACE_PRODUCTION_DATABASE_MIGRATION_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B3)
- Priority: P1
- Owner: Supabase owner / DBA
- Exact redacted evidence required:
  1. Output of `supabase/tests/compare_migration_history.sh` run against production in read-only mode (full output, redacted connection string).
  2. Output of `migration_history_reconcile.mjs` against production ledger.
  3. List of `supabase_migrations.schema_migrations` versions present in production (versions only).
  4. Diff between local manifest (`supabase/MIGRATION_MANIFEST.json`, 88 migrations, versions `20261101000002` … `20261201000000`) and production ledger (missing / extra / divergent).
  5. Baseline SHA256 verification: `supabase/schema_and_rls.sql` sha256 `f37bdbcaf1870a05fe8f45acbf2ec17f0cc99162cd7e60270d5f8d5fabe412c2`.
  6. Profile backfill status: whether `supabase/backfill_existing_google_profiles.sql` has been applied.
- Acceptance: reconciliation report shows which migrations are applied/missing/divergent; no unexplained divergence.

### T1-2. Pending migration apply to production (approval-gated)

- Source: `BOOKOURSPACE_PRODUCTION_DATABASE_MIGRATION_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A2)
- Priority: P1
- Owner: Supabase owner + DBA
- Exact redacted evidence required:
  1. Owner approval recorded (approver name, date, scope) in owner approval register.
  2. Backup evidence (snapshot ID + timestamp) taken immediately before apply.
  3. Maintenance window scheduled (date/time, expected downtime).
  4. Per-migration review: SQL content, dependencies, destructive/data-changing operations, rollback/recovery instructions, verified against disposable local PostgreSQL/Supabase harness.
  5. Rollback instructions accompanying each migration.
  6. Post-apply verification: re-run reconciliation, RLS audit, function audit; confirm session revocation migration `20261129100000_application_session_revocations.sql` applied.
- Acceptance: all 88 migrations reconciled; session revocation table present; rollback tested on disposable target.
- Do NOT: apply without approval; apply to production without backup evidence.

### T1-3. Booking & payment integrity (hosted/live)

- Source: `BOOKOURSPACE_PRODUCTION_BOOKING_PAYMENT_INTEGRITY.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B6)
- Priority: P1
- Owner: Payment owner + Supabase owner
- Exact redacted evidence required:
  1. Hosted availability & inventory calculation: query output showing venue capacity, booking counts, overlap detection (redact booking PII; aggregates acceptable).
  2. Booking overlap prevention: hosted constraint verification (`\d+` on booking table overlap exclusion) + two-account concurrency test result (test accounts, no real users).
  3. Server-side pricing (live): live pricing verification — server-computed price vs client-submitted price comparison for ≥3 booking scenarios (redact booking IDs).
  4. Payment verification (live): Razorpay account status (test/live mode), webhook URL reachability (HTTP 200 from Razorpay webhook test), signature validation evidence.
  5. Webhook signature validation & idempotency (live): live webhook test — duplicate event handling, idempotency key check, signature mismatch rejection (HTTP 401/403).
  6. Booking confirmation only after verified payment: end-to-end verified flow trace (booking → payment → webhook → confirmation) with timestamps.
  7. Refund authorization & reconciliation: Razorpay refund evidence (refund ID, status, reconciliation match) — redact financial amounts if policy requires; counts/IDs acceptable.
  8. Cancellation & status transitions (hosted): hosted state machine test — valid/invalid transition matrix result.
  9. Admin/owner authorization (hosted): hosted role test — admin vs provider vs customer access matrix (counts, no PII).
- Acceptance: all 9 sub-items evidenced with redacted outputs; no simulated successful payment in production.

---

## Tier 2 — Auth & providers

### T2-1. Google OAuth production configuration

- Source: `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B5)
- Priority: P2
- Owner: Google Cloud owner + Supabase owner
- Exact redacted evidence required:
  1. Supabase Auth dashboard: Google provider enabled (screenshot/export of provider toggle state, redacted).
  2. Redirect URLs configured: `http://localhost:5173/auth/callback` and `<production origin>/auth/callback` (list).
  3. Site URL set to production origin.
  4. Google Cloud Console: authorized redirect URI `https://obkfgxjzlscungkhbyvq.supabase.co/auth/v1/callback` present (export, redacted client ID).
  5. Client ID/secret stored in Supabase dashboard only (confirmation, no values).
  6. OAuth deep links consistent for Android/iOS Capacitor (deep-link scheme list).
  7. Session refresh and logout tested on two instances (test harness output: `run_session_revocation_two_instance.sh`).
  8. Password reset flow (if enabled) and email delivery verified (if applicable; Google-only auth means password reset disabled — confirm).
- Acceptance: Google provider enabled, redirect URLs match, deep links consistent, session revocation tested.

### T2-2. Razorpay production configuration & webhook

- Source: `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B6)
- Priority: P2
- Owner: Payment owner
- Exact redacted evidence required:
  1. Razorpay account mode (test/live) and KYC status (redacted).
  2. Webhook endpoint URL and reachability (HTTP status from Razorpay webhook test).
  3. Webhook secret configured in server env (confirmation only, no value).
  4. Signature validation evidence (valid signature accepted, invalid rejected).
  5. Idempotency evidence (duplicate webhook handled).
- Acceptance: live mode (if releasing), webhook reachable, signature validation working.

### T2-3. Email / SMS provider selection & configuration

- Source: `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B7), `BOOKOURSPACE_PRODUCTION_CREDENTIAL_REMEDIATION.md`
- Priority: P2
- Owner: Owner (provider selection)
- Exact redacted evidence required:
  1. Selected provider name and plan (e.g., Resend, SendGrid, Twilio, MSG91).
  2. `BOS_TRANSACTIONAL_EMAIL_PROVIDER` value (provider key, no secret).
  3. Server env vars configured (names only): e.g., `RESEND_API_KEY`, `TWILIO_AUTH_TOKEN` (confirmation, no values).
  4. Test email/SMS delivery evidence (delivery receipt ID, status, timestamp; redact recipient PII).
  5. Fail-closed default confirmed: `none` provider rejects sends when unconfigured.
  6. WhatsApp (Meta) if used: `WHATSAPP_ACCESS_TOKEN` configured (confirmation), delivery test.
- Acceptance: provider selected, configured, test delivery successful, fail-closed default verified.

### T2-4. Maps (Google Places) readiness

- Source: `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B8), `BOOKOURSPACE_PRODUCTION_CREDENTIAL_REMEDIATION.md`
- Priority: P2
- Owner: Owner
- Exact redacted evidence required:
  1. `GOOGLE_MAPS_PLACES_API_KEY` configured (confirmation, no value).
  2. API key restrictions: HTTP referrer / IP / app restrictions list (redacted).
  3. Billing enabled and budget alerts configured (confirmation + budget threshold).
  4. Quota limits set (requests/day, requests/minute).
  5. `BOS_GOOGLE_MAPS_TERMS_READY` flag value and Terms acceptance evidence.
  6. Terms of Service compliance confirmation for Places API usage.
- Acceptance: key restricted, billing enabled, quota set, terms ready flag true with evidence.

### T2-5. Push notifications enrollment

- Source: `BOOKOURSPACE_PRODUCTION_AUTH_PROVIDER_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B9)
- Priority: P2
- Owner: Owner / native release owner
- Exact redacted evidence required:
  1. Firebase project ID and app registration (Android + iOS) — IDs only, no keys.
  2. APNs key/certificate enrollment (Apple Developer team ID, key ID; no private key).
  3. `google-services.json` / `GoogleService-Info.plist` present in native projects (confirmation, no contents).
  4. Native config verification: push permission prompt, token registration, delivery test (test device token redacted).
  5. Capacitor push plugin configuration verified.
- Acceptance: Firebase + APNs enrolled, native config present, test push delivered.

---

## Tier 3 — Recovery & signing

### T3-1. Backup / PITR / restore rehearsal

- Source: `BOOKOURSPACE_PRODUCTION_BACKUP_RECOVERY_CLOSURE.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B10)
- Priority: P3
- Owner: Supabase owner
- Exact redacted evidence required:
  1. Backup schedule & retention: Supabase dashboard/CLI read-only export (schedule, retention days, plan tier).
  2. PITR status: enabled/disabled, retention window (hours/days).
  3. Backup coverage (DB + storage): coverage report (DB size, storage bucket sizes, last backup timestamp).
  4. Encryption & access control: config evidence (encryption at rest, backup access roles).
  5. Recovery point objective (RPO): documented target (e.g., 1 hour, 24 hours).
  6. Restore procedure: documented runbook (steps, owner, estimated time).
  7. Restore rehearsal evidence: disposable-target restore drill output (target project ref, restore timestamp, verification queries, duration). Must use disposable target, never production.
  8. Backup guards test script output: `supabase/tests/backup_guards_test.sh`.
  9. GPG readiness: `supabase/tests/gpg_readiness.sh`, `owner_gpg_test.sh` output.
  10. Backup production read-only: `supabase/tests/backup_production_readonly.sh` output.
- Acceptance: backup schedule + PITR documented, restore drill completed on disposable target, RPO defined, runbook exists.

### T3-2. Credential rotation (conditional — only if incident evidence requires)

- Source: `BOOKOURSPACE_PRODUCTION_CREDENTIAL_REMEDIATION.md`, `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B4), `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A3)
- Priority: P3 (conditional on T0-1 outcome)
- Owner: Provider owners
- Exact redacted evidence required:
  1. T0-1 outcome: if CLI login role incident is resolved (NOLOGIN, zero grants, cleaned up), rotation may not be needed — document the no-rotation decision.
  2. If rotation is required, per credential:
     - Affected provider identified (from inventory: Supabase service role/DB password, Razorpay secret/webhook secret, Google Maps API key, WhatsApp access token, HMAC signing secrets, cinema POS/PSP secrets).
     - Rotation approval recorded (approver, date, scope).
     - New credential stored in secure secret storage (confirmation, no value).
     - Consumer updates deployed (list of services restarted).
     - Old credential rejection verified (read-only/sandbox test evidence).
     - Completion evidence recorded (timestamp, provider, no secret values).
  3. Credential consumer inventory (values never recorded): table from `BOOKOURSPACE_PRODUCTION_CREDENTIAL_REMEDIATION.md` — consumer, location, type, status.
  4. Rules enforced: no production secret in React/Vite variables, source code, reports, or packages; editing an env file is not evidence of rotation.
- Acceptance: either documented no-rotation decision (if T0-1 clean) or full rotation sequence completed with evidence.

### T3-3. Android release signing

- Source: `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B11), `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A10), `BOOKOURSPACE_PRODUCTION_TEST_EVIDENCE.md`
- Priority: P3
- Owner: Android release owner
- Exact redacted evidence required:
  1. Keystore existence (alias name, validity dates; no key material).
  2. Play Store ownership (app listing ID, package name `com.bookourspace.app`).
  3. Signed release build (build variant, version code/name, signing config confirmation).
  4. `npm run cap:android:debug` output (debug build passes).
  5. Release build command output (success, no errors).
  6. ProGuard/R8 rules verified (if applicable).
- Acceptance: signed release AAB/APK produced, Play Store ownership confirmed.

### T3-4. iOS release signing

- Source: `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B12), `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A11), `BOOKOURSPACE_PRODUCTION_TEST_EVIDENCE.md`
- Priority: P3
- Owner: iOS release owner
- Exact redacted evidence required:
  1. Apple Developer team ID and provisioning profile (profile name, bundle ID `com.bookourspace.app`, expiration).
  2. Signing certificate (type, expiration; no private key).
  3. App Store Connect app record (app ID, bundle ID).
  4. Signed release build (archive/export success).
  5. `npm run cap:ios:debug` output (debug build passes).
  6. Release build command output (success, no errors).
- Acceptance: signed release IPA produced, App Store Connect record confirmed.

---

## Not applicable (excluded by scope)

| Item | Source | Status |
|---|---|---|
| GoDaddy/hosting deployment | `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B13), `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` (A12) | NOT APPLICABLE (excluded) |
| Google Drive upload | `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B14) | NOT APPLICABLE (excluded) |
| App-store submission | `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` (B15) | NOT APPLICABLE (excluded) |
| Flutter/BookMySpace work | `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` | NOT APPLICABLE (excluded) |
| Destructive production tests/resets/fake bookings | `BOOKOURSPACE_PRODUCTION_BLOCKER_MASTER_REGISTER.md` | PROHIBITED (none performed) |

---

## Local gates (already PASS — no evidence needed)

| Gate | Evidence | Status |
|---|---|---|
| TypeScript (`npm run lint`) | 0 errors | PASS |
| Unit/integration tests (`npm test`) | 596 pass, 1 skipped, 0 fail | PASS |
| Bundle secret scan | 220 artifacts, no privileged pattern | PASS |
| Env secret scan | `.env`, `.env.local` clean | PASS |
| Git hygiene | `.env`/`.env.*` ignored except `.env.example` | PASS |
| Client Supabase resolver | No implicit target; public keys only | PASS (code review) |
| Capacitor config | appId `com.bookourspace.app`, webDir `dist`, no secret | PASS (code review) |
| Migration manifest | 88 migrations + baseline + backfill present | PASS (file present) |
| Migration preflight | Refuses hosted targets by design | PASS (safety control) |
| Backup scripts present | backup_guards, gpg_readiness, backup_production_readonly, run_backup_recovery_drill | PASS (script present) |
| Payment verification default | `PAYMENT_VERIFICATION_AVAILABLE = false` | PASS (code review) |
| Client transactions | `insertRlsTransaction` returns false | PASS (code review) |

---

## Owner approval register (all BLOCKED until approved)

| # | Change | Approver | Status |
|---|---|---|---|
| A1 | Hosted Supabase security SQL (RLS, privileges, SECURITY DEFINER, search paths) | Supabase owner | BLOCKED |
| A2 | Pending migration apply to production (88-migration plan) | Supabase owner + DBA | BLOCKED |
| A3 | Credential rotation (if incident evidence requires) | Provider owners | BLOCKED |
| A4 | Google OAuth production configuration | Google Cloud + Supabase owner | BLOCKED |
| A5 | Razorpay production configuration & webhook | Payment owner | BLOCKED |
| A6 | Email/SMS provider selection & config | Owner | BLOCKED |
| A7 | Maps API key restrictions & terms | Owner | BLOCKED |
| A8 | Push notification enrollment | Owner | BLOCKED |
| A9 | Backup/PITR enablement & restore drill | Supabase owner | BLOCKED |
| A10 | Android release signing & Play Store submission | Android release owner | BLOCKED |
| A11 | iOS release signing & App Store submission | iOS release owner | BLOCKED |
| A12 | GoDaddy/hosting deployment | Web/hosting owner | NOT APPLICABLE (excluded) |

---

## Verdict

**NO-GO** for production release. All Tier 0–3 items remain BLOCKED pending owner-provided redacted evidence and explicit approval. No restricted operation was performed in this session. Local engineering gates pass. Re-run all gates and update this register with evidence to advance toward GO.