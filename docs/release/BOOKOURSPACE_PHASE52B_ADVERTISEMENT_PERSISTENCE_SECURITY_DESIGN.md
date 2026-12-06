# BookOurSpace Phase 52B — Advertisement Persistence Security Design

Date: 2026-11-30  
Mode: read-only design; no implementation authorized

## Final verdict

**DESIGN COMPLETED — AWAITING OWNER APPROVAL**

Production remains **NO-GO**. The incident status remains exactly **POSSIBLE WRITE — UNRESOLVED**.

## Preflight and preserved state

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Phase 52 preflight: present and read.
- Phase 52A report: present and read.
- Status baseline before this phase: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- Status after this phase: 45 modified tracked entries, 41 untracked entries, 86 total status entries.

Only this new report was created. No existing file was modified. No database was started, SQL was executed, migration was created/applied, hosted Supabase or production was accessed, roles/grants/RLS were changed, or linked Supabase CLI command was run.

## Current architecture audit

The current `AdminAdCampaign` model lives in `src/utils/adminEnterpriseStore.ts`. Campaigns are stored under `bos_admin_ads_v3` in browser `localStorage`; `saveToStorage()` makes a fire-and-forget `PUT /api/admin/modules/:moduleKey` attempt, but reads remain local and failures are ignored. `AdminDashboard.tsx` creates, edits, publishes/pauses, and deletes local records. `LiveSponsoredAdsStrip.tsx` reads local records, filters only local `published` state and section, and records clicks by incrementing local counters.

The existing server surface is generic `/api/admin/modules` backed by `platform_admin_module_settings` when PostgreSQL is configured, with a JSON compatibility path otherwise. Existing controls include signed session checks, server-side admin authority checks for the PostgreSQL repository, RLS, revocation of direct `anon`/`authenticated` table access, and an admin-only settings policy. These controls do not establish an advertisement-specific public projection, lifecycle, targeting, metrics, or column-level contract. RLS is not a substitute for a public column projection.

There is currently no dedicated ad repository, customer ad-read endpoint, server-enforced date/audience/city/placement filtering, archive state, truthful event ledger, or ad-specific concurrency contract.

## Proposed architecture

Use a dedicated relational `public.ad_campaigns` table plus server-only repositories and explicit public/admin projections. Do not place campaign budgets, spend, actor IDs, audit data, or raw admin payloads in a customer-readable JSON document.

### Proposed schema

Exact names remain approval-gated, but the minimum relational shape is:

```text
ad_campaigns
  id uuid primary key
  advertiser_name text not null
  placement text not null          -- allowlisted placement enum
  target_section text not null     -- allowlisted section enum
  target_city text null            -- normalized city key, not free-form query logic
  target_audience text not null    -- allowlisted audience enum
  headline text not null
  subheadline text not null
  cta_text text not null
  cta_url_or_query text not null   -- validated internal route/query or approved HTTPS URL
  image_ref text not null          -- approved storage reference, never arbitrary data URL
  badge_text text null
  start_at timestamptz not null
  end_at timestamptz not null
  status text not null              -- draft/published/paused/archived
  revision bigint not null default 1
  created_by uuid not null
  updated_by uuid not null
  created_at timestamptz not null default now()
  updated_at timestamptz not null default now()
  published_at timestamptz null
  archived_at timestamptz null
  check (end_at > start_at)
```

Budgets and spend should be separate admin-only fields/table only if an approved business requirement exists; they must never appear in the public projection. Internal audit events should be separate and server-generated. Do not store fabricated impressions or conversions on the campaign row.

Required indexes:

- `(status, start_at, end_at)` for publication-window reads;
- `(target_section, target_city, target_audience)` for targeting;
- `(updated_at)` for admin ordering;
- unique or primary-key `id`; and
- event-specific idempotency/rate-limit indexes if click tracking is approved.

### Public customer projection

Expose a server-owned `GET /api/ads` projection containing only: campaign ID or opaque public key, placement, section, safe audience label if needed for rendering, headline, subheadline, CTA text, approved CTA destination, approved image URL/reference, badge text, and targeting-safe display metadata. Never expose budgets, spend, actor IDs, internal notes, revisions, audit fields, or raw database rows.

The query must require `status = 'published'`, `now() >= start_at`, `now() < end_at`, approved placement/section/audience values, and the request's normalized section/city/audience context. It must exclude paused, archived, draft, invalid, and expired campaigns. The endpoint is anonymous/customer-readable and contains no mutation capability.

### Admin operations

Admin endpoints should be separate from the public projection:

- `GET /api/admin/ads` — full admin-safe fields, excluding secrets and raw credentials.
- `POST /api/admin/ads` — create draft; server derives actor from the authenticated session.
- `PATCH /api/admin/ads/:id` — edit draft or approved mutable fields with `expectedRevision`.
- `POST /api/admin/ads/:id/publish` — publish after full validation.
- `POST /api/admin/ads/:id/pause` — pause.
- `POST /api/admin/ads/:id/archive` — archive; no hard delete in the normal lifecycle.
- `POST /api/admin/ads/:id/restore` — restore to draft, requiring revalidation.
- `POST /api/ads/:id/click` — optional public click event, only if metrics are approved.

Every admin operation must authenticate the application session, perform a fresh active-admin check server-side, and derive `created_by`/`updated_by` from verified claims and database authority. Browser-supplied actor IDs, roles, spend, status transitions, revision values, and audit timestamps are ignored or rejected.

Super Admin separation is preserved: ordinary admins receive only the approved ad-management capability; Super Admin-only operations, if any, must use the existing stronger server authorization contract and must not be inferred from a client role selector.

### Request and response contracts

Successful mutation responses should return `{ ok: true, campaign: <admin-safe projection>, revision }`. Public reads return `{ ok: true, campaigns: <public projection[]> }` with `Cache-Control: no-store` until cache semantics are approved.

Recommended stable errors:

- `401 UNAUTHORIZED_SESSION`
- `403 ADMIN_REQUIRED` or `403 SUPER_ADMIN_REQUIRED`
- `404 CAMPAIGN_NOT_FOUND`
- `409 REVISION_CONFLICT`
- `409 INVALID_LIFECYCLE_TRANSITION`
- `422 CAMPAIGN_VALIDATION_FAILED`
- `422 TARGETING_INVALID`
- `422 CREATIVE_REFERENCE_INVALID`
- `429 CLICK_RATE_LIMITED`
- `503 AD_STORE_UNAVAILABLE`

The server must fail closed for admin mutations and must not fall back to browser `localStorage` or a JSON store in production. A public read outage should return a controlled error/empty unavailable state according to an owner-approved availability policy; it must never fabricate campaigns or metrics.

### Lifecycle and validation

Allowed transitions:

```text
draft -> published | archived
published -> paused | archived
paused -> published | archived
archived -> draft
```

Publish requires non-empty approved creative, safe CTA, valid placement/section/audience, normalized targeting, and `end_at > start_at`. Date comparisons use UTC instants with an explicit product timezone policy for admin entry. Expiration is query-enforced; an optional bounded job may mark rows expired only if that state is separately approved. Restore never silently republishes; it returns to draft.

Use `expectedRevision` on edits and transitions. Update with `where id = $1 and revision = $2`, incrementing revision atomically. A zero-row update returns `409 REVISION_CONFLICT`, requiring reload and explicit user choice.

### Click tracking and truthful metrics

Click tracking is approval-gated. If enabled, accept only a public campaign identifier, server timestamp, request fingerprint/rate-limit key, and optional opaque request ID. Verify that the campaign is currently public and active before recording. Apply per-IP/device/session and campaign limits, bounded payloads, and a uniqueness/idempotency key for duplicate request IDs. Store events separately with retention and access controls; do not increment a client-visible counter optimistically.

Impressions must not be fabricated. Only a separately designed server-observed delivery event, with explicit deduplication and measurement semantics, may create an impression. Conversions require a separately approved attribution contract and must never be inferred from clicks or local UI state.

## Database security proposal

Create a new migration only after owner approval. Enable RLS on campaign and event tables. Revoke direct table privileges from `anon` and `authenticated`. Prefer a server-only database role/repository or narrowly scoped, `SECURITY DEFINER` RPCs with fixed `search_path`, strict argument validation, and no caller-controlled actor identity.

Public access should be limited to a narrowly scoped projection function/view or server repository query returning approved columns. Admin reads/writes should be server-mediated and require an active admin check. Audit rows should be append-only and inaccessible to public roles. If a public view is used, revoke base-table access and grant only the view/function contract; verify that view security semantics do not expose hidden columns.

Retention must be approved separately: campaign records should be archived rather than deleted by default; audit records need an explicit retention period; click events need an explicit privacy, aggregation, and deletion policy. No retention period is assumed here.

Rollback is additive: deploy code behind a disabled feature flag, apply the approved migration, backfill no data without a separate approval, verify role/RLS behavior locally, then enable reads. Rollback disables the feature and reverts application code only after confirming no new data contract is orphaned. Do not drop tables or revoke production access as an emergency shortcut.

## Required test plan

### Authorization and privacy

- Anonymous users can read only the public projection.
- Customers can read only published, active, targeted fields.
- Anonymous/customers cannot create, edit, publish, pause, archive, restore, read admin rows, budgets, spend, actor IDs, revisions, or audit data.
- Admins can perform approved lifecycle actions only after fresh server-side active-admin verification.
- Forged actor IDs, roles, session claims, and browser-supplied audit fields are ignored/rejected.
- Super Admin-only actions remain unavailable to ordinary admins.
- Direct `anon`/`authenticated` table reads and writes fail under RLS/grants.

### Lifecycle and targeting

- Draft, published, paused, archived, restored, and expired campaigns have the exact visibility expected.
- Start/end boundaries, UTC/timezone normalization, invalid dates, and expired rows are tested.
- Placement, section, audience, city, creative, CTA, and payload-size validation is server-enforced.
- Customer visibility changes are observed after admin changes from a separate browser/device context.

### Concurrency and persistence

- Two admins editing the same revision produce one success and one `409 REVISION_CONFLICT`.
- Two browsers and a restart read the same durable campaign state.
- Repeated lifecycle requests are either idempotent or return the documented conflict without corrupting state.
- Database outage fails closed for admin writes and does not use localStorage/JSON fallback in production.

### Clicks and metrics

- Clicks are accepted only for currently public campaigns.
- Duplicate request IDs are recorded once.
- Rate limits apply per approved key and return `429` without creating extra events.
- No fabricated impressions or conversions appear in rows, responses, or UI.
- Event retention and privacy controls are tested after owner approval.

### Evidence classification

Future evidence must be reported separately as local unit tests, local API tests, disposable PostgreSQL tests, browser E2E, hosted verification, and production verification. Local evidence must never be presented as hosted or production evidence.

## Approval requirements before implementation

Owner approval is required for all of the following:

1. Dedicated relational schema versus extending the generic module-settings JSON path. This design recommends dedicated relational tables.
2. Exact campaign fields, allowed enum values, public projection fields, creative storage/bucket policy, and CTA URL policy.
3. Lifecycle semantics, archive/restore behavior, timezone policy, and whether expiration is query-only or stateful.
4. Whether clicks, impressions, or conversions are collected; rate-limit identity; idempotency key; event retention; privacy and deletion policy.
5. Ordinary-admin versus Super Admin capabilities and audit requirements.
6. Database role, RLS, grant, RPC/view, migration, rollback, and production outage semantics.
7. Availability behavior for public reads when PostgreSQL is unavailable.

Until these approvals exist, no code, migration, SQL, role, grant, RLS, hosted, or production action is authorized.

## Unresolved risks

- Current advertisements remain browser-local and are not cross-device durable.
- The generic module-settings path has broader JSON payload exposure and is not a sufficient public ad projection by itself.
- Existing local counters include fabricated impressions and local click increments; they must not be migrated as truthful analytics.
- Creative references and CTA destinations require server-side validation and ownership rules.
- Hosted schema/grants/RLS parity and production behavior are unverified.

## Production readiness

**PRODUCTION NO-GO.** This report is a design proposal only. It does not authorize implementation or establish hosted/production evidence.
