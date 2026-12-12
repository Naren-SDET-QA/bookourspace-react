# BookOurSpace Phase 38 — External Release Prerequisite Execution

**Date:** 2026-12-12  
**Local HEAD:** `1c9b1d2` (branch `feat/universal-gps-tracking`, 76 commits ahead of origin)  
**Decision:** Repository-side signing controls are ready; environment, signing
material and remote workflow are **BLOCKED**. Production remains **NO-GO**.

No key was generated, no secret value was read or printed, no workflow was run,
no Play Console action was taken, and no production system was accessed.

## Gate results

| # | Gate | Status | Evidence |
|---|---|---|---|
| 1 | GitHub `android-release` environment | **BLOCKED** | `GET /repos/Naren-SDET-QA/bookourspace-react/environments/android-release` → **404 Not Found**; environments list is empty |
| 2 | Workflow five secrets + fingerprint validation | **PASS (repository)** | Workflow test 4/4, YAML_OK; five `ANDROID_*` secret names present; `keytool -printcert` comparison; package/version; cleanup |
| 3 | Existing upload keystore / owner signing inputs | **BLOCKED** | `android/key.properties` absent; no `.keystore`/`.jks` in repo; all five signing env vars absent; no environment secrets (404) |
| 4 | Run manual signing workflow | **NOT RUN** | No protected environment, no secrets, and the workflow commit is not on the remote |
| 5 | Signed AAB verification | **NOT RUN** | No AAB exists; cannot claim signature/fingerprint/package/version/SHA |
| 6 | Play internal-testing checklist | **PASS (prepared only)** | Checklist below; no upload/publish |
| 7 | Production authorization | **BLOCKED / NO-GO** | No written maintenance window; no production access |

## Repository-side evidence

```text
node --test tests/android-release-workflow.test.mjs
# tests 4, pass 4, fail 0

ruby -ryaml -e 'YAML.load_file(".github/workflows/android-release.yml")'
# YAML_OK
```

Workflow controls verified:

- `workflow_dispatch` only; no `push`/`pull_request`.
- `permissions: contents: read`.
- `environment: android-release`.
- Required inputs:
  `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`,
  `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`,
  `ANDROID_UPLOAD_CERT_SHA256`.
- `jarsigner -verify -strict`; `bundletool dump manifest`; package/version checks.
- `keytool -printcert -jarfile` → normalized SHA-256 equals the approved secret.
- `if: always()` cleanup of `android/key.properties` and
  `android/release-upload.keystore`.
- `publish` input fixed to `false`; no Play publish action.
- No tracked keystore/key.properties; both gitignored.

## Critical remote blocker

The repository branch is **76 commits ahead of origin**. The Android workflow
commit `2379a00` and this report are local only. GitHub Actions does not list
`android-release.yml`; the environment cannot be used until an authorized owner
pushes the approved branch. No push was performed.

```bash
git status --branch --short
# feat/universal-gps-tracking... [ahead 76]
```

## Exact external owner actions

### A. Release owner — publish the approved branch (required first)

Authorize and push the approved release branch (or open/merge the approved PR).
Do not force-push. This makes `.github/workflows/android-release.yml` visible to
GitHub Actions.

### B. GitHub administrator — create protected environment

```bash
gh api repos/OWNER/REPO/environments/android-release
# expected 404 until created

gh api --method PUT repos/OWNER/REPO/environments/android-release --input - <<'JSON'
{
  "deployment_branch_policy": {
    "protected_branches": true,
    "custom_branch_policies": false
  },
  "reviewers": [
    { "type": "User", "id": RELEASE_REVIEWER_ID },
    { "type": "User", "id": SECURITY_REVIEWER_ID }
  ]
}
JSON
```

Confirm: required reviewers, prevent self-review, protected deployment branch,
environment-scoped secrets only.

### C. Release/keystore owner — provision existing key (no generation)

Use the existing approved upload keystore. Confirm the alias and approved upload
certificate SHA-256 out of band. Add environment secrets through the GitHub UI
or `gh secret set --env android-release`; never paste values into chat/issues/logs.

Required names:

```text
ANDROID_KEYSTORE_B64
ANDROID_KEYSTORE_PASSWORD
ANDROID_KEY_ALIAS
ANDROID_KEY_PASSWORD
ANDROID_UPLOAD_CERT_SHA256
```

Then run the manual workflow with `publish=false` and approve the environment
deployment:

```bash
gh workflow run android-release.yml \
  --repo OWNER/REPO \
  --ref APPROVED_RELEASE_BRANCH \
  -f publish=false
```

Verify the artifact: `jarsigner -verify -strict`, certificate fingerprint,
package `com.bookourspace.app`, versionCode/versionName, SHA-256 sidecar.

### D. Play Console administrator + legal owner — internal testing only

- Confirm Play App Signing and upload-key registration for `com.bookourspace.app`.
- Privacy policy, Terms, support, account-deletion path.
- Data Safety, permissions, content rating, ads declaration, app-access
  instructions.
- Store listing assets: 512 icon, 1024×500 feature graphic, 2–8 phone
  screenshots, descriptions, release notes.
- Internal/closed testing with approved testers; pre-launch report.
- Test authentication, AI fallback, booking/payment safety, deep links,
  permissions and account deletion.
- Upload the verified AAB to internal testing only; no promotion/publish without
  separate approval.

### E. Production security owner — separate authorization

Create the change ticket/window, named operators, rollback authority and evidence
location. Authorize read-only checks first; separately authorize credentials,
migrations, RLS/Storage or writes. Use the production maintenance runbook and
close with before/after evidence.

## Stop point

Stopped because the protected GitHub environment, existing keystore/secrets, and
remote workflow do not exist. Resume only after owners complete A–C and provide
explicit authorization; production remains NO-GO.
