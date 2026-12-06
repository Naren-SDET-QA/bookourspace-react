# Owner approval requests — execution gates

Date: 2026-12-05 19:27 IST (13:57Z)
Status: **STOPPED AT GATE 1 — NO APPROVAL RECORDED. Nothing in this document has been executed.**
Gate evidence: `docs/release/evidence/hosted-readonly/20261205T193000Z/approval-gate-check.txt`
Before-state: `docs/release/evidence/hosted-readonly/20261205T193000Z/before-state-for-approval.txt`

> **Canonical owner-completion records:** `docs/release/approvals/README.md` indexes the exact
> records for **R-1 … R-5** (each `PREPARED — AWAITING OWNER`; nothing is approved until the
> owner completes the record and the approval register entry). R-6 remains in this packet.

## Gate 1 result (approval presence check, read-only)

| Check | Exit | Result |
|---|---|---|
| C1 owner approval register "Approved in this session" | 0 | **"None. No restricted operation was performed."** |
| C2 explicit approval markers in repo docs/config | 0 | only the rehearsal runbook's *requirement* text; no approval record |
| C3 approval-named files changed in last 2 days | 0 | none (only this evidence file) |
| C4 approval-related environment variables | 0 | none set (`BOS_RESTORE_APPROVAL_REF` unset) |
| C5 uncommitted approval artifacts | 0 | plans/checklists/matrices only, no executed approval |
| C6 unresolved decision/approval gates in backlog | 0 | 5 unresolved gate markers remain |
| C7 approval record directories | 0 | none |
| C8 `BOS_RESTORE_APPROVAL_REF` | 0 | **unset** |
| C9 explicit `APPROVED` decision lines | 0 | none |
| C10 files modified since backlog written | 0 | evidence + closure report only |
| C11 approval-artifact timestamps | 0 | 2025-11-25 → 2026-12-03; none updated |
| C12 approval of the pending changes | 0 | none found |

**Conclusion:** no owner approval is recorded for any pending change; no hosted write is
permitted. Execution stops here. The requests below are the exact records needed to proceed.

## Hosted before-state (read-only, 2026-12-05T13:57Z)

| Item | Current value | Source |
|---|---|---|
| `bos_recovery_readonly` | `LOGIN`, no SUPERUSER/CREATEROLE/CREATEDB/BYPASSRLS/REPLICATION, no expiry | catalog query exit 0 |
| Direct auth relation grants | **16** | catalog query exit 0 |
| Default-privilege rows in `auth` + `storage` | **2** | catalog query exit 0 |
| Default-privilege rows in `public` (table SELECT) | 1 (intended) | catalog query exit 0 |
| `extensions` USAGE | **true (drift)** | catalog query exit 0 |
| Public tables readable by role | 92 / 92; writes 0 | catalog query exit 0 |
| `cli_login_postgres` | NOLOGIN, expired `2026-12-05T06:07:49Z`, member of `postgres` (`SET=true`, grantor `supabase_admin`) | catalog query exit 0 |
| Hosted migration ledger | 85 rows, latest `20261127170000` | catalog query exit 0 |
| WAL-G | `walg_enabled=true`, `pitr_enabled=false`, **8/8 COMPLETED**, newest `2026-12-05T02:38:54.272Z`, oldest `2026-11-28T02:38:55.457Z` | backups API exit 0 |
| Certifying preflight | **exit 2**: `BLOCKED: role holds SELECT ACLs on 16 auth relation(s)…` | preflight run exit 2 |

No "after" state exists for any request below because no change has been executed.

---

## R-1 · Approve the revoke-only least-privilege ACL remediation (hosted grant change)

> **Owner completion record (canonical):**
> [`docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md`](<docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md>)
> — status **PREPARED / AWAITING OWNER**; the Gate 1 re-check reads this record.

**What would execute** — `supabase/recovery/recovery_role_least_privilege_remediation.sql`
(inert unless armed), exactly these revoke-only statements against `bos_recovery_readonly`:

1. `REVOKE SELECT ON ALL TABLES IN SCHEMA auth FROM bos_recovery_readonly;` (16 grants)
2. `REVOKE SELECT ON ALL SEQUENCES IN SCHEMA auth FROM bos_recovery_readonly;` (no-op today)
3. `ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE SELECT ON TABLES FROM bos_recovery_readonly;`
4. `ALTER DEFAULT PRIVILEGES IN SCHEMA storage REVOKE SELECT ON TABLES FROM bos_recovery_readonly;`
5. `REVOKE USAGE ON SCHEMA extensions FROM bos_recovery_readonly;`

**Blast radius:** catalog-only; the role is not an application role; no data, policy, role
attribute, membership or app-role privilege changes. **Expected after:** 0 auth grants,
0 auth/storage default grants, `extensions` USAGE false, public 92/92 readable, writes 0,
role attributes unchanged. **Verification:** Phase-C postchecks in the file; then the
certifying preflight must reach the RLS gate (not the auth gate).
**Rollback:** transaction aborts on any postcheck failure; a committed reversal requires a
new, separately approved GRANT recreated from the captured inventory (not routine rollback).

**Required recorded approval:**

| Field | Value (owner to complete) |
|---|---|
| Decision | APPROVED / DENIED |
| Change reference | |
| Approver | |
| Date/time | |
| Execution window | |
| Conditions / exclusions | |

---

## R-2 · Record the RLS recovery strategy decision

> **Owner completion record (canonical):**
> [`docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md`](<docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md>)
> — status **PREPARED / AWAITING OWNER DECISION**.

**Recommended:** Option **C — physical-only recovery** via provider WAL-G backup/restore,
keeping `bos_recovery_readonly` as an assessment role. Optional fallback: **A2** dedicated
`bos_backup_dump` role with `BYPASSRLS`, SELECT on `public`/`storage` only, no `auth` USAGE,
short-lived credential. Rejected: B (~100 per-table policies) and A1 (BYPASSRLS on the
assessment role). Details: `docs/recovery/BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md`.

**Required recorded decision:**

| Field | Value |
|---|---|
| Decision | C / A2 / other |
| Approver | |
| Date/time | |
| Rationale / conditions | |
| Review/expiry date | |

---

## R-3 · Approve the isolated PostgreSQL 17 restore rehearsal (safety gate)

> **Owner completion record (canonical):**
> [`docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md`](<docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md>)
> — status **PREPARED / AWAITING OWNER**; it carries the `BOS_RESTORE_APPROVAL_REF` field.

**What would execute:** the chosen path from R-2, never against production.

- Path C: provider restores the recorded recovery point into a **disposable new project**;
  verification queries and storage checks; target deleted/retained with evidence.
- Path A2: approved dump identity produces an encrypted dump; then
  `BOS_RESTORE_DISPOSABLE=1 BOS_RESTORE_APPROVAL_REF=<ref> BOS_RESTORE_DUMP=<path> bash supabase/recovery/logical_restore_rehearsal.sh`
  on a process-owned loopback PG 17.11 cluster.

**Recovery point to approve:** newest WAL-G `2026-12-05T02:38:54.272Z` (status COMPLETED) or
a later named backup at execution time. **Never** restore over `obkfgxjzlscungkhbyvq`.
Runbook: `docs/recovery/BOOKOURSPACE_DISPOSABLE_PG17_RESTORE_REHEARSAL_RUNBOOK.md`.

**Required recorded approval:**

| Field | Value |
|---|---|
| Decision | APPROVED / DENIED |
| `BOS_RESTORE_APPROVAL_REF` | (6–120 chars `A-Za-z0-9._:-`) |
| Path | C / A2 |
| Recovery point | |
| Disposable target | |
| Data handling (artifact location/deletion) | |
| Window / cleanup owner | |

---

## R-4 · Authorize the `cli_login_postgres` Support case (owner/provider action)

> **Owner completion record (canonical):**
> [`docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md`](<docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md>)
> — status **PREPARED / AWAITING OWNER SUBMISSION**; no case has been filed.

**What the owner does:** submit the investigation-only Support case using
`BOOKOURSPACE_CLI001_SUPABASE_SUPPORT_REQUEST.md` and
`docs/recovery/BOOKOURSPACE_CLI_LOGIN_POSTGRES_PROVIDER_ACTION.md`; authorize **no** role,
credential, data or infrastructure change in the case; record case id and redacted response.
**What the agent does not do:** blind REVOKE/DROP or credential reuse.

**Required record:** case id, submission date, provider response summary, disposition, and
post-change verification (`NOLOGIN` + zero `postgres` membership + zero sessions).

---

## R-5 · Accept the WAL-G RPO or approve PITR

> **Owner completion record (canonical):**
> [`docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md`](<docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md>)
> — status **PREPARED / AWAITING OWNER DECISION**.

**Facts to decide on:** `pitr_enabled=false`; 8/8 daily physical backups COMPLETED; newest
`2026-12-05T02:38:54Z`; retention observed 2026-11-28 → 2026-12-05; RPO up to ~24 h.

**Required recorded decision:** ACCEPT daily-window RPO **or** APPROVE PITR enablement
(separate change with billing/retention/verification plan). Record approver and date.

---

## R-6 · Pending migrations (deferred until recovery is proven)

> **Coverage re-verified 2026-12-05 21:20 IST (preparation only, no approval):** 2 of the
> 9 pending migrations have repository rollback SQL (`20261203050000`, `20261204120000`) and
> the other 7 have documented forward-only recovery plans below → **9/9 covered**.
> Manifest 93/93 and the extended pending validator PASS. This does not authorize any apply.

> **Machine enforcement (2026-12-05):** per-migration authorization is enforced by
> `scripts/validate-migration-approval.mjs` (`npm run migration:approval`) and wired into
> `supabase/install_production_migrations.sh --apply` via `BOS_MIGRATION_APPROVALS`. The
> owner creates `docs/release/approvals/R-6-migration-approvals.json` (not present today);
> it must state the target `obkfgxjzlscungkhbyvq`, certifying preflight `PASS`, recovery
> `VERIFIED`, and one `APPROVED` entry per migration with version, exact file, SHA-256,
> change reference, approver, timestamp, window and single-file scope. The installer still
> stops before applying; no migration is executable until the owner records this evidence.

9 local versions are pending (`20261129100000`, `20261130120000`, `20261201000000`,
`20261203050000`, `20261203120000`, `20261204120000`, `20261205123000`,
`20261205124500`, `20261205140000`). Migrations are **not** covered by R-1/R-3 and require individual
approval after: recovery evidence archived, certifying preflight `PASS:`, and per-migration
dependency/rollback review. Repository rollback files exist for `20261203050000` and
`20261204120000`. The other seven need approval of a forward-only recovery plan before any
apply.

**Canonical record:** this section is the request; each approval is recorded per migration
version in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` under “Approved in this
session” (or in `docs/release/approvals/<change-ref>.md`), and is validated against the
`supabase/MIGRATION_MANIFEST.json` hash before apply. No blanket R-6 approval exists.

**Required record:** per-migration APPROVED/DENIED, order, window, recovery point, and
rollback/recovery-plan reference. Each migration advances on its own ladder —
`PREPARED` → `APPROVED` (recorded decision + register entry) → `EXECUTED` (apply, with
operator/timestamp/after-state) → `VERIFIED` (postchecks and certifying `PASS:`) — and no
migration advances because a sibling did.

### Recovery/rollback preparation for the seven forward-only migrations

These are preparation records only; they do not authorize execution. The order is the
manifest order below, after recovery evidence and certifying preflight `PASS:`:

| Version | Dependency / change | Main risk | Recovery plan before approval |
|---|---|---|---|
| `20261129100000` | Creates private session-revocation table, forced RLS, service-role policy | Locking/privilege drift in private schema | Provider physical recovery point; verify table/RLS/grants; no SQL rollback currently present |
| `20261130120000` | Creates ad roles/tables/view, indexes, forced RLS and server-only ACLs | Role/table/view ACL or dependency drift | Provider physical recovery point; verify role is NOLOGIN and ACL/RLS state; no SQL rollback currently present |
| `20261201000000` | Pins five helper function search paths | Function-definition or dependency mismatch | Rehearse on disposable PG17; retain pre-apply function definitions as recovery artifact; no SQL rollback currently present |
| `20261203120000` | Replaces two business authorization helpers with pinned search paths | Authorization behavior regression | Rehearse authorization predicates on disposable target; retain prior definitions; no SQL rollback currently present |
| `20261205123000` | Grants actor-bound stay confirmation only (the unsafe 2-arg revoke is its own file, `20261205124500`) | Booking authorization regression if signature/grants differ | Rehearse RPC grants and ownership/payment predicates; physical recovery point; no SQL rollback currently present |
| `20261205124500` | Revokes `authenticated` EXECUTE on the payment-only `stay_confirm_booking(uuid,text)` path | Re-granting it would restore a payment-confirmation bypass | Idempotent REVOKE; forward-only; provider physical recovery point; any re-grant requires a new, separately approved change; no SQL rollback (rolling it back would restore the bypass) |
| `20261205140000` | Pins authenticated SECURITY DEFINER RPC search paths | RPC runtime resolution regression | Rehearse exact `proconfig` and RPC tests on disposable target; retain pre-apply definitions; no SQL rollback currently present |

`20261203050000` and `20261204120000` have repository rollback SQL and still require
individual approval. Every migration requires a named recovery point, execution window,
owner, verification queries, and an explicit rollback/recovery-plan reference.

---

## How to record an approval (so execution can proceed)

Append to `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` under
"Approved in this session", or create `docs/release/approvals/<change-ref>.md`, with the
fields above. The next execution phase re-runs Gate 1 first; a request with any blank
required field is treated as **not approved** and execution stops again.
