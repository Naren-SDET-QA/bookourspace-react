# BookOurSpace Phase 52 — Admin Data Persistence & Cross-Device Verification Preflight

Date: 2026-11-30  
Scope: read-only local audit of `/Users/aa/Downloads/bookourspace-react`

## Executive summary

**Implementation is not authorized by this phase.** The checkout has a partially server-authoritative admin-user path, but the React admin dashboard still maintains optimistic browser state and ignores failed server mutations. Advertisement campaigns are primarily stored in browser `localStorage`; the existing admin-module synchronization is fire-and-forget, and the customer ad strip reads only local storage. A second browser or device therefore has no established authoritative campaign read path.

The safe next implementation phase requires explicit approval of the canonical user-management contract, advertisement schema/API/RLS design, lifecycle semantics, metrics policy, and failure/optimistic-update behavior. No application, migration, database, hosted Supabase, session-revocation, Flutter, payment, or production changes were made.

The LOGIN incident remains exactly **`POSSIBLE WRITE — UNRESOLVED`**. Production remains **NO-GO**.

## Repository identity and protected baseline

Recorded before inspection:

| Item | Result |
|---|---|
| Git root | `/Users/aa/Downloads/bookourspace-react` |
| Branch | `feat/universal-gps-tracking` |
| HEAD | `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0` |
| Modified tracked status entries | 43 |
| Untracked status entries | 40 |
| Total status entries | 83 |
| Phase 51 report | Present and read in full |
| Phase 52 report | Absent before audit; created by this phase |
| Migration manifest | PASS — 85 migrations, unique versions, matching checksums |

Every existing status entry was treated as protected user work. No reset, clean, stash, checkout, rebase, cherry-pick, delete, rename, overwrite, commit, push, deploy, hosted Supabase access, linked Supabase CLI command, role inspection, or cross-checkout copy was performed.

## Phase 51 status carried forward

The Phase 51 report accurately records:

- Two-instance runtime verification: **not run**.
- Restart persistence verification: **not run**.
- Browser E2E verification: **not run**.
- Hosted/production verification: **not performed**.
- Disposable PostgreSQL migration application: **passed**; baseline plus 85 migrations applied before the local production guard blocked server startup.

Phase 52 did not modify the session-revocation implementation or claim that it is fully verified.

## Files and endpoints inspected

### Requested files

| Path | Finding |
|---|---|
| `src/lib/adminUsers.ts` | **MISSING**. No file exists at this path. |
| `src/lib/adminAds.ts` | **MISSING**. No file exists at this path. |
| `src/components/AdminDashboard.tsx` | **VERIFIED**. Contains user and ad UI state, optimistic mutations, and server-user fetch/mutation calls. |
| `src/utils/adminEnterpriseStore.ts` | **VERIFIED**. Defines admin users/ads and persists them to `localStorage`; attempts generic module sync. |
| `src/components/LiveSponsoredAdsStrip.tsx` | **VERIFIED**. Reads local admin ads/content and records local click counters. |

### Server/client paths

- `GET /api/admin/users` — verified Google/Supabase-backed profile listing when the production database-authority path is available; local compatibility path otherwise reads the JSON store.
- `POST /api/admin/users` — production returns `GOOGLE_SIGNUP_REQUIRED`; local compatibility mode can write the JSON store but does not create a verified Google identity.
- `PATCH /api/admin/users/:id/status` — routes through verified session and Supabase authority mutation.
- `PATCH /api/admin/users/:id/role` — routes through verified session and Supabase authority mutation.
- `PATCH /api/admin/users/:id/verify` — routes through verified session and Supabase authority mutation.
- `GET /api/admin/modules` and `PUT /api/admin/modules/:moduleKey` — PostgreSQL-backed through `platformSettingsRepository` when configured; otherwise local compatibility handlers use the JSON store.
- `LiveSponsoredAdsStrip` has no server advertisement-fetch call. It calls `loadAdminAds()` and `loadAdminContentSettings()` locally.

## Classification legend

- **VERIFIED** — directly established by local source inspection or existing local tests.
- **NOT VERIFIED** — no adequate local runtime/cross-device evidence.
- **MISSING** — required path or behavior does not exist.
- **BLOCKED** — cannot be safely established without approval, hosted evidence, or an unavailable fixture.
- **PROPOSED** — design recommendation only; not an implementation.

## Admin user management findings

### Current source of truth

**VERIFIED / PARTIAL.** Production user listing and status/role/verification mutations are intended to use verified Google/Supabase identity and database authority. The React dashboard calls those endpoints, but also keeps a browser-local `users` array and writes `bos_admin_users_v2`.

The local compatibility path is not a production authority. It reads/writes the JSON compatibility store and is explicitly unsuitable for production. The requested `src/lib/adminUsers.ts` abstraction is absent.

### Server authorization

**VERIFIED by source, runtime coverage PARTIAL.** The routes require a signed application session. The production listing path additionally verifies a matching Supabase access token and current database admin authority. Mutation helpers call the Supabase authority boundary and return a controlled 503 when it is unavailable. Existing tests cover unauthorized admin routes and forged roles, but a complete browser-context persistence matrix is not present.

### User creation and Google restriction

**VERIFIED.** In production `POST /api/admin/users` returns `409 GOOGLE_SIGNUP_REQUIRED`; admin-created browser records cannot bypass verified Google signup. The local compatibility route is not evidence of production account creation.

### Optimistic update and failure behavior

**MISSING / HIGH RISK.** `AdminDashboard` updates React state and `localStorage`, displays success-oriented notifications, and then invokes server mutations with `void ...` without awaiting or reconciling the result. A failed status, role, or verification request can therefore leave a false local success and stale cross-device state. User creation similarly updates local state before the server response and does not remove/reconcile the optimistic record on failure.

### Reload and second browser

**NOT VERIFIED.** The dashboard merges server users only when the server returns a non-empty list. The local array remains a fallback and may preserve records not present in the authoritative response. No two-browser or reload test proves consistent final state after success/failure races.

## Advertisement persistence findings

### Actual source of truth

**VERIFIED.** `AdminAdCampaign` records are stored under `bos_admin_ads_v3` in browser `localStorage`. `loadAdminAds()` reads only that key; `saveAdminAds()` writes it locally and emits a browser event.

`saveToStorage()` also sends a best-effort `PUT /api/admin/modules/:moduleKey` request with the same payload, but the request is not awaited, errors are ignored, and `loadAdminAds()` does not read the PostgreSQL response. This is synchronization attempt, not a proven source-of-truth contract.

### Cross-device and customer visibility

**MISSING / NOT VERIFIED.** `LiveSponsoredAdsStrip` reads local storage and filters local records. It does not retrieve published campaigns from a server endpoint. Another browser/device cannot be shown to contain the same campaign from the inspected architecture. Customer visibility is therefore not server-backed or independently established.

### Server persistence

**PARTIAL.** The generic PostgreSQL platform-settings migration contains `platform_admin_module_settings` with JSON payloads, revision metadata, and admin-only access. This is a possible storage primitive, but no dedicated advertisement repository, public published-ad endpoint, ad-specific validation, lifecycle transition contract, or customer projection was found.

### Server-side publication rules

**MISSING.** The UI filters status and target section locally. No server-side advertisement query was found that enforces status, start/end windows, audience, target city, section, or active publication for customers.

### Authorization

**PARTIAL / BLOCKED for ads.** The generic admin-module PostgreSQL route is protected by the platform-settings repository and server actor checks when configured. The local compatibility route is admin-guarded but JSON-backed. There is no separate public advertisement read contract and no ad-specific object-level authorization or lifecycle audit path.

### Creative URL safety

**PARTIAL.** The UI accepts an uploaded file as a `data:` URL and passes image URLs into the shared `SafeImage` component. No dedicated server-side ad creative validation, storage ownership, allowed-bucket policy, or payload-size contract was established for campaigns. A future design must reject unbounded inline media and unsafe navigation targets server-side.

### Metrics

**NOT AUTHORITATIVE.** New published campaigns initialize `impressions` to `120` and clicks to `0`; clicks are incremented in local storage by `recordAdClick()`. These are not verified delivery or analytics records and must not be described as real performance metrics.

## Advertisement lifecycle matrix

| Lifecycle feature | Current UI | Server-persisted | Server-authorized | Tested |
|---|---|---|---|---|
| Draft | Present as local `status: draft` | **NOT VERIFIED**; generic module sync is best-effort | Partial via generic admin module route | No dedicated ad test |
| Publish | Present as local status | **NOT VERIFIED** | Partial via generic route | No dedicated ad test |
| Pause | Present as local status | **NOT VERIFIED** | Partial via generic route | No dedicated ad test |
| Resume | UI can set published again | **NOT VERIFIED** | Partial via generic route | No dedicated ad test |
| Edit | No clear dedicated edit persistence contract found | **MISSING** as ad-specific API | **MISSING** as ad-specific object authorization | No |
| Archive | **MISSING**; delete is used instead | **MISSING** | **MISSING** | No |
| Expiry | Date fields exist in local model | **MISSING** server query enforcement | **MISSING** | No |
| Delete | Present as local array removal | **NOT VERIFIED**; generic sync only | Partial, but no ad-specific audit contract | No |
| Impressions/clicks | Local fabricated/accumulated counters | **MISSING** authoritative event store | **MISSING** | No |

## Security and architecture review

### VERIFIED

- Existing admin route guards reject unauthenticated and non-admin access in covered local tests.
- Production user creation refuses to bypass verified Google signup.
- Existing PostgreSQL platform settings use RLS/grants and server-side repository access when configured.
- Existing production persistence guards reject missing/invalid database configuration rather than silently selecting JSON state.
- Session revocation implementation was not changed in this phase.

### NOT VERIFIED

- Cross-browser user-management consistency after successful and failed mutations.
- Cross-device advertisement consistency.
- Published-ad customer visibility from PostgreSQL.
- Server-side date, audience, city, section, status, and creative validation for advertisements.
- Ad lifecycle auditability and object-level authorization.
- Browser E2E for the admin/user/ad journeys.

### MISSING

- Dedicated `adminUsers` and `adminAds` server-facing abstractions.
- A public published-ad read endpoint.
- An ad-specific durable schema or repository contract.
- Awaited mutation reconciliation/error handling in the dashboard.
- Archive state and server lifecycle transitions.
- Authoritative impression/click event storage and reporting.

### BLOCKED

- Choosing whether advertisements belong in `platform_admin_module_settings` JSON or a dedicated relational schema requires owner approval.
- Any migration, RLS, grant, storage, or public API change is prohibited by the Phase 52 prompt.
- Hosted parity, hosted grants, and production deployment behavior remain unverified.

## Proposed design — not implemented

### Admin users

**PROPOSED:** Make server responses authoritative. The dashboard should await each mutation, update local UI only after a successful server response, show an error without a success toast on failure, and refetch the authoritative directory after mutation. Local storage may be removed from the user-management authority path. The production creation contract should remain verified Google signup only.

### Advertisements

**PROPOSED:** Owner approval is required before selecting either:

1. A dedicated relational schema with campaign rows, lifecycle transition/audit rows, publication windows, targeting fields, validated creative references, and optional event rows; or
2. A narrowly scoped JSON module repository with a server-side schema validator and a separate public projection endpoint.

A dedicated schema is preferable for lifecycle transitions, date-window queries, object-level authorization, archive retention, and future truthful metrics. The proposal must define exact table/column names, roles, RLS, grants, storage ownership, creative URL rules, lifecycle transitions, retention, and whether clicks/impressions are collected at all. No names or policies are invented here.

### Public customer projection

**PROPOSED:** A server endpoint should return only campaigns that are published, within the approved date window, targeted to the current section/city/audience, not archived/paused, and safe for public display. It must never return admin-only metadata, budget, spend, internal notes, or fabricated metrics.

## Test matrix for a future implementation phase

### Admin users

- Load authoritative directory, including empty directory.
- Create only through approved verified-Google flow.
- Verify and unverify a user.
- Suspend/reactivate a user.
- Change role with audit reason.
- Reject anonymous, customer, provider, forged-role, and stale-authority requests.
- Confirm failed requests do not change local state or show success.
- Confirm success survives reload and a separate browser context.

### Advertisements

- Create draft and retrieve it from a second browser context.
- Publish and verify customer visibility only within approved targeting/date rules.
- Pause and resume.
- Edit and verify readback.
- Archive and confirm it is not publicly visible.
- Verify expiry and timezone boundaries.
- Reject unauthorized mutations and forged IDs.
- Validate creative URLs and bounded media inputs.
- Confirm no fabricated metrics are emitted.
- Test database outage, retry, stale revision/concurrency, and no fallback.

### Evidence classification

| Evidence | Phase 52 status |
|---|---|
| Local unit/static tests | Existing tests inspected; no new tests run for this read-only phase |
| Local API tests | Existing route tests inspected; no new API tests run |
| Disposable PostgreSQL tests | Not run in Phase 52 |
| Browser E2E | Not run |
| Hosted verification | Not performed |
| Production verification | Not performed |

## Risks, dependencies, and unresolved decisions

1. The dashboard can report a successful local user/ad mutation while the server request fails.
2. Local storage can diverge between browsers and devices.
3. Generic module JSON persistence has no established customer projection or ad lifecycle semantics.
4. Creative data URLs can create payload-size and unsafe-content risks without a server contract.
5. Existing local metrics are not truthful analytics evidence.
6. The canonical source of user authority is split between verified Supabase profiles and compatibility JSON outside production.
7. The local production smoke fixture still needs a safe way to satisfy the project-separation guard before runtime Phase 51 verification can complete.

Before implementation, obtain explicit approval for:

- Canonical advertisement storage model.
- Exact schema/API/RLS/grant design.
- Public customer projection and targeting/date semantics.
- Archive/delete/retention semantics.
- Creative storage and validation policy.
- Error, retry, optimistic-update, and concurrency behavior.
- Metrics collection policy, including whether impressions/clicks are allowed.
- Test fixture changes needed for local production-mode verification.

## Recommended implementation sequence

1. Approve the decisions above without modifying hosted state.
2. Add focused server/domain contracts and tests first.
3. Implement authoritative user mutation reconciliation and remove success-on-failure behavior.
4. Add the approved local migration/repository/RLS/grants only if explicitly authorized.
5. Add public published-ad projection and server-side targeting/date/creative validation.
6. Add disposable PostgreSQL, two-browser, reload, outage, concurrency, and lifecycle tests.
7. Re-run regression, browser, manifest, and local production checks.
8. Keep hosted/production verification separate and keep the release gate **PRODUCTION NO-GO** until independently proven.

## Final verification

- No existing tracked file was modified.
- No existing untracked file was modified or deleted.
- No application code or migration was changed.
- No hosted or production operation was performed.
- Only the new Phase 52 report was created.

Final status remains **PRODUCTION NO-GO** and **`POSSIBLE WRITE — UNRESOLVED`**.
