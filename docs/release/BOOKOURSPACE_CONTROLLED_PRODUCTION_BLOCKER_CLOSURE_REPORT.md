# BookOurSpace — Controlled Production Blocker Closure Report

Date: 2026-12-17  
Decision: **NO-GO — hosted owner approvals and deployment evidence remain open**

## Closure matrix

| Issue | Root cause | Actual change / verification | Hosted evidence | Approval / remaining owner action |
|---|---|---|---|---|
| `cli_login_postgres` incident | Role is NOLOGIN/expired but retains `postgres` membership; cleanup is provider/supabase_admin scoped | Existing guarded SQL remains prepared in `supabase/recovery/cli_login_postgres_cleanup_plan.sql`; no local code change needed | Read-only catalog evidence: 0 sessions, membership still present | R-4 field 8 plus explicit cleanup approval; Security owner/DBA executes and independently verifies |
| Booking restrictions | Four hosted module flags are still true | Exact forward/rollback SQL remains in `platform_module_flags_listing_only_remediation.sql`; targeted flag tests pass | Hosted values previously observed true for `function_hall`, `hotels`, `pg`, `services`; no write performed | Separate hosted-write approval to arm and verify |
| Sample-data protection | Safeguards are prepared but unapplied | `sample_record_protection.sql` remains inert and preserves all classified sample records | No hosted change performed | Owner approval to apply; verify triggers and ownership inventory |
| Listing-only deployment | Edge functions are not deployed; Pages/Cloudflare authorization and tooling are absent | Listing-only deployment plan prepared; no source defect identified in local scope | Hosted functions inventory was empty; hosted verification 0 | Release operator approval, environment config, deployment window, rollback owner and smoke approval |
| Owner isolation | Hosted fixtures and authenticated smoke identities are unavailable | Local owner/media isolation tests pass | Hosted A/B isolation not verified | DBA/release owner supplies approved hosted test identities/fixtures and read-only/write test scope |
| Booking/payment fail-closed | Online workflows must remain disabled for launch | 30/30 targeted tests pass; booking/payment boundaries reject missing credentials, forged/foreign/duplicate/invalid operations | Hosted behavior not claimed | Keep booking, inventory, payment and refund routes disabled; later separate activation approval |
| Deferred migrations | Booking/payment RPCs require separate scope and approval | `20261214120000` and `20261214130000` remain deferred; 15-file package and Services exclusion unchanged | No hosted migration executed | Owner records deferral or supplies separate R-6 approvals |
| Recovery | Historical sample restore is deferred, but recovery plan is required before real data | No-cost recovery plan and R-3 artifacts remain prepared | No new restore evidence | Owner approves recovery plan, retention, verifier and cleanup before onboarding |

## Local evidence

Targeted command already completed:

```text
node --test tests/listing-only-module-flags.test.mjs \
  tests/booking-command-contract.test.mjs \
  tests/razorpay-sandbox-webhook.e2e.test.mjs \
  tests/owner-listing-media-isolation.test.mjs
```

Result: **30 passed, 0 failed**.

No new local implementation defect was identified in this pass. Existing guarded
SQL, fail-closed routes and deployment artifacts were preserved.

## Hosted execution boundary

No hosted write, role cleanup, flag change, sample-protection apply, deployment,
migration, credential change or chargeable operation was performed because the
specific approvals are not recorded. Local verification is not promoted to hosted
verification.

Preserved: PostgreSQL 17.11, 15 migration checksums, Services checksum and
exclusion, deferred migrations, and baseline **104 / 98 / 5 / 7 / 15**.

## Authorized execution attempt — 2026-12-17

Approval references received: `R4-LOGIN-CLEANUP-OWNER-APPROVAL` and
`BOS-BOOKING-FLAGS-OWNER-APPROVAL`.

LOGIN preconditions were checked on `obkfgxjzlscungkhbyvq`: PostgreSQL 17.11,
zero sessions, zero owned relations/functions, zero dependency rows, and the
expected single `postgres` membership. The prepared transaction then failed at
`REVOKE postgres FROM cli_login_postgres` with SQLSTATE `42501`: the connected
role lacks `ADMIN OPTION` on role `postgres`. The transaction rolled back.

Independent post-attempt read-only verification confirms the role remains
NOLOGIN/expired, membership remains with `admin_option=false`, and sessions remain
zero. No flag update was attempted after this failed precondition. Required next
action: provider/`supabase_admin` executes the approved membership cleanup, then
independently verifies role absence or NOLOGIN, zero membership, zero sessions and
no dependencies. Production remains **NO-GO**.

## Revised retain-but-disable decision — 2026-12-17

Evidence: `docs/release/evidence/hosted-readonly/20261217-cli-login-retain-state.md`.

The owner-directed decision is to retain `cli_login_postgres` and keep it disabled.
Read-only inspection verified NOLOGIN, expired validity, no superuser/createrole/
createdb/replication/BYPASSRLS, no inheritance, zero sessions, zero owned
relations/functions and zero dependency rows. The residual `postgres` membership
has `SET=true`, `INHERIT=false`, `ADMIN=false`. Current login is blocked, but the
membership remains a residual delegated-role risk if a privileged administrator
restores LOGIN or uses the membership on the role's behalf. No role or membership
change was attempted.

### Blocker status values

- **VERIFIED** — evidence meets the stated control and independent check.
- **PREPARED** — local procedure exists but has not been executed.
- **OWNER ACTION REQUIRED** — an explicit owner decision or approval is missing.
- **BLOCKED EXTERNALLY** — provider/tool authority or hosted evidence is missing.
- **NOT EXECUTED** — intentionally withheld by boundary or missing precondition.
- **NO-GO** — release cannot proceed while a mandatory gate is unresolved.

LOGIN status: **OWNER ACTION REQUIRED / RESIDUAL RISK ACCEPTANCE REQUIRED**;
the gate is not closed because the `postgres` membership remains.

Owner decision package: `docs/release/BOOKOURSPACE_CLI_LOGIN_OWNER_DECISION_RECORD.md`.
Option B—provider removal of the `postgres` membership while retaining the
NOLOGIN/expired role—is recommended. No hosted change was made; LOGIN remains
**OPEN** pending owner decision, provider response and independent SQL evidence.

Membership alternatives analysis: `docs/release/BOOKOURSPACE_CLI_LOGIN_MEMBERSHIP_ALTERNATIVES_REPORT.md`.
Option B—retain the disabled role and have Supabase remove only the `postgres`
membership—is recommended. Option A requires explicit residual-risk acceptance
and does not close the LOGIN gate.

### Provider-assisted LOGIN closure — 2026-12-17

The finalized request is recorded in
`docs/release/BOOKOURSPACE_CLI_LOGIN_OWNER_DECISION_RECORD.md`. It requests only
provider removal of the `postgres` membership while retaining the exact role,
NOLOGIN state and expiration. It explicitly prohibits drop/recreate, LOGIN or
password changes, application-role changes, migrations, booking flags,
deployment and data changes. Provider reference and response are still blank.

LOGIN remains **OPEN / BLOCKED EXTERNALLY**. After provider confirmation, verify
role existence, NOLOGIN, expiration, absent `postgres` membership, zero sessions,
zero owned objects, expected attributes, grants and dependencies before closure.
