# BookOurSpace Phase 52C.4 Cross-Browser Remediation Report

Date: 2026-11-30
Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking`
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`

## Baseline and protection

Initial status: 56 modified, 0 staged, 74 untracked, 130 dirty entries. No reset, clean, checkout, stash, rebase, hosted access, SQL, migration, credential, role, RLS, backup, deployment, payment, or customer action was performed. The local app used disposable PostgreSQL and verified port 58340.

## Remediation

Firefox readiness assertions now wait on stable `#bos-main-content` instead of ambiguous `#root > *`, which could match the app and transient loading sibling. Affected page loads now use `waitUntil: 'domcontentloaded'` while retaining substantive assertions. The Phase 52C.3 24px icon-target fix remains green. An attempted dialog-focus hook change was reverted because it did not fix WebKit and regressed Chromium; assertions were not weakened.

## Browser evidence

Focused Chromium command: `E2E_BASE_URL=http://127.0.0.1:58340 BOS_PLAYWRIGHT_OUTPUT_DIR=/tmp/bookourspace-phase52c4-finalfocused npx playwright test e2e/accessibility-controls.spec.ts e2e/auth-entrypoints.spec.ts e2e/auth-role-and-session.spec.ts --project=chromium --reporter=line` — **26 passed**.

Complete command: `E2E_BASE_URL=http://127.0.0.1:58340 BOS_PLAYWRIGHT_OUTPUT_DIR=/tmp/bookourspace-phase52c4-full-final npx playwright test --reporter=line` — **555 scheduled; 457 passed; 6 failed; 1 flaky; 91 skipped; 28.1 minutes**.

Failures: movie fixture missing in `e2e/movies-showtimes.spec.ts:41` for Chromium, Firefox, and WebKit; WebKit focus failures in `e2e/accessibility-controls.spec.ts:88`, `:122`, and `e2e/nested-dialogs.spec.ts:19`. The Firefox `e2e/safe-image-rendering.spec.ts:48` failure passed on retry and is recorded as flaky. The earlier Firefox auth and WebKit page-load failures passed. Traces were isolated under `/tmp/bookourspace-phase52c4-full-final`; no cleanup failure occurred.

## Regression checks

- `npx tsc --noEmit`: PASS
- `npm test`: PASS; repository suite completed with its existing PostgreSQL-only skips
- `npm run build`: PASS; existing Vite chunk-size advisory only
- `git diff --check`: PASS

## Files changed by this phase

`e2e/auth-entrypoints.spec.ts`, `e2e/auth-role-and-session.spec.ts`, `e2e/shared-location-pg.spec.ts`, `e2e/site-chrome.spec.ts`, this report, and the additive master-tracker entry. Other dirty files were preserved.

## Remaining blockers and verdict

The generic browser harness needs a deterministic movie fixture. WebKit needs genuine dialog-focus remediation. The Firefox safe-image flake needs investigation. Hosted migration/RLS, backup/PITR, deployment, payment, credential, and role evidence remains absent. LOGIN remains **POSSIBLE WRITE — UNRESOLVED**. Production verdict: **NO-GO**.
