# BookOurSpace Phase 52B.6 — Owner Decision Responses

Date: 2026-11-30  
Purpose: collect explicit owner responses; not an approval record until completed by the owner

## Collection status

No owner decisions were supplied with this phase request. Therefore:

- Approved: **16 / 16**
- Rejected: **0 / 16**
- Deferred: **0 / 16**
- Blocked: **0 / 16**
- Outstanding for resolution: **0 / 16**
- Phase 52C: **NO-GO**
- Production: **NO-GO**
- Incident: **POSSIBLE WRITE — UNRESOLVED**

Recommendations below are copied as guidance only. They are not selected options and must not be treated as approvals.

## Repository identity and preserved state

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Before: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- After: 45 modified tracked entries, 41 untracked entries, 86 total status entries.

Only this response document was created. No application code, SQL, migration, database, hosted Supabase, production, credential, role, grant, RLS, or Phase 51 session-revocation work was changed.

## Decision responses

Each item requires the owner to fill in **Owner-selected option**, **Approval status**, and **Owner comments**. Valid status values are `APPROVED`, `REJECTED`, or `DEFERRED`. Blank fields mean no decision has been supplied.

### A1 — Decision 1: Storage model

- Description: Choose dedicated relational ad tables, the existing generic JSON path, or no durable ads.
- Exact options: (a) dedicated campaign, audit, and optional click-event tables; (b) extend generic module-settings JSON; (c) defer advertisement persistence.
- Recommendation: **(a)** dedicated relational tables.
- Key risks: JSON risks broad payload exposure and weak lifecycle/concurrency controls; new tables require migration, RLS, grants, and rollback planning; deferral leaves ads browser-local and non-durable.
- Owner-selected option: **(a) dedicated campaign, audit, and optional click-event tables**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: `________________________________________________`
- Separate authorization required: schema/migration/RLS/permissions and deployment authorization.

### A2 — Decision 2: Database identity

- Description: Choose the identity permitted to access ad data.
- Exact options: (a) dedicated non-login `bookourspace_ads_server`; (b) existing broad `service_role`; (c) direct browser Supabase access; (d) defer.
- Recommendation: **(a)** dedicated server-only role.
- Key risks: broad `service_role` or browser access increases blast radius and makes actor/column protection harder to prove; a new role requires secure provisioning.
- Owner-selected option: **(a) dedicated non-login `bookourspace_ads_server` role used only by the server repository**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: `________________________________________________`
- Separate authorization required: role creation, secret ownership, grants, and deployment.

### A3 — Decision 3: Customer read path

- Description: Choose how anonymous visitors and customers receive approved ads.
- Exact options: (a) server-owned `GET /api/ads` with explicit public DTO; (b) direct allowlisted projection view; (c) generic module-settings read; (d) defer.
- Recommendation: **(a)** server-owned API with no direct base-table access.
- Key risks: direct views can leak columns if misconfigured; generic JSON does not provide a safe ad-specific public contract; a new API must define outage and targeting behavior.
- Owner-selected option: **(a) server-owned `GET /api/ads` with an explicit public DTO and no direct base-table access**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: Customers see only the public advertisement projection, never internal data.
- Owner comments: `________________________________________________`
- Separate authorization required: API deployment, public projection, RLS/grants, and customer-read rollout.

### A4 — Decision 4: Base-table access

- Description: Decide whether `anon` or `authenticated` may read campaign, audit, or click-event tables.
- Exact options: (a) neither role has base-table privileges; (b) limited table reads; (c) defer.
- Recommendation: **(a)** no base-table privileges; only a separately approved explicit projection may be readable.
- Key risks: table grants can expose budgets, spend, actors, revisions, audit data, or events; projection-only access requires direct-role tests.
- Owner-selected option: **(a) no base-table privileges for either role**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: `________________________________________________`
- Separate authorization required: RLS, grants, view/function exposure, and unauthorized-role testing.

### B1 — Decision 5: Ordinary Admin capabilities

- Description: Decide what normal administrators can do.
- Exact options: (a) create/edit/publish/pause/resume with fresh authority and revisions; restrict archive/restore, budgets, raw audit/events; (b) all lifecycle/reporting actions; (c) read-only; (d) defer.
- Recommendation: **(a)** least-privilege management capabilities.
- Key risks: broader access increases destructive, financial, and forensic exposure; narrower access may require Super Admin support.
- Owner-selected option: **(a) create/edit/publish/pause/resume with fresh server authority and revision checks; restrict archive/restore, budgets, raw audit/events**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: `________________________________________________`
- Separate authorization required: authorization matrix, RLS/API checks, and deployment.

### B2 — Decision 6: Super Admin capabilities

- Description: Decide which extra actions Super Admins receive.
- Exact options: (a) archive/restore and approved audit review only; (b) unrestricted ad/database administration; (c) same as ordinary admins; (d) defer.
- Recommendation: **(a)**; infrastructure controls remain outside the ad API.
- Key risks: Super Admin actions have high impact; unrestricted ad/database administration breaks separation of duties.
- Owner-selected option: **(a) campaign-only control: edit all advertisement content and lifecycle fields, archive/restore campaigns, and review approved advertisement audit data**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: No database role/permission management, credential/password management, grants/RLS modification, retention-policy administration, infrastructure administration, or unrestricted database access through the advertisement API. Infrastructure and database administration remain separate and require independent authorization.
- Separate authorization required: named Super Admin authority, privileged endpoint access, and audit policy.

### C1 — Decision 7: Enable click tracking

- Description: Decide whether clicks, impressions, or conversions are collected initially.
- Exact options: (a) defer all three; (b) clicks only after privacy/rate-limit approval; (c) clicks, impressions, and conversions; (d) defer the whole ad feature.
- Recommendation: **(a)** defer all metrics initially.
- Key risks: metrics create privacy, abuse, attribution, retention, and fabricated-data risk; deferral delays advertiser reporting.
- Owner-selected option: **(a) defer all clicks, impressions, and conversions**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: Do not collect click, impression, or conversion events; do not create or enable event-tracking storage; do not introduce browser fingerprinting or customer identity tracking; do not expose raw telemetry or event counts; keep telemetry disabled by default. Any future telemetry requires separate privacy/security review and explicit owner authorization. This does not authorize event-storage migrations, database changes, hosted writes, or deployment.
- Separate authorization required: telemetry/privacy approval, event schema, retention, and deployment enablement.

### C2 — Decision 8: Click abuse identity

- Description: If clicks are later enabled, decide how duplicate and abusive traffic is identified.
- Exact options: (a) server-derived coarse rate-limit signals plus bounded hashed idempotency keys; (b) browser fingerprint; (c) raw IP/user-agent storage; (d) no click tracking.
- Recommendation: **(a)**, with privacy-approved signals and windows.
- Key risks: browser fingerprints are spoofable; raw network metadata increases privacy exposure; coarse limits can affect shared networks.
- Owner-selected option: **(d) no click tracking**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: Do not collect or store click identity; do not implement browser fingerprinting; do not store raw IP addresses or user-agent data for click tracking; do not create click-tracking or idempotency-key storage; keep all click-tracking functionality disabled. Any future move to Option 1 requires separate privacy/security review and explicit owner authorization.
- Separate authorization required: rate-limit values, privacy basis, event retention, and telemetry enablement.

### C3 — Decision 14: Retention and deletion

- Description: Decide how long campaigns, audit events, and optional click events are retained.
- Exact options: (a) exact periods and deletion rules per data class; (b) indefinite retention; (c) immediate deletion; (d) defer metrics and retain only approved campaign/audit data.
- Recommendation: **(a)** exact, separately approved periods; defer click retention unless clicks are approved.
- Key risks: indefinite retention increases privacy/storage exposure; immediate deletion can destroy accountability; unclear policy blocks implementation.
- Owner-selected option: **(a) exact periods and deletion rules per data class**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments / exact periods: Campaign records: **3 years after campaign end**. Audit events: **2 years after event creation**. Click events: **deferred; no click tracking in the initial release**. Cleanup: **scheduled permanent deletion, subject to documented legal-retention requirements**.
- Separate authorization required: retention policy, deletion jobs, privacy/legal review, and deployment.

### D1 — Decision 9: Expiry semantics

- Description: Decide when campaigns stop being publicly visible.
- Exact options: (a) query-only UTC expiry, inclusive start/exclusive end, no expiry job/state initially; (b) stateful `expired` plus job; (c) client-side expiry; (d) defer.
- Recommendation: **(a)** query-only expiry in UTC.
- Key risks: stateful jobs add scheduling/race complexity; client-side expiry is bypassable; query-only requires clear admin reporting.
- Owner-selected option: **(a) query-only UTC expiry, inclusive start/exclusive end, no expiry job/state initially**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments / timezone: `__________________________________`
- Separate authorization required: schema/migration and rollout policy.

### D2 — Decision 10: Restoration

- Description: Decide what restoring an archived campaign does.
- Exact options: (a) restore to draft; (b) restore directly to published; (c) restore to paused; (d) disallow restoration.
- Recommendation: **(a)** restore to draft and require a new publish.
- Key risks: direct republication can expose stale or unsafe creative; no restoration can slow recovery.
- Owner-selected option: **(a) restore to draft**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: `________________________________________________`
- Separate authorization required: capability matrix, lifecycle API, RLS, and deployment.

### D3 — Decision 11: Repeated/stale mutations

- Description: Decide how concurrent edits and retries behave.
- Exact options: (a) `expectedRevision`, one winner, stale `409 REVISION_CONFLICT`, no duplicate audit; (b) last write wins; (c) automatic merge; (d) defer concurrent editing.
- Recommendation: **(a)** optimistic concurrency with explicit conflicts.
- Key risks: last-write-wins loses changes; automatic merge is complex and unsafe for lifecycle fields; revision conflicts require UI reconciliation.
- Owner-selected option: **(a) strict `expectedRevision` conflict handling**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments: Every update includes the expected revision; only one writer succeeds per revision; stale updates return `409 REVISION_CONFLICT`; no last-write-wins, automatic field-level merge, or silent overwrite; successful updates increment revision and record the corresponding audit event.
- Separate authorization required: schema revision column, API contract, and concurrency test gate.

### D4 — Decision 12: Creative and CTA safety

- Description: Decide which images and destinations campaigns may use.
- Exact options: (a) approved storage references plus internal routes/allowlisted HTTPS; reject unsafe/oversized/unowned inputs; (b) arbitrary HTTPS; (c) arbitrary URL/data URL; (d) image-only/no CTA.
- Recommendation: **(a)** server-validated storage and destination allowlists.
- Key risks: arbitrary URLs/data URLs enable unsafe navigation and payload abuse; strict allowlists limit advertiser flexibility.
- Owner-selected option: **(a) approved storage references plus internal routes or allowlisted HTTPS origins**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments / allowlists: `__________________________________`
- Separate authorization required: storage bucket/object policy, URL allowlist, validation, and deployment.

### E1 — Decision 13: PostgreSQL outage behavior

- Description: Decide what happens if the durable ad store is unavailable.
- Exact options: (a) controlled `503` for writes and reads, no local/JSON/fabricated fallback; (b) stale server cache; (c) browser fallback; (d) empty `200`.
- Recommendation: **(a)** fail closed with `503 ADS_UNAVAILABLE`.
- Key risks: availability drops during outages; stale or local fallback can present unauthorized/non-authoritative ads.
- Owner-selected option: **(a) controlled 503 for admin writes and public reads; no localStorage/JSON/fabricated fallback**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments / monitoring: `__________________________________`
- Separate authorization required: outage runbook, monitoring, alerting, and deployment.

### E2 — Decision 15: Rollout and rollback

- Description: Decide how durable ads are introduced and reversed.
- Exact options: (a) expand/contract with feature flags, retained data, non-destructive rollback; (b) big-bang cutover; (c) browser dual-write; (d) defer.
- Recommendation: **(a)** staged, data-preserving rollout.
- Key risks: big-bang rollout increases outage/data-loss risk; browser dual-write creates competing authorities; feature flags require ownership.
- Owner-selected option: **(a) expand/contract deployment with feature flags, retained data, and non-destructive rollback**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments / rollout and rollback requirements: Gradual feature-flag rollout; keep the existing experience available until verification; use backward-compatible expand changes; validate schema, permissions, APIs, and customer behavior; progressively enable after successful verification; disable the flag and restore previous behavior on problems; preserve committed campaign data; perform contract cleanup only after separate verification and authorization; document rollback steps, recovery conditions, and ownership; test rollout and rollback locally before hosted deployment.
- Separate authorization required: migration, deployment, feature flag, rollback, and data-retention authority.

### E3 — Decision 16: Evidence gates

- Description: Decide what evidence is required before enabling writes and public reads.
- Exact options: (a) disposable PostgreSQL, unauthorized-role, two-browser, restart, concurrency, outage, and browser E2E gates; (b) unit tests only; (c) local API tests only; (d) defer rollout.
- Recommendation: **(a)** all listed local gates; hosted and production remain separate.
- Key risks: unit/API-only testing cannot prove cross-instance durability or database privilege isolation; stronger gates cost time and infrastructure.
- Owner-selected option: **(a) disposable PostgreSQL, unauthorized-role, two-browser, restart, concurrency, outage, and browser E2E gates**
- Approval status: **APPROVED — EXPLICIT OWNER CONFIRMATION RECEIVED**
- Owner comments / required sign-offs: All disposable PostgreSQL integration and migration tests; unauthorized-role privilege-denial tests; two-browser isolation and customer visibility; restart persistence; concurrent campaign creation/update; database outage and fail-closed behavior; browser E2E management/customer reads; feature-flag disablement and non-destructive rollback; existing marketplace/admin regression tests; and evidence reports documenting results, failures, and remediation. No hosted or production ad writes/reads before all gates pass and separate deployment authorization.
- Separate authorization required: disposable environment, browser E2E, hosted verification, production verification, and deployment enablement.

## Separate authorization register

These are not approved by answering the 16 design decisions. The owner must authorize them separately, or they remain **NOT AUTHORIZED**:

| Action | Status |
|---|---|
| Create/change database roles or credentials | **NOT AUTHORIZED** |
| Change grants or RLS | **NOT AUTHORIZED** |
| Create/apply/publish/rollback migrations | **NOT AUTHORIZED** |
| Create/change storage buckets or retention jobs | **NOT AUTHORIZED** |
| Enable click/impression/conversion collection | **NOT AUTHORIZED** |
| Remove/migrate/overwrite browser-local ad data | **NOT AUTHORIZED** |
| Access hosted Supabase or production | **NOT AUTHORIZED** |
| Deploy, commit, push, or publish implementation | **NOT AUTHORIZED** |
| Modify Phase 51 session revocation | **NOT AUTHORIZED** |
| Change incident status | **NOT AUTHORIZED**; retain `POSSIBLE WRITE — UNRESOLVED` |

## Owner response template

```text
BookOurSpace Phase 52B.6 owner decision response

Owner:
Date/time:

For each decision, write exactly one: APPROVED option X, REJECTED option X, or DEFERRED.
Add comments where required. Blank items remain outstanding.

1. Storage model: ______________________________
2. Database identity: __________________________
3. Customer read path: _________________________
4. Base-table access: ___________________________
5. Ordinary Admin capabilities: _________________
6. Super Admin capabilities: ____________________
7. Click tracking: ______________________________
8. Click abuse identity: ________________________
9. Expiry semantics: ____________________________
10. Restoration: ________________________________
11. Repeated/stale mutations: ___________________
12. Creative and CTA safety: ____________________
13. PostgreSQL outage behavior: _________________
14. Retention and deletion: _____________________
15. Rollout and rollback: _______________________
16. Evidence gates: _____________________________

Separate authorizations granted, if any (list exact actions; otherwise “none”):
Hosted/production authorization: none unless explicit:
Incident status: remains POSSIBLE WRITE — UNRESOLVED:

Owner signature/approval:
```

## Outstanding decisions

Final owner status after explicit confirmation: **16 APPROVED**, **0 BLOCKED**, **0 REJECTED**, and **0 DEFERRED**. Decisions 6, 7, 8, and 11 were approved with their documented restrictions. No hosted database writes, credential changes, role/permission changes, migrations, or production deployment were authorized. Phase 52C remains separately gated by implementation authorization and the evidence requirements. Production remains **NO-GO** and the incident remains **POSSIBLE WRITE — UNRESOLVED**.
