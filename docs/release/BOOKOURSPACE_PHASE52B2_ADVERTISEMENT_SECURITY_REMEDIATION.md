# BookOurSpace Phase 52B.2 — Advertisement Security Design Remediation

Date: 2026-11-30  
Mode: design only; no implementation authorized

## Final verdict

**DESIGN READY FOR APPROVAL**

This document resolves the Phase 52B.1 BLOCKER and HIGH findings at design level. It does not authorize code, SQL, migrations, role changes, hosted work, or production rollout. Production remains **NO-GO** and the incident remains exactly **POSSIBLE WRITE — UNRESOLVED**.

“Ready for approval” means the design is concrete enough for an owner approval gate; it is not evidence that the design has been implemented or verified.

## Repository identity and preserved state

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Before: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- After: 45 modified tracked entries, 41 untracked entries, 86 total status entries.

Only this new report was created. Existing files and reports were not modified. No application code, SQL, migration, database, hosted Supabase, production system, role, grant, RLS policy, credential, or Phase 51 session-revocation file was touched.

## Design boundary and existing-capability discipline

The checkout currently has browser-local advertisement state in `src/utils/adminEnterpriseStore.ts`, a generic admin-module persistence path, no dedicated advertisement repository, and no dedicated public advertisement endpoint. Those are current facts, not capabilities assumed by this design. The items below are proposed contracts for a future approval-gated implementation.

The existing signed-session and server-side active-admin authorization rules remain the authority. This design does not introduce client-selected roles, browser actor IDs, JSON/localStorage production fallback, or a new session mechanism.

## Corrected architecture

Use dedicated relational campaign, audit, and optional click-event tables with one server-only repository boundary. Expose a separate public projection with an explicit allowlist. Keep budget/spend, actor IDs, revisions, audit fields, and event metadata out of the public contract.

### Selected database execution model

The approved design choice is a dedicated server repository using a dedicated non-login application database role, named here as `bookourspace_ads_server` for design purposes only. It is not an existing role and must not be created without owner approval.

The repository obtains the current authenticated actor from the existing server session, independently verifies active admin authority using the existing authority path, and then performs parameterized SQL through this role. It never accepts actor ID, role, or audit timestamps from the browser.

RPCs are not required for the first implementation. If project constraints force RPCs, that is a design change requiring a new approval and must preserve every permission and actor-verification rule below.

### Exact permission matrix

The following is the target local/production permission contract, not a statement that it currently exists:

| Principal | `ad_campaigns` | `ad_campaign_audit` | `ad_click_events` | `ad_public_projection` | Function execution | Browser use |
|---|---|---|---|---|---|---|
| `anon` | no privileges | no privileges | no privileges | `SELECT` only on allowlisted columns | none | public read only through approved projection/API |
| `authenticated` | no privileges | no privileges | no privileges | `SELECT` only on allowlisted columns | none | public read only; admin writes use server API |
| `bookourspace_ads_server` | `SELECT`, `INSERT`, constrained `UPDATE`; no `DELETE` | `INSERT` only | `INSERT` only; no `SELECT` unless an approved admin report requires it | `SELECT` optional for repository reuse | none required | never exposed to browser |
| `service_role` | no additional ad-specific grant; never used by browser | no additional ad-specific grant | no additional ad-specific grant | no additional ad-specific grant | no additional ad-specific grant | never exposed |

`service_role` is an existing high-privilege Supabase concept, not a least-privilege design. The application must not rely on it for ad access. If the hosting platform cannot provide the dedicated role, implementation is blocked until the owner approves an alternative and its compensating controls. Direct base-table access for `anon` and `authenticated` remains denied even if a public view is granted.

The public projection must be a view or server query with an explicit column list, never `SELECT *`. Its columns are limited to: opaque public ID, placement, target section only when needed for rendering, headline, subheadline, CTA text, server-approved destination, approved image URL/reference, badge text, and safe display metadata. It excludes budgets, spend, actor IDs, revisions, audit fields, raw targeting attributes, event counts, internal notes, and database timestamps unless separately approved as display data.

If a view is used, revoke base-table privileges and grant only `SELECT` on the view to `anon` and `authenticated`; verify view security behavior locally. If the public API is server-only, the view need not be directly granted to browser roles, but its absence must be tested and the API must select the same explicit DTO.

## Authentication and authorization flow

1. Public read: the API accepts only bounded, allowlisted section/city context. It performs no mutation and returns the public DTO only.
2. Admin mutation: verify the existing signed application session; reject missing/invalid sessions with `401 UNAUTHORIZED_SESSION`.
3. Resolve the actor server-side from the session and current database-backed authority; do not trust request actor IDs or role fields.
4. Require active admin capability for the requested operation; require Super Admin capability for designated privileged operations.
5. Validate the body, lifecycle transition, targeting, dates, creative reference, and `expectedRevision`.
6. Execute one parameterized transaction through `bookourspace_ads_server`.
7. Write the server-derived actor and audit event in the same transaction as the campaign mutation.
8. Return only the operation-specific admin-safe projection. On database failure, return `503 AD_STORE_UNAVAILABLE` and make no local/browser fallback.

## Explicit Admin versus Super Admin capability matrix

This is a proposed capability contract; it does not claim the current repository already has these ad capabilities.

| Operation | Admin | Super Admin | Customer/anonymous |
|---|---:|---:|---:|
| Read public projection | Yes | Yes | Yes |
| Read admin campaign fields | Yes | Yes | No |
| Create draft | Yes | Yes | No |
| Edit own/assigned campaign | Yes, if assignment model is approved | Yes | No |
| Publish/pause/resume | Yes, subject to approved policy | Yes | No |
| Archive/restore | No by default; owner must approve if needed | Yes | No |
| Modify budget/spend fields | No | Only if separately approved | No |
| Read audit events | No by default | Yes, read-only | No |
| Read raw click events | No | Only if separately approved and privacy-reviewed | No |
| Delete campaign/audit/event rows | No | No through normal API; retention job only | No |
| Change ad policy, grants, retention, or roles | No | No through ad API; deployment owner only | No |

The first implementation should make ordinary admins unable to archive/restore, access budgets/spend, or read raw events unless a separate owner approval changes this matrix. All operations require the fresh server-side active-admin check; a client role selector or stale JWT claim cannot elevate access.

## Campaign schema and invariants

Proposed `ad_campaigns` fields are the Phase 52B fields: UUID, advertiser display name, allowlisted placement/section/audience, normalized optional city, creative/text fields, approved `image_ref`, approved CTA target, UTC `start_at`/`end_at`, status, revision, server actor IDs, and server timestamps. The row must enforce `end_at > start_at`, bounded text/payload sizes, allowlisted enums, and immutable creation metadata.

Budgets/spend, if approved, belong in admin-only columns or a separate protected table and never in the public projection. Impressions and conversions are deferred; no row is allowed to initialize fabricated counts.

## Public API contract

`GET /api/ads?section=<allowlisted>&city=<normalized>&audience=<non-sensitive-class>`

Success: `200 { ok: true, campaigns: PublicCampaign[] }`, bounded and deterministically ordered. The server requires `status = 'published'`, `start_at <= now()`, `now() < end_at`, valid targeting, and approved creative. It returns no internal audience, budget, spend, actor, revision, audit, or event data.

Unavailable: `503 { ok: false, error: 'ADS_UNAVAILABLE' }`. No localStorage, JSON, stale browser list, or fabricated response is used.

The public identifier is a UUID/opaque value, not a sequential database key. Response shape, result cap, and error behavior are uniform enough not to disclose campaign existence beyond the approved public projection.

## Admin API contract

- `GET /api/admin/ads` — bounded admin-safe list; deterministic ordering; no raw secrets/events.
- `POST /api/admin/ads` — creates `draft`; actor and timestamps are server-derived.
- `PATCH /api/admin/ads/:id` with `{ expectedRevision, ...approvedMutableFields }` — edits allowed fields only.
- `POST /api/admin/ads/:id/publish` with `{ expectedRevision }`.
- `POST /api/admin/ads/:id/pause` with `{ expectedRevision }`.
- `POST /api/admin/ads/:id/archive` with `{ expectedRevision }` — Super Admin only in the first release.
- `POST /api/admin/ads/:id/restore` with `{ expectedRevision }` — Super Admin only; restores to draft.
- `POST /api/ads/:id/click` — optional click event; no customer-visible counter mutation.

Success mutation: `200 { ok: true, campaign: AdminCampaign, revision }`.

Stable errors: `401 UNAUTHORIZED_SESSION`, `403 ADMIN_REQUIRED`, `403 SUPER_ADMIN_REQUIRED`, `404 CAMPAIGN_NOT_FOUND`, `409 REVISION_CONFLICT`, `409 INVALID_LIFECYCLE_TRANSITION`, `422 CAMPAIGN_VALIDATION_FAILED`, `422 TARGETING_INVALID`, `422 CREATIVE_REFERENCE_INVALID`, `429 CLICK_RATE_LIMITED`, and `503 AD_STORE_UNAVAILABLE`.

## Lifecycle, idempotency, expiry, and timezone

### State transitions

```text
draft -> published | archived
published -> paused | archived
paused -> published | archived
archived -> draft
```

Restore always returns `draft`; it never silently republishes. Publish/resume require a future `end_at`, valid creative, valid targeting, and all server validations. A campaign whose end instant has passed is not publicly eligible regardless of stored status.

### Exact repeated-request rule

Every mutation carries `expectedRevision`. The server performs an atomic conditional update. A successful mutation increments revision once. A request repeating the same operation with the already-current state and a stale revision returns `409 REVISION_CONFLICT` with no write; it is not treated as a second success. A request with the current revision that would make no state change returns `409 INVALID_LIFECYCLE_TRANSITION` with no write. This gives clients an explicit reload/reconcile path and prevents duplicate transitions.

### Expiry and timezone

The first release uses query-only expiry: no `expired` status and no background expiry job. Store UTC instants. Admin input must include an explicit product timezone, be converted once to UTC by the server, and be returned with the canonical UTC values. `end_at` is exclusive. Publish/resume rejects an end instant at or before server `now()`.

### Concurrency

All edits and transitions use `UPDATE ... WHERE id = $1 AND revision = $2`, increment revision atomically, and write audit data in the same transaction. Exactly one concurrent writer can succeed for a revision; all others receive `409 REVISION_CONFLICT`.

## Click tracking and privacy boundary

Click tracking is disabled unless separately approved. If approved:

- The server verifies the campaign is currently public and active before insertion.
- The browser may supply only the opaque campaign ID and a bounded idempotency key.
- The server derives event time, campaign validity, request metadata, and rate-limit identity. A browser-supplied fingerprint is never authoritative.
- Rate-limit keys are derived from privacy-approved server-observed network/session/device signals, with documented retention and coarse handling. Raw IP/user-agent storage is prohibited unless separately approved.
- The event table has a unique constraint on `(campaign_id, server_window, idempotency_key_hash)`; duplicate retries return the original logical result without another event.
- Per-source, per-campaign, and global limits are enforced before insertion and again in the transaction where needed. Excess returns `429 CLICK_RATE_LIMITED`.
- Replay protection uses bounded idempotency-key lifetime, server acceptance time, and optional signed short-lived click intents if stronger protection is required. Old/reused keys do not create new events.
- Events are never returned to public callers. Customer responses contain no click/impression/conversion totals.

Impressions and conversions remain out of scope until separately approved measurement, consent, deduplication, attribution, and retention rules exist. No fabricated values may be migrated from `localStorage`.

## Creative and targeting controls

- `image_ref` must point to an approved storage bucket/object namespace owned by the campaign service; data URLs, arbitrary inline media, unsafe schemes, embedded credentials, and unapproved hosts are rejected.
- Image size, dimensions, MIME type, and text lengths are bounded server-side.
- CTA targets must be approved internal routes/queries or allowlisted HTTPS origins; `javascript:`, `data:`, `file:`, userinfo-bearing, and unapproved external targets are rejected.
- Placement, section, audience, and city are server-validated enums/normalized keys.
- Audience is non-sensitive and must not be inferred from protected attributes. City context is coarse/explicitly supplied or approved account context.

## Expand/contract migration and rollback

1. **Expand:** create additive tables/indexes/constraints and deny all public access by default. No application path reads or writes them.
2. **Repository compatibility:** deploy a disabled server repository and contract tests. Existing local ad state remains untouched and is not auto-imported.
3. **Dual-read preparation:** add a feature flag that can read only the new public projection; keep the flag off until local disposable PostgreSQL and authorization tests pass.
4. **Controlled write enablement:** enable admin writes only after two-browser, restart, concurrency, outage, and unauthorized-role tests pass. All writes go to PostgreSQL; no production localStorage/JSON fallback.
5. **Read cutover:** enable customer reads from the projection. Do not silently merge local browser campaigns.
6. **Contraction:** only after an owner-approved retention/migration decision, remove obsolete ad UI persistence. No destructive cleanup is part of the first rollout.

Rollback is feature-flag disablement plus code rollback while retaining the new tables and data. The previous application must remain compatible because it never receives the new routes or is required to parse new rows. If writes have begun, do not delete or overwrite campaign data; preserve it for forward recovery or an explicitly approved export. A schema rollback that drops data is prohibited.

## Finding-by-finding resolution

| Review finding | Status | Resolution |
|---|---|---|
| BLOCKER-1 database boundary | **RESOLVED** | One dedicated non-login server role/repository selected; exact role matrix and no-browser `service_role` rule defined. |
| BLOCKER-2 public projection/context | **RESOLVED** | Explicit DTO, opaque ID, bounded context, no sensitive audience/internal fields, uniform behavior defined. |
| BLOCKER-3 click anti-abuse | **RESOLVED** | Server-derived identity, hashed scoped idempotency, rate limits, replay window, privacy boundary, and atomic insertion defined. |
| HIGH-1 lifecycle idempotency | **RESOLVED** | Every mutation requires revision; repeated stale/current requests have explicit no-write outcomes. |
| HIGH-2 status/expiry contradiction | **RESOLVED** | Query-only expiry, UTC instants, exclusive end, no expired state/job in first release. |
| HIGH-3 admin/Super Admin | **RESOLVED** | Explicit capability matrix and fresh authority check defined. |
| HIGH-4 creative/CTA | **RESOLVED** | Storage ownership, URL allowlist, size/MIME/route controls defined. |
| HIGH-5 rollback compatibility | **RESOLVED** | Expand/contract, feature flags, retained data, and no destructive rollback defined. |
| MEDIUM-1 pagination/cache | **RESOLVED** | Bounded deterministic responses and explicit no-cache-until-approved policy defined. |
| MEDIUM-2 audit/retention | **PARTIALLY RESOLVED** | Required audit fields and append-only boundary defined; exact retention period still requires owner approval. |
| MEDIUM-3 public outage | **RESOLVED** | Explicit `503 ADS_UNAVAILABLE`, no stale/local fallback selected. |
| LOW-1 identifier enumeration | **RESOLVED** | Opaque UUIDs, bounded responses, and uniform behavior selected. |
| LOW-2 metric semantics | **RESOLVED** | Impressions/conversions deferred; clicks are never presented as those metrics. |

## Required tests before implementation approval is consumed

### Permissions and authorization

- Prove `anon` and `authenticated` cannot select/insert/update/delete base campaign, audit, or click tables.
- Prove they can see only the explicit public projection and no hidden columns.
- Prove the dedicated server role cannot delete campaigns, audit rows, or click events.
- Prove the existing `service_role` secret is never shipped to the browser and is not required by the repository.
- Test anonymous, customer, ordinary admin, Super Admin, forged actor ID, forged role, stale authority, and revoked-session requests.
- Test ordinary admin rejection for archive/restore, budget/spend, raw audit, and raw event operations.

### Public visibility and validation

- Draft, paused, archived, future, expired, wrong-section, wrong-city, and wrong-audience campaigns are absent.
- Published campaigns expose only the DTO allowlist.
- Date boundary tests prove inclusive start and exclusive end in UTC.
- Invalid enums, unsafe URLs, data URLs, oversized creative/text, and unowned storage references fail closed.

### Lifecycle and concurrency

- Every legal transition succeeds once and increments revision once.
- Illegal transitions return stable `409` without writes.
- Repeated stale/current transition requests do not duplicate state or audit events.
- Concurrent same-revision edits produce exactly one success and one `409 REVISION_CONFLICT`.
- Restore produces draft and never public visibility directly.

### Click abuse and privacy

- A valid active click inserts one event.
- Replayed idempotency keys insert no duplicate event.
- Old, malformed, cross-campaign, and over-limit keys fail without event creation.
- Distinct keys from one source hit the rate limit.
- Public responses never expose event counts, raw IP, user agent, actor, or idempotency data.
- No impression or conversion row/value is fabricated.

### Persistence and failure

- Two independent browser contexts read the same campaign after admin mutation.
- State survives a server restart.
- Database outage returns the documented `503` and never reads localStorage/JSON in production mode.
- Expand/contract flags keep the old application safe before and during cutover.
- Audit and campaign mutation commit atomically or both roll back.

Evidence must remain separated into local unit tests, local API tests, disposable PostgreSQL tests, browser E2E, hosted verification, and production verification. No hosted or production claim may be made from local evidence.

## Remaining approval decisions

The design is ready to present for owner approval, but these choices must be recorded before implementation:

1. Approve creation of the proposed dedicated non-login server role and the exact deployment mechanism.
2. Approve the public projection exposure model: server-only API query versus explicitly granted projection view.
3. Approve ordinary-admin archive/restore policy, campaign assignment policy, and Super Admin-only operations.
4. Approve whether click tracking is enabled at all, plus privacy-approved server signals, retention, and rate-limit values.
5. Approve audit and click-event retention/deletion periods.
6. Approve public outage monitoring and alerting for `ADS_UNAVAILABLE`.
7. Approve storage bucket/object ownership and CTA allowlisted origins.
8. Approve the expand/contract feature-flag rollout and disposable-local evidence gate.

## Production readiness

**PRODUCTION NO-GO.** The review findings are resolved at design level, but there is no implementation, disposable PostgreSQL execution, hosted verification, or production verification. The incident remains **POSSIBLE WRITE — UNRESOLVED**.
