# BookOurSpace Phase 52B.3 — Advertisement Owner Approval Readiness

Date: 2026-11-30  
Scope: approval preparation only; no implementation authorized

## Final recommendation

**NO-GO until the owner records the decisions below.**

The Phase 52B.2 design is technically ready to enter an approval gate, but approval has not been supplied in this phase. Phase 52C must not begin until the owner explicitly approves the selected options and the separately authorized actions are confirmed.

Production remains **NO-GO**. The incident remains exactly **POSSIBLE WRITE — UNRESOLVED**.

## Repository identity and preserved state

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Before this report: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- After this report: 45 modified tracked entries, 41 untracked entries, 86 total status entries.

Only this report was created. No application code, SQL, migration, database, hosted Supabase, production, role, grant, credential, RLS, or Phase 51 session-revocation work was changed.

## Approval decision checklist

The owner should record an explicit **approve / reject / defer** decision for every row. “Approve” must include the option stated in the recommendation column.

| # | Decision in simple language | Recommended decision | Owner status |
|---|---|---|---|
| 1 | Should ads use new relational tables instead of the existing generic JSON module store? | Approve dedicated campaign, audit, and optional click-event tables. They support safe filtering, lifecycle controls, and concurrency. | **PENDING** |
| 2 | Which database identity may access ad data? | Approve a dedicated non-login `bookourspace_ads_server` role used only by the server repository. Do not use browser credentials or broad `service_role` access. | **PENDING** |
| 3 | How should customers read ads? | Approve a server-owned `GET /api/ads` with an explicit public DTO and no direct base-table access. | **PENDING** |
| 4 | May `anon` or `authenticated` read the base tables? | Reject. Grant neither role any base-table privilege; expose only the allowlisted projection if direct view access is later approved. | **PENDING** |
| 5 | What can ordinary admins do? | Approve create/edit/publish/pause subject to fresh server authority and revisions; keep archive/restore, budgets, raw audit, and raw events Super Admin-only or disabled initially. | **PENDING** |
| 6 | What can Super Admins do? | Approve archive/restore and approved audit review; never allow ad APIs to alter grants, roles, retention, or credentials. | **PENDING** |
| 7 | Should click tracking be enabled now? | Defer clicks, impressions, and conversions from the first persistence release unless privacy, retention, and rate-limit values are approved. | **PENDING** |
| 8 | If clicks are enabled, what identifies abuse? | Use server-derived coarse rate-limit signals plus bounded hashed idempotency keys; never trust browser fingerprints or raw client identity. | **PENDING** |
| 9 | How does expiry work? | Query-only expiry in UTC: inclusive `start_at`, exclusive `end_at`; no background expiry job or `expired` state initially. | **PENDING** |
| 10 | What happens on restore? | Restore always returns an archived campaign to draft; it never republishes automatically. | **PENDING** |
| 11 | What happens on a repeated or stale mutation? | Require `expectedRevision`; one same-revision writer succeeds, stale writers get `409 REVISION_CONFLICT`, and no duplicate transition/audit row is created. | **PENDING** |
| 12 | What creative and CTA destinations are allowed? | Approved storage references and internal routes or allowlisted HTTPS origins only; reject data URLs, unsafe schemes, oversized media, and unowned objects. | **PENDING** |
| 13 | What happens when PostgreSQL is unavailable? | Admin writes and public reads return controlled `503` errors; never use browser localStorage, JSON, or fabricated data in production. | **PENDING** |
| 14 | What is retained and for how long? | Approve exact retention/deletion periods for campaigns, immutable audit events, and optional click events before implementation. | **PENDING** |
| 15 | How is rollout reversed? | Approve expand/contract deployment, feature flags, retained data, and non-destructive rollback. Never drop or overwrite new campaign data during rollback. | **PENDING** |
| 16 | What evidence is required? | Approve disposable PostgreSQL, unauthorized-role, two-browser, restart, concurrency, outage, and browser E2E gates before enabling writes. | **PENDING** |

## Confirmed security model

### Database permissions

The proposed contract is:

| Principal | Base campaign table | Audit table | Click events | Public projection |
|---|---|---|---|---|
| `anon` | No access | No access | No access | `SELECT` only if the projection-view option is approved; otherwise no direct DB access |
| `authenticated` | No access | No access | No access | Same as `anon`; admin authorization is not delegated to this role |
| Dedicated server role | `SELECT`, `INSERT`, constrained `UPDATE`; no delete | `INSERT` only | `INSERT` only if clicks approved | Read as needed by repository |
| Existing `service_role` | Not used as the ad design boundary | Not used | Not used | Never exposed to browsers |

The safer default is server-only API projection, so `anon` and `authenticated` receive no direct database grants at all. If a projection view is selected, it must use an explicit column list, deny base-table access, and be tested for hidden-column leakage. The dedicated role is proposed and does not currently exist; creating it requires separate authorization.

### Public projection

`GET /api/ads` returns only an opaque campaign ID, placement, render-needed section metadata, headline, subheadline, CTA text, server-approved CTA destination, approved image reference/URL, badge text, and safe display metadata. It never returns budgets, spend, actor IDs, revisions, audit fields, raw audience attributes, event counts, internal notes, or fabricated metrics.

The server accepts bounded allowlisted section/city context, normalizes it, applies the targeting predicate, enforces `published` and the UTC active window, caps result size, and uses deterministic ordering. Public outage behavior is `503 ADS_UNAVAILABLE` with no local/browser fallback.

### Admin and Super Admin boundaries

The server verifies the existing signed session and current database-backed admin authority on every mutation. Actor ID, role, revision, timestamps, budget, and status are never trusted from the browser.

Ordinary admins: read admin-safe campaign fields, create drafts, edit approved fields, publish, pause, and resume under policy.  
Super Admins: additionally archive/restore and approved audit review.  
Neither role: changes database grants, roles, retention, credentials, or raw audit/event data through the ad API unless separately approved.

### Click and lifecycle rules

Click tracking is off by default. If separately enabled, the server derives rate-limit identity from privacy-approved connection/session/device signals, treats the client key only as a bounded idempotency token, hashes it, scopes uniqueness to campaign and a finite window, and inserts atomically. Replays do not add events; excessive traffic returns `429 CLICK_RATE_LIMITED`. Raw IP/user-agent and customer-visible event counts are prohibited unless separately approved.

Lifecycle is:

```text
draft -> published | archived
published -> paused | archived
paused -> published | archived
archived -> draft
```

All mutations require `expectedRevision`. `end_at` is exclusive, stored as UTC, and must be later than server time for publish/resume. Restore returns to draft. Concurrent writers produce one success and `409 REVISION_CONFLICT` for stale writers.

## Remaining blockers

These are approval blockers, not design gaps:

1. Owner has not selected/approved the dedicated role deployment mechanism.
2. Owner has not selected server-only projection versus a directly granted projection view.
3. Exact admin assignment/archive/restore policy is not approved.
4. Click tracking, retention, privacy signals, and limits are not approved.
5. Exact audit and event retention/deletion periods are not approved.
6. Storage bucket ownership and CTA allowlisted origins are not approved.
7. Feature-flag rollout and evidence gates are not approved.

No implementation should proceed while any of these remain pending.

## Security assessment

The remediation design is materially safer than the current browser-local ad path and addresses the Phase 52B.1 blockers. Residual risks are controlled only on paper until tested:

- A dedicated role could accidentally receive excessive privileges during deployment.
- A public projection view could leak columns if implemented with `SELECT *` or unsafe view semantics.
- Rate-limit signals may create privacy or evasion risk if their retention and derivation are not fixed.
- Existing local campaigns contain fabricated/locally incremented metrics and must not be imported as truth.
- A rollback could reintroduce localStorage if the old UI path is not feature-gated and removed only after cutover.
- Hosted RLS/grants, production outage behavior, and cross-device persistence remain unverified.

Security conclusion: **design conditionally acceptable for owner approval; not implementation- or production-ready without the listed approvals and evidence gates**.

## Exact Phase 52C implementation sequence

Phase 52C should execute only after the owner approves the checklist and separately authorizes implementation.

1. Reconfirm root, branch, HEAD, complete status, incident text, and all protected entries.
2. Record the signed owner decisions and freeze the selected API, schema, privilege, lifecycle, metrics, retention, and outage contracts.
3. Create only disposable local PostgreSQL setup artifacts and the approved additive migration; do not apply to hosted Supabase.
4. Implement the dedicated repository and server-side validators with the selected execution identity. Add no production fallback.
5. Implement explicit public and admin API routes with fresh active-admin verification, opaque DTOs, stable errors, and revision checks.
6. Implement audit writes atomically with campaign mutations. Keep click tracking disabled unless its separate approval is present.
7. Add RLS/grant/unauthorized-role tests against disposable PostgreSQL. Verify direct base-table denial and projection allowlisting.
8. Add local unit and API tests for validation, lifecycle, idempotency, targeting, expiry, outage, concurrency, and no fabricated metrics.
9. Run two independent browser/API instances, restart persistence, cross-device visibility, and browser E2E tests. Classify evidence separately.
10. Review the diff and status against the protected baseline. Stop if unrelated files changed.
11. Keep the feature flag off until all local evidence passes and the owner authorizes the next deployment gate.
12. Hosted verification, production migration, production rollout, and incident disposition require separate authorization and separate evidence; they are not part of ordinary Phase 52C implementation.

## Actions requiring separate authorization

- Creating the dedicated database role or changing any existing role.
- Creating, applying, or publishing a migration.
- Changing RLS policies, grants, storage buckets, retention jobs, or credentials.
- Enabling click tracking, impressions, conversions, or collecting new request metadata.
- Removing or migrating existing localStorage campaign data.
- Accessing hosted Supabase or production.
- Deploying, publishing, committing, or pushing any implementation.
- Changing Phase 51 session revocation or the `POSSIBLE WRITE — UNRESOLVED` incident status.

## Evidence and readiness classification

- Design review: completed through Phase 52B.2 and this readiness pass.
- Local unit/API tests for the proposed ads feature: not run; no implementation exists.
- Disposable PostgreSQL tests: not run.
- Browser E2E: not run.
- Hosted verification: not performed.
- Production verification: not performed.

## Final GO / NO-GO

**NO-GO for implementation until explicit owner approval is recorded.** After approval, Phase 52C may begin only within the exact sequence and authorization boundaries above. Production remains **NO-GO** and the incident remains **POSSIBLE WRITE — UNRESOLVED**.
