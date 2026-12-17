# BookOurSpace Phase 28 — CI Release Workflow Report

## Status: PASS for workflow preparation; NOT EXECUTED

Added `.github/workflows/android-release.yml` as an explicit `workflow_dispatch` release-candidate workflow. It cannot be triggered automatically by push or pull request and has no publishing step.

Required protected environment secrets:

- `ANDROID_KEYSTORE_B64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

The workflow fails closed if any secret is absent, keeps the keystore and properties in ephemeral runner storage, runs lint/tests/frontend build, builds `bundleRelease`, verifies the AAB signature and package/version metadata, creates a SHA-256 sidecar, uploads the artifact for 14 days, and removes temporary signing files in an `always()` cleanup step.

The workflow was not executed because no owner signing secrets are configured and no CI run was requested. No secret values are present in this report.
