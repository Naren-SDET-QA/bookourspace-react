# BookOurSpace Phase 52B.9 — Verification (2026-11-30)

Scope: confirm the owner design register, the four previously blocked decisions, and that local Phase 52C implementation is recorded. This document does **not** authorize hosted writes, migrations, credential rotation, Cloud Run deploy, or production GO.

## Verdict

| Gate | Result |
|---|---|
| Owner decisions 1–16 | **16 / 16 APPROVED** |
| Decision 6 | Campaign-only Super Admin permissions (archive/restore + approved audit; no roles/grants/credentials through the ad API) |
| Decision 7 | No clicks, impressions, or conversions in the initial release |
| Decision 8 | No click tracking in the initial release |
| Decision 11 | Strict `expectedRevision`; stale edits return `409 REVISION_CONFLICT` |
| Phase 52B.4 register | Present and complete (`docs/release/BOOKOURSPACE_PHASE52B4_OWNER_DECISION_REGISTER.md`) |
| Phase 52B.9 original record | Present (`docs/release/BOOKOURSPACE_PHASE52B9_FINAL_BLOCKED_DECISIONS.md`) — historical snapshot that still says “Phase 52C not implemented”; this verification supersedes that implementation claim |
| Phase 52C local implementation | Recorded (`docs/release/BOOKOURSPACE_PHASE52C_ADVERTISEMENT_IMPLEMENTATION_REPORT.md`) |
| Production | **NO-GO** |
| Hosted writes | **WITHHELD** — each action still needs its own owner yes |

## Design register (all 16)

The Phase 52B.4 register records explicit owner confirmation for every decision. Binding initial-release options:

| # | Binding option |
|---|---|
| 1 | Dedicated `ad_campaigns` + `ad_campaign_audit` |
| 2 | NOLOGIN `bookourspace_ads_server` |
| 3 | Server `GET /api/ads` public DTO |
| 4 | No `anon` / `authenticated` base-table privileges |
| 5 | Ordinary Admin: create / edit / publish / pause |
| 6 | Super Admin: campaign-only archive / restore / approved audit |
| 7 | Defer clicks, impressions, and conversions |
| 8 | No click tracking |
| 9 | Query-only UTC expiry, exclusive `end_at` |
| 10 | Archive → restore to draft |
| 11 | Strict `expectedRevision` / 409 |
| 12 | Allowlisted creative and CTA |
| 13 | Fail closed `503 AD_STORE_UNAVAILABLE` |
| 14 | Archive only; no API hard delete |
| 15 | Additive migration; production enablement gated |
| 16 | Local evidence first; hosted evidence separate |

The original Phase 52B.9 file remains the design-approval snapshot. It must not be read as the current implementation status.

## Implementation vs hosted

Local Phase 52C files exist in this tree (migration `20261130120000`, repository, API, client, Admin restore UI, tests, Playwright fail-closed spec). Session-revocation local hardening exists (`20261129100000` plus two-instance harness).

Those files are **not** applied on hosted Mumbai `obkfgxjzlscungkhbyvq` (development project). Hosted ads role/tables and `private.application_session_revocations` were reported absent. Mumbai is **not** a production target.

## LOGIN incident (read-only evidence, no cleanup)

Catalog evidence (development project, not production):

- Role `cli_login_postgres` exists
- `LOGIN` still true
- `rolvaliduntil` in the past (expired)
- 0 table grants, 0 `pg_shdepend`, 0 sessions
- Member of `postgres` (grantor `supabase_admin`)

Status for this verification: **CONFIRMED CATALOG OBJECT, CURRENTLY EXPIRED**. Cleanup, `DROP`/`NOLOGIN`, and credential rotation remain **WITHHELD** until separately authorized.

Distinct from the earlier Gate L/R2 pooler-password leak, which is still **OPEN** for rotation.

## What this verification does not do

- Apply `20261129100000` or `20261130120000` anywhere hosted
- Rotate database or consumer secrets
- Create or identify a production Supabase project
- Deploy Cloud Run
- Claim production GO

Production remains **NO-GO**. Next local work is Phase 52C verification (Playwright, full-stack server, persistence, API auth, restore behavior, local backup rehearsal, two-instance session revocation).
