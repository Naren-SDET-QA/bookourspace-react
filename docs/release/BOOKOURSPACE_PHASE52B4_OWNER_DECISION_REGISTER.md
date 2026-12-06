# BookOurSpace Phase 52B.4 — Advertisement Owner Decision Register

Date: 2026-11-30  
Purpose: capture explicit owner decisions before Phase 52C

## Status

All 16 decisions are **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**. These design approvals do not authorize separate role, grant, RLS, migration, credential, hosted, deployment, or production actions.

**Verification stamp (2026-11-30):** owner recap reconfirmed 16/16, including Decision 6 campaign-only Super Admin, Decision 7 no clicks/impressions/conversions, Decision 8 no click tracking for the initial release, and Decision 11 strict `expectedRevision` / 409. See `docs/release/BOOKOURSPACE_PHASE52B9_VERIFICATION_20261130.md`. Production remains **NO-GO**. Hosted writes remain withheld.

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Before: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- After: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- Incident: **POSSIBLE WRITE — UNRESOLVED**
- Production: **NO-GO**

No code, SQL, migration, database, hosted Supabase, production, role, grant, credential, RLS, or Phase 51 session-revocation work was changed.

## Section A — Storage, database permissions, and public access

### A1 / Decision 1 — Storage model

- Simple explanation: Should advertisements use dedicated relational tables instead of the existing generic JSON module store?
- Available options: (a) dedicated campaign, audit, and optional click-event tables; (b) extend the generic module-settings JSON path; (c) defer advertisement persistence.
- Recommendation: **Option (a)**. Relational data supports safe targeting, lifecycle transitions, auditability, and revision concurrency without exposing a broad JSON payload.
- Security/business impact: Stronger isolation and query enforcement; requires a new schema and repository. JSON is faster initially but risks broad payload exposure and weak lifecycle guarantees. Deferral preserves the current browser-local, non-durable behavior.
- Affects: **Schema: yes; migration: yes; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### A2 / Decision 2 — Database identity

- Simple explanation: Which database identity may access advertisement data?
- Available options: (a) dedicated non-login `bookourspace_ads_server` role used only by the server repository; (b) existing broad `service_role`; (c) direct browser Supabase access; (d) defer.
- Recommendation: **Option (a)**. It is least privilege and keeps database access server-only. Do not use browser credentials or broad `service_role` access as the ad boundary.
- Security/business impact: Requires separate role provisioning and secret management. Broad `service_role` increases blast radius; browser access makes actor and column protection harder to prove.
- Affects: **Schema: no; migration: possibly; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### A3 / Decision 3 — Customer read path

- Simple explanation: How should customers and anonymous visitors read published advertisements?
- Available options: (a) server-owned `GET /api/ads` with an explicit public DTO and no direct base-table access; (b) direct access to an allowlisted database projection view; (c) generic module-settings read; (d) defer.
- Recommendation: **Option (a)**. The server can enforce targeting, limits, safe URLs, and a stable response without exposing database details.
- Security/business impact: Adds an API boundary and server work but minimizes column leakage and makes outage behavior explicit. A direct view can be safe only after separate view-security testing.
- Affects: **Schema: possibly; migration: possibly; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### A4 / Decision 4 — Base-table access

- Simple explanation: May `anon` or `authenticated` read the campaign, audit, or click-event base tables?
- Available options: (a) no base-table privileges for either role; (b) grant limited table reads; (c) defer.
- Recommendation: **Option (a)**. If a projection view is later approved, grant only explicit projection columns; never grant base-table access.
- Security/business impact: Prevents direct access to budgets, spend, actors, audit fields, revisions, and event metadata. It requires the server/projection boundary to be correct.
- Affects: **Schema: no; migration: yes; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

## Section B — Authorization and capability boundaries

### B1 / Decision 5 — Ordinary Admin capabilities

- Simple explanation: Which advertisement actions may ordinary admins perform?
- Available options: (a) create/edit/publish/pause/resume with fresh server authority and revision checks; archive/restore, budgets, raw audit, and raw events restricted or disabled; (b) all lifecycle and reporting actions; (c) read-only; (d) defer.
- Recommendation: **Option (a)**. It preserves least privilege while supporting normal campaign management.
- Security/business impact: Reduces accidental destructive actions and exposure of financial/forensic data. Some operational work remains Super Admin-only.
- Affects: **Schema: no; migration: no; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### B2 / Decision 6 — Super Admin capabilities

- Simple explanation: What additional advertisement actions may Super Admins perform?
- Available options: (a) archive/restore and approved audit review, but never grants/roles/retention/credentials through the ad API; (b) unrestricted ad/database administration; (c) same capabilities as ordinary admins; (d) defer.
- Recommendation: **Option (a)**. It preserves privilege separation and keeps infrastructure authority outside the ad API.
- Security/business impact: Enables controlled recovery and oversight without turning campaign APIs into an infrastructure control plane.
- Affects: **Schema: no; migration: no; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

## Section C — Metrics, privacy, and retention

### C1 / Decision 7 — Enable click tracking

- Simple explanation: Should click tracking, impressions, or conversions be enabled in the first persistence release?
- Available options: (a) defer all three; (b) enable clicks only after privacy/rate-limit approval; (c) enable clicks, impressions, and conversions; (d) defer the whole ad feature.
- Recommendation: **Option (a)** for the first release. No metric should be introduced until its collection and truth conditions are approved.
- Security/business impact: Avoids privacy, abuse, and fabricated-analytics risk. The business temporarily lacks campaign performance metrics.
- Affects: **Schema: possibly; migration: possibly; RLS: possibly; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### C2 / Decision 8 — Click abuse identity

- Simple explanation: If clicks are enabled later, what signals identify abuse and duplicate retries?
- Available options: (a) server-derived coarse rate-limit signals plus bounded hashed idempotency keys; (b) browser-supplied fingerprint; (c) raw IP/user-agent storage; (d) no click tracking.
- Recommendation: **Option (a)**. The server derives the abuse signal; the browser supplies only a bounded idempotency token.
- Security/business impact: Limits duplicate inflation and replay while reducing privacy exposure. Requires explicit rate values, windows, retention, and monitoring.
- Affects: **Schema: yes if enabled; migration: yes if enabled; RLS: yes if enabled; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### C3 / Decision 14 — Retention and deletion

- Simple explanation: How long should campaigns, immutable audit events, and optional click events be retained, and how are they deleted?
- Available options: (a) approve exact periods and deletion rules per data class; (b) retain indefinitely; (c) delete immediately; (d) defer metrics and retain only approved campaign/audit data.
- Recommendation: **Option (a)**, with click events deferred unless separately approved. Retention must be explicit before implementation.
- Security/business impact: Balances accountability, privacy, storage cost, and legal/operational obligations. Indefinite retention increases privacy and breach impact.
- Affects: **Schema: yes; migration: possibly; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner decision: Campaign records retained 3 years after campaign end; audit events retained 2 years after creation; click events deferred; scheduled permanent cleanup subject to documented legal-retention requirements.

## Section D — Lifecycle, targeting, and creative controls

### D1 / Decision 9 — Expiry semantics

- Simple explanation: How should campaign start and end dates control visibility?
- Available options: (a) query-only expiry in UTC, inclusive `start_at`, exclusive `end_at`, with no expiry job or `expired` state initially; (b) stateful `expired` status and background job; (c) client-side expiry; (d) defer.
- Recommendation: **Option (a)**. It avoids job scheduling and race conditions while enforcing visibility directly in the public query.
- Security/business impact: Predictable and fail-closed customer visibility. Admin reporting must understand that a stored `published` row can be outside its active window.
- Affects: **Schema: yes; migration: yes; RLS: possibly; permissions: no; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### D2 / Decision 10 — Restoration

- Simple explanation: What should happen when an archived campaign is restored?
- Available options: (a) restore to `draft`, never automatically publish; (b) restore directly to `published`; (c) restore to `paused`; (d) do not allow restoration.
- Recommendation: **Option (a)**. Revalidation and an explicit later publish prevent accidental public reappearance.
- Security/business impact: Adds an approval step but prevents stale or unsafe creative from becoming public.
- Affects: **Schema: yes; migration: possibly; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### D3 / Decision 11 — Repeated/stale mutations

- Simple explanation: What should happen when two admins edit or repeat a campaign action at the same time?
- Available options: (a) require `expectedRevision`; one writer succeeds, stale writers receive `409 REVISION_CONFLICT`, with no duplicate transition/audit row; (b) last write wins; (c) merge automatically; (d) defer concurrent editing.
- Recommendation: **Option (a)**. It prevents silent overwrites and makes the conflict visible.
- Security/business impact: Strong integrity and auditability; clients must reload/reconcile after conflicts.
- Affects: **Schema: yes; migration: yes; RLS: no; permissions: no; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### D4 / Decision 12 — Creative and CTA safety

- Simple explanation: Which images and click destinations may advertisements use?
- Available options: (a) approved storage references plus internal routes or allowlisted HTTPS origins; reject data URLs, unsafe schemes, oversized media, and unowned objects; (b) arbitrary HTTPS URLs; (c) arbitrary URL/data-URL input; (d) image-only/no CTA.
- Recommendation: **Option (a)**. It preserves useful campaigns while preventing unsafe navigation, unbounded payloads, and storage ownership bypasses.
- Security/business impact: Requires server validation and storage ownership checks; may limit advertiser flexibility.
- Affects: **Schema: yes; migration: possibly; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

## Section E — Availability, rollout, and evidence

### E1 / Decision 13 — PostgreSQL outage behavior

- Simple explanation: What should users see when the durable ad store is unavailable?
- Available options: (a) controlled `503` for admin writes and public reads, with no localStorage/JSON/fabricated fallback; (b) stale server cache; (c) browser-local fallback; (d) empty `200` response.
- Recommendation: **Option (a)**. It is honest and prevents stale or unauthorized data from being presented as authoritative.
- Security/business impact: Strong consistency and fail-closed behavior, at the cost of ad availability during an outage. Monitoring must distinguish outage from “no campaigns.”
- Affects: **Schema: no; migration: no; RLS: no; permissions: no; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**

### E2 / Decision 15 — Rollout and rollback

- Simple explanation: How should the feature be introduced and safely reversed?
- Available options: (a) expand/contract deployment with feature flags, retained data, and non-destructive rollback; (b) big-bang cutover; (c) dual-write from the browser; (d) defer.
- Recommendation: **Option (a)**. It allows staged verification and preserves new data if the application rolls back.
- Security/business impact: More deployment steps, but avoids destructive rollback and prevents localStorage from becoming a competing authority.
- Affects: **Schema: yes; migration: yes; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner decision: Expand/contract deployment with feature flags, retained data, backward-compatible expand changes, progressive enablement, non-destructive rollback, documented ownership/recovery, and local rollout/rollback tests before hosted deployment.

### E3 / Decision 16 — Evidence gates

- Simple explanation: Which tests must pass before enabling durable ad writes and customer reads?
- Available options: (a) disposable PostgreSQL, unauthorized-role, two-browser, restart, concurrency, outage, and browser E2E gates; (b) unit tests only; (c) local API tests only; (d) defer rollout.
- Recommendation: **Option (a)**. Cross-instance persistence and database authorization cannot be established by unit tests alone.
- Security/business impact: Slower rollout but materially stronger evidence. Hosted and production verification remain separate gates and must not be inferred from local tests.
- Affects: **Schema: no; migration: no; RLS: yes; permissions: yes; deployment: yes.**
- Owner status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner decision: Disposable PostgreSQL, unauthorized-role, two-browser, restart, concurrency, outage, browser E2E, feature-flag rollback, regression, and evidence-report gates must pass before enabling writes/reads; hosted/production enablement requires separate deployment authorization.

## Separate authorization required

Even after the owner answers the 16 decisions, these actions require separate explicit authorization:

- Create or change database roles, credentials, grants, or RLS policies.
- Create, apply, publish, or roll back migrations.
- Start or modify any hosted Supabase or production environment.
- Enable click, impression, or conversion collection or new request metadata.
- Create storage buckets or change object ownership/retention.
- Remove, migrate, or overwrite existing browser-local campaign data.
- Deploy, publish, commit, push, or change the Phase 51 session-revocation work.
- Change the incident status from **POSSIBLE WRITE — UNRESOLVED**.

## Owner response template

Copy and complete every line. Recommendations are not approvals until the owner writes an explicit choice.

```text
BookOurSpace Phase 52B.4 owner decision response
Owner:
Date/time:
Scope approved: Phase 52C local implementation only / other (describe)

A1 Storage model: APPROVE option __ / REJECT / DEFER. Notes:
A2 Database identity: APPROVE option __ / REJECT / DEFER. Notes:
A3 Customer read path: APPROVE option __ / REJECT / DEFER. Notes:
A4 Base-table access: APPROVE option __ / REJECT / DEFER. Notes:
B1 Ordinary Admin capabilities: APPROVE option __ / REJECT / DEFER. Notes:
B2 Super Admin capabilities: APPROVE option __ / REJECT / DEFER. Notes:
C1 Click tracking: APPROVE option __ / REJECT / DEFER. Notes:
C2 Click abuse identity: APPROVE option __ / REJECT / DEFER. Notes:
C3 Retention/deletion: APPROVE option __ / REJECT / DEFER. Periods:
D1 Expiry semantics: APPROVE option __ / REJECT / DEFER. Notes:
D2 Restoration: APPROVE option __ / REJECT / DEFER. Notes:
D3 Repeated/stale mutations: APPROVE option __ / REJECT / DEFER. Notes:
D4 Creative/CTA safety: APPROVE option __ / REJECT / DEFER. Allowlist:
E1 PostgreSQL outage behavior: APPROVE option __ / REJECT / DEFER. Notes:
E2 Rollout/rollback: APPROVE option __ / REJECT / DEFER. Notes:
E3 Evidence gates: APPROVE option __ / REJECT / DEFER. Required gates:

Separate authorizations granted (list exact items, or “none”):
Hosted/production authorization: NONE unless explicitly stated:
Incident status change: NONE; must remain POSSIBLE WRITE — UNRESOLVED:
Owner signature/approval:
```

## Readiness conclusion

All 16 decisions are **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**. Separate implementation and deployment authorizations remain required. Phase 52C is not authorized by this register alone. Production remains **NO-GO**, and the incident remains **POSSIBLE WRITE — UNRESOLVED**.
