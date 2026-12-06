# BookOurSpace Phase 52B.5 — Final Owner Approval Review

Date: 2026-11-30  
Purpose: final owner-facing review of the 16 Phase 52B.4 decisions

## Decision status

All 16 decisions remain **PENDING OWNER APPROVAL**. The recommendations below are not approvals. Silence, agreement with the design, or completion of a previous phase must not be interpreted as authorization.

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Before: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- After: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- Incident: **POSSIBLE WRITE — UNRESOLVED**
- Production: **NO-GO**

No code, SQL, migration, database, hosted Supabase, production, credential, role, grant, RLS, or Phase 51 session-revocation work was changed.

## Individual decision review

### Decision 1 — Storage model

- Simple meaning: Choose between new advertisement tables, the existing generic JSON store, or no durable ads yet.
- Recommended owner response: **Approve dedicated relational campaign, audit, and optional click-event tables.**
- Advantages: Strong filtering, lifecycle rules, auditability, and safe concurrent edits.
- Disadvantages: Requires schema design, migration work, permissions, and more testing.
- Impacts: Security improves through isolation; financial risk is lower than broad JSON exposure; operations gain a durable source of truth; customers gain cross-device consistency.
- Cannot safely approve yet if: the owner has not accepted the new schema/migration authorization or does not want durable ads in scope.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 2 — Database identity

- Simple meaning: Decide which server identity is allowed to access ad records.
- Recommended owner response: **Approve a dedicated non-login `bookourspace_ads_server` role used only by the server repository.** Do not use browser credentials or broad `service_role` access as the ad boundary.
- Advantages: Least privilege and smaller blast radius if the application is compromised.
- Disadvantages: Requires role provisioning, secret handling, and deployment coordination.
- Impacts: Security is materially stronger; operations must manage a new role; no direct customer impact if configured correctly.
- Cannot safely approve yet if: the owner has not separately authorized creating a role or the hosting environment cannot provide one.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 3 — Customer read path

- Simple meaning: Decide how customers see approved ads.
- Recommended owner response: **Approve server-owned `GET /api/ads` with an explicit public response and no direct base-table access.**
- Advantages: The server can enforce dates, targeting, safe fields, limits, and outage behavior.
- Disadvantages: Adds an API and server maintenance; direct database-view caching is not available by default.
- Impacts: Protects budgets, actors, and internal data; reduces customer confusion from stale browser state; requires deployment of a new read path.
- Cannot safely approve yet if: the public fields, audience context, result limit, or outage response are not accepted.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 4 — Base-table access

- Simple meaning: Decide whether ordinary Supabase roles can read campaign, audit, or click tables directly.
- Recommended owner response: **Reject direct base-table access for both `anon` and `authenticated`; allow only the explicit projection if separately approved.**
- Advantages: Prevents hidden columns such as budgets, spend, actors, revisions, and audit data from leaking.
- Disadvantages: Requires all reads to use the approved server/projection boundary.
- Impacts: Strong privacy and authorization; operations must test grants and RLS carefully; no negative customer impact when the API works.
- Cannot safely approve yet if: the exact projection mechanism and unauthorized-role tests are not authorized.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 5 — Ordinary Admin capabilities

- Simple meaning: Decide which campaign actions normal administrators can perform.
- Recommended owner response: **Approve create, edit, publish, pause, and resume with fresh server authority and revision checks; keep archive/restore, budgets, raw audit, and raw events restricted or disabled initially.**
- Advantages: Supports normal campaign work while limiting destructive and sensitive actions.
- Disadvantages: Some operational tasks require Super Admin intervention.
- Impacts: Reduces unauthorized financial and operational changes; customers see fewer accidental publications; support workload may increase for restricted actions.
- Cannot safely approve yet if: the business requires ordinary admins to archive, restore, or inspect performance data immediately.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 6 — Super Admin capabilities

- Simple meaning: Decide what extra powers Super Admins receive.
- Recommended owner response: **Approve archive/restore and approved audit review only; never allow ad APIs to change roles, grants, retention, or credentials.**
- Advantages: Preserves privilege separation and provides controlled recovery/oversight.
- Disadvantages: Super Admin actions have high impact and need stronger audit and monitoring.
- Impacts: Security remains compartmentalized; business recovery is possible; operations must review privileged actions.
- Cannot safely approve yet if: the owner has not named who qualifies as Super Admin under the existing authorization model.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 7 — Enable click tracking

- Simple meaning: Decide whether clicks, impressions, or conversions are collected in the first release.
- Recommended owner response: **Defer all three from the first persistence release.**
- Advantages: Avoids privacy, abuse, consent, attribution, and fabricated-metric risks.
- Disadvantages: Advertisers have no initial performance reporting.
- Impacts: Lowest privacy and financial-reporting risk; simpler operations and schema; business analytics are delayed.
- Cannot safely approve tracking yet if: privacy purpose, consent/basis, retention, rate limits, and truthful measurement rules are not separately approved.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 8 — Click abuse identity

- Simple meaning: If clicks are later enabled, decide how duplicate or abusive traffic is detected.
- Recommended owner response: **Use server-derived coarse rate-limit signals plus bounded hashed idempotency keys; never trust browser fingerprints or raw client identity.**
- Advantages: Prevents easy duplicate inflation and limits privacy exposure.
- Disadvantages: Server signals can be shared or evaded; coarse controls may block legitimate shared networks.
- Impacts: Protects financial/reporting integrity; introduces privacy and tuning obligations; requires monitoring and retention controls.
- Cannot safely approve yet if: exact signals, time windows, limits, hashing, retention, and privacy review are not specified.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 9 — Expiry semantics

- Simple meaning: Decide exactly when an advertisement stops being visible.
- Recommended owner response: **Use query-only expiry in UTC, inclusive start and exclusive end, with no expiry job or `expired` state initially.**
- Advantages: Simple, deterministic, and fail-closed without scheduler races.
- Disadvantages: A row may remain stored as `published` while being invisible after its end time; reporting must account for that.
- Impacts: Customers do not see expired campaigns; operations must use UTC correctly; no extra background job cost.
- Cannot safely approve yet if: the product requires a visible `expired` state or local-time scheduling semantics.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 10 — Restoration

- Simple meaning: Decide what happens when a campaign is brought back from archive.
- Recommended owner response: **Restore to draft and never automatically republish.**
- Advantages: Forces revalidation and prevents stale or unsafe material from returning publicly.
- Disadvantages: Requires an additional publish action.
- Impacts: Safer customer experience and audit trail; slightly slower operational recovery.
- Cannot safely approve yet if: the business requires instant restoration to public visibility.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 11 — Repeated or stale mutations

- Simple meaning: Decide what happens when two administrators edit the same campaign at once or retry an old request.
- Recommended owner response: **Require `expectedRevision`; one writer succeeds, stale writers receive `409 REVISION_CONFLICT`, and no duplicate transition/audit row is created.**
- Advantages: Prevents silent overwrites and preserves trustworthy history.
- Disadvantages: Users must reload and reconcile conflicts.
- Impacts: Strong data integrity and operational traceability; the UI needs clear conflict handling.
- Cannot safely approve yet if: the product requires automatic last-write-wins or merge behavior.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 12 — Creative and CTA safety

- Simple meaning: Decide which images and destinations advertisements may use.
- Recommended owner response: **Allow approved storage references and internal routes or allowlisted HTTPS origins only; reject data URLs, unsafe schemes, oversized media, and unowned objects.**
- Advantages: Prevents phishing/navigation abuse, oversized payloads, and storage ownership bypass.
- Disadvantages: Limits advertiser flexibility and requires server-side validation and storage policy.
- Impacts: Strong customer safety; lower content flexibility; operations must maintain allowlists and ownership checks.
- Cannot safely approve yet if: storage bucket ownership, maximum sizes, MIME rules, or allowed external origins are unknown.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 13 — PostgreSQL outage behavior

- Simple meaning: Decide what users see when the durable ad database is unavailable.
- Recommended owner response: **Return controlled `503` errors for admin writes and public reads; never fall back to localStorage, JSON, stale browser state, or fabricated data in production.**
- Advantages: Honest and fail-closed; prevents stale or unauthorized ads from appearing authoritative.
- Disadvantages: Ads disappear during an outage and require monitoring to distinguish outage from an empty campaign set.
- Impacts: Strong security and data correctness; lower availability during database incidents; operations need alerts and runbooks.
- Cannot safely approve yet if: the business requires cached ads and has not approved freshness, invalidation, and privacy rules.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 14 — Retention and deletion

- Simple meaning: Decide how long campaigns, audit records, and optional click events are kept.
- Recommended owner response: **Approve exact retention and deletion periods separately for each data class; defer click-event retention until clicks are approved.**
- Advantages: Balances accountability, privacy, storage cost, and legal/operational needs.
- Disadvantages: Requires policy ownership and scheduled maintenance.
- Impacts: Affects privacy exposure, storage cost, auditability, and compliance obligations.
- Cannot safely approve yet if: the owner has not consulted the applicable privacy, legal, or business retention requirements.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 15 — Rollout and rollback

- Simple meaning: Decide how the new durable system is introduced and safely reversed.
- Recommended owner response: **Use expand/contract deployment with feature flags, retained data, and non-destructive rollback.**
- Advantages: Allows staged local verification and preserves data if code is rolled back.
- Disadvantages: More deployment steps and temporary dual-path complexity during cutover.
- Impacts: Reduces operational and data-loss risk; requires disciplined feature-flag management and compatibility tests.
- Cannot safely approve yet if: deployment ownership, flag control, or rollback authority is unclear.
- Approval status: **PENDING OWNER APPROVAL**.

### Decision 16 — Evidence gates

- Simple meaning: Decide which tests must pass before durable writes and public reads are enabled.
- Recommended owner response: **Require disposable PostgreSQL, unauthorized-role, two-browser, restart, concurrency, outage, and browser E2E gates.**
- Advantages: Tests the real cross-instance and privilege properties that unit tests cannot prove.
- Disadvantages: Slower release and more test infrastructure.
- Impacts: Protects customers and data; creates operational evidence and troubleshooting work; does not substitute for hosted or production verification.
- Cannot safely approve yet if: the owner is unwilling to require the gates before enabling writes.
- Approval status: **PENDING OWNER APPROVAL**.

## Decisions requiring separate authorization

These actions are not covered merely by approving a design option:

- Creating the dedicated database role or changing any role, credential, grant, or RLS policy.
- Creating, applying, publishing, or rolling back a migration.
- Creating storage buckets or changing object ownership/retention.
- Enabling click, impression, or conversion collection or new request metadata.
- Removing, migrating, or overwriting browser-local campaign data.
- Accessing hosted Supabase or production, deploying, publishing, committing, or pushing.
- Modifying Phase 51 session revocation.
- Changing the incident status from **POSSIBLE WRITE — UNRESOLVED**.

## Items that cannot safely be approved yet

The owner should not approve an implementation-ready selection without supplying the missing facts for:

1. Exact role provisioning mechanism and secret ownership for the dedicated server role.
2. Exact public DTO, targeting context, result limits, and whether the projection is API-only or a directly granted view.
3. Named Super Admin authority and any campaign assignment model.
4. If metrics are enabled: privacy basis, server signals, rate limits, idempotency window, retention, and deletion.
5. Exact audit/campaign/event retention requirements.
6. Storage bucket/object ownership, size/MIME limits, and CTA allowlisted origins.
7. Feature-flag owner, deployment sequence, rollback authority, and required evidence sign-off.

Until these are answered, the safe response is **DEFER**, not approval by default.

## Final owner response template

```text
BookOurSpace Phase 52B.5 owner approval response

Owner:
Date/time:
Decision scope: design approval only / Phase 52C local implementation / other:

For each item, write APPROVE, REJECT, or DEFER and identify the option.

1. Storage model: APPROVE option __ / REJECT / DEFER. Conditions:
2. Database identity: APPROVE option __ / REJECT / DEFER. Role owner:
3. Customer read path: APPROVE option __ / REJECT / DEFER. Public DTO conditions:
4. Base-table access: APPROVE option __ / REJECT / DEFER. Projection choice:
5. Ordinary Admin capabilities: APPROVE option __ / REJECT / DEFER. Boundaries:
6. Super Admin capabilities: APPROVE option __ / REJECT / DEFER. Named authority:
7. Click tracking: APPROVE option __ / REJECT / DEFER. Privacy basis:
8. Click abuse identity: APPROVE option __ / REJECT / DEFER. Signals/limits:
9. Expiry semantics: APPROVE option __ / REJECT / DEFER. Timezone:
10. Restoration: APPROVE option __ / REJECT / DEFER. Conditions:
11. Repeated/stale mutations: APPROVE option __ / REJECT / DEFER. Conflict behavior:
12. Creative/CTA safety: APPROVE option __ / REJECT / DEFER. Storage/URL allowlist:
13. PostgreSQL outage behavior: APPROVE option __ / REJECT / DEFER. Monitoring:
14. Retention/deletion: APPROVE option __ / REJECT / DEFER. Exact periods:
15. Rollout/rollback: APPROVE option __ / REJECT / DEFER. Flag/rollback owner:
16. Evidence gates: APPROVE option __ / REJECT / DEFER. Required sign-offs:

Separate authorizations granted (list exact actions, or “none”):
Hosted/production access authorized: NO unless explicitly stated:
Migration/role/RLS authorization: NO unless explicitly stated:
Incident status change: NONE; retain POSSIBLE WRITE — UNRESOLVED:

Owner signature/approval:
```

## Final recommendation

**NO-GO pending explicit owner decisions.** No Phase 52C implementation should begin from recommendations alone. Production remains **NO-GO**, and the incident remains **POSSIBLE WRITE — UNRESOLVED**.
