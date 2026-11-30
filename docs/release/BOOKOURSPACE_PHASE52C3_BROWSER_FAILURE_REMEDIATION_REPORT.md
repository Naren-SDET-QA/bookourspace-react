# BookOurSpace Phase 52C.3 — Browser Failure Remediation Report

Date: 2026-11-30
Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking`
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`

## Outcome

Verified local defects were fixed and affected browser suites pass across Chromium, Firefox, and WebKit. The previous full-suite run was inspected and remains partially blocked by unrelated cross-engine timing/fixture failures. Production remains **NO-GO** and LOGIN remains **POSSIBLE WRITE — UNRESOLVED**.

## Baseline and Git preservation

At phase start: same repository/branch/HEAD; 55 modified-ish, 0 staged, 68 untracked, 123 total status entries. All were preserved. Additional unrelated files appeared during execution; they were not overwritten or discarded.

Final observed state: 56 modified-ish, 0 staged, 74 untracked, 130 total status entries. The phase changes are:

- `src/components/ListingCard.tsx`: both transparent price-breakdown icon-only buttons now use `w-6 h-6` targets.
- `tests/production-supabase-separation.test.mjs`: assertion updated to match the existing shared production guard contract; it no longer requires deployment configuration to duplicate development project refs.
- `playwright.config.ts`: prior Phase 52C.2 per-process output isolation remains present.
- `docs/release/BOOKOURSPACE_PHASE52C3_BROWSER_FAILURE_REMEDIATION_REPORT.md`: this report.
- `docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MASTER_AUDIT_20261130.md`: additive Phase 52C.3 update only.

## Failure classification from the prior full suite

Prior full run: 549 scheduled; 440 passed; 17 failed; 4 flaky; 88 skipped.

| Root cause | Browsers | Classification/result |
|---|---|---|
| Icon-only price breakdown controls measured 16x16 | Chromium, Firefox, WebKit | Real defect; fixed to 24x24 and affected suite passes |
| Movie screen fixture absent from generic `dev:local` database | Chromium, Firefox, WebKit | Harness/fixture gap; dedicated seeded Classes UI harness passes movie tests 2/2 |
| `#root > *` strict-mode race while loading status and app shell coexist | Chromium/Firefox | Test synchronization defect; not changed in this phase because the full affected auth suite was not rerun after a narrow selector fix |
| Firefox auth popup/persona timing | Firefox | Flaky/deterministic cross-engine timing; remains open |
| WebKit voice-search, PG-detail, nested-dialog focus | WebKit | Real cross-engine focus/timing findings; remains open |
| WebKit shared-location/mobile menu page-load timeout | WebKit | Long-run server/Vite pressure or engine timing; remains open |
| Firefox safe-image one-time failure | Firefox | Flaky; passed on retry, remains classified flaky |
| Trace ZIP `ENOENT` cleanup | All local runs | Fixed by Phase 52C.2 per-process output isolation; no recurrence in trace-enabled rerun or affected suite |

No failures were hidden with exclusions, disabled tracing, or blind retries.

## Fixes and verification

### 24px target size

Changed both `View transparent price breakdown` buttons in `ListingCard.tsx` from 20x20/16x16 to 24x24 CSS targets. Command:

```text
E2E_BASE_URL=http://127.0.0.1:54593 \
BOS_PLAYWRIGHT_OUTPUT_DIR=/tmp/bookourspace-phase52c3-browser-results \
  npx playwright test e2e/device-compatibility.spec.ts \
  e2e/advertisement-fail-closed.spec.ts \
  e2e/homepage-page-errors.spec.ts --reporter=list
```

Result: **18 passed across Chromium, Firefox, and WebKit**. This included the repaired device target test, ad fail-closed test, homepage page-error regression, and all device compatibility checks.

### Movie fixtures

The generic `dev:local` server does not seed cinema screens. The existing local-only `supabase/tests/run_classes_ui_e2e.sh` was used because it creates a throwaway PostgreSQL cluster, applies the local schema/migrations, and seeds `scr-e2e-1` / `scr-e2e-hidden` before the movie browser tests.

Result:

```text
Classes: 7 passed
Movies: 2 passed
Venue: 9 passed
Restart persistence: 1 passed
ALL CLASSES UI CHECKS PASSED
```

No hosted data or production fixtures were used.

### Production-separation assertion

The existing implementation intentionally keeps development project refs in `src/server/supabaseProductionGuard.ts` and forbids duplicating them in `deploy/`. The test previously required the opposite. The test now verifies delegation to the shared guard and still verifies that a development target exits 2 with the expected blocking message.

## Regression commands

```text
npx tsc --noEmit
  PASS

npm test
  PASS — 552 total, 532 passed, 0 failed, 20 skipped

npx tsx --test tests/production-supabase-separation.test.mjs \
  tests/advertisement-api.test.mjs tests/advertisement-security.test.mjs
  PASS — 19 passed, 0 failed, 0 skipped

bash supabase/tests/run_advertisement_persistence.sh
  PASS — 1 passed

bash supabase/tests/run_session_revocation_two_instance.sh
  PASS — 1 passed

npm run build
  PASS; existing chunk-size advisory only

git diff --check
  PASS
```

## Remaining blockers

- A fresh full 549-test multi-engine run after the fixes was not repeated because the affected suites and dedicated seeded harness provided direct evidence while the full run takes over 30 minutes and the prior run already exposed unrelated failures. The prior full-run failures remain open, not passed.
- Firefox auth synchronization and WebKit dialog/focus/page-load behavior need separate, narrowly scoped stabilization and reruns.
- Generic full-suite movie tests need a documented fixture-seeding mode if they are expected to pass outside the dedicated Classes UI harness.
- Hosted project identity, hosted migration/RLS/grant evidence, backup/PITR, Auth/Storage recovery, deployment, and post-deploy evidence remain absent.

The production-readiness master tracker was verified at `docs/release/BOOKOURSPACE_PRODUCTION_READINESS_MASTER_AUDIT_20261130.md` and updated additively with this phase’s exact local evidence. Existing contents were preserved.

## Restrictions confirmation

No hosted access, hosted SQL or migrations, credentials, roles, grants, RLS changes, backups, deployments, production writes, payments, refunds, notifications, or live customer actions occurred.
