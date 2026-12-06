# R-1 PUBLIC `extensions` USAGE scope revision — DRAFT

**Status: DRAFT — NOT APPROVED — NOT EXECUTED.** The original R-1 approval,
SQL, and failed transaction evidence remain historical and are not overwritten.

## Cause

The original five REVOKEs removed the direct grant to `bos_recovery_readonly`,
but could not make its effective `extensions` USAGE false because `PUBLIC` held
`USAGE`. The transaction rolled back atomically.

Evidence:

- `docs/release/evidence/hosted-readonly/20261206T210000Z/r1-execution.txt`
- `docs/release/evidence/hosted-readonly/20261205T193000Z/before-state-for-approval.txt`
- `docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md` §6

## Proposed additional statement

```sql
REVOKE USAGE ON SCHEMA extensions FROM PUBLIC;
```

The original direct revoke remains required:

```sql
REVOKE USAGE ON SCHEMA extensions FROM bos_recovery_readonly;
```

Draft artifact:
`supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql`.

## Role and dependency review

Read-only evidence records `extensions` ACL entries for `postgres`, `anon`,
`authenticated`, `service_role`, `dashboard_user`, `PUBLIC`, and
`bos_recovery_readonly`. The membership direction is important: the evidence
records `member=postgres`, `granted_role=bos_recovery_readonly`,
`inherit_option=false`, `set_option=false`, and `admin_option=true`. Therefore
`bos_recovery_readonly` is **not** a member of `postgres`; it cannot inherit,
`SET ROLE` to, or administer `postgres` through this membership. `postgres` can
administer its membership in `bos_recovery_readonly`. This remains an unresolved
provider/DBA boundary and is not changed by this draft.

The recovery role itself is `rolinherit=false`, non-superuser, no CREATEDB,
NOCREATEROLE, no BYPASSRLS, no replication, but `rolcanlogin=true`. The evidence
shows no write privileges and only the documented SELECT/default/USAGE drift;
it is read-only by the captured privilege set, but its login credential and
provider-managed membership still require separate containment review.

This membership is not demonstrated privilege escalation by `bos_recovery_readonly`.
The broader `PUBLIC` USAGE finding is the direct R-1 postcheck blocker. The
membership is nevertheless a higher-priority operational containment item than
the PUBLIC ACL because it exposes a provider-managed role relationship and a
login-capable recovery identity; it must be reviewed before relying on the role
for recovery evidence.

Local dependency evidence identifies `verify_delivery_otp` and
`create_delivery_otp` as SECURITY DEFINER functions with `public, extensions` in
their search path. Their defining migration grants execute to `authenticated`;
the proposed PUBLIC revoke therefore requires live verification that each
explicit role retains schema USAGE and that provider-managed ACLs do not drift.

The complete local inventory of explicit `extensions` search-path dependencies is
two unique runtime functions, each defined and later hardened by migration:

| Function | Local defining/hardening evidence | Runtime implication |
|---|---|---|
| `create_delivery_otp(uuid)` | `20261111190000_universal_delivery_tracking.sql`, `20261111200000_dynamic_service_category_builder.sql`, `20261205140000_authenticated_rpc_search_path_conformance.sql` | `SECURITY DEFINER`; OTP generation resolves extension functions; intended caller is `authenticated` |
| `verify_delivery_otp(uuid, text)` | Same three migrations | `SECURITY DEFINER`; OTP verification resolves extension functions; intended caller is `authenticated` |

No other unique local function declaration or `ALTER FUNCTION` using
`extensions` was found. This is a repository inventory only; it does not prove
the hosted catalog matches the migrations.

Provider/DBA review remains required because the evidence identifies
`extensions` ownership as `postgres`, extension default ACL ownership as
`supabase_admin`, and an existing `bos_recovery_readonly` membership relationship
to `postgres` with admin option. The owner must verify the live ACL, role graph,
and provider-managed grants immediately before any approved execution.

The minimal containment proposal is a separate, independently approved role
change: `REVOKE bos_recovery_readonly FROM postgres;`. It must be executed only
by the provider/DBA through the prepared containment runbook, followed by fresh
membership, role-attribute, direct TLS, read-only transaction, and effective
privilege evidence. It is not part of this PUBLIC-usage revision.

## ACL assertions

Before:

- `PUBLIC` effective `USAGE` on `extensions`: true.
- `bos_recovery_readonly` effective `USAGE`: true.
- Direct ACL contains `PUBLIC=U` and `bos_recovery_readonly=U`.
- Explicit entries exist for `postgres`, `anon`, `authenticated`, `service_role`,
  and `dashboard_user`.

After, required before acceptance:

- `PUBLIC` effective `USAGE`: false.
- `bos_recovery_readonly` effective `USAGE`: false.
- Explicit `USAGE` remains true for `postgres`, `anon`, `authenticated`,
  `service_role`, and `dashboard_user`.
- Original auth relation/default-privilege assertions remain unchanged.
- Function invocation and OTP runtime checks pass for intended callers.

## Approval and execution boundary

This is a new scope. It requires a new owner/DBA approval containing the exact
draft SQL hash, target project, role-impact review, conditions/exclusions,
execution window, verifier, rollback owner, and matching approval-register entry.
The existing R-1 approval does not cover it. No Gate 1 retry is authorized.

## Rollback

Rollback is separately approved and consists of:

```sql
GRANT USAGE ON SCHEMA extensions TO PUBLIC;
```

The rollback must be validated against a fresh after-state and must not be
executed automatically on failure.

## Review order and remaining decisions

1. Provider/DBA confirms the membership direction and current role graph, then
   separately approves or rejects `REVOKE bos_recovery_readonly FROM postgres;`.
2. Provider/DBA verifies explicit `extensions` USAGE for intended roles and the
   two OTP SECURITY DEFINER paths after any role containment.
3. Owner/DBA separately approves the PUBLIC revoke draft, its exact hash, target,
   execution window, verifier, and rollback owner.

The existing R-1 approval does not cover either the membership containment or
the PUBLIC revoke revision.

## DBA/provider decision packet — two separate changes

**Packet status: PREPARED — NOT APPROVED — NOT EXECUTED.** The two changes are
intentionally separate and must not reuse the original R-1 approval or window.

### A. Membership containment

```sql
REVOKE bos_recovery_readonly FROM postgres;
```

| Requirement | Decision packet |
|---|---|
| Target | Supabase project `obkfgxjzlscungkhbyvq`, `ap-south-1`; fresh target identity required before execution |
| Scope | Remove only the membership where `member=postgres`, `granted_role=bos_recovery_readonly`; no password, role attribute, ACL, policy, data, migration, or credential change |
| Archived before assertion | Membership exists with `inherit_option=false`, `set_option=false`, `admin_option=true`; `bos_recovery_readonly` is login-capable, non-superuser, no CREATEDB/CREATEROLE/BYPASSRLS/replication |
| Required after assertion | Zero matching membership rows; recovery role attributes unchanged; no new membership; direct ACLs unchanged |
| Verifier | Independent DBA/provider verifier captures `pg_auth_members`, `pg_roles`, session identity, TLS, and transaction read-only state |
| Execution window | New owner/DBA-selected start/end timestamps with timezone; do not reuse `2026-12-06T21:00+05:30`–`2026-12-07T01:00+05:30` |
| Rollback | `GRANT bos_recovery_readonly TO postgres` only under a separately approved rollback record; risk is restoring the provider-managed membership |
| Approval | Separate provider/DBA change reference, approver, scope, conditions, verifier, rollback owner, timestamp, window, and matching register entry |

### B. Revised R-1 PUBLIC ACL

```sql
REVOKE USAGE ON SCHEMA extensions FROM bos_recovery_readonly;
REVOKE USAGE ON SCHEMA extensions FROM PUBLIC;
```

| Requirement | Decision packet |
|---|---|
| Target | Same project reference, independently revalidated immediately before execution |
| Scope | Remove only direct recovery-role `extensions` USAGE and inherited `PUBLIC` USAGE; retain explicit application-role grants; no role membership or provider credential change |
| Archived before assertion | ACL includes `PUBLIC=U`, `bos_recovery_readonly=U`, and explicit grants for `postgres`, `anon`, `authenticated`, `service_role`, `dashboard_user`; effective recovery-role USAGE is true |
| Required after assertion | `PUBLIC` and `bos_recovery_readonly` effective USAGE false; explicit intended roles retain USAGE; original auth/default-privilege/public read-only assertions unchanged |
| Runtime verifier | Independent verifier checks `create_delivery_otp` and `verify_delivery_otp` SECURITY DEFINER paths and intended authenticated invocation; local tests are not hosted proof |
| Execution window | New owner/DBA-selected start/end timestamps with timezone; separate from Change A and the original R-1 window |
| Rollback | `GRANT USAGE ON SCHEMA extensions TO PUBLIC` only under a separately approved rollback record; risk is restoring inherited schema access to every role |
| Approval | Separate owner/DBA change reference, exact draft SQL hash, role-impact review, conditions, verifier, rollback owner, timestamp, window, and matching register entry |

### Fresh evidence gate

The archived evidence is the latest available local evidence, not fresh live
evidence. No fresh hosted read-only query was run because this packet is prepared
under a no-hosted-SQL constraint. Before either execution, the provider/DBA must
capture fresh evidence for role membership, role attributes, effective
privileges, `extensions` ACL/grants, function definitions/search paths, schema
owner, extension default-ACL owners, target identity, TLS, and transaction
read-only state. Any drift invalidates this packet and both approvals.

### Required decision records

1. Change A: provider/DBA membership-containment approval and matching register entry.
2. Change B: revised R-1 PUBLIC-ACL approval and matching register entry.
3. Separate execution windows and named independent verifiers for A and B.
4. Separate rollback approvals for each reversal; neither rollback is automatic.

No approval is inferred from this packet. No operation is authorized until the
corresponding record is complete, fresh evidence matches, and the applicable
execution gate passes.

## Final provider/DBA evidence request — Changes A and B

This request is for evidence and approval only. Do not execute either change
from this request. Keep the two work items independent and provide separate
responses, approval references, execution windows, verifiers, and rollback owners.

### Change A — membership containment

Proposed operation:

```sql
REVOKE bos_recovery_readonly FROM postgres;
```

Please provide:

1. Fresh target identity (project reference and current classification), capture timestamp with
   timezone, TLS/session identity, and confirmation that evidence was read-only.
2. Exact current `pg_auth_members` row(s) for `postgres` and
   `bos_recovery_readonly`, including `inherit_option`, `set_option`, and
   `admin_option`.
3. Current `pg_roles` attributes for both roles: login, inherit, superuser,
   createdb, createrole, replication, bypassrls, validity, and memberships.
4. Effective privileges for the recovery role, including schema, table, default,
   and write privileges; confirm whether it is actually read-only.
5. Provider-managed ownership/ACL constraints and confirmation that the provider
   permits this membership change through the proposed owner/DBA path.
6. Runtime/recovery impact assessment, including any process that relies on the
   membership.
7. Written DBA/provider approval with change reference, exact scope and
   exclusions, execution window, named verifier, rollback owner, abort condition,
   and matching approval-register entry.
8. After execution, archived membership and role-attribute evidence proving zero
   matching membership rows and no scope expansion.

Separate rollback approval is required for:

```sql
GRANT bos_recovery_readonly TO postgres;
```

### Change B — revised R-1 PUBLIC ACL

Proposed operations:

```sql
REVOKE USAGE ON SCHEMA extensions FROM bos_recovery_readonly;
REVOKE USAGE ON SCHEMA extensions FROM PUBLIC;
```

Please provide:

1. Fresh target identity (project reference and current classification), capture timestamp with
   timezone, TLS/session identity, and confirmation that evidence was read-only.
2. Exact current `extensions` schema ACL, schema owner, extension ownership, and
   provider-managed default-ACL ownership/grants.
3. Effective `USAGE` for `PUBLIC`, `bos_recovery_readonly`, `postgres`, `anon`,
   `authenticated`, `service_role`, `dashboard_user`, and every other role that
   can reach the schema.
4. Current role memberships and confirmation that inheritance or `SET ROLE`
   cannot restore access unexpectedly.
5. Runtime dependency confirmation for `create_delivery_otp` and
   `verify_delivery_otp`, including SECURITY DEFINER owner, search path,
   intended callers, and a provider-approved impact assessment.
6. Written owner/DBA approval for the broader PUBLIC scope with exact draft SQL
   hash, target, exclusions, execution window, named verifier, rollback owner,
   abort condition, and matching approval-register entry.
7. After execution, archived ACL/effective-privilege evidence proving PUBLIC and
   `bos_recovery_readonly` have no effective USAGE while intended explicit roles
   retain it; include OTP runtime verification.

Separate rollback approval is required for:

```sql
GRANT USAGE ON SCHEMA extensions TO PUBLIC;
```

### Handoff boundary

Until the requested evidence and separate approvals are returned, both changes
remain **PREPARED — NOT APPROVED — NOT EXECUTED**. Do not update canonical
approval records or the approval register from this request alone. The next
authorized action is external DBA/provider review.

## Local regression coverage and limitation

`tests/r1-public-usage-revision.test.mjs` checks the draft’s exact two REVOKEs,
transaction boundary, fail-closed postchecks, absence of executable GRANT/role/
data changes, explicit role-impact documentation, separate rollback approval,
and coverage of both local OTP functions. These tests do not connect to or
verify hosted PostgreSQL behavior.
