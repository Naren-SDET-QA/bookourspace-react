# BookOurSpace Phase 37 — Final Owner Handoff

This handoff closes the repository-side preparation. The remaining actions require external owner access and must be completed in order.

## 1. GitHub administrator — protected environment

Create the repository environment `android-release` and configure:

- Required reviewers: release owner and security owner.
- Prevent self-review.
- Protected release branch/tag restriction.
- Environment-scoped secrets only.

Configure these five secret names without exposing their values:

```text
ANDROID_KEYSTORE_B64
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
ANDROID_UPLOAD_CERT_SHA256
```

Verify the environment and reviewer protection through GitHub settings or read-only metadata. Do not put secrets in Git, issues, logs, artifacts, or chat.

## 2. Release/keystore owner — signed AAB

1. Use the existing approved upload keystore only; do not generate a replacement.
2. Confirm the alias and approved certificate SHA-256 fingerprint out of band.
3. Provision the five protected environment secrets above.
4. Run the manual `BookOurSpace Android Release Candidate` workflow with `publish=false`.
5. Approve the protected environment deployment through the required reviewers.
6. Verify the signed AAB certificate, package `com.bookourspace.app`, version name/code, and SHA-256 artifact checksum.
7. Retain the artifact only through the approved short-retention workflow.

The workflow must fail closed if any secret is missing or the certificate fingerprint differs.

## 3. Play Console administrator — internal testing

After the signed artifact is verified:

1. Confirm Play App Signing and upload-key registration.
2. Complete Privacy Policy, Terms, support, account-deletion, Data Safety, content rating, ads, permissions, and reviewer app-access declarations accurately.
3. Add approved store assets, release notes, and testers.
4. Upload only to the internal testing track.
5. Validate installation, login/session recovery, discovery, booking, payment safety, AI fallback, deep links, permissions, crashes, ANRs, and device compatibility.
6. Record defects and tester approval. Do not promote to production without separate release approval.

## 4. Production owner and security operator — separate readiness track

Create a written change ticket with a maintenance window, named operators, scope, rollback authority, and evidence location. Obtain separate approvals for:

- Read-only identity and security inspection.
- Credential rotation and incident remediation.
- Migrations or other production writes.
- Production deployment and controlled smoke tests.

Use the Phase 31 production maintenance runbook to verify project identity, the historical temporary-login-role incident, grants/expiry/cleanup, migration parity, RLS/Storage/RPC authorization, session revocation, backups/PITR, disaster recovery, Cloud Run/IAM/Secret Manager, monitoring, rollback, payments, and email.

## Current gate

- Repository preparation: complete.
- Signed AAB: blocked until GitHub environment and five secrets exist.
- Play internal testing: blocked until signed AAB and Play owner inputs exist.
- Production readiness: NO-GO until the separately authorized security/infrastructure process is completed.

No production operation is authorized by this document.
