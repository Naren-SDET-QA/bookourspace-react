# BookOurSpace Phase 37 — Final Owner Handoff

**Date:** 2026-12-12  
**Repository HEAD:** `2379a00`  
**Decision:** Repository-side release candidate is ready for the protected signing
run. Signed AAB, Play distribution and production remain **BLOCKED** on external
owners. No production, Play Console, credential or key operation was performed.

## 1. Current verification

| Check | Evidence |
|---|---|
| Worktree preserved | 143 uncommitted/untracked items from concurrent work; nothing reset, cleaned or broadly staged |
| Android workflow test | `node --test tests/android-release-workflow.test.mjs` — 4/4 passed |
| Workflow YAML | Ruby YAML parse — `YAML_OK` |
| Manual-only | `workflow_dispatch` only; no `push`/`pull_request` trigger |
| Protected environment | `environment: android-release` |
| Signing secret gate | Requires `ANDROID_KEYSTORE_B64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`, `ANDROID_UPLOAD_CERT_SHA256` |
| Fingerprint comparison | `keytool -printcert` → normalized comparison with the approved secret |
| Package/version check | `bundletool dump manifest` + `grep` for `com.bookourspace.app`, versionCode, versionName |
| Ephemeral cleanup | `if: always()` removes `android/key.properties` and `android/release-upload.keystore` |
| Publication | Fixed `publish=false`; no Play publish action exists |
| Signing material in Git | No tracked `.keystore` or `key.properties`; both gitignored |

## 2. Repository-side work completed

- `.github/workflows/android-release.yml`: manual, least-privilege, protected-environment signed-AAB workflow.
- Approved upload-certificate SHA-256 comparison.
- Signed-bundle metadata verification and SHA-256 artifact.
- Fail-closed signing inputs and always-run secret cleanup.
- `tests/android-release-workflow.test.mjs`: 4 regression tests.
- `docs/release/CI_ENVIRONMENT_SETUP.md`: environment/reviewer setup.
- `docs/release/BOOKOURSPACE_PHASE34_OWNER_ACTION_RUNBOOK.md`: owner actions.
- No automatic publication, no keystore, no production access.

## 3. GitHub administrator actions (required)

Owner: repository administrator. These are GitHub settings, not repository files.

1. Create environment **`android-release`**.
2. Add **required reviewers**: release owner + security owner.
3. Enable **Prevent self-review**.
4. Restrict deployment branches to the protected release branch/tag.
5. Keep environment secrets scoped to this environment only; never repository-wide.

Reference commands (replace owner/repo, reviewer login/ID only after approval):

```bash
gh api repos/OWNER/REPO/environments/android-release

# reviewer numeric id
gh api users/RELEASE_OWNER --jq .id
gh api users/SECURITY_OWNER --jq .id

# create/update protection; use numeric IDs from above
gh api --method PUT repos/OWNER/REPO/environments/android-release \
  --input - <<'JSON'
{
  "deployment_branch_policy": {
    "protected_branches": true,
    "custom_branch_policies": false
  },
  "reviewers": [
    { "type": "User", "id": 123456 },
    { "type": "User", "id": 789012 }
  ]
}
JSON
```

Verify: a non-reviewer cannot start the workflow; self-review cannot approve it;
the workflow fails before build when any secret is missing.

## 4. Release-owner signing actions (required)

Owner: release owner with the **existing approved upload keystore**. Do **not**
generate a replacement key.

1. Locate the approved keystore and certificate; confirm the certificate
   SHA-256 fingerprint through the approved secret channel.
2. In environment **`android-release`**, create:
   - `ANDROID_KEYSTORE_B64` — base64 of the existing keystore
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
   - `ANDROID_UPLOAD_CERT_SHA256` — normalized approved upload-cert SHA-256
3. Do not paste key material, passwords or base64 into chat, issues, logs or the
   repository.
4. Run **Actions → BookOurSpace Android Release Candidate → Run workflow**
   with `publish=false`; approve the environment request.
5. Verify the resulting AAB:
   - signature passes `jarsigner -verify -strict`
   - certificate fingerprint equals the approved secret
   - package `com.bookourspace.app`, versionCode/versionName match
   - SHA-256 artifact uploaded; key material cleaned from the runner

Fingerprint reference:

```bash
# from an approved PEM certificate, not from chat
openssl x509 -in approved-upload-cert.pem -noout -fingerprint -sha256
# normalize to lowercase hex without colons; store only that value
```

Signed AAB remains **BLOCKED** until secrets and environment protection exist.

## 5. Play Console / legal actions (required)

Owner: Play Console admin + legal/product owner.

1. Play App Signing and upload-key registration for `com.bookourspace.app`.
2. Privacy policy, Terms, support, account-deletion path.
3. Data Safety, permissions, content rating, ads declaration, app-access
   instructions; do not copy unreviewed drafts as final declarations.
4. Store listing assets: 512 icon, 1024×500 feature graphic, 2–8 phone
   screenshots, descriptions, release notes.
5. Internal/closed testing with approved testers; pre-launch report; test auth,
   AI fallback, booking/payment safety, deep links, permissions, deletion.
6. Upload the verified AAB to internal testing only. No promotion or production
   publish without separate release approval.

## 6. Production security authorization (required)

Owner: production change board / security owner.

1. Create a change ticket with scope, window, named operators, rollback
   authority and evidence location.
2. Authorize read-only identity/security checks first.
3. Separately authorize any credential rotation, migration, RLS/Storage change or
   production write; never bundle implicitly.
4. Use the production maintenance runbook for identity, backups/PITR, migrations,
   RLS/Storage, monitoring, deployment and rollback.
5. Close with before/after evidence and a signed go/no-go.

## 7. Handoff status

| Area | Repository ready | External gate |
|---|---|---|
| Android workflow | ✅ | GitHub environment + secrets |
| Signed AAB | ✅ workflow | ❌ keystore provided by owner |
| Play distribution | — | ❌ Play Console/legal |
| Production | — | ❌ written authorization |

**Next action:** GitHub administrator creates and protects `android-release`;
release owner provisions the five environment secrets; then run the manual
workflow. Resume Phase 37 execution only when those external prerequisites exist.
