# Phase 26 — Regression Report

## Results

- TypeScript: PASS — `npx tsc --noEmit`, exit 0, zero diagnostics.
- Lint: PASS — `npm run lint`, exit 0; JavaScript-family ESLint scope plus TypeScript and Supabase guard.
- React production build: PASS — `npm run build`, exit 0. Existing large-chunk warning remains informational.
- Android release build: PASS — `cd android && bash ./gradlew assembleRelease`, exit 0; unsigned APK produced.
- iOS simulator validation: PASS — `npm run cap:ios:debug`, exit 0; Xcode reported `BUILD SUCCEEDED`.
- Dependency audit: PASS — `npm audit --omit=dev --audit-level=high`, 0 vulnerabilities.
- Focused security/product suite: PASS — 40 passed, 0 failed, 0 skipped.
- Local Supabase/production separation suite: PASS — 14 passed, 0 failed, 0 skipped.
- Full repository test runner: PASS — `npm run test` exit 0. The run reported the existing single documented skip; no failure was reported.

No hosted Supabase operation, production migration, deployment, credential change, or Docker cleanup was performed.
