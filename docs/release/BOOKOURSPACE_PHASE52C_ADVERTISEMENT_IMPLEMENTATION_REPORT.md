# BookOurSpace Phase 52C — Advertisement Persistence Implementation

Date: 2026-11-30
Scope: local/disposable implementation of the Phase 52B design after the owner request to make the application production-ready.

## Owner decisions applied

The owner request “fix all make it ready for prod” is treated as approval of the Phase 52B.4 recommended options for **local implementation only**:

| # | Decision | Applied option |
|---|---|---|
| 1 | Storage model | Dedicated `ad_campaigns` + `ad_campaign_audit` |
| 2 | Database identity | NOLOGIN `bookourspace_ads_server` (no LOGIN role) |
| 3 | Customer read path | Server `GET /api/ads` public DTO |
| 4 | Base-table access | No `anon`/`authenticated` table privileges |
| 5 | Ordinary Admin | Create/edit/publish/pause |
| 6 | Super Admin | Archive/restore and audit read |
| 7 | Click tracking | Deferred |
| 8 | Click abuse identity | Not implemented (clicks deferred) |
| 9 | Expiry | Query-only UTC, exclusive `end_at` |
| 10 | Restoration | Archive → draft |
| 11 | Concurrency | `expectedRevision` / `409 REVISION_CONFLICT` |
| 12 | Creative/CTA | Storage refs, `/assets/`, Unsplash HTTPS, internal routes |
| 13 | Outage | `503 AD_STORE_UNAVAILABLE`, no localStorage fallback |
| 14 | Retention | Archive only; no API hard delete; no auto-purge |
| 15 | Rollout | Additive migration + server API; production enablement still gated |
| 16 | Evidence | Unit, API contract, disposable PostgreSQL persistence, Chromium fail-closed homepage; hosted remaining separate |

## Not authorized by this phase

- Hosted Mumbai apply of `20261130120000_advertisement_campaigns.sql`
- Production Cloud Run deploy
- Changing the LOGIN incident status
- Enabling click/impression/conversion collection
- Creating any PostgreSQL LOGIN role

## Files

- `supabase/migrations/20261130120000_advertisement_campaigns.sql`
- `src/server/advertisementValidation.ts`
- `src/server/advertisementRepository.ts`
- `src/server/advertisementApi.ts`
- `src/lib/advertisementClient.ts`
- `src/components/AdminDashboard.tsx`
- `src/components/LiveSponsoredAdsStrip.tsx`
- `tests/advertisement-security.test.mjs`
- `tests/advertisement-api.test.mjs`
- `tests/advertisement-persistence.test.mjs`
- `supabase/tests/run_advertisement_persistence.sh`
- `e2e/advertisement-fail-closed.spec.ts`

Admin restore: Super Admin **Restore to Draft** is wired; archive is no longer mapped to paused in the client DTO. Publish is hidden for archived campaigns.

## Local verification (2026-11-30)

See `docs/release/BOOKOURSPACE_PHASE52C_LOCAL_VERIFICATION_EVIDENCE.md`. Local Playwright fail-closed, full-stack `:3000`, persistence, API auth, restore-to-draft UI, two-instance session revocation, and disposable backup/restore rehearsal **PASS**. Hosted writes remain withheld. Production remains **NO-GO**.
