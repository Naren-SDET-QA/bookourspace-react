# BookOurSpace — Phase 66 Administrator Handoffs

**Date:** 2026-12-12 · **Status:** open · **Scope:** external actions only.
Nothing in this document authorizes a production write, migration apply, credential
rotation, deployment, signed build or store publication by itself. Each action still
needs the named owner's explicit approval in the canonical register
(`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` + the matching record under
`docs/release/approvals/`).

Repository-side work is complete and verified; see
`BOOKOURSPACE_PHASE66_COMPLETE_REMEDIATION_REPORT.md` and the Phase 67 report
`BOOKOURSPACE_PHASE67_FINAL_PRODUCTION_READINESS_REPORT.md`. The Phase 66/67 work is now
committed locally (`c4f8c70`, `78c96cb`, `aeafe45` plus the documentation commit) and has
not been pushed. The items below are the only remaining activation gates.

**Phase 67 additions to verify as part of the external gates:**

- Local-dev sign-in and the demo-session route now reject requests carrying
  `Forwarded`/`X-Forwarded-*`/`X-Real-IP` headers, so a same-host reverse proxy cannot
  turn a remote request into a local developer request. If your deployment topology uses
  a proxy on the same host, this is intentional; do not disable it.
- A locally built unsigned AAB was produced for `versionCode 7` / `versionName 1.0.7` and
  contains the web assets, but it is **not** a release artifact. Only the protected
  workflow may sign it.

---

## 1. Supabase production owner + DBA

**Why:** the repository cannot read hosted roles, policies, grants, Storage objects,
backup state or the credential incident. No read-only access was available in Phase 66.

### 1.1 Confirm ownership and target identity

1. Sign in to the Supabase organization that owns `obkfgxjzlscungkhbyvq`.
2. Confirm the project is the intended **production** project (region `ap-south-1`, name
   may still read "React" — recorded as a finding, not a blocker by itself).
3. Record who owns the organization, the project, and the billing account.
4. Add the confirmation to `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`.

### 1.2 Authorize and run the hosted security verification

Grant a read-only session to the named verifier, then collect evidence for:

- Every `public` table has RLS enabled; no policy grants `USING (true)` to `anon`.
- `authenticated` and `anon` table privileges match the repository contract. In
  particular `public.bookings` must not grant INSERT/UPDATE/DELETE to `anon` or
  `authenticated`; only SELECT (RLS-filtered) is allowed.
- `private.guard_booking_money_columns`, `private.guard_dispute_refund_amount` and
  `private.guard_payment_claim_amount` triggers exist after the pending migrations are
  applied.
- Function `EXECUTE` grants: the nine trusted server-only RPCs remain denied to
  `authenticated`; `public.stay_confirm_booking(uuid,text)` stays `service_role`-only.
- SECURITY DEFINER functions have a `pg_catalog`-first or empty `search_path`.
- Storage buckets: private documents are not publicly readable; upload policies bind
  `owner_id = auth.uid()`; no anonymous write policy exists on a private bucket.
- Migration ledger parity: hosted applied versions equal the repository manifest plus
  the approved pending set.

Suggested read-only queries (run by the DBA, never pasted with credentials):

```sql
-- RLS coverage and permissive policies
select c.relname, c.relrowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- Client write privileges on bookings
select has_table_privilege('authenticated','public.bookings','INSERT') as auth_insert,
       has_table_privilege('authenticated','public.bookings','UPDATE') as auth_update,
       has_table_privilege('anon','public.bookings','INSERT') as anon_insert;

-- Money-guard triggers
select tgname, tgrelid::regclass
  from pg_trigger
 where not tgisinternal
   and tgname in ('guard_booking_money_columns',
                  'guard_dispute_refund_amount',
                  'guard_payment_claim_amount');

-- Trusted RPC exposure
select p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('create_booking_atomic','stay_hold_units','stay_cancel_allocation',
                     'create_service_payment_intent','create_stay_checkout',
                     'pg_create_payment_intent','record_live_edit_cinema_audit',
                     'finalize_media_asset','stay_confirm_booking');
```

Evidence goes under `docs/release/evidence/hosted-readonly/<UTC timestamp>/` and is
referenced from the owner register. No secret value may appear in the evidence.

### 1.3 Temporary-login-role incident and credential rotation

The historical `cli_login_postgres` role/credential event remains
`POSSIBLE WRITE — UNRESOLVED` until the owner provides provider-side evidence.

1. Confirm whether the temporary login role still exists and what it can access:
   membership, grants, default privileges, `pg_stat_activity` history and provider
   audit logs for the incident window.
2. Decide, in writing, whether unauthorized writes occurred.
3. If exposure is possible, authorize rotation of the database password, service-role
   key and any credential that could have been captured. Rotation is not performed by
   the repository and must not be attempted without that authorization.
4. Record the disposition in
   `docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md`.

### 1.4 Backup / PITR / isolated restore

Owner decision R-5 already accepts a **24-hour daily RPO** and does **not** approve
PITR. Activation still requires:

1. Confirm the backup schedule and retention in the provider console.
2. Create a disposable isolated target (a throwaway project or local PostgreSQL 17
   cluster). Never restore into production.
3. Run the repository rehearsal:
   `bash scripts/verify_backup_restore.sh` (and the recovery preflight suites in
   `supabase/tests/`) against that isolated target.
4. Record row counts, schema parity, RLS state and the measured restore time.
5. If the measured RPO/RTO is unacceptable, re-open R-5; do not silently change it.

### 1.5 Migration apply (new pending set: 12 files)

Phase 66 added three forward migrations:

| Version | File | Purpose |
|---|---|---|
| `20261206120000` | `guard_booking_money_columns.sql` | Client writes to booking payment/QR fields revoked; server-only trigger |
| `20261206130000` | `pg_partial_refund_settlement.sql` | Partial refunds settle against the approved amount |
| `20261206140000` | `bound_refund_and_claim_amounts.sql` | Dispute refunds and offline claims bounded by collected/total amounts |

The reviewed pending set is now **12 files** (was 9). `node supabase/tests/migration_manifest.mjs`
and `supabase/tests/validate_pending_production_migrations.sh` both pass locally.
Applying them requires one approval per file plus a maintenance window; `supabase db push`
is forbidden by repository policy. Before applying, confirm the production backup and
the rollback plan in §8 of the Phase 66 report.

---

## 2. GitHub administrator — protected Android release path

Create the environment and protection rules, then the variables and secrets. Secret
**values** are provisioned directly in GitHub; they must never be sent through chat,
committed, logged or placed in an artifact.

```bash
# Environment (repository settings > Environments, or API)
gh api --method PUT repos/<owner>/<repo>/environments/android-release

# Required reviewers + prevent self-review (UI: Environment > Protection rules)
# Deployment branches/tags: restrict to the approved release branch or tag.
```

Repository **variables** (public; used by the release workflow):

```text
VITE_NATIVE_API_ORIGIN        # canonical https origin of the API
VITE_SUPABASE_URL             # https://obkfgxjzlscungkhbyvq.supabase.co
VITE_SUPABASE_PROJECT_ID      # obkfgxjzlscungkhbyvq
VITE_SUPABASE_PUBLISHABLE_KEY # public publishable/anon key
```

Environment **secrets** (names only):

```text
ANDROID_KEYSTORE_B64
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
ANDROID_UPLOAD_CERT_SHA256   # approved upload-certificate SHA-256, lowercase hex, no colons
```

Then confirm:

```bash
CI=true GITHUB_REPOSITORY=<owner>/<repo> npm run release:readiness
```

It must print `SUMMARY: 15 passed, 0 blocked`. A blocked line means the environment,
reviewers, signing secrets or workflow contract are not ready.

The Phase 66 workflow now:

- runs lint/test/build and `npx cap sync android` **before** signing material exists;
- requires the four public variables and refuses demo/sandbox flags;
- materializes the keystore at `android/release-upload.keystore` (Gradle resolves
  `storeFile` from the Android root);
- verifies the bundletool JAR SHA-256 and the Gradle distribution checksum;
- checks package, versionCode, versionName, `jarsigner -verify -strict` and the
  approved certificate fingerprint;
- removes signing material immediately after verification;
- retains the signed AAB for 3 days, not 14.

---

## 3. Release / keystore owner — produce and verify the signed AAB

1. Use the existing approved upload keystore; do **not** generate a replacement.
2. Confirm the alias and approved certificate SHA-256 out of band.
3. Provision the five environment secrets above.
4. Run **BookOurSpace Android Release Candidate** manually with:
   - `publish=false`
   - `version_code` strictly greater than every previous Play upload
   - `version_name` matching the release notes
5. Approve the protected deployment through the required reviewers.
6. Download the artifact and verify:
   - package `com.bookourspace.app`
   - the intended versionCode/versionName
   - certificate fingerprint equals `ANDROID_UPLOAD_CERT_SHA256`
   - the `.sha256` sidecar matches the downloaded AAB
7. Retain the artifact only for the approved internal-test window (3 days).

The workflow fails closed if any secret, certificate, checksum or public variable is
missing. A local run cannot produce a trusted release: `npm run release:readiness`
reports the environment as BLOCKED outside an approved CI context.

---

## 4. Play Console administrator — internal testing

After the signed AAB is verified:

1. Confirm Play App Signing and the upload-key registration.
2. Complete Privacy Policy, Terms, support, **external account-deletion URL**, Data
   Safety, content rating, ads, permissions declarations and reviewer app access.
3. Add approved store assets, release notes and internal testers.
4. Upload only to the **internal testing** track.
5. Validate on a physical device: install, login/session recovery, discovery, stay/
   venue/service booking, payment safety, AI fallback, deep links, camera QR check-in,
   permissions, crashes/ANRs and device compatibility.
6. Record defects and tester approval. Do not promote to production without separate
   release approval.

---

## 5. Production owner / security operator — deployment gate

Create one change ticket containing: maintenance window, named operators, scope,
rollback authority, evidence location and smoke-test plan. Obtain separate approvals
for:

1. read-only identity and security inspection (§1.2);
2. credential rotation and incident remediation (§1.3);
3. migration apply (§1.5);
4. production deployment and controlled smoke tests;
5. rollback, if needed.

Do not deploy if any of the following is unverified: project identity, hosted RLS/
Storage/RPC, migration parity, session revocation, backups/restore, payment provider
keys/webhook, monitoring and rollback revision.

---

## 6. What the repository will not do

- It will not connect to production on its own.
- It will not apply migrations, rotate credentials or deploy.
- It will not generate or upload signing material.
- It will not accept a development project, a placeholder secret or a client-writable
  payment field as a shortcut.
- It will not report an external gate as PASS without evidence.
