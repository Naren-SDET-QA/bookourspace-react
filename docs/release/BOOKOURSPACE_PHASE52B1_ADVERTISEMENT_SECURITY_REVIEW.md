# BookOurSpace Phase 52B.1 — Advertisement Security Design Review

Date: 2026-11-30  
Review mode: independent, read-only

## Decision

**NO-GO for implementation pending security corrections and owner approval.**

The Phase 52B design is a good direction: dedicated relational persistence, separate public/admin projections, server-derived actors, revision checks, no fabricated metrics, and no production fallback to browser storage. It is not yet an implementation-ready security contract because several controls remain alternatives or approval questions rather than enforceable invariants.

Production remains **NO-GO**. The incident remains exactly **POSSIBLE WRITE — UNRESOLVED**.

## Repository identity and preserved status

- Git root: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`
- Status before review: 45 modified tracked entries, 41 untracked entries, 86 total status entries.
- Status after review: 45 modified tracked entries, 41 untracked entries, 86 total status entries.

Only this review report was created. No application code, migration, SQL, database, hosted Supabase, production, role, grant, RLS, or session-revocation work was performed.

## Review scope and current-state confirmation

The reviewed design was `docs/release/BOOKOURSPACE_PHASE52B_ADVERTISEMENT_PERSISTENCE_SECURITY_DESIGN.md`. Its current-state claims are consistent with the inspected checkout: ads are held in `localStorage` by `adminEnterpriseStore`, the customer strip reads local ads, and the existing server path is a generic admin-module settings endpoint. No dedicated customer ad endpoint or ad-specific repository currently exists.

## Findings

### BLOCKER-1 — Database boundary is not selected precisely

The design permits either a server-only database role/repository or `SECURITY DEFINER` RPCs and also permits a public view/function. These alternatives have materially different privilege and RLS behavior. Without selecting one, it is impossible to prove that `anon` and `authenticated` cannot read base rows or that the public projection cannot be widened accidentally.

Corrected recommendation: select one execution model before implementation. Preferred contract: a server-only PostgreSQL role used only by a dedicated repository, with direct table grants limited to that role; public reads go through a repository query selecting an explicit column list; admin mutations use the same repository after a fresh server-side active-admin check. If RPCs are selected instead, name every function, use `SECURITY DEFINER`, fixed `search_path`, explicit `EXECUTE` grants, no public base-table grants, and tests proving caller claims cannot choose the actor.

### BLOCKER-2 — Public projection and targeting context are underspecified

The design says a public response may include a campaign ID or opaque public key and a “safe audience label,” but does not establish whether IDs are enumerable, whether audience membership is sensitive, or exactly how city/section/audience context is authenticated. A public endpoint must not leak campaign inventory, internal targeting, or existence through response differences.

Corrected recommendation: define a versioned public DTO with an opaque non-sequential public identifier, no audience label unless demonstrably non-sensitive, and a fixed allowlisted request context. Return only campaigns matching server-normalized section/city and a non-sensitive audience class; use consistent not-found/empty behavior and bounded result counts. Document whether location is user-selected, coarse, or account-derived and do not infer protected audience attributes from untrusted browser input.

### BLOCKER-3 — Click anti-abuse identity is unsafe as written

The design says to accept a request fingerprint/rate-limit key. Accepting a browser-supplied fingerprint as authoritative is spoofable and can enable both inflation and denial-of-service. A request ID alone prevents duplicate retries but does not stop many distinct IDs.

Corrected recommendation: derive rate-limit dimensions server-side from trusted connection metadata and a privacy-approved session/device token, treat client request IDs only as idempotency keys, normalize them, bound their length, and scope uniqueness to campaign plus an explicit retention window. Use an atomic insert-on-conflict path and rate-limit before insertion. Do not expose raw event counts to customers.

### HIGH-1 — Lifecycle idempotency is incomplete

Revision checks are specified for edits, but repeated publish/pause/archive/restore calls are only described as “idempotent or conflict.” That ambiguity can produce inconsistent UI retries or accidental transitions.

Corrected recommendation: define each transition exactly. Either repeat the same transition with the same revision as a no-op success, or return a stable `409` with current state; never silently apply a different transition. Require `expectedRevision` for every state-changing request, atomically increment revision on success, and return the current safe state on conflict.

### HIGH-2 — Status model and expiry behavior contradict the minimum schema

The schema lists `draft/published/paused/archived`, while the design treats expiration as query-only and separately allows a stateful expiration job. There is no explicit invariant for campaigns whose end date has passed, nor for editing an expired published row.

Corrected recommendation: choose query-only expiry for the first implementation: a row may remain `published`, but every public query must require the active time window and every publish/resume operation must reject expired windows. If a distinct `expired` state is required, add it explicitly with transitions, audit semantics, and tests. Do not add a background job without an owner-approved operational contract.

### HIGH-3 — Admin authority and Super Admin separation need named capabilities

“Active-admin check” and “if any” Super Admin operations are not sufficient for a security review. The implementation could accidentally give all admins archive, restore, budget, or reporting powers.

Corrected recommendation: define a capability matrix before coding: ordinary admin actions, Super Admin-only actions, and forbidden actions. Resolve authority from the current database-backed profile/session on every mutation; never trust a role from the request body or stale session payload alone. Add negative tests for ordinary admin access to each Super Admin operation.

### HIGH-4 — Creative and CTA controls are not enforceable enough

“Approved storage reference” and “approved HTTPS URL” are design intentions, not a validation contract. The current UI accepts data URLs and arbitrary strings, so migration could carry unsafe or oversized content.

Corrected recommendation: define an allowlisted storage bucket and object-path ownership rule, prohibit `data:`, `javascript:`, userinfo-bearing, non-HTTPS, and unapproved-host URLs, bound byte length and dimensions, and validate the final normalized value server-side. Prefer internal route/query targets over arbitrary external navigation. Public responses should emit a server-generated safe URL or signed URL with controlled expiry.

### HIGH-5 — Rollback does not address schema/data compatibility

The design says application rollback is additive and avoids dropping tables, but does not define how an old application behaves after new rows or lifecycle states exist, or how a feature flag prevents old localStorage data from being reintroduced.

Corrected recommendation: use expand/contract sequencing. First deploy inert schema and repository tests, then deploy code that can read the new shape while writes remain disabled, then enable writes, and only later remove the local path. Define rollback as disabling writes/reads and retaining data, with an explicit compatibility check. Never silently repopulate durable ads from browser storage.

### MEDIUM-1 — API contracts omit pagination, ordering, and cache/ETag semantics

Admin listing and public reads have no page size, maximum result count, stable ordering, or cache invalidation contract. `no-store` is safe but may be unnecessarily costly; changing it later can create stale customer visibility.

Corrected recommendation: specify bounded pagination or a hard result cap, deterministic ordering, maximum payload size, and an explicit cache policy. If caching is introduced, key it by targeting context and revision/ETag and invalidate on publish/pause/archive.

### MEDIUM-2 — Audit and retention are deferred too broadly

The design requires audit rows but leaves retention, immutable fields, and who can read them open. This is an operational and accountability gap for publish, pause, archive, restore, and creative changes.

Corrected recommendation: at minimum, audit event type, campaign ID, server-derived actor, prior/new status, prior/new revision, timestamp, and request correlation ID. Make it append-only, deny public access, and obtain an explicit retention/deletion approval before implementation.

### MEDIUM-3 — Public outage behavior remains unresolved

The design allows a controlled error or empty unavailable state. Those have different customer and monitoring semantics; an empty response can be mistaken for “no campaigns” and hide an outage.

Corrected recommendation: choose a documented `503 ADS_UNAVAILABLE` response with no stale/local fallback, plus monitoring, or explicitly approve a server-side cache with freshness bounds. Never return browser-local campaigns as a production outage fallback.

### LOW-1 — Campaign identifier privacy and enumeration need a stated choice

Even an opaque public ID can permit campaign-count or lifecycle inference through timing and response changes.

Corrected recommendation: use UUID/opaque identifiers, bounded responses, uniform error behavior, and avoid exposing admin listing totals or internal ordering to public callers.

### LOW-2 — Metrics wording should distinguish delivery from render

The design correctly rejects fabricated impressions but does not define what a server-observed delivery means in a browser with blockers, retries, or prefetching.

Corrected recommendation: defer impressions and conversions entirely from the first persistence release unless measurement semantics, consent/privacy basis, deduplication, and retention are approved. Click tracking alone must not be labeled conversion or impression evidence.

## Review of the ten requested controls

| Control | Result | Required action |
|---|---|---|
| Public fields only | Partial | Freeze an explicit versioned DTO; remove ambiguous audience/ID fields. |
| RLS and grants | Partial | Select one privilege model and prove base-table denial with role tests. |
| RPC/admin verification | Partial | Name the repository/RPC contract and derive actor server-side. |
| Super Admin separation | Partial | Approve a named capability matrix and negative tests. |
| Click abuse/duplicates | Partial | Server-derive rate-limit identity; atomic idempotency and retention. |
| Targeting/expiry | Partial | Freeze trusted context and choose query-only versus stateful expiry. |
| Lifecycle safety | Partial | Specify exact repeat-transition behavior and audit fields. |
| Concurrent edits | Present in principle | Apply revision checks to every mutation, including transitions. |
| API/error completeness | Partial | Add pagination, limits, outage, cache, and idempotency semantics. |
| Migration/rollback | Partial | Use expand/contract compatibility and explicit data-preserving rollback. |

## Approval checklist before implementation

Owner approval must explicitly record:

1. Dedicated relational tables and the single selected database execution model.
2. Exact public/admin DTOs, identifiers, targeting context, limits, ordering, and cache policy.
3. Exact RLS, grants, view/RPC/repository boundary, and unauthorized-role test matrix.
4. Ordinary-admin and Super Admin capability matrix.
5. Lifecycle transition and repeated-request semantics, including expiry policy.
6. Creative storage/URL validation and ownership rules.
7. Click decision, server-derived rate limits, idempotency key scope, privacy, retention, and whether impressions/conversions are deferred.
8. Public outage behavior and monitoring requirements.
9. Expand/contract migration sequence and rollback compatibility plan.
10. Disposable local PostgreSQL, two-browser, restart, browser E2E, hosted, and production evidence gates. No local result may substitute for hosted or production verification.

## Final review decision

**NO-GO.** Approve implementation only after the BLOCKER and HIGH findings are resolved in the design and the owner records the ten decisions above. No implementation was performed in this review.

Production remains **NO-GO** and the LOGIN incident remains **POSSIBLE WRITE — UNRESOLVED**.
