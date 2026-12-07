# BookOurSpace production readiness

## Local release remediation

Fixed the Android release launcher in `deploy/native/build-production.sh`. The release path directly executed `./gradlew` despite the tracked wrapper mode being `100644`. It now invokes `bash ./gradlew bundleRelease`, matching the debug entrypoint's invocation and preserving the wrapper mode. `bash -n deploy/native/build-production.sh` and `git diff --check` exited 0. `git ls-files -s android/gradlew` and `rg -n 'bash ./gradlew bundleRelease' deploy/native/build-production.sh` exited 0 and confirmed the expected mode and invocation. A signed release build remains blocked on the approved production origin and signing inputs. Prior local evidence, including 50 Tier 2 passes and one skip, was retained.

- **P0, owner/platform:** Confirm the serving Cloud Run revision and runtime Supabase reference. Provide the GCP project, service and region with Viewer access, or redacted serving-revision metadata. The CLI role incident also remains open pending the hosted role inventory and Support guidance.
- **P1, owner/DBA:** After target verification, reconcile the production ledger and catalog, verify authorization and recovery, and supply redacted credential and provider evidence. Disposable SQL verification still needs explicit approval for the prepared loopback-only harnesses.
- **P2, release owner:** Record separate SMS and push INCLUDE or DEFER decisions and provide signing prerequisites. Validate the Android release path with an approved signed build.

## Phase 2 verification, 2026-12-03

Authenticated discovery covered all six active projects returned by `gcloud projects list --filter='lifecycleState=ACTIVE' --format='value(projectId)'`. For each, `gcloud run services list --project PROJECT_ID --platform managed --quiet` exited 1 with `SERVICE_DISABLED`: `bookmyspace-42c8e`, `gen-lang-client-0546443421`, `numeric-pilot-455916-n2`, `project-31b76c44-e77f-4fc1-a98`, `project-55f7dbac-cb4d-41e4-ac2`, and `project-ed76611f-e2ae-4e3f-a59`. This establishes the discovery boundary. The active production service and project remain unknown.

The owner needs to identify the production project, region and service and grant Cloud Run Viewer (`roles/run.viewer`) there, or provide a redacted export of service traffic and serving revision metadata. On the identified project, run `gcloud run services describe SERVICE --project PROJECT_ID --region REGION --format='json(status.url,status.traffic)'`, then `gcloud run revisions describe REVISION --project PROJECT_ID --region REGION --format='json(metadata.creationTimestamp,status.imageDigest)'` for each revision serving traffic. For runtime configuration, extract environment names, secret reference names and versions, and the validated Supabase project ref only. If the owner confirms the correct project itself reports SERVICE_DISABLED, the owner must resolve API availability before discovery can continue.

### Migration review and apply gates

- Session revocations requires the existing `service_role` and uses a private table with forced RLS. Check table shape, policy and grants before any apply, since table existence alone cast doubt on whether the migration fully ran. Preserve revocation records through rollback to avoid restoring access to revoked sessions.
- Advertisement campaigns creates a NOLOGIN role if absent and grants it to `postgres`. Verify existing role attributes and membership, the actual application's database principal, tables, sequence, projection, forced RLS and grants. Roll back the application with ads disabled if necessary. Preserve campaign and audit data. Revoke or remove objects only after dependency review and separate approval.
- The search-path migration depends on the five exact helper signatures from the business ownership and dynamic service catalog migrations. Capture prior function definitions and configuration, compare all five deployed settings, and verify unchanged function bodies, execution mode and grants. Since the file has no explicit transaction wrapper, confirm the approved runner's atomicity before execution. Any authorized reversal must restore the recorded settings individually and account for the security exposure that reversal would reintroduce.
- After identity is confirmed, obtain a supported read-only ledger and catalog export, reconcile partial effects, verify the recovery point, rehearse the ordered plan on a disposable database and seek change-specific approval. Verify ledger entries, catalog state and authorization afterward. The Mumbai ledger remains evidence for Mumbai only.

### Phase 2 local checks

`bash supabase/tests/validate_pending_production_migrations.sh` exited 0. It validated pinned hashes and static guards for the session and ads migrations and verified the manifest, which covers all 87 files. It did not execute the three migrations. `bash supabase/tests/check_env_secrets.sh` exited 0 for plaintext database credentials in .env and .env.local. `git check-ignore .env .env.local android/key.properties` confirmed ignore rules. `git diff --check` exited 0. The worktree snapshot had 416 status entries. Full worktree content scanning remains pending. No application or migration code changed, and runtime suites and production smoke checks were skipped.

**BLOCKED — production deployment identity conflicts with repository evidence, three migrations are absent from the Mumbai ledger, and production security, recovery, and release controls remain unverified.**

## Environment evidence

On 2026-12-03, authenticated Supabase project discovery via the connector and `supabase projects list` returned one visible project. Its ref is `obkfgxjzlscungkhbyvq`, its region is `ap-south-1`, and its status is `ACTIVE_HEALTHY`. PostgreSQL reports 17.11.0.011. The earlier live report used this ref as production based on the supplied designation. The Phase 52C.14 environment discovery report classifies the same ref as development and documents a separate production target requirement. The Cloud Run template names `bookourspace-api` in `asia-south1`. Active GCP project, service, revision, digest, traffic, domain and runtime Supabase ref remain unverified.

`gcloud config get-value project` returned no project. A read-only `gcloud run services list --platform managed --project numeric-pilot-455916-n2` discovery attempt exited 1 with `SERVICE_DISABLED`. That project was a discovery candidate and its response does not establish the production location. The owner needs to supply the actual GCP project and service or export redacted Cloud Run revision metadata showing the Supabase ref and secret references. Confirm both environment identities before provisioning another project or changing CI targets.

## Migration reconciliation

The authenticated Supabase connector's `list_migrations` operation succeeded for the Mumbai project. This supported metadata path closes the ledger access gap for that ref. The result had 85 rows, including the expected baseline version `00000000000000`. Of 87 local migrations, 84 matched by version and name. There were zero duplicate versions and zero name mismatches. The three missing versions, in local order, were:

| Version | Purpose |
|---|---|
| 20261129100000 | Application session revocations |
| 20261130120000 | Advertisement campaigns |
| 20261201000000 | Pin catalog function search paths |

`node supabase/tests/migration_manifest.mjs` exited 0 and verified the baseline plus 87 unique migrations and local SHA-256 checksums. The hosted ledger response supplied versions and names. SQL body equality, live schema effects, partial application and production parity remain unverified. Review the deployed catalog, each missing migration and its rollback limitations before submitting an exact apply proposal for the verified production target. [Supabase migration history API](https://supabase.com/docs/reference/api/v1-list-migration-history)

## Remaining checks and owner actions

| Gate | Status and next action |
|---|---|
| CLI incident | BLOCKED. Prior SQLSTATE 28000 documents rejected login. Ask Supabase Support to confirm whether temporary-role initialization made any changes for the project, verify current login capability, expiration, memberships and grants, and supply supported incident cleanup guidance. Include CLI 2.117.0 and the prior command and error. |
| Schema and authorization | BLOCKED. Use the provider's read-only query endpoint with project-scoped database read access to review RLS, grants, Storage policies, privileged RPC definitions and search paths, booking/payment constraints and revocation. Run negative authorization tests against disposable infrastructure. |
| Backend and Edge Functions | Prior API returned zero deployed functions for Mumbai. Local booking, payment and privileged workflows use Node and PostgreSQL. Verify the live Cloud Run image and source revision before confirming the deployed architecture. |
| Secrets and providers | BLOCKED. Obtain redacted runtime consumer and secret-version metadata. Establish affected versions before approving provider rotation, updating consumers and confirming old versions are retired. Obtain dashboard evidence for OAuth redirects, live payments and signed webhooks, email delivery, legal URLs and monitoring. |
| Recovery | BLOCKED. Obtain backup schedule, retention, PITR window, latest recovery point and Storage coverage. Rehearse restoration on a disposable target after approval. |
| Release | BLOCKED. Verify Cloud Run origin and traffic, image digest, IAM, CI/CD target separation, rollback revision, Android upload signing and Apple distribution provisioning before release. |
| Worktree | BLOCKED for release integration. The branch was two commits ahead of its tracked origin with existing modifications. Full diff and artifact review remains pending. |

The documented catalog path is the [Supabase read-only query API](https://supabase.com/docs/reference/api/v1-read-only-query). Obtain the project-scoped database-read permission or a redacted catalog export from the owner if unavailable.

## Changes and tests

This report is the only repository change in this pass. No hosted configuration, role, credential, deployment or migration was changed. Manifest verification and the live ledger comparison were executed. Unit, integration, Playwright, build, disposable RLS and production smoke suites were not rerun. Earlier green suites remain historical evidence.
