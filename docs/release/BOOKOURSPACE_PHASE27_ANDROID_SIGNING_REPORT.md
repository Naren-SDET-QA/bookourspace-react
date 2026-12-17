# BookOurSpace Phase 27 — Android Signing Report

## Status: CONDITIONAL / UNSIGNED ONLY

Audited `android/app/build.gradle`, `android/gradle.properties`, `android/variables.gradle`, the manifest, Capacitor configuration, and repository ignore rules.

- Package ID: `com.bookourspace.app`
- Version code: `1`
- Version name: `1.0`
- min SDK: 24
- target/compile SDK: 36
- `android/key.properties`: absent
- Tracked keystore or signing file: none found
- Release signing is conditional on an ignored `android/key.properties` file or CI secret store.
- Signing secrets are not printed, generated, or committed.

Commands and evidence:

```text
cd android && bash ./gradlew assembleRelease        PASS
cd android && bash ./gradlew bundleRelease           PASS
jarsigner -verify .../app-release.aab               unsigned (no manifest/signature)
```

The unsigned AAB was generated at `android/app/build/outputs/bundle/release/app-release.aab`, approximately 15 MB. SHA-256 was recorded locally during validation and is intentionally not a release signature.

Owner action required for a signed artifact: provide the approved upload keystore through the secure CI/release process, configure its non-committed properties, and verify the Play upload certificate. Do not generate a replacement key without explicit approval.
