# R-1 approval record — revoke-only ACL remediation

| | |
|---|---|
| **Record status** | **APPROVED — owner-completed.** |
| Change | Remove the 16 drifted `auth.*` SELECT grants, the `auth`/`storage` default-privilege SELECTs and the `extensions` USAGE from `bos_recovery_readonly` |
| Target project | `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`) — verified from project detail, 2026-12-05 |
| Prepared | 2026-12-05 (Asia/Kolkata), from Gate 1 evidence — no approval values invented |
| Request source | `docs/release/BOOKOURSPACE_OWNER_APPROVAL_REQUESTS_20261205.md` §R-1 |
| Gate 1 evidence | `docs/release/evidence/hosted-readonly/20261205T193000Z/` |

**Status ladder:** `PREPARED` → (owner completes fields) → `APPROVED` → (execution) →
`EXECUTED` → (preflight/postcheck evidence) → `VERIFIED`. This record is at **PREPARED**.
Execution is forbidden until every owner field below is complete and this record reads
APPROVED.

## 1. Missing R-1 fields (the exact Gate 1 blocker)

The following fields are **missing** and must be completed by the owner. Blank or partial
values mean **not approved** and execution stops at Gate 1:

| # | Missing field | Owner entry |
|---|---|---|
| 1 | Decision (`APPROVED` / `DENIED`) | APPROVED |
| 2 | Change reference (ticket/change id) | CHG-R1-20261206-01 |
| 3 | Approver name and role | Thodeti Narendra Babu — Owner |
| 4 | Approval date/time (ISO 8601 + timezone) | 2026-12-06T20:45:00+05:30 |
| 5 | Execution window (start–end + timezone) | 2026-12-06T21:00:00+05:30 to 2026-12-07T01:00:00+05:30 |
| 6 | Conditions / exclusions (write "none" if none) | none |

## 2. Safety confirmations (owner ticks each; no default)

| # | Confirmation | Owner |
|---|---|---|
| 7 | I confirm the target project is `obkfgxjzlscungkhbyvq` | ☑ |
| 8 | I confirm the approved artifact is exactly the SQL file whose SHA-256 is `cbc7f2af4ee42631b47ac55b7d092ee4fb846a37bfba2b2a26a0c698259387e3` and that it contains exactly 5 revoke-only statements | ☑ |
| 9 | I confirm no GRANT, role-attribute, membership, policy, data, schema or migration change is included | ☑ |
| 10 | I understand R-1 alone will **not** produce a preflight `PASS:`; after R-1 the certifying preflight is expected to stop at the RLS-completeness gate (100 tables), and `PASS:` additionally requires the R-2/R-3 recovery path | ☑ |
| 11 | I accept that a Phase-C postcheck failure aborts the transaction, and that reversing a committed change requires a new separately approved GRANT | ☑ |
| 12 | I approve the execution path: owner Management API `database/query` session running as `postgres`, with Phase A/B/C output archived | ☑ |

## 3. Execution manifest (facts pinned from evidence)

| Item | Value |
|---|---|
| SQL artifact | `supabase/recovery/recovery_role_least_privilege_remediation.sql` |
| SQL SHA-256 | `cbc7f2af4ee42631b47ac55b7d092ee4fb846a37bfba2b2a26a0c698259387e3` |
| Arming flag (must be set in the same session) | `bos.recovery_role_least_privilege_approved = 'yes'` |
| Revoke statements (exact, count = 5) | 1. `REVOKE SELECT ON ALL TABLES IN SCHEMA auth FROM bos_recovery_readonly;`<br>2. `REVOKE SELECT ON ALL SEQUENCES IN SCHEMA auth FROM bos_recovery_readonly;`<br>3. `ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE SELECT ON TABLES FROM bos_recovery_readonly;`<br>4. `ALTER DEFAULT PRIVILEGES IN SCHEMA storage REVOKE SELECT ON TABLES FROM bos_recovery_readonly;`<br>5. `REVOKE USAGE ON SCHEMA extensions FROM bos_recovery_readonly;` |
| Before-state evidence | `docs/release/evidence/hosted-readonly/20261205T193000Z/before-state-for-approval.txt` (SHA-256 `39784dde78a5dc7dfeba5cf3dc090dc3788215c72e6a5f088bfa664f72c0945a`) |
| Before-state summary | 16 auth relation grants; 2 auth/storage default-privilege rows; `public` default SELECT 1 (intended); `extensions` USAGE true; public 92/92 readable, 0 writes; role attributes unchanged |
| Expected after-state | 0 auth relation grants; 0 auth/storage default-privilege rows; `public` default SELECT retained; `extensions` USAGE false; public 92/92 readable, 0 writes; role attributes unchanged |
| Postchecks | Phase C of the SQL: drift classes removed, intended scope retained, role attributes/memberships unchanged; any mismatch aborts the transaction |
| Certifying preflight after R-1 | **not required to PASS**; expected `exit 2` at RLS-completeness (`100 in-scope table(s)…`). `PASS:` is required only once the approved recovery path (R-2/R-3) is in place |
| Rollback | Transaction abort on postcheck failure; committed reversal = new approved GRANT recreated from before-state evidence |
| Prohibited during execution | Any GRANT, role attribute, membership, password, policy, schema, data, migration, restore, PITR or deployment change; execution against any project other than `obkfgxjzlscungkhbyvq` |

## 4. Execution procedure once APPROVED

1. Re-run Gate 1: confirm this record is complete and reads APPROVED; confirm the SQL
   SHA-256 still matches; confirm the before-state still matches the recorded fingerprint.
   The sanctioned preparer (`scripts/prepare-r1-remediation.mjs`) additionally refuses an
   execution window that is closed or not yet open; run only inside the recorded window.
2. Execute the SQL with the arming flag in one owner session; capture Phase A, B and C output
   verbatim (no secrets exist in this artifact).
3. Capture the hosted after-state with the same queries used for before-state; compare.
4. Run the certifying preflight. If it does not reach the RLS gate (or unexpected drift
   appears), **STOP** and report the exact blocker; do not retry destructive variants.
5. Update this record to EXECUTED, then VERIFIED only when postchecks and preflight evidence
   are archived.

## 5. Owner completion block

```
R-1 Decision:            APPROVED
Change reference:        CHG-R1-20261206-01
Approver:                Thodeti Narendra Babu — Owner
Approval date/time:      2026-12-06T20:45:00+05:30
Execution window:        2026-12-06T21:00:00+05:30 to 2026-12-07T01:00:00+05:30
Conditions/exclusions:   none
Confirmations 7–12:      ☑ ☑ ☑ ☑ ☑ ☑ (all required)
Signature/record link:   docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md
```

Record this approval in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md` under
"Approved in this session" **and** complete this file. The next execution phase will re-run
Gate 1 and will not proceed on a blank, partial or contradictory record.

## 6. Execution attempt — 2026-12-06T21:00:05+05:30 (Asia/Kolkata)

- Approved window: `2026-12-06T21:00+05:30 → 2026-12-07T01:00+05:30`.
- Gate 1 read-only pre-check: PASS (target `obkfgxjzlscungkhbyvq`, SQL hash `cbc7f2af…87e3`, live before-state matched).
- Execution result: **BLOCKED at Phase C postcheck** — `POSTCHECK_FAILED: USAGE on schema extensions remains`.
- Root cause (read-only catalog): the `extensions` schema ACL contains both a direct grant to `bos_recovery_readonly` **and** a `PUBLIC` USAGE grant (`=U/postgres`). Revoking the role's direct grant does not remove effective USAGE inherited via PUBLIC, so the approved expected after-state (`extensions USAGE false`) is unreachable with the five approved statements.
- Transaction aborted atomically; hosted after-state is unchanged (16 auth grants, 2 auth/storage default rows, `extensions` USAGE true). **No REVOKE persisted.**
- Not retried and no scope expansion. A new owner/DBA decision is required: (a) approve an additional broader `REVOKE USAGE ON SCHEMA extensions FROM PUBLIC` after assessing every role that relies on PUBLIC usage; or (b) approve a revised expected after-state/postcheck that permits PUBLIC-inherited usage (weaker control); or (c) provide another reviewed plan.

## 7. Change A amendment — recovery-role membership containment

Independent of the original `CHG-R1-20261206-01` approval. The original five-REVOKE SQL
remains approved-but-blocked; this amendment does not authorize it, and it does not authorize
Change B.

| | |
|---|---|
| **Amendment status** | **APPROVED — EXPIRED without execution (window closed 2026-12-07T13:00+05:30). A new approval and window are required.** |
| Change reference | `CHG-R1-20261207-02` |
| Decision | Approve `REVOKE bos_recovery_readonly FROM postgres` (remove the grant that makes `postgres` a member of the recovery role) |
| Approver | Thodeti Narendra Babu — Owner |
| Approval date/time | `2026-12-06T22:30:00+05:30` |
| Execution window | `2026-12-07T09:00:00+05:30` to `2026-12-07T13:00:00+05:30` |
| Target | `obkfgxjzlscungkhbyvq` only |
| Conditions | (a) fresh pre-change evidence must be supplied and matched before execution: target identity/classification, the exact `pg_auth_members` row(s) (`granted_role=bos_recovery_readonly`, `member=postgres`, `inherit/set/admin` options and grantor), role attributes, effective privileges, provider-managed constraints, recovery/runtime impact, and a named verifier and rollback owner; (b) no blind `REVOKE`/`DROP ROLE`; (c) execution stops unless a separate explicit execution confirmation is given inside the window; (d) a rollback `GRANT bos_recovery_readonly TO postgres` requires its own separate approval; (e) the `cli_login_postgres` incident membership remains exclusively R-4. |
| Post-change acceptance | Zero matching `pg_auth_members` rows; captured verifier output; no role-attribute, grant, policy, data, schema or migration change beyond this membership removal |
| Evidence basis | Existing direction evidence: `docs/release/evidence/hosted-readonly/20261205T183000Z/acl-inventory.txt`; fresh pre-execution evidence is still required |

Signed: Thodeti Narendra Babu — Owner — `2026-12-06T22:30:00+05:30`.
Window closed at `2026-12-07T13:00+05:30` with no execution attempt and no Gate 1 run. This approval is expired and cannot be reused; re-approval with a new window is required.


## 8. Change B amendment — `extensions` PUBLIC-USAGE revoke

Independent of the original `CHG-R1-20261206-01` approval. The owner approved the broader
revoke because the original expected after-state (`extensions` USAGE false for the recovery
role) is unreachable while `PUBLIC` holds USAGE. Approving this amendment does not approve any
other revised SQL.

| | |
|---|---|
| **Amendment status** | **APPROVED — EXPIRED without execution (window closed 2026-12-07T13:00+05:30). A new approval and window are required.** |
| Change reference | `CHG-R1-20261207-03` |
| Decision | Execute the revision artifact: `revoke usage on schema extensions from bos_recovery_readonly;` plus `revoke usage on schema extensions from public;` with the artifact's Phase-C postchecks |
| Artifact | `supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql` |
| SQL SHA-256 | `3c09a246c533d53dba72a154ad6e74d5cf6f25b0ca1e5feb9b81da51e1b79a0a` |
| Approver | Thodeti Narendra Babu — Owner |
| Approval date/time | `2026-12-06T22:30:00+05:30` |
| Execution window | `2026-12-07T09:00:00+05:30` to `2026-12-07T13:00:00+05:30` |
| Target | `obkfgxjzlscungkhbyvq` only |
| Conditions | (a) the artifact executes exactly as pinned; any edit — including a comment or whitespace change — invalidates this approval and requires a new one; (b) postchecks must show zero PUBLIC `extensions` USAGE, no effective `extensions` USAGE for `bos_recovery_readonly`, and retained USAGE for `postgres`, `anon`, `authenticated`, `service_role` and `dashboard_user`; (c) execution requires a fresh Gate 1 (SQL hash + before-state) and a separate explicit execution confirmation inside the window; (d) a rollback `GRANT USAGE ON SCHEMA extensions TO PUBLIC` is a separate approved change and never an automatic fallback; (e) no other grant, role-attribute, membership, policy, data, schema, migration or provider change is included. |
| Post-change acceptance | Captured Phase A/B/C output, hosted after-state matching the postchecks, and the certifying preflight re-run (expected to stop at the RLS-completeness gate, not PASS, until R-2/R-3 recovery is in place) |
| Evidence basis | Revision draft + role-impact analysis: `docs/release/approvals/R-1-PUBLIC-USAGE-REVISION-DRAFT.md`; draft tests: `tests/r1-public-usage-revision.test.mjs` |

Signed: Thodeti Narendra Babu — Owner — `2026-12-06T22:30:00+05:30`.
Window closed at `2026-12-07T13:00+05:30` with no execution attempt and no Gate 1 run. This approval is expired and cannot be reused; re-approval with a new window is required.



## 9. Re-approval packet — Change A and Change B (PREPARED, blank)

**Status: PREPARED checklist — fresh approvals recorded in §10/§11.** The `CHG-R1-20261207-02` / `-03` windows closed
`2026-12-07T13:00+05:30` without execution. Expired approvals cannot be reused; a fresh record
and matching register entry is required for each change.

**Change A artifact:** the existing `supabase/recovery/role_membership_containment.sql` also
revokes `cli_login_postgres FROM postgres`, which is an R-4 incident-membership action outside
Change A. Reusing it would execute unapproved scope. The single-scope artifact is
`supabase/recovery/recovery_role_membership_containment_change_a.sql`; its focused tests are in
`tests/r1-change-a-membership-sql.test.mjs`.

Owner must supply, per change (separate approvals):

1. New change reference, approver name and role, approval date/time, execution window
   (start–end with timezone), and decision.
2. Pinned artifact hash:
   - Change A: SHA-256 of `supabase/recovery/recovery_role_membership_containment_change_a.sql`.
   - Change B: SHA-256 of
     `supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql`
     (`3c09a246…9a0a` today; re-hash after any edit — an edit invalidates the approval).
3. Fresh Gate 1 evidence JSON plus the read-only membership/role/effective-privilege evidence
   named in §7:
   `{"target_ref":"obkfgxjzlscungkhbyvq","sql_sha256":"<pinned>","captured_at":"<ISO8601+tz>","before_state":{…}}`
4. Named verifier and rollback owner.
5. Hosted authorization for the exact target and a separate execution confirmation inside the
   window.

**Sanctioned preparer:** `scripts/prepare-r1-remediation.mjs` refuses unless the record is
complete, the register entry matches, the pinned hash and statement set match, the arming gate
is present, Gate 1 evidence matches, and the execution window is currently open. A refusal
prints no SQL. Verified by `tests/prepare-r1-remediation.test.mjs`.

**Rollback (separate approvals only):** Change A `grant bos_recovery_readonly to postgres;`;
Change B `grant usage on schema extensions to public;`. Never an automatic fallback.

No field above may be filled without the owner's explicit values.


## 10. Fresh Change A approval — 2026-12-07 (supersedes expired §7)

| | |
|---|---|
| **Amendment status** | **APPROVED — fresh; execution requires the prerequisites below and a separate confirmation inside the window.** |
| Change reference | `CHG-R1-20261208-04` |
| Decision | `REVOKE bos_recovery_readonly FROM postgres` only; `cli_login_postgres` is untouched (R-4) |
| Approver | Thodeti Narendra Babu — Owner |
| Approval date/time | `2026-12-07T23:55:00+05:30` |
| Execution window | `2026-12-08T09:00:00+05:30` to `2026-12-08T13:00:00+05:30` |
| Target | `obkfgxjzlscungkhbyvq` only |
| Artifact | `supabase/recovery/recovery_role_membership_containment_change_a.sql` |
| SQL SHA-256 | `f6f59f89adacdb937a245a254756ce1a7235e694a08478559af5a5279d3303dd` |
| Arming flag | `bos.change_a_membership_containment_approved = 'yes'` in the same session |
| Conditions | (a) a fresh Gate 1 JSON must match this target, artifact hash and before-state; (b) fresh `pg_auth_members`/role/effective-privilege evidence and a named verifier and rollback owner must be supplied; (c) hosted authorization and a separate explicit execution confirmation are required inside the window; (d) a rollback `GRANT bos_recovery_readonly TO postgres` needs its own approval; (e) any edit to the artifact voids this approval. |
| Post-change acceptance | Zero `postgres` membership rows for `bos_recovery_readonly`; captured Phase output; no role-attribute, grant, policy, data, schema or migration change beyond the membership removal |

Signed: Thodeti Narendra Babu — Owner — `2026-12-07T23:55:00+05:30`.

## 11. Fresh Change B approval — 2026-12-07 (supersedes expired §8)

| | |
|---|---|
| **Amendment status** | **APPROVED — fresh; execution requires the prerequisites below and a separate confirmation inside the window.** |
| Change reference | `CHG-R1-20261208-05` |
| Decision | Execute the pinned revision artifact: revoke the recovery role's direct `extensions` USAGE and `REVOKE USAGE ON SCHEMA extensions FROM PUBLIC`, with postchecks |
| Approver | Thodeti Narendra Babu — Owner |
| Approval date/time | `2026-12-07T23:55:00+05:30` |
| Execution window | `2026-12-08T09:00:00+05:30` to `2026-12-08T13:00:00+05:30` |
| Target | `obkfgxjzlscungkhbyvq` only |
| Artifact | `supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql` |
| SQL SHA-256 | `44454be5a7f7d9ff151822ed3433280c9066aa4bdd2e21a967e3527c93a224b9` |
| Arming flag | `bos.change_b_public_usage_revision_approved = 'yes'` in the same session |
| Conditions | (a) the artifact is inert until armed and executes exactly as pinned; any edit voids the approval; (b) postchecks must show zero PUBLIC `extensions` USAGE, no effective USAGE for `bos_recovery_readonly`, and retained USAGE for `postgres`, `anon`, `authenticated`, `service_role`, `dashboard_user`; (c) a fresh Gate 1 and hosted authorization are required; (d) a separate explicit execution confirmation is required inside the window; (e) a rollback `GRANT USAGE ON SCHEMA extensions TO PUBLIC` needs its own approval. |
| Post-change acceptance | Captured Phase output, hosted after-state matching the postchecks, certifying preflight re-run (expected to stop at the RLS gate, not PASS, until R-2/R-3 recovery) |

Signed: Thodeti Narendra Babu — Owner — `2026-12-07T23:55:00+05:30`.

**Execution note:** the sanctioned five-REVOKE preparer (`scripts/prepare-r1-remediation.mjs`)
covers only the original `CHG-R1-20261206-01` artifact. These amendments are self-guarded by
their own session arming flags and must be run only under this record, a fresh Gate 1, hosted
authorization and a separate execution confirmation.
