# BookOurSpace Phase 52C.1 — Browser Verification & Restore Rehearsal Report

Date: 2026-11-30
Repository: `/Users/aa/Downloads/bookourspace-react`
Branch: `feat/universal-gps-tracking`
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`

## Final verdict

Local verification gaps were closed where safe. The advertisement Chromium test passed, the homepage regression passed on rerun with tracing disabled, and the local backup/restore rehearsal passed. Production remains **NO-GO** and the LOGIN incident remains exactly **POSSIBLE WRITE — UNRESOLVED**.

## Repository identity and Git state

Initial state:

- Root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- 49 modified-ish, 0 staged, 54 untracked, 103 total status entries
- Complete initial `git status --short` was recorded in the task execution log and all entries were preserved.

Port investigation found:

- `127.0.0.1:4547`: PID 15391, `/Users/aa/Projects/bookourspace-final/server.ts`, started 2026-11-22. It was not terminated.
- A second unrelated local process occupied 4647. It was not terminated.
- A verified free ephemeral port was selected for a local server; the browser tests ultimately used the explicit external base URL `http://127.0.0.1:54692`.

Final observed state:

- 49 modified-ish, 0 staged, 55 untracked, 104 total status entries
- Existing `playwright.config.ts` modification was preserved and not attributed to this phase.
- The only file added by this phase is this report.

## Browser verification

The local server was started with `npm run dev:local`, a throwaway local PostgreSQL database, `VITE_ENABLE_DEMO_DATA=false`, synthetic local-only Supabase development configuration, and no hosted connection.

Commands and results:

```text
E2E_BASE_URL=http://127.0.0.1:54692 \
  npx playwright test e2e/advertisement-fail-closed.spec.ts \
  e2e/homepage-page-errors.spec.ts --project=chromium --reporter=list
  1 passed, 1 flaky due to Playwright trace-artifact ENOENT during cleanup

E2E_BASE_URL=http://127.0.0.1:54692 \
  npx playwright test e2e/homepage-page-errors.spec.ts \
  --project=chromium --trace=off --reporter=list
  1 passed
```

Advertisement browser evidence:

- `GET /api/ads` remained fail-closed when the ad store was unavailable.
- The test accepted only `503` or the explicitly supported configured-store `200` response.
- API responses set `Cache-Control: no-store`; the API contract test separately verifies this header.
- Homepage mounted and the “Open All Sections & Quick Menu” control was visible.
- No browser `pageerror` was observed by the advertisement test.

Homepage regression evidence:

- `/`, `/#pg`, `/#classes`, `/#services`, `/#stays`, `/#venues`, and `/#movies` remained interactive.
- The clean rerun passed with tracing disabled. The first run’s only failure was Playwright cleanup trying to open a missing trace artifact; it was not an application or browser page error.

Server/browser logs were captured in `/tmp/phase52c1-browser.log` and `/tmp/phase52c1-homepage-rerun.log` during this phase. The local server emitted normal startup output and no application error was observed for the passing tests.

## Disposable backup and restore rehearsal

Source database:

```text
postgresql://postgres@127.0.0.1:55440/bookourspace_dev?sslmode=disable
PostgreSQL 17.11 (Homebrew)
Source public tables: 125
Source public indexes: 420
```

Commands:

```text
pg_dump \
  postgresql://postgres@127.0.0.1:55440/bookourspace_dev?sslmode=disable \
  --format=custom --no-owner --no-privileges \
  --file=/tmp/bookourspace-phase52c1-restore.Wl15Vj/source.dump

initdb -D /tmp/bookourspace-phase52c1-restore3.UWrSbR/pgdata \
  -U postgres --auth=trust

pg_restore --exit-on-error --no-owner --no-privileges \
  -h 127.0.0.1 -p 55731 -U postgres -d bos_restore_check \
  /tmp/bookourspace-phase52c1-restore.Wl15Vj/source.dump
```

The first isolated cluster attempt hit the host’s shared-memory exhaustion caused by many existing local PostgreSQL clusters. A second attempt used the supported local `mmap` shared-memory settings and succeeded. The restore target was a separate database in a separate throwaway cluster. No hosted database was involved.

Post-restore verification:

```text
RESTORE=PASS
tables=125
indexes=420
constraints=943
functions=275
ad_campaigns=ad_campaigns
ad_audit=ad_campaign_audit
revocations=private.application_session_revocations
ad_indexes=6
ad_constraints=21
migration_markers=106
RESTORE_REHEARSAL=PASS
```

The dump was a database-level custom dump with `--no-owner --no-privileges`; global roles are not proven by this rehearsal. Local compatibility roles required by restored policies were created in the disposable target only. This proves local dump/restore of the selected database objects, not hosted PITR, Supabase Auth service recovery, Storage object bytes, Cloud Run recovery, or production recoverability.

## Regression verification

```text
npx tsc --noEmit
  PASS, exit 0

npx tsx --test \
  tests/advertisement-api.test.mjs \
  tests/advertisement-security.test.mjs \
  tests/advertisement-persistence.test.mjs \
  tests/session-revocation-two-instance.test.mjs
  10 total, 8 passed, 0 failed, 2 skipped
  Skips were PostgreSQL-backed tests in the direct Node invocation.

bash supabase/tests/run_advertisement_persistence.sh
  PASS; 1 test passed, 0 failed

bash supabase/tests/run_session_revocation_two_instance.sh
  PASS; 1 test passed, 0 failed

npm run build
  PASS, exit 0; existing chunk-size advisory only
```

The entire npm suite was not rerun in this phase and is not claimed here. The prior Phase 52C report recorded the full suite as 541 total, 521 passed, 0 failed, 20 skipped.

## Files changed

Added by this phase:

`docs/release/BOOKOURSPACE_PHASE52C1_BROWSER_RESTORE_VERIFICATION_REPORT.md`

No implementation, migration, Phase 51 code, database role/grant/RLS policy, credential, hosted resource, deployment, or production file was changed. Temporary databases, dump, logs, and restore clusters were created outside the repository. The local server started by this phase was stopped.

## Remaining blockers

- The full Chromium suite beyond the targeted advertisement and homepage regression tests was not run in this phase.
- The first homepage run exposed a Playwright trace-artifact cleanup defect; the application test passed on the trace-disabled rerun, but the harness artifact issue remains uninvestigated.
- Full Phase 51 HTTP two-instance/restart evidence remains separate from the repository-level two-instance test and was not altered.
- Hosted migration state, hosted roles/grants/RLS, production project identity, Cloud Run, hosted backup/PITR, Auth service recovery, and Storage-object recovery remain independently unverified.
- The existing port 4547 process remains running and was intentionally not terminated.

## Security and production confirmation

No hosted Supabase access or writes, hosted SQL/migrations, role/grant/RLS changes, credential rotation, deployment, production action, payment, email, or WhatsApp action occurred. The LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**. Production remains **NO-GO**.
