# BookOurSpace Phase 31 Billing Idempotency Feasibility Report

## Scope and verdict

This was a read-only local investigation of duplicate and concurrent execution of `POST /api/billing/run-cycle`. No billing cycle was executed, no billing data was mutated, and no source, test, configuration, SQL, migration, RLS, hosted, credential, or Flutter files were changed.

The route is authorization-gated after Phase 29, but its mutation semantics are not safe to treat as idempotent. The repository has no billing-cycle contract, durable billing ledger, transaction boundary, lock, scheduler integration, or recovery state. The correct outcome is **NO-GO for implementing idempotency without owner approval** and **NO-GO for production readiness**.

The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**. Historical PG bookings remain untouched.

## 1. Current billing execution architecture

### Entry points and callers

The local compatibility route is registered in `server.ts`:

- `GET /api/billing/records` loads the local server store after signed-session and current-admin checks.
- `POST /api/billing/run-cycle` loads the same store after the same checks, changes scheduled records, prepends request-supplied records, appends an audit entry, persists the store, and returns the resulting collection.

The React caller is `src/components/AdminAnalyticsAndBilling.tsx`, in `handleTriggerEndOfCycleBilling`. It computes two invoice-shaped records in the browser, updates browser local storage immediately, and then sends them as `newRecords`. The fetch shown in the component does not include the session header required by the server gate; it catches failure and keeps optimistic local state, so the UI can diverge from the server.

No scheduler, cron, queue worker, webhook, background job, or other caller of `/api/billing/run-cycle` was found. Package scripts contain no billing scheduler. The route is a manual/admin-compatible local endpoint rather than a proven durable billing engine.

### Storage and execution sequence

`ServerStoreData.billingRecords` and `DEFAULT_BILLING_RECORDS` are defined in `server.ts`. `loadServerStore()` reads the JSON compatibility store; `saveServerStore()` writes a temporary JSON file and renames it into place.

The cycle route performs:

1. Signed-session verification and current-admin recheck.
2. Parsing of `cycleName`, commission/GST percentages, and `newRecords` from the request.
3. A complete JSON-store read.
4. Conversion of every `auto_scheduled` record to `invoice_sent`/sent.
5. Prepending all client-provided records and truncating to 100.
6. Appending an audit entry whose id uses a timestamp suffix.
7. Store replacement and response.

There is no durable cycle entity, server-generated cycle key, request idempotency key, uniqueness constraint, compare-and-swap version, database transaction, advisory lock, or email outbox in this path.

## 2. Duplicate and concurrent execution risks

| Scenario | Finding | Status |
|---|---|---|
| Two simultaneous authorized requests | Both can read the same pre-update JSON and each can replace the complete store; last write may overwrite the other | Confirmed implementation risk |
| Retry after timeout/unknown response | No idempotency key or completed-cycle lookup; retry can prepend the same records and append another audit event | Confirmed |
| Client retry with regenerated payload | Client-generated IDs/timestamps are not a durable server cycle identity | Confirmed potential |
| Partial persistence failure | `saveServerStore()` returns a boolean, but the route ignores it and still returns success with in-memory data | Confirmed implementation risk |
| Server restart during execution | No in-progress marker, lease, resume, or reconciliation state | Unverified operational behavior |
| Scheduler/manual overlap | No scheduler was found, but no contract prevents overlap if one is added | Future/unverified |
| Completed-period reprocessing | No completed-period lookup or uniqueness check | Confirmed |

The current admin gate limits who can invoke the route; it does not provide financial mutation idempotency.

## 3. Locking and transaction evidence

No billing-specific lock or transaction exists. Temporary-file plus rename protects an individual replacement write from being visibly partial, but it does not serialize the preceding read/transform/write sequence across requests or processes.

The repository contains advisory-lock patterns for unrelated PostgreSQL workflows. Those do not protect this JSON route and do not prove billing protection. No billing cycle table, ledger, unique period index, or outbox was found in the inspected billing path. Existing PG invoice/payment migrations are separate and must not be assumed to implement this endpoint's semantics.

## 4. Missing business and finance decisions

The authoritative authorization contract defines who may perform privileged operations, not billing accounting semantics. Owner approval is required for:

1. Canonical billing scope: platform, business/provider, module, or another unit.
2. Unique cycle identity: scope plus period, external run id, or another key.
3. Whether only one successful cycle is allowed per scope/period.
4. Retry rules after failure and after partial completion.
5. Whether partial cycles resume, compensate, or require manual reconciliation.
6. Duplicate response: original result, conflict, or in-progress.
7. Whether manual and scheduled callers share the same key/ledger.
8. Server ownership of invoice numbers, record IDs, rates, and payload fields.
9. Whether email is atomic accounting work or an outbox side effect.
10. Behavior when persistence fails after an external side effect.
11. Audit states for requested, claimed, completed, failed, retried, and reconciled work.

Do not implement a lock or deduplication rule based on guessed semantics.

## 5. Proposed idempotency contract

Subject to product/finance approval:

- Define a server-owned canonical scope and period, and derive a deterministic `cycleKey`.
- Validate and derive financial inputs server-side; do not make browser-generated records authoritative.
- Permit at most one committed success for a `cycleKey`.
- Return the prior result for a completed duplicate without repeating side effects.
- Return a documented in-progress/conflict response when another worker owns the key.
- Record explicit failed/retry/recovery state; do not treat request success as commit success.
- Use the same key and ledger for manual and scheduled invocations.
- Record email/payment side effects in a durable outbox with provider idempotency identifiers where applicable.
- Distinguish requested, claimed, completed, failed, retried, and reconciled audit events.

This is a proposal, not an approved product rule.

## 6. Technical alternatives

### Preferred eventual design: PostgreSQL cycle ledger

Under separate schema/migration approval, use a durable cycle ledger with a unique approved scope/period key, atomic claim, transactional accounting writes, and an outbox for external delivery. This supports multiple workers, restart recovery, and auditability, but requires RLS/service-role design, migration review, and disposable PostgreSQL tests.

### Local compatibility alternatives

A process-local mutex, lock file, or in-memory set could reduce same-process races, but cannot coordinate processes, survive restart, or prove durable completion. A file lock also introduces stale-lock recovery. These are not production billing solutions and should only be considered if the compatibility route remains explicitly supported.

## 7. Failure and recovery requirements

| Failure | Required behavior |
|---|---|
| Timeout after commit | Query the durable cycle key and return the recorded result |
| Worker dies before commit | Lease/heartbeat or explicit recovery state |
| Worker dies after accounting before email | Durable outbox and replay-safe delivery |
| Email succeeds but commit fails | Defined ordering and reconciliation |
| Two workers claim one cycle | Unique key plus atomic claim; loser does not execute |
| Existing key with different payload | Reject payload mismatch |
| Rate changes mid-run | Snapshot approved rates in the cycle record |
| Current JSON write fails | Return failure based on durable result; never report success after ignored write failure |

## 8. Local test feasibility

Safe future tests include pure cycle-key/payload canonicalization tests, duplicate-handler tests with a disposable repository, concurrent claim tests with controlled dependencies, failure-injection tests, restart/recovery tests against approved local PostgreSQL, and preservation of the existing authorization regression.

The current route is not suitable for duplicate-execution proof without an injectable repository or approved disposable store seam. Running the real route would mutate billing data, so it was not run. Existing browser/integration harnesses are not evidence for this contract and must not execute billing cycles for feasibility work.

Required future assertions:

1. Identical concurrent requests produce one committed cycle and one set of side effects.
2. A retry retrieves the original result.
3. A different payload for an existing key is rejected.
4. Concurrent claims cannot both enter accounting.
5. Failed attempts have deterministic retry/recovery behavior.
6. Restart preserves cycle state.
7. Manual invocation still requires the current admin session.

## 9. Required approvals and prerequisites

Before implementation:

- Product/finance approval of scope, period, duplicate, retry, partial-failure, and side-effect semantics.
- Approval for any PostgreSQL schema/migration, unique constraint, RLS, grant, or service-role change.
- Disposable local PostgreSQL test plan with isolated roles, fixtures, cleanup, and no hosted credentials.
- Decision whether the JSON compatibility route remains supported or becomes read-only/removed.
- Server-side billing inputs and invoice identifiers.
- Approved email/payment-provider idempotency and reconciliation approach, if in scope.
- Independent review of implementation and regression evidence.

## 10. Commands and results

Commands run:

```sh
git status --short --branch
rg -n "billing|run-cycle|run cycle|billing cycle|cycle_id|cycleId|invoice|settlement|scheduler|cron|setInterval|lock|advisory|transaction" server.ts src tests supabase --glob '*.ts' --glob '*.mjs' --glob '*.sql'
sed -n '90,270p' server.ts
sed -n '777,850p' server.ts
sed -n '610,825p' src/components/AdminAnalyticsAndBilling.tsx
node -e "const p=require('./package.json'); console.log(JSON.stringify(p.scripts,null,2))"
rg --files | rg -i 'billing|invoice|settlement|cycle'
node --test tests/authorization-negative-gaps.test.mjs
git diff --check
```

Results:

- Billing route/store: `server.ts`.
- Browser caller: `src/components/AdminAnalyticsAndBilling.tsx`.
- No local scheduler/background caller found.
- No billing-specific transaction, lock, ledger, idempotency key, or uniqueness mechanism found in the inspected path.
- Focused authorization regression: **8 passed, 0 failed, 0 skipped**. This is static route-contract coverage; it does not execute billing.
- `git diff --check`: **passed**.
- Trailing-whitespace and secret-value scans on changed source/test files: **passed**. Literal environment-variable names in documentation were not treated as secret values. No sensitive values were printed.

No billing execution command, database service, Docker, Supabase CLI, SQL, hosted resource, credential, or production resource was accessed.

## 11. Change control and production status

Before this report, the worktree already contained extensive dirty and untracked files from prior phases. They were preserved. This phase created only:

`docs/security/BOOKOURSPACE_PHASE31_BILLING_IDEMPOTENCY_FEASIBILITY_REPORT.md`

No source, test, configuration, SQL, migration, RLS, infrastructure, Flutter, or historical-booking changes occurred.

**Production readiness: NO-GO.**

Recommended next phase: obtain the billing/finance contract and approvals, then implement a disposable PostgreSQL-backed cycle ledger plus concurrency and failure-injection tests.
