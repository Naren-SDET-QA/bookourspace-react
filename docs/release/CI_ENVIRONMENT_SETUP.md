# GitHub `android-release` Environment Setup

Status: **external GitHub setting**, not stored in the repository. Requires
repository admin rights and explicit release-owner approval.

The workflow already declares `environment: android-release`, manual dispatch
only, `contents: read`, and no publish step. The protection rules below must be
added in GitHub.

## Required reviewers

1. GitHub → repository → Settings → Environments → **android-release**.
2. Enable **Required reviewers**: release owner + security owner.
3. Enable **Prevent self-review**.
4. Restrict deployment branches to the protected release branch/tag.
5. Add environment secrets only after the keystore provisioning approval:
   `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`,
   `ANDROID_UPLOAD_CERT_SHA256`.

`ANDROID_UPLOAD_CERT_SHA256` must contain the approved upload certificate's
SHA-256 fingerprint normalized to lowercase hexadecimal without colons or
whitespace. The workflow rejects missing, malformed or mismatched fingerprints.
Use the existing approved upload keystore only; never generate a replacement.

## CLI reference (run only by an authorized admin)

```bash
# List environment
gh api repos/Naren-SDET-QA/bookourspace-react/environments

# Create/update protection (reviewer IDs must be verified first)
gh api --method PUT repos/Naren-SDET-QA/bookourspace-react/environments/android-release \
  -f 'deployment_branch_policy[protected_branches]=true'
```

Adding reviewers through the API requires numeric user IDs; confirm the exact
release/security owners before running any command. Do not add repository-wide
secrets.

## Verification

- A non-reviewer cannot start `android-release.yml`.
- A self-review cannot approve the deployment.
- The workflow fails before build when any signing secret is absent.
- The workflow fails before build when the approved certificate fingerprint is
  missing, malformed or does not match the certificate extracted from the
  ephemeral keystore.
- The AAB artifact is signed, metadata-verified and accompanied by SHA-256.
- The workflow always removes `android/key.properties` and
  `android/release-upload.keystore`, including failure paths.
