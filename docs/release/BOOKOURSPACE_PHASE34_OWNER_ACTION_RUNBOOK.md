# BookOurSpace Phase 34 — Owner Action Runbook

This runbook contains only external owner actions. Never paste passwords, private keys, keystore contents, tokens, or production credentials into chat, issues, logs, or the repository.

## 1. Provision the existing Android upload keystore

1. Confirm the approved existing upload keystore and its certificate fingerprint with the release owner.
2. Do not generate a replacement key.
3. In the protected GitHub repository environment `android-release`, create the four secrets below using GitHub’s secret manager:
   - `ANDROID_KEYSTORE_B64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
   - `ANDROID_UPLOAD_CERT_SHA256` (approved upload certificate SHA-256 fingerprint, normalized or colon-delimited)
4. Confirm the environment has required reviewers and deployment protection enabled.
5. Keep the keystore out of Git, issue comments, artifacts, and local working trees.

## 2. Run the signed-AAB workflow

1. Open Actions → `BookOurSpace Android Release Candidate`.
2. Start `workflow_dispatch` with the publish input fixed to `false`.
3. Approve the protected environment request through the normal reviewer process.
4. Confirm the workflow passes lint, tests, frontend build, bundle creation, signature verification, package/version checks, checksum creation, and cleanup.
5. Download the short-retention artifact only through the approved release process.
6. Confirm the workflow's certificate-fingerprint comparison matches the approved upload certificate and record the checksum without recording private material.

## 3. Complete Google Play internal testing

1. Confirm Play App Signing and upload-key configuration for `com.bookourspace.app`.
2. Complete Data Safety, permissions, privacy policy, Terms, support, and account-deletion declarations.
3. Add store listing assets, content rating, app-access instructions, and release notes.
4. Upload the verified signed AAB to the internal testing track.
5. Test authentication, discovery, booking/payment safety, AI fallback, deep links, permissions, and account deletion using approved testers.
6. Record processing results, defects, fixes, and tester approval. Do not promote or publish without a separate release approval.

## 4. Authorize production maintenance

1. Create a change ticket with scope, owner, maintenance window, named operators, rollback authority, and evidence-retention location.
2. Explicitly authorize read-only identity and security checks before any production access.
3. Separately authorize credential rotation, migrations, or writes if needed; do not bundle them implicitly into verification.
4. Use the Phase 31 production maintenance runbook for identity, incident closure, credentials, ledger, RLS/Storage, backups/PITR, recovery, IAM, monitoring, deployment, and rollback evidence.
5. Close the window with before/after evidence and a signed go/no-go decision.

Current repository status: the four Phase 33 reports were committed in local commit `53aefb7`; other user changes remain uncommitted and were deliberately not staged.
