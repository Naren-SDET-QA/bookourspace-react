# OWNER / DBA / PROVIDER ACTION REGISTER — BookOurSpace release gates

**Created:** 2026-12-06 21:50 IST · **Status:** OPEN · **Production:** **NO-GO**
**Scope:** unresolved owner/DBA/provider decisions and evidence only. No hosted connection,
SQL, migration, restore, ACL/role change, credential rotation, provider call, fixture creation
or deployment is authorized by this register.

**Canonical approval mechanism:** a decision is valid only when its record is completed **and**
a matching entry exists in `BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`. Chat,
plans, this register or prepared records are **not** approval. Every item below is
**OWNER / EXTERNAL ACTION REQUIRED** until that happens.

## Status snapshot

| ID | Item | Status | Canonical record |
|---|---|---|---|
| R-1a / **Change B** | `extensions` PUBLIC-USAGE remediation decision | **OWNER APPROVED (fresh)** — `CHG-R1-20261208-05`, window 2026-12-08T09:00–13:00+05:30; **execution prerequisites pending** (fresh Gate 1, hosted authorization, separate confirmation) | `docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md` §8 + `docs/release/approvals/R-1-PUBLIC-USAGE-REVISION-DRAFT.md` |
| R-1b / **Change A** | Recovery-role membership containment (`REVOKE bos_recovery_readonly FROM postgres`) | **OWNER APPROVED (fresh)** — `CHG-R1-20261208-04`, window 2026-12-08T09:00–13:00+05:30; **execution prerequisites pending** (fresh evidence, Gate 1, hosted authorization, confirmation) | R-1 record §7 + R-4 (incident membership) |
| R-2 | Recovery strategy `C` or `A2` | **OWNER APPROVED** — decision `C` (decision only); review 2027-03-06 | `docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md` |
| R-3 | Disposable restore-rehearsal prerequisites | **OWNER ACTION REQUIRED** (PREPARED; R-2 `C` recorded, target/values absent) | `docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md` |
| R-4 | `cli_login_postgres` Support case / disposition | **OWNER/PROVIDER ACTION REQUIRED** (PREPARED) | `docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md` |
| R-5 | Daily RPO acceptance or PITR approval | **OWNER APPROVED** — `ACCEPT_DAILY_RPO`, 24 hours (PITR not approved); review 2027-03-06 | `docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md` |
| R-6 | Migration baseline + per-migration approvals | **OWNER ACTION REQUIRED** (preparation only; no apply approval) | `BOOKOURSPACE_OWNER_APPROVAL_REQUESTS_20261205.md` §R-6 + `docs/release/approvals/R-6-migration-approvals.json` |
| AUTH | Hosted authorization verification | **OWNER/EXTERNAL ACTION REQUIRED** (BLOCKED; no connection opened) | `docs/release/evidence/hosted-readonly/20261206T214700Z/hosted-auth-gate-blocked.txt` |

## Per-item requirements

### R-1a / Change B — `extensions` PUBLIC-USAGE decision

**Owner decision recorded 2026-12-06T22:30:00+05:30:** **APPROVED** — execute the pinned
revision artifact `supabase/recovery/recovery_role_least_privilege_public_usage_revision_draft.sql`
(SHA-256 `3c09a246c533d53dba72a154ad6e74d5cf6f25b0ca1e5feb9b81da51e1b79a0a`), change
`CHG-R1-20261207-03`, window `2026-12-07T09:00–13:00+05:30`. **Execution is not authorized
yet:** it requires a fresh Gate 1, hosted authorization, and a separate explicit execution
confirmation inside the window. Any SQL edit voids this approval. The historical options below
are retained for the execution record.

**Required decision (one):**
1. **Approve a broader revoke:** `REVOKE USAGE ON SCHEMA extensions FROM PUBLIC` (after
   confirming roles that rely on PUBLIC usage already have explicit grants — `postgres`,
   `anon`, `authenticated`, `service_role`, `dashboard_user` do); record as an explicit
   amendment/new approval line in the R-1 record **and** register; or
2. **Approve a revised expected-state/postcheck** that permits PUBLIC-inherited `extensions`
   USAGE (weaker control; same recording requirement); or
3. Provide another reviewed remediation plan.

**Record to update:** `docs/release/approvals/R-1-ACL-REMEDIATION-APPROVAL-RECORD.md`
(amendment section; keep the existing `CHG-R1-20261206-01` values intact) +
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`.

**Prepared draft exists (not approval):** `docs/release/approvals/R-1-PUBLIC-USAGE-REVISION-DRAFT.md`
proposes the `FROM PUBLIC` statement, and
`docs/release/approvals/R-1-PUBLIC-USAGE-REVISION-REGISTER-ENTRY-DRAFT.md` is a register-entry
template. Both are DRAFT/blank; the owner must review role impact, pin the exact SQL SHA-256,
supply change reference/approver/timestamp/window, and record the matching register entry
before any execution. The draft authorizes nothing.

**Blocked until supplied:** R-1 completion (currently APPROVED but BLOCKED — 16 auth grants,
2 default rows and `extensions` USAGE remain; no REVOKE persisted).

### R-1b / Change A — Recovery-role membership containment decision

**Owner decision recorded 2026-12-06T22:30:00+05:30:** **APPROVED (conditional)** —
`REVOKE bos_recovery_readonly FROM postgres`, change `CHG-R1-20261207-02`, window
`2026-12-07T09:00–13:00+05:30`, which closed on 2026-12-07T13:00+05:30 without execution
(approval expired; re-issue required). Execution remains conditional on the fresh evidence listed
below (membership row/options, role attributes, effective privileges, provider constraints,
impact, named verifier and rollback owner) plus hosted authorization and a separate execution
confirmation. A rollback `GRANT` needs its own approval.

**Required decision:** approve/deny Change A — `REVOKE bos_recovery_readonly FROM postgres`
(remove the grant that makes `postgres` a member of the recovery role), after the draft's
evidence is supplied: fresh target identity/classification, exact `pg_auth_members` row(s) and
options, role attributes, effective privileges, provider-managed constraints, recovery/runtime
impact, named verifier/rollback owner and a separate approval-register entry. Post-change
evidence must show zero matching rows; a separate rollback approval is required for
`GRANT bos_recovery_readonly TO postgres`. Do not attempt blind `REVOKE`/`DROP ROLE`; the
`cli_login_postgres` incident membership remains R-4. Note: the earlier “0 memberships” figure
counts roles granted **to** the recovery role (member = recovery role), not members holding it.

**Record to update:** R-1 record amendment + `R-1-PUBLIC-USAGE-REVISION-DRAFT.md` Change A
evidence fields + matching approval-register entry; R-4 fields 7–9 for the incident membership.

**Blocked until supplied:** membership containment, recovery-identity hygiene and the
authorization baseline used by the restore rehearsal.

### R-2 — Recovery strategy

**Owner decision recorded 2026-12-06T22:30:00+05:30:** **APPROVED — `C`** (provider
physical-only restore; keep `bos_recovery_readonly` assessment-only; no new role or privilege),
review `2027-03-06`. This decision authorizes no hosted operation; R-3 still needs its own
approval and a disposable target.

**Required:** fields 1–5 (decision `C` or `A2`, approver, date/time, rationale/conditions,
review/expiry date) + confirmations 6–9 + matching register entry. `C` = provider
physical-restore path (recommended; no new role); `A2` = new `BYPASSRLS` dump role + grants +
credential workflow needing separate approvals.

**Record:** `docs/release/approvals/R-2-RECOVERY-STRATEGY-DECISION-RECORD.md`.

**Blocked until supplied:** R-3 approval, restore rehearsal, recovery `VERIFIED`.

### R-3 — Disposable restore rehearsal prerequisites
**Required:** fields 1–9 — decision `APPROVED`; `BOS_RESTORE_APPROVAL_REF`; path (`C`/`A2`);
recovery point (WAL-G `inserted_at` + `status=COMPLETED`, latest known
`2026-12-05T02:38:54.272Z`, refresh immediately before rehearsal); disposable target (new
non-production project ref, never `obkfgxjzlscungkhbyvq`; or confirmed loopback cluster for
`A2`); data handling (artifact location/encryption/retention); execution window; cleanup
owner; verifier — plus confirmations 10–14 and register entry. R-2 must be recorded first.

**Record:** `docs/release/approvals/R-3-RESTORE-REHEARSAL-APPROVAL-RECORD.md`.

**Blocked until supplied:** restore rehearsal, recovery `VERIFIED`, R-6 certifying
preflight `PASS:`.

### R-4 — `cli_login_postgres` Support case / disposition
**Required:** open an **investigation/advisory only** Supabase Support case for the
`cli_login_postgres` login-role incident (currently `NOLOGIN`, expired, member of `postgres`,
no active sessions) and record fields 1–9 (case id, submission date/time, channel/ticket link,
authorized scope, provider response summary, redacted evidence location, provider-recommended
disposition, post-change verification, owner risk acceptance/follow-up) + confirmations
10–12 + register entry. The agent must not submit the case or change the role.

**Record:** `docs/release/approvals/R-4-CLI-LOGIN-SUPPORT-CASE-RECORD.md`.

**Blocked until supplied:** login-role incident disposition and recovery-identity hygiene.

### R-5 — Daily RPO acceptance or PITR approval

**Owner decision recorded 2026-12-06T22:30:00+05:30:** **APPROVED — `ACCEPT_DAILY_RPO`,
24 hours**; PITR remains disabled and is **not** approved; recovery claims stay conditional on
R-3; review `2027-03-06`.

**Required:** fields 1–7 — decision `ACCEPT_DAILY_RPO`, `APPROVE_PITR` or `DENY`; approver;
date/time; accepted RPO hours (if accepting); conditions/compensating controls; if PITR:
separate change reference, retention/window, verification plan, cost/billing approval; review
or expiry — plus confirmations 8–11 + register entry. Current state: WAL-G 8/8 `COMPLETED`,
`pitr_enabled=false`, newest backup `2026-12-05T02:38:54.272Z`.

**Record:** `docs/release/approvals/R-5-WALG-RPO-PITR-DECISION-RECORD.md`.

**Blocked until supplied:** accepted recovery window; any PITR work remains a separate
approved change.

### R-6 — Migration baseline + per-migration approvals
**Required decisions/evidence:**
1. Confirm the migration baseline treatment: manifest **93/93** verified including baseline;
   pending set exactly 9 versions: `20261129100000`, `20261130120000`, `20261201000000`,
   `20261203050000`, `20261203120000`, `20261204120000`, `20261205123000`,
   `20261205124500`, `20261205140000`.
2. Owner-create `docs/release/approvals/R-6-migration-approvals.json` with, per pending
   migration: version, file, SHA-256 (from `supabase/MIGRATION_MANIFEST.json`), `decision:
   APPROVED`, change reference, approver, approval time, window start/end, single-file scope;
   plus target `obkfgxjzlscungkhbyvq`, certifying preflight `PASS:` evidence and recovery
   `VERIFIED` evidence.
3. Add one matching register entry per migration (APPROVED + version + change ref + SHA-256).

**Records/validators:** requests doc §R-6; `scripts/validate-migration-approval.mjs`
(per-file) and `scripts/validate-migration-approvals.mjs` (aggregate) fail closed without
complete evidence; installers stop before hosted apply.

**Blocked until supplied:** any hosted migration apply; R-6 cannot pass before recovery is
`VERIFIED`.

### AUTH — Hosted authorization verification
**Required:** exact target project (Mumbai development `obkfgxjzlscungkhbyvq` is **not** a
dedicated production project) + owner approval reference/window; role-separated identities
(anonymous, customer A, customer B, provider, active admin, super admin, inactive/suspended)
with user IDs/roles/status and an approved token channel (credentials never stored in
reports); a read-only SQL/PostgREST capability that can act **as** those identities (the
recovery read-only DB role cannot impersonate `anon`/`authenticated`); safe fixtures or
separate exact approval to create them; separate exact approval for any mutating test; R-6
migration baseline for expected RLS behavior.

**Blocked until supplied:** hosted authorization PASS/FAIL evidence; GO.

## What this register does not authorize

No approval values, dates, windows, identities, references or provider evidence are invented
here. Nothing in this register authorizes a hosted connection, SQL, migration, restore,
ACL/role/grant change, credential rotation, fixture creation, provider call or deployment.

**Production remains NO-GO until every mandatory gate is independently VERIFIED.**
