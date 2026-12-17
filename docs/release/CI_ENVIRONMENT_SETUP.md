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
   `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, and the approved upload
   certificate fingerprint `ANDROID_UPLOAD_CERT_SHA256`.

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
- The AAB artifact is signed, metadata-verified and accompanied by SHA-256.
