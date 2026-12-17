# Phase 25 — Build Validation Report

## Results

- React production build: PASS — `npm run build`, exit 0.
- TypeScript: FAIL — `npx tsc --noEmit` reports four existing diagnostics in `server.ts`, `ClassesTimingsExperience.tsx`, `HomeTriangleExperience.tsx`, and `razorpayLoader.ts`.
- ESLint: BLOCKED — no `eslint.config.*` or compatible repository ESLint configuration exists; ESLint 10 refused to run.
- Dependency audit: PASS — `npm audit --omit=dev --audit-level=high`, 0 vulnerabilities.
- Android release: PASS — `bash android/gradlew assembleRelease`, exit 0; unsigned release APK produced.
- iOS simulator validation: PASS — `npm run cap:ios:debug`, exit 0; metadata warning only because AppIntents is not a dependency.
- Full unit/integration suite: PASS — 936 tests, 935 passed, 0 failed, 1 skipped.
- Supabase safety scan: PASS — hosted-target rejection and local-only guards passed.

React build emitted the existing large-chunk warning for bundles over 500 kB. No warning was suppressed.
