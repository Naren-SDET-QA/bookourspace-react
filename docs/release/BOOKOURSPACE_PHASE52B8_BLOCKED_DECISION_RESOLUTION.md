# BookOurSpace Phase 52B.8 — Blocked Decision Resolution & Implementation Readiness

Date: 2026-11-30  
Mode: read-only assessment; no implementation authorization

## Final status

The four blocked decisions are **not approved**. This report resolves their requirements at design level and identifies safe alternatives, but it does not convert recommendations into owner approvals.

Phase 52C remains **NO-GO** until the owner explicitly resolves Decisions 6, 7, 8, and 11 and separately authorizes any role, permission, migration, telemetry, deployment, or infrastructure action.

Production remains **NO-GO**. The incident remains exactly **POSSIBLE WRITE — UNRESOLVED**.

## Repository identity and status comparison

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Phase 52B.7 recorded baseline: 45 modified tracked entries, 41 untracked entries, 86 total.
- Current read-only observation: 48 modified tracked entries, 53 untracked entries, 101 total.
- Delta from the recorded baseline: +3 modified entries, +12 untracked entries, +15 total entries.

The status delta was observed, not created or modified by this phase. Existing dirty and untracked files were preserved. The newly observed advertisement-related paths include `src/lib/advertisementClient.ts`, `src/server/advertisementApi.ts`, `src/server/advertisementRepository.ts`, `src/server/advertisementValidation.ts`, `supabase/migrations/20261130120000_advertisement_campaigns.sql`, advertisement tests, and `e2e/advertisement-fail-closed.spec.ts`. Their presence is not treated as approval or as evidence that implementation is safe or complete.

No SQL was executed, database was started, hosted Supabase or production was accessed, and no role, grant, RLS, credential, or Phase 51 session-revocation work was changed.

## Decision 6 — Super Admin capabilities

### Owner selection currently recorded

The owner selected Option 2: **unrestricted advertisement and database administration**. It remains **BLOCKED — NOT APPROVED**.

### Unresolved requirement

“Everything” is not a safe permission boundary. It would allow an advertisement workflow to alter database roles, credentials, grants, RLS, retention, or infrastructure, collapsing application administration and infrastructure authority into one path. The current repository does not establish such a capability, and this phase cannot invent or authorize it.

### Safe alternatives

1. **Recommended:** Super Admin may edit all campaign content and lifecycle fields live, archive/restore, and review approved ad audit data. Database roles, credentials, grants, RLS, retention jobs, storage policy, and infrastructure remain outside the ad API.
2. Split authority: Super Admin campaign controls plus a separate, separately authenticated deployment/infrastructure control plane with independent approval and audit.
3. Keep Option 2 rejected/blocked until a security architecture, separation-of-duties review, credential model, break-glass process, immutable audit policy, and explicit infrastructure authorization exist.

### Required owner resolution

The owner must confirm whether “everything” means campaign data only (safe Option 1) or also infrastructure/database administration (unsafe to approve in this feature). If infrastructure control remains desired, it requires separate authorization and a separate design; it cannot be granted through advertisement endpoints.

## Decision 7 — Click tracking and telemetry

### Owner selection currently recorded

The owner selected Option 2: **enable clicks only after privacy, rate-limit, and retention approval**. It remains **BLOCKED — NOT APPROVED**.

### Unresolved requirements

Before any click collection, the owner must define:

- Purpose and business need for clicks; impressions and conversions remain disabled unless separately approved.
- Privacy basis/notice, data minimization, user choice or consent requirements where applicable, and prohibited sensitive attributes.
- Exact server-derived rate-limit dimensions, limits, windows, response behavior, and monitoring.
- Idempotency-key format, maximum length, hashing, campaign/window scope, replay lifetime, and duplicate response.
- Whether any IP, user-agent, session, or device signal is retained; recommendation is to derive transient signals and avoid raw storage.
- Event retention and deletion period; no click-event retention is approved by Decision 14 because clicks are deferred in the initial release.
- Public contract: no raw events or event counts in customer responses.
- Fail-closed behavior when the event store or limiter is unavailable.

### Safe alternatives

1. **Recommended initial release:** disable clicks, impressions, and conversions entirely. Keep the campaign schema free of fabricated counters.
2. Enable clicks only in a later, separately flagged release after privacy, limits, retention, and event-schema approvals pass.
3. Do not use browser fingerprints or raw client-supplied identity as authoritative abuse controls.

### Decision 7/8 dependency

Decision 8 cannot be approved or enabled independently of Decision 7. Decision 7 determines whether click events exist; Decision 8 determines how enabled clicks are deduplicated and rate-limited. Decision 7 must first have an approved privacy/telemetry scope. Only then can Decision 8 be finalized with concrete limits and retention. Until both are approved, no click endpoint, event table, event grant, telemetry flag, or client event call may be enabled.

## Decision 8 — Click abuse identity

### Owner selection currently recorded

The owner selected Option 1: **server-derived coarse rate-limit signals plus bounded hashed idempotency keys**. It remains **BLOCKED — NOT APPROVED** because Decision 7 is blocked and the concrete policy is incomplete.

### Required safe policy

If clicks are later approved:

- Browser supplies only an opaque campaign ID and bounded idempotency key.
- Server derives the rate-limit key from privacy-approved transient network/session/device signals; client fingerprints are never authoritative.
- Hash idempotency keys with a server-held secret or equivalent approved keyed digest; never store the raw key.
- Enforce unique logical insertion by campaign, bounded time window, and hashed key.
- Rate-limit before insertion and recheck atomically in the transaction.
- Reject malformed, expired, replayed, cross-campaign, and over-limit requests without creating rows.
- Return a documented duplicate result without incrementing any metric twice.
- Do not retain raw IP/user-agent unless a separate privacy decision explicitly authorizes it.
- Keep raw events inaccessible to `anon`, `authenticated`, and customers.

Concrete numeric limits and retention remain owner decisions. A recommendation is not approval.

## Decision 11 — Concurrent edit merge policy

### Owner selection currently recorded

The owner selected Option 3: **merge changes automatically**. It remains **BLOCKED — NOT APPROVED**.

### Safe field-level merge policy

Automatic merge may be considered only for disjoint, non-authoritative content fields and only when both versions derive from the same base revision.

Allowed automatic merge candidates:

- `headline`, `subheadline`, `ctaText`, and `badgeText` when only one version changed each field.
- `image_ref` only if the other version changed no creative field and the referenced object passes ownership validation.

Never automatically merge these fields:

- `status`, `start_at`, `end_at`, placement, section, audience, city, budget/spend fields, actor IDs, revision, audit fields, or any security/ownership field.
- Any overlapping edit to the same field.
- Any merge involving archive/restore/publish/pause/resume.

Required algorithm:

1. Read base revision, current row, and submitted patch.
2. Compute changed field sets against the base revision.
3. If field sets are disjoint and every changed field is on the safe allowlist, apply one atomic update and increment revision once.
4. If fields overlap, a lifecycle/security field is touched, the base is missing, or validation differs, return `409 REVISION_CONFLICT` with no write.
5. Write one audit event describing the merged field set and both contributing revisions.
6. Never merge actor, permission, lifecycle, targeting, dates, or financial values.

### Safer alternative

Reject Option 3 and use Option 1 from the original register: strict `expectedRevision`, one winner, explicit conflict, and user reconciliation. This is the recommended first release because it has fewer hidden semantics and a smaller test surface.

### Required owner resolution

The owner must choose either strict revision conflicts or the constrained field-level merge policy above. “Merge everything automatically” is not safe or implementation-ready.

## Separate authorization requirements

The following require separate authorization even if the blocked decisions are resolved:

- Creating a database role or changing credentials, grants, RLS, or permissions.
- Creating/applying/publishing/rolling back a migration.
- Enabling click telemetry, event storage, rate-limit signals, or new request metadata.
- Creating storage buckets or changing object ownership/retention.
- Granting any infrastructure/database administration through an ad API.
- Enabling feature flags, deploying, or publishing the advertisement implementation.
- Accessing hosted Supabase or production.
- Removing/migrating browser-local campaign data.
- Changing Phase 51 session revocation or the incident status.

## Phase 52C implementation-readiness checklist

Phase 52C is ready to plan only after all checks below are explicitly satisfied:

### Owner and scope gates

- [ ] Decision 6 is resolved with campaign-only Super Admin scope, or a separately approved infrastructure-control design exists.
- [ ] Decision 7 has an explicit telemetry/privacy decision; initial-release clicks remain disabled unless approved.
- [ ] Decision 8 has concrete server-derived signals, limits, windows, replay behavior, and retention.
- [ ] Decision 11 has strict revision conflicts or the constrained field-level merge policy, not unrestricted merging.
- [ ] Separate authorization is recorded for every role, grant, RLS, migration, telemetry, storage, feature-flag, deployment, and hosted action.

### Local implementation gates

- [ ] Reconfirm branch, HEAD, complete status, and protected dirty/untracked entries.
- [ ] Reconcile the unexplained 101-entry status before touching implementation.
- [ ] Use only disposable local PostgreSQL; do not run hosted or linked Supabase commands.
- [ ] Additive migration and rollback plan are approved before creation.
- [ ] Dedicated repository and explicit public/admin DTOs are implemented without localStorage/JSON production fallback.
- [ ] Role-denial, RLS/grant, actor-derivation, and Super Admin negative tests pass.
- [ ] Lifecycle, targeting, expiry, revision, merge/conflict, outage, and audit atomicity tests pass.
- [ ] Click tests remain absent/disabled unless Decision 7/8 are fully approved.
- [ ] Two-browser, restart, customer visibility, browser E2E, feature-flag disablement, and non-destructive rollback tests pass.
- [ ] Evidence report separates local unit, local API, disposable PostgreSQL, browser E2E, hosted, and production evidence.

## Current readiness decision

**DESIGN REMEDIATION COMPLETE; IMPLEMENTATION STILL BLOCKED.**

The safe path is to keep Decision 6 limited to campaign administration, defer click telemetry until Decisions 7 and 8 are fully specified and separately authorized, and replace unrestricted automatic merging with strict revision conflicts or the constrained field-level policy above. No recommendation in this report is an owner approval.

Production remains **NO-GO** and the incident remains **POSSIBLE WRITE — UNRESOLVED**.
