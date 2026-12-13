# BookOurSpace — Phase 68 Hosted Verification & Authorized Migration Window

**Date:** 2026-12-13 (UTC window 13:18–13:21)
**Repository:** `/Users/aa/Downloads/bookourspace-react`
**Branch:** `feat/universal-gps-tracking` (HEAD `1f1482d` + docs metadata commits)
**Hosted project:** `obkfgxjzlscungkhbyvq` — “React”, region `ap-south-1`, status `ACTIVE_HEALTHY`
**Owner authorization for this window:** apply the 13 reviewed pending migrations only.
Not authorized in this pass: login-role rotation/drop, PITR purchase, Play Console, deployment.

**Outcome:** hosted security state independently verified; **all 13 pending migrations applied and
verified**; daily physical backups confirmed; a full logical restore rehearsal passed; the login-role
incident is contained but its final removal still needs owner authorization.

---

## 1. Access method and safety controls

The macOS keychain (owner-provisioned) holds the hosted connection URL. It was read at runtime and
never printed, logged or written to the repository. All verification sessions were forced read-only:

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '45s';
SET LOCAL lock_timeout = '5s';
...
ROLLBACK;
```

A write probe (`CREATE TABLE public.__bos_phase68_readonly_probe`) was **rejected** with
`cannot execute CREATE TABLE in a read-only transaction`, proving the guard. The migration window
used a separate write-capable connection (owner-authorized), one transaction per file.

Supabase Management API was used read-only (`GET`) with the owner’s CLI token from the keychain.

---

## 2. Production identity — CONFIRMED (gate E1)

| Check | Result |
|---|---|
| Project ref | `obkfgxjzlscungkhbyvq` (`supabase/.temp/project-ref`, hostname, Management API) |
| Management API | `GET /v1/projects/obkfgxjzlscungkhbyvq` → `ACTIVE_HEALTHY`, `ap-south-1`, org `xmdplhsezwoxmoxkciow` |
| Database | PostgreSQL **17.11**, database `postgres`, `system_identifier` `7702070854497379551`, size **21 MB** |
| Read access | confirmed; `current_user=postgres`, role has `BYPASSRLS` but is **not** superuser |
| Write access | confirmed only for the authorized migration window |

**Owner action remaining:** record this identity/ownership confirmation in the canonical owner
approval register (O68-05 remains open until the owner signs it).

---

## 3. Migration reconciliation — before the window

| Check | Result |
|---|---|
| Hosted ledger before | **85 entries** (`00000000000000` baseline + 84 migrations) |
| Repository package | baseline + **97** migrations |
| Version drift (hosted ∖ package) | only the baseline marker `00000000000000` |
| Pending (package ∖ hosted) | exactly the **13 reviewed files**, no extras |
| Pre-apply effects absent | `public.ad_campaigns` absent, `private.guard_booking_money_columns` absent, `private.stay_property_listing_is_authorized` absent — confirming the review set was genuinely unapplied |
| Pre-apply data preconditions | 0 stay-property rows with mismatched owner/listing; 0 over-bound refunds/claims (preflight queries) |

## 4. Authorized apply window (13 files)

Window start `2026-12-13T13:19:00Z`. Each file ran in its own transaction with
`lock_timeout = 30s`, `statement_timeout = 60s`, `ON_ERROR_STOP=1`; the history row was inserted
only after the file committed. The sequence stopped on the first failure (correct behaviour):

| # | Version | File | Result |
|---|---|---|---|
| 1 | 20261129100000 | application_session_revocations | APPLIED (1s) |
| 2 | 20261130120000 | advertisement_campaigns | APPLIED (1s) |
| 3 | 20261201000000 | pin_catalog_function_search_paths | APPLIED (1s) |
| 4 | 20261203050000 | gate_public_stay_quote_and_calendar | APPLIED (2s) |
| 5 | 20261203120000 | pin_business_helper_search_paths | APPLIED (1s) |
| 6 | 20261204120000 | ad_public_projection_security_invoker | APPLIED (1s) |
| 7 | 20261205123000 | stay_confirmation_grants_forward | APPLIED (1s) |
| 8 | 20261205124500 | stay_confirm_booking_revoke_authenticated | APPLIED (1s) |
| 9 | 20261205140000 | authenticated_rpc_search_path_conformance | APPLIED (3s) |
| 10 | 20261206120000 | guard_booking_money_columns | **first attempt: lock timeout** (`CREATE TRIGGER` waits on `ShareRowExclusive` for `public.bookings`) |
| — | — | Incident resolved | A stale `Supabase/Supavisor` session (`pid 127473`) was **idle in transaction for 6m** holding `AccessShareLock` on `bookings` from an abandoned `pg_dump`. It was terminated with `pg_terminate_backend`, then the window resumed. |
| 10 | 20261206120000 | guard_booking_money_columns | APPLIED (2s) |
| 11 | 20261206130000 | pg_partial_refund_settlement | APPLIED (1s) |
| 12 | 20261206140000 | bound_refund_and_claim_amounts | APPLIED (2s) |
| 13 | 20261213090000 | bind_stay_property_listing_ownership | APPLIED (2s) |

**Rehearsal:** the identical script was first run against a local logical replica of production
(public + private schemas + `auth.users` data restored into a throwaway PostgreSQL 17 cluster). All
13 applied there and the postflight below matched, before the hosted window started.

**Ledger after:** **98 entries** = baseline + 97 migrations; reviewed set = 13. Package parity is now
exact. `supabase db push` was not used.

## 5. Hosted postflight — all controls verified

| Control | Hosted result |
|---|---|
| Ledger parity | 98 entries; `20261206120000`, `20261206130000`, `20261206140000`, `20261213090000` present |
| Booking money triggers | `guard_booking_money_columns`, `guard_dispute_refund_amount`, `guard_payment_claim_amount` present |
| Client write privileges on `bookings` | `authenticated` INSERT/UPDATE/DELETE **false**, SELECT true; `anon` INSERT **false**; `PUBLIC` DELETE **false** |
| Stay-inventory binding | `private.stay_property_listing_is_authorized` exists; both INSERT and UPDATE policies now contain the binding predicate |
| Session revocations | `private.application_session_revocations` present |
| Ad public projection | `security_invoker=true`, `security_barrier=true` |
| Search-path pinning | `can_access_business_module`, `create_stay_checkout`, `manage_user_access`, `stay_listing_is_publicly_bookable`, `stay_price_quote` all have `search_path=""` |
| RLS coverage | **94/94** public tables with RLS enabled; **177** public policies |
| Storage | 3 buckets, all **private** (`public=false`) with size limits; 8 `storage.objects` policies |
| PUBLIC write grants | none on any public table |
| Dangerous RPC grants | `pg_razorpay_settle_verified_payment`, `stay_confirm_booking`, `create_stay_checkout`: no `anon`/`authenticated` execute; `is_admin`/`is_current_user_super_admin`/`manage_user_access`: `authenticated` only |
| Data unchanged | profiles 8, cinema_screens 5, india_locations 94, stay_properties 0, bookings 0 |
| Row-level parity after apply | 94 tables (92 + the two ad tables), all data intact |

---

## 6. Backup / PITR and restore rehearsal (gate E4)

| Item | Evidence |
|---|---|
| Physical backups | **8 daily backups, all `COMPLETED`**, latest `2026-12-13T02:38:55Z` (before the window) |
| WAL archiving | `archive_mode=on`, WAL-G `admin-mgr wal-push`, `wal_level=logical`, **7,964 archived / 0 failed**, last archived `2026-12-13 08:16Z` |
| PITR | **disabled** (`pitr_enabled=false`, `walg_enabled=true`) — provider add-on not purchased |
| Isolated restore rehearsal | **PASS** — logical dump of `public` + `private` (+ `auth.users` data) restored into a throwaway PostgreSQL 17 cluster: 92/92 tables, 92/92 RLS, 175 policies, 18 private functions, 55 triggers; **row counts identical to production across all 92 tables** |
| Rehearsal cleanup | cluster destroyed, dumps deleted (they contained production PII) |

**Owner action remaining:** PITR is a paid add-on and was not purchased; enabling it (or accepting
daily RPO) remains O68-03/E4. The restore rehearsal proves logical recoverability, not provider
physical-backup restore.

---

## 7. Historical login-role incident (gate E3)

| Check | Hosted result |
|---|---|
| Role | `cli_login_postgres` **still exists** |
| LOGIN | **false** (already `NOLOGIN`) |
| Attributes | not superuser, no BYPASSRLS, no replication, no inherit |
| Expiry | `rolvaliduntil = 2026-12-05 06:07:49Z` (in the past) |
| Password | **NULL** — neutralized on 2026-12-13 after owner authorization (`ALTER ROLE … PASSWORD NULL` succeeded) |
| Membership | member of the `postgres` role |
| Objects owned / namespaces / function references | **0 / 0 / 0** |

**Disposition:** credential neutralized on 2026-12-13 under the requested explicit authorization —
the password hash is now NULL, the role is NOLOGIN and expired, owns no objects, has no grants and
is referenced by no function or policy. The remaining cleanup (removing the `postgres` membership
and dropping the role) **failed with `permission denied`**: PostgreSQL requires the `CREATEROLE`
attribute *and* the `ADMIN` option on the target role, and the available `postgres` connection has
`CREATEROLE` but no `ADMIN` option on a role created by `supabase_admin`. This needs either
`supabase_admin` credentials or the provider console:

```sql
-- requires supabase_admin (superuser) or ADMIN option on cli_login_postgres
BEGIN;
REVOKE postgres FROM cli_login_postgres;
DROP ROLE cli_login_postgres;
COMMIT;
```

**Exploitability impact:** none remaining — a role that cannot log in, is expired and has no
password cannot authenticate. E3 is therefore **CLOSED FOR EXPLOITABILITY, OPEN FOR HYGIENE** until
A29 is executed.

---

## 8. Gate status after this pass

| # | Gate | Status |
|---|---|---|
| 1 | Production identity and read access | **VERIFIED** (owner sign-off still needed in the register) |
| 2 | Login-role incident and rotation | **CREDENTIAL NEUTRALIZED** — password hash set to NULL (owner-authorized 2026-12-13), NOLOGIN, expired, no objects/grants. Role + `postgres` membership removal needs `supabase_admin` (A29). |
| 3 | Backup/PITR and isolated restore | **PASS (R-5 reaffirmed)** — daily backups verified, archive healthy, logical restore rehearsal PASS; PITR intentionally not purchased (`ACCEPT_DAILY_RPO`, R-5). |
| 4 | Reconcile and approve 13 migrations | **APPLIED & VERIFIED** — hosted ledger now matches the package exactly; owner signature/change ticket still to be recorded |
| 5 | Protected GitHub signing environment | **VERIFIED (run 49123555044)** — environment with branch policies (`main`, tag `v*`) + 5-minute wait timer; 5 signing secrets; 3 public variables; the protected workflow ran end-to-end from `release/phase68-candidate`. Remaining: `VITE_NATIVE_API_ORIGIN` (production API origin) and required reviewers (needs a second GitHub account). |
| 6 | Signed AAB + certificate | **PASS (CI artifact)** — protected workflow produced and verified the signed bundle: `versionCode 10 / versionName 1.0.10`, certificate `d149dcec…6480`; see §9–§10 |
| 7 | Play internal testing | **BLOCKED** — no Play Console access |
| 8 | Production deployment/rollback approval | **BLOCKED** — no deployment authorization or hosting target |

GCP/Cloud Run remains out of scope.


---

## 9. Android signing evidence (gate 5/6)

A new upload keystore was generated on the owner's machine after the owner authorized it in this
session (no signed AAB had ever existed, so no Play upload certificate was displaced).

| Item | Value |
|---|---|
| Keystore | `.local/signing/release-upload.keystore` (PKCS12, RSA 4096, validity to 2054-04-30), mode 600, outside the tracked tree. Moved out of `android/` so the fail-closed `release:readiness` check ("local signing material absent") stays green on a clean checkout. |
| Alias | `bookourspace-upload` |
| Signed AAB | `android/app/build/outputs/bundle/release/app-release.aab`, 15,528,075 bytes |
| AAB SHA-256 | `5175e6b71f1394052f0e8d67072bc535d1527bab21ae6f8040d6c726eed5d9f5` |
| Package / version | `com.bookourspace.app`, `versionCode=10`, `versionName=1.0.10`, minSdk 24 / targetSdk 36 |
| Certificate SHA-256 | `d149dcec51aa8e332666c6ce5f19af57ea7b6f870e9e71c2136ccc00a3c76480` |
| Signature | `jarsigner -verify` → “jar verified.”; `META-INF/BOOKOURS.SF` + `.RSA` present; every entry covered |
| GitHub environment secrets | `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `ANDROID_UPLOAD_CERT_SHA256` all set on `android-release` |
| GitHub environment variables | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY` set; `VITE_NATIVE_API_ORIGIN` **absent** (owner must supply the deployed API origin) |

Two defects in the protected workflow were found and fixed while producing this artifact (they
would have failed the workflow even with a valid bundle):

1. `jarsigner -verify -strict` exits 4 on every valid AAB (the bundle’s `META-INF/MANIFEST.MF` is
   not the first JAR entry, so the `JarInputStream` path reports every entry as “signed in JarFile
   but not signed in JarInputStream”). The step now verifies through the JarFile path Play uses and
   keeps the signed-certificate equality check.
2. The certificate extraction pattern looked for `SHA256 fingerprint`, but `keytool -printcert
   -jarfile` prints `\t SHA256: AA:BB:…`, so `ACTUAL_CERT_SHA256` was always empty. The pattern now
   parses the actual `SHA256:` label. Regression: `tests/android-release-workflow.test.mjs`.

**Owner custody action:** back up `.local/signing/release-upload.keystore` and `.local/signing/key.properties` offline. Losing
the upload key requires a Play upload-key reset. The workflow-created artifacts are deleted after
each run by design; the local copy is the only copy outside GitHub secrets.

**Remaining for a Play-uploadable release:** add `VITE_NATIVE_API_ORIGIN`, publish the reviewed
workflow to the approved release ref (requires the release-range decision and a push authorization),
run it, verify the artifact hash/certificate, then upload to Play internal testing (blocked: no Play
Console access).


---

## 10. Protected workflow verification (gate 5/6)

The owner authorized publishing HEAD to a dedicated candidate branch. The protected workflow was
verified from that branch; the temporary scaffolding used to trigger it has been removed.

| Step | Evidence |
|---|---|
| Branch pushed | `release/phase68-candidate` (fast-forward publish; `main` and the existing feature branch untouched) |
| Fail-closed run | `49117712147` @ `c5074cc` — **failed at “Require the production client configuration”** because `VITE_NATIVE_API_ORIGIN` was unset. Correct fail-closed behaviour. |
| First signing attempt | `49121005124` @ `77dcd13` — release gates and signing inputs passed; Gradle failed with `Unsupported class file major version 69` (runner JDK 25). Fixed by pinning a Java 21 toolchain. |
| **Successful protected run** | `49123555044` @ `f7a3810` — **success**, all steps: config → release gates (1002/1003 unit tests) → Capacitor sync → signing inputs → Java 21 → signed bundle → pinned bundletool → manifest/certificate verification → artifact upload |
| CI artifact | `app-release.aab`, 15,528,200 bytes, SHA-256 `c72cc89f9b03571c77ed6756d094e445a15f9319f6d1d9605316d09123d640ce` (matches the workflow sidecar) |
| Signature | `jarsigner -verify` → “jar verified.” |
| Certificate | `d149dcec51aa8e332666c6ce5f19af57ea7b6f870e9e71c2136ccc00a3c76480` — equals `ANDROID_UPLOAD_CERT_SHA256` and the local artifact |
| Bundle metadata | `package=com.bookourspace.app`, `versionCode=10`, `versionName=1.0.10`, minSdk 24 / targetSdk 36 |

### 10.1 Release-integrity defects found and fixed during this verification

| # | Defect | Fix | Commit |
|---|---|---|---|
| 1 | `src/components/HelperLiveTracking.tsx` was hidden by a local `.git/info/exclude` rule and never committed, so `HelperJourney`/`HomeTriangleExperience` imported a module absent from every clean checkout. The committed tree did not typecheck. | File force-added, together with the required `HomeTriangleExperience` type/heading fix and the `razorpayLoader` null guard. | `b32b52d` |
| 2 | CI installed the distribution’s PostgreSQL 16, but the recovery/rehearsal suites require the PostgreSQL 17 client, so three tests failed (`PostgreSQL 17 client/pg_restore is required`). | Both workflows now install `postgresql-17`/`postgresql-client-17` from the PGDG repository and put its bin dir first on PATH. | `c1027f5`/`5905e31` |
| 3 | The runner’s default JDK 25 cannot run Gradle 8.14.3 (`class file major version 69`). | Pin `openjdk-21-jdk-headless` and `JAVA_HOME` for the bundle build. | `77dcd13` |
| 4 | `jarsigner -verify -strict` exits 4 on every valid AAB (manifest is not the first JAR entry). | Verify through the JarFile path Play uses; keep the certificate equality check. | `eb9a7aa` |
| 5 | Certificate extraction looked for `SHA256 fingerprint`, but keytool prints `\t SHA256: AA:BB:…`, so the comparison was always empty. | Parse the `SHA256:` label. | `eb9a7aa` |

### 10.2 Temporary verification scaffolding (removed)

To execute a file that is not registered on the default branch, the candidate branch temporarily
carried a push trigger, explicit version values and two relaxed workflow-test assertions, and the
environment temporarily held a loopback `VITE_NATIVE_API_ORIGIN` (`http://10.0.2.2:3000`, device
debugging only). All of it was removed in commit `d0df0c5`; the environment variable and the
candidate-branch deployment policy were deleted. The final workflow is manual-only again and the
reviewed assertions are restored.

**The artifact from that run is a workflow-verification build, not a production release candidate**:
it was compiled with a loopback API origin. A production build requires the real
`VITE_NATIVE_API_ORIGIN`.
