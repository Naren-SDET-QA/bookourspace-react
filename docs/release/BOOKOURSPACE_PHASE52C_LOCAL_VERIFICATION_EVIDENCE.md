# BookOurSpace Phase 52C — Local verification evidence (2026-11-30)

This run finished local verification only. Production remains **NO-GO**. Hosted writes remain **WITHHELD**. Mumbai `obkfgxjzlscungkhbyvq` is the development project, not a production target.

## Phase 52B.9

- Verification file: `docs/release/BOOKOURSPACE_PHASE52B9_VERIFICATION_20261130.md`
- Register stamp: `docs/release/BOOKOURSPACE_PHASE52B4_OWNER_DECISION_REGISTER.md`
- Decisions **16 / 16 APPROVED**, including 6 campaign-only Super Admin, 7 no clicks/impressions/conversions, 8 no click tracking, 11 strict `expectedRevision` / 409

The original Phase 52B.9 snapshot still says “Phase 52C not implemented”. That implementation claim is superseded by this file and the Phase 52C implementation report.

## Local results from this run

| Check | Result |
|---|---|
| Advertisement API + security unit tests | **PASS** (8/8), including ordinary-admin restore `403 SUPER_ADMIN_REQUIRED` |
| Advertisement disposable PostgreSQL persistence | **PASS** (`run_advertisement_persistence.sh`) |
| Session-revocation two-instance | **PASS** (`run_session_revocation_two_instance.sh`) |
| Local backup/restore rehearsal (throwaway cluster, no hosted access) | **PASS** — baseline + 86 migrations, dump SHA-256 `5a9991fc1fed48d3446a549d1d1d005703363a63f0453207e52c269037dc7b0b`, restored catalog match, RLS 94/94, privacy assertions verified |
| Hosted backup schedule / PITR | **BLOCKED** (no project-management access in this run) |
| Fail-closed Playwright on isolated server `:4588` (no listings DB) | **PASS** — `GET /api/ads` **503**, homepage shell up, no page errors |
| Full-stack `npm run dev:local` on `:3000` | **PASS** — listener up; `/health/live` 200; `/api/health` 200; `GET /api/ads` **200** empty list after applying local `20261129100000` and `20261130120000` to loopback `bookourspace_dev` |
| Playwright fail-closed against `:3000` | **PASS** (ads store available → 200; homepage still up) |
| Chromium marketplace routes without page errors | **PASS** (`e2e/homepage-page-errors.spec.ts` on `/`, `#pg`, `#classes`, `#services`, `#stays`, `#venues`, `#movies`) |
| Super Admin restore-to-draft (API + persistence) | **PASS** — archive → `archived`; restore → `draft`; stale restore → **409 `REVISION_CONFLICT`** |
| Super Admin restore-to-draft (Chromium Admin UI on `:3000`) | **PASS** (`e2e/advertisement-restore.spec.ts`) — archived card shows Restore to Draft, hides Publish; after click the card is draft |

Previous Playwright failure and the killed full-stack task from the earlier session are **not** counted.

## Fixes in this run

- Playwright `webServer` timeout raised to 300s (first-time disposable cluster + 86 migrations can exceed 120s).
- Fail-closed spec waits 30s for the lazy ads strip and also asserts `GET /api/ads` is 200 or 503.
- API test now denies ordinary-admin restore with 403.
- Admin campaign cards expose `data-testid="ad-campaign-<id>"` so restore UI can be targeted without matching sibling cards.

## Still withheld / remaining production blockers

- No `DROP`/`NOLOGIN` of `cli_login_postgres`
- No database or consumer-secret rotation
- No hosted apply of `20261129100000` or `20261130120000`
- No production Supabase project identified
- No Cloud Run production project/service configured or deployed
- No hosted encrypted backup / restore / PITR evidence from this run
- No production payment, email, RLS two-account, or production E2E evidence

**Verdict: local Phase 52C verification PASS. Production NO-GO.**
