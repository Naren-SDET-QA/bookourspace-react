# BookOurSpace Phase 32 Billing Architecture Decision Proposal

## Status and scope

This document is an implementation-ready proposal, not an approval. Phase 32 is read-only planning. No application source, tests, configuration, SQL, migrations, RLS, billing records, hosted resources, credentials, deployments, infrastructure, or Flutter files were changed. No billing cycle was executed.

Production remains **NO-GO**. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## 1. Current baseline

The current local compatibility path is:

- `GET /api/billing/records` and `POST /api/billing/run-cycle` in `server.ts`.
- Signed-session authentication and current-admin authorization are present from Phase 29.
- Billing records are read from and written to a local JSON store.
- The cycle route accepts `cycleName`, commission/GST percentages, and `newRecords`, transitions `auto_scheduled` records, prepends supplied records, appends an audit entry, and replaces the store.
- `src/components/AdminAnalyticsAndBilling.tsx` generates invoice-shaped records in the browser, updates local storage optimistically, and calls the route without the cycle contract proposed here.
- No scheduler, durable cycle ledger, transaction, lock, uniqueness constraint, recovery state, or outbox was found.

The existing authorization boundary must remain unchanged while billing semantics are redesigned.

## 2. Recommended policy defaults — pending approval

| Decision | Recommended default | Consequence if approved |
|---|---|---|
| Unique cycle identity | Server-owned `cycleKey = scope + billing period`; scope must be approved first | Same business/period can be recognized across retries and callers |
| One cycle per scope/period | One successful cycle per approved scope and period | Prevents silent duplicate accounting; corrections need an explicit adjustment workflow |
| Same-cycle duplicate | Return the original completed result | Safe client retries; no repeated accounting or email |
| Concurrent duplicate | One request claims processing; others receive documented in-progress/conflict | Requires durable atomic claim |
| Failed cycle | Retry only when state is explicitly retryable | Avoids blind reprocessing of unknown partial work |
| Partial completion | Recover through durable state/outbox and reconciliation, not rerun everything | Requires clear accounting/email ordering |
| Completed cycle reprocessing | Prohibited by default; use a separately approved correction/adjustment flow | Preserves auditability |
| Manual vs scheduled | Same cycle key and ledger | Prevents scheduler/manual overlap |
| Admin reporting | Show completed, in-progress, failed/retryable, and recovery-required states with cycle key and period | Makes duplicate and failure outcomes understandable |
| Audit retention | Actor, scope, period, cycle key, payload digest, claim/transition timestamps, attempts, result/error class, and side-effect status | Supports review and reconciliation without storing secrets |

These are recommendations only. Product/finance owners must approve or revise them before implementation.

## 3. Decisions requiring explicit owner approval

Approval is required for:

1. Billing scope: platform-wide, business/provider, module, or another unit.
2. Billing period definition and timezone/cutoff.
3. Whether scope-plus-period is the unique business key.
4. Rates, GST source, rounding, and which snapshot applies to a cycle.
5. Source of truth for bookings, subscriptions, invoice numbers, and provider identity.
6. Whether browser-supplied `newRecords` is removed, treated as a proposal, or validated against server data.
7. Duplicate response status/body and admin UI wording.
8. Retry policy after timeout, persistence failure, partial accounting, and email failure.
9. Whether a completed cycle can be corrected, voided, or reissued.
10. Manual/scheduled authority and who may perform recovery.
11. Email/provider payment side-effect ordering and idempotency keys.
12. Retention and privacy rules for billing/audit data.
13. Whether the local JSON route remains supported, becomes read-only, or is removed after migration.

No implementation should choose these silently.

## 4. Persistence architecture comparison

| Option | Atomicity | Concurrency | Crash recovery | Duplicate prevention | Audit/integrity | Complexity | Production suitability |
|---|---|---|---|---|---|---|---|
| Current local JSON | File replacement only; no read-modify-write transaction | Unsafe across requests/processes | None | None | Weak and bounded by truncation | Low | Not suitable |
| Process-local lock/memory dedup | Same-process best effort | Fails across workers/restarts | None | Temporary only | Weak | Low/medium | Not suitable |
| File lock/versioned JSON | Can serialize selected local writes | Fragile across processes and stale locks | Manual/complex | No durable cycle history unless expanded | Limited | Medium | Not suitable for financial authority |
| PostgreSQL cycle ledger | Transactional | Unique key plus row/advisory claim | Durable state and recovery | Database uniqueness and completed result | Strong | High | Recommended |
| PostgreSQL ledger plus outbox | Transactional accounting plus durable side-effect queue | Claim/lease and queue workers | Explicit retry/recovery | Strong for accounting and delivery | Strongest | High | Recommended if email/payment side effects are in scope |

### Recommendation

Use a PostgreSQL-backed cycle ledger plus an outbox for external delivery, under separate schema/migration/RLS/service-role approval. Keep the JSON path non-authoritative during transition. Do not simulate production correctness with a mutex or JSON rewrite.

Proposed conceptual records:

- `billing_cycles`: cycle key, scope, period, payload digest, status, approved rate snapshot, actor/source, claim lease, attempt count, timestamps, result/error metadata.
- `billing_cycle_items` or existing authoritative invoice ledger: server-derived line items tied to the cycle.
- `billing_outbox`: side-effect type, stable idempotency key, payload reference, state, attempt/error metadata.
- Audit records: immutable lifecycle events, subject to approved privacy/retention rules.

Exact schema and RLS are not proposed for implementation in this phase.

## 5. Proposed lifecycle

States:

- **pending** — request accepted and awaiting claim.
- **processing** — one worker owns the active claim.
- **completed** — accounting commit and required durable outputs are complete; terminal.
- **failed** — attempt ended unsuccessfully; terminal only if policy says no retry.
- **retryable** — safe to retry under explicit policy.
- **recovery-required** — outcome is ambiguous or needs human reconciliation; no automatic rerun.

Valid transitions:

- pending → processing
- processing → completed
- processing → retryable
- processing → failed
- processing → recovery-required
- retryable → processing
- recovery-required → processing only through an approved recovery action
- completed → no normal transition; correction uses a separate approved adjustment flow
- failed → no automatic transition unless policy explicitly marks it retryable

Duplicate handling:

- Existing completed key: return stored result.
- Existing processing key with valid lease: return in-progress/conflict.
- Existing retryable key: retry only under approved authorization/policy.
- Existing recovery-required key: deny automatic retry and direct to recovery.
- Same key with different payload digest: reject as a conflict.

The exact distinction between failed and retryable requires finance approval.

## 6. Failure and recovery strategy

- Claim cycle atomically with a unique key and lease/heartbeat.
- Snapshot approved inputs before accounting.
- Commit accounting and cycle state in one database transaction.
- Enqueue external email/payment work durably after the accounting decision.
- Use stable side-effect identifiers and provider-supported idempotency where available.
- On timeout, query by cycle key rather than rerunning.
- On worker loss, expire/reconcile leases according to policy.
- If accounting and side effects disagree, mark recovery-required and require an approved reconciliation action.
- Never report success when durable commit fails.
- Preserve failure class and attempt metadata without logging tokens, credentials, or unnecessary personal data.

## 7. Security requirements

Preserve all existing controls:

- Verify signed session tokens on every manual API invocation.
- Re-evaluate current active admin authority server-side.
- Keep service-role credentials server-only and use them only after actor authorization.
- Derive billing scope, provider/business identity, rates, bookings, and invoice identifiers from trusted server/database state.
- Treat client IDs, roles, metadata, financial totals, and `newRecords` as untrusted input.
- Validate payload shape, numeric ranges, period format, scope, and payload digest.
- Prevent cross-business billing data access through database predicates and server checks.
- Do not expose billing records or audit details to customers/providers.
- Do not weaken RLS or use client metadata as authority.
- Redact credentials, session material, payment data, and unnecessary personal data from logs.

Hosted migration parity, deployed secrets, and production behavior remain unverified.

## 8. Implementation stages and gates

| Stage | Work | Required gate and evidence |
|---|---|---|
| 1. Approved contract | Resolve scope, period, rates, duplicate/retry/recovery and side effects | Written product/finance approval |
| 2. Data model | Design ledger, item linkage, outbox, audit retention | Schema/RLS/service-role approval |
| 3. Disposable DB | Add only approved local migration/test harness changes | Disposable target proven; no hosted access |
| 4. Atomic claim | Unique key and transactional claim/lease | Concurrent local tests prove one owner |
| 5. Accounting | Server-side calculation and authoritative item writes | Before/after fixture and invariant tests |
| 6. Recovery/outbox | Retry, reconciliation, stable side-effect keys | Failure-injection and restart tests |
| 7. Admin API | Integrate manual endpoint while preserving auth | 401/403/current-admin regression tests |
| 8. UI | Remove optimistic authority; show durable status | Browser journey and error-state tests |
| 9. Review | Full local validation and independent security review | Production remains blocked until hosted approval/parity |

Each stage should be independently reviewable. A schema or migration change requires separate approval under the standing restrictions.

## 9. Test strategy

Local disposable PostgreSQL tests should cover:

- Unique cycle key under two concurrent claims.
- Same-key completed retry returns the same result.
- Same-key different-payload rejection.
- Active lease conflict.
- Retryable and recovery-required transitions.
- Restart after claim.
- Accounting transaction rollback.
- Outbox replay safety.
- Cross-business isolation and current-admin authorization.
- Untrusted client totals/IDs cannot become authoritative.

Non-database tests can cover canonicalization, state-machine transition rules, handler mapping, and authorization without mutating billing data. Existing Phase 29 billing authorization coverage remains useful but does not prove idempotency.

No test was added in Phase 32.

## 10. Risks and unresolved questions

- The current UI can optimistically diverge when the billing request is rejected.
- The current route accepts client-provided invoice-shaped records and rates after admin authorization.
- Existing local JSON persistence cannot support production-grade recovery.
- Existing PG invoice/payment tables may not be the same authority as this compatibility route; relationship and migration parity need review.
- Email/payment-provider semantics and external idempotency are undefined.
- No scheduler exists locally, so scheduled/manual interaction is unverified.
- Hosted deployment, database policies, grants, secrets, and production billing authority are unverified.
- Historical PG booking ownership remains unverified and untouched.
- Flutter remains out of scope and blocked.

## 11. Evidence and validation

Read-only inspection covered:

- Phase 31 feasibility report.
- Phase 30 billing security report.
- `server.ts` billing route and JSON store.
- `src/components/AdminAnalyticsAndBilling.tsx` billing caller and local-storage fallback.
- Package scripts and repository billing/invoice/cycle references.
- Existing focused authorization test references.

No billing cycle, database write, SQL, migration, hosted request, payment-provider call, or credential operation was performed. No source or test changes were made.

The Phase 31 baseline focused authorization result remains **8 passed, 0 failed**; it is not idempotency evidence.

## 12. Explicit change and readiness statement

Phase 32 created only:

`docs/security/BOOKOURSPACE_PHASE32_BILLING_ARCHITECTURE_DECISION_PROPOSAL.md`

No code or billing data was changed. This proposal does not approve implementation. Required next action is owner review and written approval of the policy decisions, followed by a separately authorized disposable-PostgreSQL implementation phase.

**Production readiness: NO-GO.**
