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

---

## 7. Phase 68 status and exact remaining owner actions (2026-12-13)

Phase 68 re-verified the repository and closed the remaining Chromium failures. The
following was observed with authorized read-only access on 2026-12-13:

- GitHub repository `Naren-SDET-QA/bookourspace-react` is **public**, default branch `main`.
- The `android-release` environment **does not exist** (`GET /repos/.../environments`
  returned `total_count: 0`); there are **no environment secrets or variables** and **no
  repository secrets**. The signing workflow is **not present on the default branch**
  (only `BookOurSpace CI` is listed).
- No Supabase CLI access token is configured (`SUPABASE_ACCESS_TOKEN` unset, no
  `~/.supabase/access-token`); the repository guard forbids remote `supabase migration
  list`/`db dump` paths because they initialise a hosted login role. Hosted verification
  therefore remains inaccessible and is **not claimed**.
- The local AAB at `android/app/build/outputs/bundle/release/app-release.aab` is
  **unsigned** (`jarsigner -verify -strict`: "jar is unsigned") and `android/key.properties`
  is absent. It is not a release artifact.

### 7.1 GitHub administrator — exact actions

1. Confirm the keystore owner has approved a specific upload certificate SHA-256.
2. Create the protected environment and restrict it to the release branch/tag:

   ```bash
   gh api --method PUT repos/Naren-SDET-QA/bookourspace-react/environments/android-release \
     -f wait_timer=0 \
     --input - <<'JSON'
   {"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}
   JSON
   ```

3. Add required reviewers and enable **Prevent self-review** in the environment
   protection rules. At least one reviewer must not be the workflow initiator.
4. Add the four public variables and five environment secrets (names only):
   `VITE_NATIVE_API_ORIGIN`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`,
   `VITE_SUPABASE_PUBLISHABLE_KEY`; `ANDROID_KEYSTORE_B64`,
   `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`,
   `ANDROID_UPLOAD_CERT_SHA256`.
5. Merge/publish the reviewed workflow to the target branch, then run
   **BookOurSpace Android Release Candidate** with `publish=false`, a strictly increasing
   `version_code` and the release `version_name`.
6. Approve the protected deployment; verify the artifact's package (`com.bookourspace.app`),
   version, `jarsigner -verify -strict`, the certificate SHA-256 and the `.sha256` sidecar.
   Do **not** send keystore/password values through chat.

### 7.2 Supabase owner/DBA — exact actions

1. Grant a read-only verifier session and run
   `supabase/tests/phase68_pending_migration_checks.sql` preflight (or the equivalent
   queries in §1.2). Record the hosted ledger.
2. Confirm the hosted `public.bookings` privileges are SELECT-only for clients **and**
   that `PUBLIC` has no INSERT/UPDATE/DELETE after the migration set is applied.
3. Provide provider audit evidence for `cli_login_postgres`, then authorize (or reject)
   credential rotation in writing.
4. Confirm backup retention and run an isolated restore rehearsal; record row counts,
   schema/RLS parity and measured restore time.
5. Approve the 12 pending migrations **individually**, including the re-pinned
   `20261206120000_guard_booking_money_columns.sql` (`1ff90edf…5994`). Use a maintenance
   window, one approval per file, `psql -v ON_ERROR_STOP=1 --single-transaction`, and the
   rollback plan. `supabase db push` remains forbidden.
6. Re-run the postflight block and retain the evidence under
   `docs/release/evidence/hosted-readonly/<timestamp>/` (no secret values).

### 7.3 Release owner — exact actions

1. Decide the publication range and target (see
   `BOOKOURSPACE_PHASE68_RELEASE_RANGE_REVIEW.md`). The 85-commit branch is not approved
   merely because it builds.
2. Do not push/merge until the release gates and the owner decision are recorded.
3. The Phase 68 candidate commit/branch is a local review marker only.

### 7.4 Play Console administrator — exact actions

After the signed AAB exists: complete Privacy Policy, Terms, support, external
account-deletion URL, Data Safety, content rating, ads, permissions declarations and
reviewer access; add internal testers; upload only to **internal testing**; install and
exercise the physical-device checklist; record defects and tester approval. Do not promote
to production without separate release approval.

### 7.5 Production owner — exact actions

Create one change ticket with the maintenance window, named operators, scope, rollback
authority, evidence location and smoke-test plan. Do not deploy while hosted identity,
RLS/Storage/RPC, migration parity, session revocation, backup/restore, payment provider
keys/webhook, monitoring or rollback revision is unverified. GCP/Cloud Run remains out of
scope.

### 7.6 What Phase 68 did not do

- No hosted connection, SQL, migration apply, restore or credential rotation.
- No signing key generation, secret provisioning, signed AAB, upload or Play publication.
- No push, merge, reset, clean, amend or force-push.

---

## 8. Phase 68 (second pass) — additional owner handoffs

These are additive to §1–§7. Full evidence is in
`docs/release/BOOKOURSPACE_PHASE68_ZERO_BLOCKER_CLOSURE_REPORT.md`.

### 8.1 Owner/DBA — migration window: APPLIED, signature pending

All 13 pending files (including `20261213090000_bind_stay_property_listing_ownership.sql`) were
applied to hosted on 2026-12-13 in an owner-authorized window, after a rehearsal on a logical
production replica. Hosted ledger is now baseline + 97 (pending 0) and the postflight passed.
Evidence: `docs/release/BOOKOURSPACE_PHASE68_HOSTED_VERIFICATION.md`.

Remaining: record the change ticket / owner signature for the window in
`docs/release/approvals/` and the canonical register (O68-11). Do **not** run `supabase db push`.

### 8.2 DevOps owner — deployment environment

- Set `NODE_ENV=production` (exact token). Any other value on a deployed or database-backed
  process now aborts startup with `BOS_NODE_ENV_INVALID`.
- Set `BOS_TRUST_PROXY_HOPS` to the real number of trusted proxy hops in front of the process
  (single Cloud Run front proxy = `1`). Leave it unset only when the process is directly
  exposed; never derive it from request headers.
- Confirm the boot log shows the resolved mode and no database-free preview line.

### 8.3 GitHub admin — environment now exists; reviewers and publication remain

`android-release` was created with deployment branch policies (`main`, tag `v*`); its five signing
secrets and three public variables are set. A signed AAB (`versionCode 10 / 1.0.10`, certificate
`d149dcec…6480`) was produced locally and verified.

Still required: (a) `VITE_NATIVE_API_ORIGIN`; (b) a second GitHub account as a required reviewer
(GitHub blocks self-approval, so a single-account reviewer rule would deadlock); (c) publication of
the signing workflow to the approved release ref (no push is authorized yet); (d) a run of the
protected workflow to reproduce the artifact in CI.

### 8.4 Security/Product — residual decisions

- O68-08: whether `/api/ai/quick-book` needs a session and/or a per-subject daily quota.
- O68-09: whether to fund a CSP `script-src` rollout (inline boot markup and the OAuth callback
  page currently block a strict policy).
- O66-05, O66-06, O66-04, O66-07 remain open exactly as recorded in the Phase 66 register.

### 8.5 What this pass did and did not do

Done (owner-authorized in-session): hosted read-only verification, the 13-file migration window with
replica rehearsal, backup/restore evidence, GitHub environment + signing secrets, a new upload key
and signed AAB, workflow verification fixes, and a reviewed local commit.

Not done: login-role removal/rotation, PITR purchase, Play publication, deployment; no push, merge,
reset, clean, amend or force-push.

---

## 9. Phase 69 — exact remaining owner actions

No repository-side action remains. The items below are owner-only; each is precise and ready.

### 9.1 A29 — drop the inert incident role (needs provider superuser)

Why it cannot be done here: the available credentials are the `postgres` role, which has
`CREATEROLE` but not the `ADMIN` option on a role created by `supabase_admin`, and cannot
`SET ROLE supabase_admin`. `cli_login_postgres` already has **no password, no LOGIN, no expiry
grant, no owned objects, no grants and no policy references ** — it cannot authenticate.

Owner action (Supabase SQL editor with a superuser-capable role, or Support):

```sql
BEGIN;
REVOKE postgres FROM cli_login_postgres;
DROP ROLE cli_login_postgres;
COMMIT;
```

Verify afterwards: `select count(*) from pg_roles where rolname='cli_login_postgres';` → 0.

### 9.2 VITE_NATIVE_API_ORIGIN — deploy the API first

No public API exists today (`https://bookourspace.com/api/health` → 404; the site is a static
landing page). Once the Express server is deployed on its canonical HTTPS origin:

```bash
printf '%s' 'https://<deployed-api-origin>' \
  | gh variable set VITE_NATIVE_API_ORIGIN --env android-release \
      --repo Naren-SDET-QA/bookourspace-react
node scripts/validate-native-api-origin.mjs   # with the variable exported
```

Then re-run the protected workflow from the approved release ref with `version_code=10` or higher
and `version_name=1.0.10`, and verify the certificate equals `d149dcec…6480`.

### 9.3 Second GitHub reviewer

Add an independent account as a collaborator, then either configure required reviewers + prevent
self-review in **Settings → Environments → android-release**, or record a written decision to keep
the current wait-timer + branch-policy control. The current account cannot approve its own
deployment; the environment already has `main`/`v*` branch policies and a 5-minute wait timer.

### 9.4 Play internal testing

Provide the Play service-account JSON path (release permissions for `com.bookourspace.app`), then:

```bash
node scripts/play-internal-release.mjs \
  --service-account /owner/path/play-service-account.json \
  --aab /tmp/bos-ci-artifact/app-release.aab \
  --version-code 10 --track internal \
  --testers tester1@example.com,tester2@example.com
```

The script uploads only to the internal track and never promotes to production.

### 9.5 Production deployment

Provide the hosting target, change-ticket ID, approved window (with timezone) and the deployed API
origin. Execute with `docs/release/BOOKOURSPACE_PHASE68_DEPLOYMENT_RUNBOOK.md`: pre-flight gates,
smoke tests, rollback, abort criteria and evidence capture. Never reverse the booking/payment
security migrations as a rollback shortcut. GCP/Cloud Run remains out of scope.

### 9.6 Publication

No additional push is authorized. The verified candidate remains at
`origin/release/phase68-candidate` (`f021d1b` + verification commits); the Phase 69 documentation
commit is local until the owner authorizes publication.
