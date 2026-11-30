# BookOurSpace Phase 52C.5 Cross-Browser Stability Report

Date: 2026-11-30
Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking`
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`

## Preflight and protection

Path, branch, and HEAD matched the request. The captured preflight status contained 134 entries in the current workspace; this included the 130-entry Phase 52C.4 baseline plus existing Phase 52C.4 artifacts/concurrent changes. No reset, clean, stash, checkout, discard, hosted access, SQL, migration, credential, role, RLS, backup, deployment, or production action was performed. The local app used a disposable loopback PostgreSQL cluster and was stopped after testing.

## Root causes and fixes

### Generic movie fixture

The generic `npm run dev:local` harness seeded stays/classes/venues but did not register the existing `public.cinema_screens` rows. Because the application correctly uses the PostgreSQL repository whenever it is configured, `/api/movies/showtimes` returned an empty authoritative catalogue. The development-only launcher now idempotently seeds two explicitly labelled rows (`E2E Cinema Feature` visible and `E2E Hidden Feature` hidden) after local schema setup. Production code and production data paths were unchanged.

### WebKit dialog focus

The dialog hook captured an opener that WebKit could replace with the shell during React commit, and its Tab trap only handled first/last controls. Focus management now prefers the trusted pointer-down opener, focuses the dialog during layout commit plus the next paint, re-enters the dialog when WebKit tabs to the document, and performs a bounded post-unmount opener handoff across React’s closing commit. Dialog panels are programmatically focusable. No assertions were weakened, no browser-specific test skip was added, and no blind retry was introduced.

### Firefox safe-image stability

The image test’s original failure was timing-sensitive visibility/loading observation. Three isolated Firefox runs of `e2e/safe-image-rendering.spec.ts` passed independently with no retries. The complete corrected suite also passed the Firefox image test.

### Related harness mismatch

The full Phase 52C.5 run exposed a separate cache-path mismatch in `e2e/universal-media-manager.spec.ts`: its runtime regex accepted only Vite’s default cache path, while the configured isolated harness uses `.local/vite-cache-*`. The test now matches the stable transformed `/deps/react.js?v=` and `/deps/react-dom_client.js?v=` suffixes. Focused verification passed all 12 media-manager tests across Chromium, Firefox, and WebKit.

## Focused evidence

- Movie command: `E2E_BASE_URL=http://127.0.0.1:44345 ... npx playwright test e2e/movies-showtimes.spec.ts --reporter=line` — **3 passed, 6 intentional skips**, including the substantive movie discovery test in all three engines.
- WebKit dialogs: focused voice, PG detail, and nested-dialog tests — **3/3 passed**.
- Firefox safe-image repeated runs — **3/3 passed**, no flaky retry.
- Related suite (`movies-showtimes`, `accessibility-controls`, `nested-dialogs`, `safe-image-rendering`) — **36 passed, 9 intentional skips, 0 failed, 0 flaky**.
- Media-manager focused suite — **12 passed, 0 failed, 0 flaky**.

## Complete Playwright evidence

Command: `E2E_BASE_URL=http://127.0.0.1:44345 BOS_PLAYWRIGHT_OUTPUT_DIR=/tmp/bookourspace-phase52c5-full-final-fixed npx playwright test --reporter=line`

Corrected final result: **555 scheduled; 464 passed; 0 failed; 0 flaky; 91 skipped; 25.2 minutes**. Chromium, Firefox, and WebKit all completed. The 91 skips are existing intentional contract/environment skips; no failure was hidden by exclusion. The pre-fix comparison run was 555 scheduled, 462 passed, 2 failed, 0 flaky, 91 skipped, 25.5 minutes; both failures were the cache-path mismatch in Chromium and Firefox.

## Regression checks

- `npm test`: **552 tests; 532 passed; 0 failed; 20 skipped; 29.75 seconds**.
- `npx tsc --noEmit`: PASS.
- `npm run build`: PASS; existing Vite chunk-size advisory only.
- `git diff --check`: PASS.

## Files changed and reasons

- `scripts/dev-with-stays-db.sh` — local-only PostgreSQL movie fixture registration.
- `src/hooks/useDialogFocus.ts` — cross-browser dialog entry, Tab containment, and opener restoration lifecycle.
- `src/components/VoiceSearchModal.tsx`, `src/components/pg/PgStyleThreeDetail.tsx`, `src/components/PostListingWizard.tsx`, `src/components/UniversalObjectEditorModal.tsx` — dialog panels made programmatically focusable.
- `e2e/universal-media-manager.spec.ts` — accept the configured isolated Vite cache path without production-specific assumptions.
- This report and the additive readiness-tracker entry.

All unrelated modified and untracked files were preserved.

## Accessibility and production implications

The repaired dialog tests now verify initial focus, Tab containment, Escape dismissal, nested-dialog stack behavior, and focus restoration in all three engines. Movie discovery remains display-only and still has no booking/payment surface. Local browser stability is now green, but this is not hosted or production evidence.

LOGIN remains **POSSIBLE WRITE — UNRESOLVED**. Hosted migration/RLS verification, credential and role cleanup, independent backup/PITR restore, deployment evidence, payment/email readiness, and owner authorization remain outstanding. Production verdict: **NO-GO**.
