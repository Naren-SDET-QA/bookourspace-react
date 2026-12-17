# BookOurSpace Phase 36 — Remediation Report

## Result: repository-side signing verification gap fixed

The Android workflow previously ran `jarsigner -verify`, which proved that an AAB was signed but did not prove that the certificate matched the approved upload certificate. The workflow now:

- Requires protected `ANDROID_UPLOAD_CERT_SHA256` in addition to the four signing secrets.
- Extracts the AAB certificate SHA-256 using `keytool -printcert -jarfile`.
- Normalizes colon-delimited and lowercase/uppercase fingerprints.
- Fails closed unless the actual and approved fingerprints match.
- Continues checksum creation and unconditional cleanup.

Updated directly related files:

- `.github/workflows/android-release.yml`
- `scripts/check-release-readiness.mjs`
- `tests/android-release-workflow.test.mjs`
- `docs/release/CI_ENVIRONMENT_SETUP.md`
- `docs/release/BOOKOURSPACE_PHASE34_OWNER_ACTION_RUNBOOK.md`

No keys, secrets, application data, or production configuration were changed.
