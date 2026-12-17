# BookOurSpace Phase 29 — Android Release Readiness

## Status: CONDITIONAL; signed artifact BLOCKED

Verified from Phase 27–28:

- `assembleRelease`: PASS.
- `bundleRelease`: PASS; unsigned AAB produced.
- Package: `com.bookourspace.app`.
- Version: `1.0`, code `1`.
- Target SDK: 36.
- `android/key.properties`: absent locally.
- No tracked keystore or private signing material.
- Gradle release signing is conditional and release-only.
- Manual CI workflow requires protected secrets, cleans ephemeral files, validates the bundle, and has no publish step.

Owner action: provision the approved upload keystore through protected CI, run the manual workflow, verify the certificate fingerprint, and approve the resulting artifact. Do not generate a replacement key.
