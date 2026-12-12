# BookOurSpace — Phase 50 Signing Workflow Remediation

**Status:** LOCALLY VALIDATED — NOT PUBLISHED  
**Source branch:** release/android-phase44 at 9336c33ae81adadb478d41a33f554bbde28dad73  
**Local remediation clone:** /tmp/bookourspace-phase50.AqNlwM/repo

## Confirmed defect

The published workflow referenced only four signing secrets and did not use
ANDROID_UPLOAD_CERT_SHA256. It also lacked certificate extraction and comparison,
so jarsigner verification alone could not prove that the approved upload
certificate signed the AAB.

## Files changed

- .github/workflows/android-release.yml
  - Requires all five protected secret names.
  - Validates the expected fingerprint as exactly 64 lowercase hexadecimal
    characters after removing spaces and colons.
  - Extracts the certificate from the existing ephemeral keystore with keytool.
  - Computes the SHA-256 fingerprint with openssl.
  - Fails closed on missing, malformed, extraction failure or mismatch.
  - Keeps manual dispatch, android-release environment, publish=false,
    package/version checks, signed-AAB verification and always-run cleanup.
- tests/android-release-workflow.test.mjs
  - Requires all five secret references.
  - Tests normalized matching, mismatch and malformed fingerprint cases.
  - Verifies keytool, openssl, mismatch failure and cleanup safeguards.
- docs/release/CI_ENVIRONMENT_SETUP.md
  - Documents the fifth secret, normalized fingerprint format, existing-keystore
    requirement and failure behavior.

No GitHub environment, secret, signing key, Play Console or production system
was accessed or modified.

## Local validation

PASS: npm ci --ignore-scripts --no-audit --no-fund  
PASS: Android workflow regression tests — 5 passed, 0 failed  
PASS: Ruby YAML parse — YAML_OK  
PASS: npm run lint  
PASS: git diff --check

The workflow was not executed and no signing material was present.

## Remaining owner actions

1. Review and approve this workflow remediation.
2. Publish the reviewed workflow/test/documentation changes to
   release/android-phase44 using a separate normal non-force push.
3. Configure protected android-release with required reviewers, prevent
   self-review and release-branch restrictions.
4. Add the five environment-scoped secret names without exposing values.
5. Use only the existing approved upload keystore and approved fingerprint.
6. Run the manual workflow with publish=false and independently verify the
   signed AAB, certificate fingerprint, package/version, SHA-256 and cleanup.
7. Keep Play and production operations separately authorized.

Signing readiness remains BLOCKED until the remediation is published and the
external environment and secrets are configured. Production remains NO-GO.

