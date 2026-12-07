# BookOurSpace Flutter vs React Test Report
Date: 2026-12-01

## Repository inventory

- React: 138 unit/API test files and 36 Playwright spec files.
- Flutter: integration_test robots cover auth, navigation, owner, booking, search, venue and payment journeys; test/features includes payment, refund, owner, admin and service workflows.

## React results

- npm: 556 total, 536 passed, 0 failed, 20 skipped; latest measured duration 39.507 seconds.
- TypeScript: PASS.
- Vite build: PASS with existing >500KB chunk advisory.
- Admin authorization contract: PASS.
- Homepage browser page-error test: PASS 1/1 across seven routes.
- Focused browser set: 12 passed before broader run was manually interrupted.
- Full cross-browser suite: not completed in this comparison.
- Hosted database, payment provider, email and deployment tests: not run.

## Flutter results

Flutter source and test inventory were inspected, but no Flutter test command was executed in this comparison. Its committed integration evidence was treated as repository evidence, not freshly executed evidence.

## Limitations

No test result from one application is treated as proof for the other. No production data or hosted system was used.

