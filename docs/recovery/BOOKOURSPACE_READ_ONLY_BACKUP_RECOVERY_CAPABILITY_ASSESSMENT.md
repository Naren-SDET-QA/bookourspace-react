# BookOurSpace — read-only backup and recovery capability assessment

Date: 2026-12-04 (Asia/Calcutta)
Repository: `/Users/aa/Downloads/bookourspace-react`
Development Supabase ref: `obkfgxjzlscungkhbyvq` (Mumbai / `ap-south-1`, PostgreSQL 17.11). A dedicated production project is not created or identified.
HEAD at assessment: `f44fcfc` — no Git state changed.

## 1. Scope and safety boundary

This document assesses **capability only**. It does not create a backup, does not restore, and does not modify production schemas, data, roles, grants, Storage, Edge Functions, or infrastructure.

Boundaries that applied, and the one that was breached (reported honestly in §7):

- No migrations, `pg_dump`, `pg_restore`, backup creation, or restore was run.
- No credential was deliberately read, copied, or written to any file.
- No Git operation was performed.

## 2. Evidence reviewed

| Item | Evidence |
|---|---|
| Recovery preflight | `supabase/recovery/logical_recovery_preflight.sh` (source reviewed): validates project ref, session-pooler host, port 5432, database, non-credential user, owner-only passfile (mode 600/400/200, no symlink), CA file present, `sslmode=verify-full`, `PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=30000'`, then asserts database identity, server `170011`, `transaction_read_only=on`, TLS proven by `pg_stat_ssl`, and prints role flags. It explicitly prints `NO_ARTIFACT: pg_dump and pg_restore were not invoked.` |
| Owner-reported preflight pass | `PASS: project_ref=obkfgxjzlscungkhbyvq … TLS=verified session_read_only=on`, `ROLE_FLAGS: postgres|false|true|true|true|true` |
| Recovery role provisioning | `supabase/recovery/production_readonly_role_provisioning.sql` (role `bos_recovery_readonly`, NOLOGIN, no memberships, explicit SELECT grants) — **not** the role the preflight actually used |
| Recovery role audit | `supabase/recovery/production_readonly_role_audit.sql` (transaction read-only, ends in ROLLBACK) |
| Production assessment SQL | `supabase/recovery/production_assessment_readonly.sql` (read-only; validated against a local 89-migration cluster) |
| Client versions | `psql`, `pg_dump`, `pg_restore` = **17.11 (Homebrew)**; `supabase` CLI = **2.117.0** |
| Local PostgreSQL | Homebrew `postgresql@17` **started**, accepting connections on `127.0.0.1:5432`; `pg_config` resolves to `/opt/anaconda3/bin` (PostgreSQL **17.6**) — version skew noted in §6 |
| CLI dump semantics | `supabase db dump --help`: `--dry-run` documented as "Prints the pg_dump script that would be executed" |

## 3. Verified facts versus assumptions

**Verified (observed in this environment):**

1. Client binaries are PostgreSQL 17.11, matching the production server's reported 17.11 — no major-version skew for dump/restore tooling.
2. A local PostgreSQL 17 server is running on loopback and can host a disposable restore database later.
3. The preflight enforces TLS verification, a read-only session, and an owner-only passfile; it does not invoke `pg_dump`.
4. The connection that passed the preflight used role **`postgres`**, not `bos_recovery_readonly` (owner-reported `ROLE_FLAGS` first field).
5. `postgres` on this project is **not** superuser but holds `CREATEROLE`, `CREATEDB`, `BYPASSRLS`, `REPLICATION`.
6. `supabase db dump --dry-run` embeds a generated password in its printed script (see §7).

**Assumptions (not verified, must not be treated as evidence):**

1. That `pg_dump` against this project completes without permission errors on `auth`, `storage`, `extensions`, or event triggers.
2. That the pooler accepts `pg_dump`; Supabase documents direct connections (`db.<ref>.supabase.co:5432`) as the supported path for logical dumps, and the CLI's generated script targets exactly that host.
3. That database size and table count fit the chosen artifact location and time window.
4. That a restore into local PG 17 reproduces `auth`, `storage`, and extension objects correctly — Supabase-managed schemas are partly platform-owned and the CLI deliberately excludes several of them.
5. That the historical `cli_login_postgres` incident is closed — it is not.

## 4. Backup capability and completeness

| Question | Assessment |
|---|---|
| Can production be logically exported? | Technically yes: PG 17.11 client matches the server, `postgres` has read access to all schemas. No evidence of a blocking restriction. Not executed. |
| Is the current credential least-privileged? | **No.** `postgres` holds `CREATEROLE`, `CREATEDB`, `BYPASSRLS`, `REPLICATION`. It is not superuser, which limits some cluster-level dumps (`pg_dumpall --roles-only` style operations). |
| Does a least-privilege role produce a *complete* backup? | **No.** `pg_read_all_data` grants read access but does **not** bypass RLS. A role without `BYPASSRLS` sees only RLS-permitted rows, so a logical dump can silently omit protected rows. Completeness requires an explicitly approved strategy such as a narrowly scoped dump role with temporary `BYPASSRLS`, or an owner-controlled export path; `pg_read_all_data` alone is insufficient. |
| Which objects are at risk of being excluded? | `supabase db dump` deliberately excludes platform-managed schemas and event triggers, and its header comments state `--schema-only` omits migration history and extension internals. A schema-only dump is **not** a recovery artifact. |
| Data-bearing schemas | `public` (application), `storage` (`storage.objects`/`buckets` rows), `auth` (users/identities; often platform-managed), `extensions`. A complete recovery needs `public` **and** `storage` data; `auth` restore into a different project is unsafe and normally not done. |
| Extensions | `pg_trgm` is installed in `public` (verified locally); `btree_gist`, `pgcrypto` also present. Extension creation during restore may require elevated rights. |
| Size feasibility | **Unknown** — not measured. Needs a read-only size query and a declared artifact location. |
| Consistency | `pg_dump` provides a repeatable-read snapshot; safe. Parallel jobs (`-j`) increase lock footprint. |
| Large objects | Present in some Supabase projects; `pg_dump` includes them by default. Not measured here. |

## 5. Credential / TLS handling

- **TLS:** required. `sslmode=verify-full` with the Supabase CA via `PGSSLROOTCERT` is correct and already enforced by the preflight. Any backup command must reuse that, never `sslmode=require`.
- **Password transport:** the safe pattern is an owner-only `PGPASSFILE` (mode 600) plus `pg_dump -w` (`--no-password`). Avoid `PGPASSWORD` in the environment (visible in `ps`/`/proc` and crash dumps) and avoid connection URLs with embedded passwords (`--db-url`, shell history, CI logs).
- **Artifact handling:** a dump contains every row, including personal data. It must be written to an encrypted location, never to the repository, never to a Drive/chat share, and deleted after the rehearsal in a documented way.
- **Least privilege:** the read-only assessment role should be `bos_recovery_readonly`. A separate, explicitly approved backup role may use `pg_read_all_data`, but that role still does not bypass RLS; completeness must be proven through an approved RLS strategy. Never use the `postgres` login for an unreviewed dump.

## 6. Restore-target feasibility

| Requirement | Status |
|---|---|
| PostgreSQL 17 target | Available: Homebrew `postgresql@17` running on `127.0.0.1:5432`. |
| Client/server patch match | Server 17.11; `pg_dump`/`pg_restore` 17.11; `pg_config` in PATH reports 17.6 (anaconda). Use explicit Homebrew binaries to avoid mixing versions. |
| Isolation | A dedicated database created in the *local* cluster is disposable and cannot touch production. Creating it is a local write and needs approval. |
| Supabase-managed objects | `auth`/`storage`/`extensions` are platform-owned. A faithful rehearsal should restore `public` (+ `storage` data if in scope) and expect filtered objects; full fidelity requires a Supabase-hosted restore target, which is paid infrastructure and out of scope. |
| No production overwrite | Enforced by target selection: loopback only, separate database name, and `pg_restore --no-owner --no-privileges` unless ownership fidelity is the thing under test. |

## 7. Incident observed during this assessment

Owner-supplied terminal evidence records `supabase db dump --dry-run --project-ref obkfgxjzlscungkhbyvq`. The output does not establish whether a hosted write occurred:

1. It printed `Initialising login role...`, followed by `DRY RUN` and `Dumping schemas from remote database...`. This introduces uncertainty about current hosted role state. Whether a hosted write occurred is **not verified**.
2. The owner reported password-bearing output for `cli_login_postgres`. The value is not reproduced here. Current validity, unauthorized access, and exposure to an unauthorized party are **not established**.

Consequences: the historical `cli_login_postgres` incident remains **OPEN / UNVERIFIED**. The CLI output cannot be treated as proof of a harmless read-only run, but it also does not establish unauthorized access or confirmed credential compromise. The affected credential's current validity and rotation/removal status remain unverified.

## 8. Risks and blockers

| # | Risk / blocker | Severity |
|---|---|---|
| 1 | `cli_login_postgres` credential was printed by `supabase db dump --dry-run`; may have been (re)provisioned | **Critical** |
| 2 | Backup would use `postgres` (BYPASSRLS, CREATEROLE, CREATEDB, REPLICATION) instead of `bos_recovery_readonly` | High |
| 3 | No artifact policy: location, encryption, retention, access | High |
| 4 | No measured size/duration; no approved maintenance window | Medium |
| 5 | `pg_config` version skew (17.6) versus client 17.11 | Low |
| 6 | `auth`/`storage` restore fidelity cannot be proven locally | Medium |
| 7 | The preflight does not assert the *role name*, so a privileged login passes | Medium |

## 9. Decisions

- **Backup creation: NO-GO.** Blockers 1–4 must close first. The role state and credential lifecycle must be confirmed, and a least-privilege backup identity plus artifact policy approved. Capability itself is not in doubt; authorization and credential hygiene are.
- **Restore rehearsal: NO-GO.** No artifact exists (none was created), and the target database has not been authorised. Tooling and a local PG 17 target are ready.

## 10. Next approval required (in order)

1. **Rotate the `cli_login_postgres` credential** and confirm whether the CLI's dry-run created or rotated the role; keep it `NOLOGIN` unless the CLI absolutely requires it.
2. **Approve a backup identity** — either `bos_recovery_readonly` with `BYPASSRLS` granted only for the dump session, or an explicit decision to use `postgres` with the elevated privileges acknowledged.
3. **Approve backup scope and artifact handling** — schemas (`public` + `storage` data, `auth` deferred), target path off-repository, encryption method, retention, and deletion.
4. **Approve the restore target** — a named disposable database on the local loopback cluster, restored with `--no-owner --no-privileges`, verified by row counts, migration ledger, and RLS/definer inventory comparison.
5. Only then run the dump and rehearsal, each as a separate approved step, with the preflight re-run immediately beforehand.

## 11. Status summary

| Question | Answer |
|---|---|
| Production modified? | **Cannot certify NO.** The CLI printed role initialisation during a documented no-op command; hosted state change is possible and unverified. |
| Backup artifact created? | **NO** |
| Restore performed? | **NO** |
| Credential exposure status | **UNVERIFIED** — owner reported password-bearing output; no unauthorized recipient or confirmed compromise has been established. |
| Verdict | **NO-GO** for backup creation and for restore, pending the approvals in §10. |

## 12. Update — 2026-12-04 00:28 IST (containment phase)

Verified by local source review only; no database, CLI dump, or provider command was run.

- The preflight at `supabase/recovery/logical_recovery_preflight.sh` (121 lines, mtime 00:10:37) asserts project ref, pooler host, port, database, passfile mode, CA presence, `sslmode=verify-full`, `server_version_num=170011`, `transaction_read_only=on` and TLS, and wraps the role read in `BEGIN READ ONLY; … COMMIT;`. It still does **not** assert the connected role name or reject `rolsuper`/`rolcreaterole`/`rolcreatedb`/`rolreplication`, which is why the `postgres` identity passed.
- A concrete gate patch (expected-role default `bos_recovery_readonly`, explicit `BOS_RECOVERY_ALLOW_PRIVILEGED_ROLE=1` override, elevated-attribute rejection) is proposed in `docs/recovery/BOOKOURSPACE_PRODUCTION_CLI_INCIDENT_CONTAINMENT_PLAN.md` §7. It was **not applied** because that script is shared with a concurrent session.
- Credential exposure classification and the rotation checklist are now recorded in the containment plan §4–§5. No secret appears in either document.

## 13. Evidence reconciliation update — 2026-12-04 (owner-supplied)

- `rolcanlogin=false` was verified at the time of the supplied SQL Editor query, together with the supplied non-privileged role flags.
- Later `Initialising login role...` output means current hosted role state cannot be assumed from that earlier query.
- No unauthorized access has been established by the supplied evidence; the password must not be described as confirmed compromised or exposed to an unauthorized party.
- The local `supabase logout` was cancelled (`context canceled`); local logout was not completed.
- Token revocation was not performed by owner decision. Password rotation/removal and Supabase Support confirmation remain unverified.
- Incident status remains **OPEN / UNVERIFIED**. Backup creation and restore rehearsal remain **NO-GO** pending separate approval and evidence gates.

## 14. Execution attempt — 2026-12-05 12:14 UTC (agent-run, no credentials configured)

- Preflight executed: `bash supabase/recovery/logical_recovery_preflight.sh` (current revision, 344 lines) → **BLOCKED, exit 2**: `BOS_RECOVERY_PROJECT_REF must match the approved production project.` No connection was opened; no dump, restore, or hosted change was attempted.
- Cause: none of `BOS_RECOVERY_PROJECT_REF`, `BOS_RECOVERY_HOST`, `BOS_RECOVERY_PORT`, `BOS_RECOVERY_DBNAME`, `BOS_RECOVERY_DBUSER`, `PGPASSFILE`, `PGSSLROOTCERT` is set in this environment. The script failed closed at gate 3 exactly as designed.
- `bash -n` on the preflight → exit 0 (syntax valid).
- `production_readonly_role_provisioning.sql` (243 lines) was **NOT executed**: its header states PREPARED, NOT EXECUTED and requires separate owner approval plus execution by an authorized database owner; creating `bos_recovery_readonly` is a hosted production mutation outside this document's §1 safety boundary, and no credentials exist here to connect.
- Script remediation noted: the current 344-line preflight now asserts the connected role name (`bos_recovery_readonly`), rejects `postgres`/`cli_login_postgres` logins, and rejects elevated attributes (`SUPERUSER`, `CREATEROLE`, `CREATEDB`, `BYPASSRLS`, `REPLICATION`) — closing the gap flagged in §8/§12 against the older 121-line revision.
- Readiness verdict: **NOT verified.** Backup/PITR readiness cannot be certified until the §10 approvals complete and the preflight passes with `PASS:` from an authorized session. Status remains **NO-GO**.

## 15. P0 sweep — 2026-12-05 12:25 UTC (local evidence only, no hosted contact)

- **Production identity (P0): NOT resolved — owner confirmation required.** The repository is internally contradictory: `BOOKOURSPACE_ENVIRONMENT_CLASSIFICATION_20261203.md` (12-03) and `BOOKOURSPACE_NEW_CHAT_HANDOVER.md:143` classify `obkfgxjzlscungkhbyvq` as development-only with production not created/unknown, while the 12-04 addendum, `src/server/supabaseProductionGuard.ts`, and `deploy/env.production.example` treat it as the shared production+development project. The enforced code path was verified, not assumed: `tests/production-supabase-separation.test.mjs` → **9/9 pass** (shared ref accepted only when explicitly declared; legacy/retired refs refused). No hosted call was made to settle which record is authoritative.
- **Full-source inspection (P0): done.** Assessment §§1–14 (all 149 lines), `production_readonly_role_provisioning.sql` (243 lines), `logical_recovery_preflight.sh` (344 lines) read in full. Preflight guard suite `supabase/tests/logical_recovery_preflight_guard_test.sh` → **43/43 PASS**, confirming fail-closed gates (role-name assertion, elevated-attribute rejection, RLS-unreachable rejection).
- **Provision `bos_recovery_readonly` (P0): BLOCKED.** Hosted production mutation; file header requires separate owner approval plus execution by an authorized database owner. No credentials in this environment.
- **Preflight with recovery role (P0): BLOCKED.** All recovery env vars unset, no `PGPASSFILE`/`PGSSLROOTCERT`; the script fails closed before connection (verified 2026-12-05, §14).
- **`cli_login_postgres` incident (P0): still OPEN / UNVERIFIED.** Fresh catalog evidence (NOLOGIN, no `postgres` membership, zero sessions) requires an authorized hosted connection; not obtainable from here.
- **Backup recoverability via hosted restore (P0): BLOCKED.** No artifact policy/target approval; local rehearsal evidence is not hosted proof by definition.
- P1 items (PITR decision, hosted migrations, Cloud Run identity, live providers, inventory/release verification) were **not touched**: out of scope for a P0 sweep.

## 16. Identity resolution — 2026-12-05 (owner decision)

- Owner confirmed: **`obkfgxjzlscungkhbyvq` is the shared production+development project.** The 2026-12-04 addendum, `supabaseProductionGuard.ts`, and `deploy/env.production.example` are authoritative; development-only statements elsewhere are superseded.
- Recovery gates (§10) now target `obkfgxjzlscungkhbyvq` explicitly, each as a separate approved step with credentials supplied through the approved secret path. No gate is pre-approved by this decision.

## 17. Extended RPC audit failure and CREATE-privilege calibration — 2026-12-05 (local, disposable cluster only)

Recorded as evidence history. No code or migration was changed by this entry; no hosted connection was opened.

**Suite:** `supabase/tests/authenticated_rpc_security_audit_test.sql` (extended: trusted-RPC denial + `search_path` loop + stay-confirm grant assertions).
**Harness:** disposable PostgreSQL 17.11 cluster (throwaway `PGDATA`, dynamic loopback port, trust auth), baseline `supabase/schema_and_rls.sql` + migrations applied in version order from empty, cluster destroyed afterwards.

**17.1 Pristine-tree failure (reproduced, expected RED).** 90 migrations applied — all three 2026-12-05 forward files (`20261205123000_stay_confirmation_grants_forward.sql` grant, `20261205124500_stay_confirm_booking_revoke_authenticated.sql` revoke, `20261205140000_authenticated_rpc_search_path_conformance.sql`) deliberately excluded. The `search_path` loop extracted verbatim from the suite was run against it; exact output:

```
psql:/tmp/pristine_searchpath_loop.sql:26: ERROR:  FAIL unsafe SECURITY DEFINER search_path: service_provider_has_license:public, pg_temp; review_delivery_prescription:public; verify_delivery_otp:public, extensions; create_delivery_otp:public, extensions; confirm_service_delivery:public; business_role:public; is_business_member:public; can_access_business:public; business_module_enabled:public
CONTEXT:  PL/pgSQL function inline_code_block line 19 at RAISE
```

- Exit status **3** (fail). Nine functions flagged; all nine originate in their defining migrations and predate the 2026-12-05 grant work. Per-function attribution is in §17.4.
- `stay_confirm_booking_for_actor` does **not** appear: on the pristine tree `has_function_privilege('authenticated', …)` is false for both it and the 2-arg `stay_confirm_booking` (control probe returned `f|f`), because `20261103201000` revoked it from `public, anon, authenticated` at creation. It enters the loop's scope only through the intentional grant, which is why the extended suite then flags it as the tenth entry until hardened.
- Disclosure: this proof used the loop in isolation, not the full suite file — the suite's Block A also inserts fixtures and would have reported the same failure at line 121. The isolated run was chosen so the flag list could be captured verbatim without fixture interaction.

**17.2 Current state (after hardening).** 93 migrations, same harness: suite **PASS=2, FAIL=0, exit 0**; `proconfig` readback shows all ten functions pinned (`pg_catalog, public, pg_temp`; OTP pair `pg_catalog, public, extensions, pg_temp`); ACL readback `stay_confirm_booking => {postgres, service_role}` and `stay_confirm_booking_for_actor => {postgres, service_role, authenticated}`. The red-then-green delta is attributable to `20261205140000` alone.

**17.3 CREATE-privilege calibration — and its limit.** The `search_path` rule guards two distinct hijack vectors, and only one of them is blocked by schema privileges.

**(a) Permanent-schema vector.** Shadowing an unqualified relation requires `CREATE` on a schema searched before the legitimate one. Measured on the same disposable harness, before and after baseline application:

```
 anon          | create=f | usage=t
authenticated | create=f | usage=t
service_role  | create=f | usage=t
```

- `authenticated` and `anon` hold no `CREATE` on `public`, so they cannot plant a permanent shadowing object there. (Largely **PostgreSQL 15+ default behaviour** — the `PUBLIC` grant of `CREATE` on schema `public` was removed in PG 15 — not repository hardening, so it is a property of the PG 17 environment rather than a control this project implemented or verified on hosted.)

**(b) Temp-schema vector — available to callers, and it works.** When `pg_temp` is absent from a function's `search_path`, PostgreSQL searches the temporary schema **first**, and `CREATE TEMP` is granted to `PUBLIC` by default. The nine flagged functions had `public` (or `public, extensions`) with no `pg_temp` — exactly this case. Demonstrated on a disposable PG 17.11 cluster, executed as `authenticated`, against a `SECURITY DEFINER` function with `set search_path = public`:

```
 b_sess=# select public.total_balance() as before_shadowing;   -- real table: 999
 before_shadowing
------------------
              999

 b_sess=# create temp table accounts (id int, balance int);    -- caller-controlled shadow
 b_sess=# insert into accounts values (999, 123456);
 b_sess=# select public.total_balance() as after_shadowing;
 after_shadowing
-----------------
          123456        -- the definer function read the caller's temp table
```

Control: the same body pinned `search_path = pg_catalog, public, pg_temp` returned **999** under the identical temp-table shadow — `pg_temp` last in the list defeats it.

**Correction to earlier wording.** A previous statement in this file and in `GO_NO_GO_REPORT.md` (P1-3) said the hijack was "not plantable by callers" because `authenticated`/`anon` lack `CREATE ON SCHEMA public`. That is true only of vector (a) and **wrong about the nine flags as they stood**, which were exposed to vector (b): `has_database_privilege('authenticated', current_database(), 'TEMP')` returned `t` on the same harness. The nine were a genuine privilege-escalation surface, not a cosmetic lint finding.
- Disposition consequence: this is why hardening was applied rather than a scoped allowlist. Low exploitability of (a) is not a reason to accept a flag that (b) still reaches, and it says nothing about hosted ACLs, which remain unverified (see §14–§16).

**17.4 Attribution — nine pre-existing flags versus one newly exposed.** The loop selects on `prosecdef AND has_function_privilege('authenticated', …)`, so a function's membership in the flag list depends on two independent things: its `search_path` value, and whether `authenticated` can execute it. Splitting the two matters, because only nine of the ten were defects that existed independently of the 2026-12-05 grant work.

**Group A — pre-existing (nine).** Wrong path *and* `authenticated`-executable before this work began; each reached the same state at creation and was never touched since.

| # | Function | Origin migration | `search_path` as declared there |
|---|---|---|---|
| 1 | `business_role` | `20261112010000_business_ownership_phase1.sql` | `public` |
| 2 | `is_business_member` | `20261112010000_business_ownership_phase1.sql` | `public` |
| 3 | `can_access_business` | `20261112010000_business_ownership_phase1.sql` | `public` |
| 4 | `business_module_enabled` | `20261112010000_business_ownership_phase1.sql` | `public` |
| 5 | `service_provider_has_license` | `20261111200000_dynamic_service_category_builder.sql` | `public, pg_temp` |
| 6 | `confirm_service_delivery` | `20261111200000_dynamic_service_category_builder.sql` | `public` |
| 7 | `review_delivery_prescription` | `20261111190000_universal_delivery_tracking.sql` | `public` |
| 8 | `verify_delivery_otp` | `20261111190000_universal_delivery_tracking.sql` | `public, extensions` |
| 9 | `create_delivery_otp` | `20261111190000_universal_delivery_tracking.sql` | `public, extensions` |

These nine are exactly the list in the §17.1 output, in the same order. None of their defining migrations was modified by the grant work; the historical files edited and then reverted (`20261101000002`, `20261103201000`) do not define any of them.

**Group B — newly exposed (one).**

| # | Function | Origin migration | `search_path` as declared there | Why it had not been flagged |
|---|---|---|---|---|
| 10 | `stay_confirm_booking_for_actor` | `20261103201000_stay_confirmation_actor_authorization.sql` | `public` | Service-role-only from birth: the same migration revoked it from `public, anon, authenticated`, so the loop skipped it |

Its path was always `public` and its body was never changed. What changed is scope: the intentional `GRANT` to `authenticated` (`20261205123000`) made it eligible for the loop, and the next run reported `stay_confirm_booking_for_actor:public` alongside the nine — a correct new detection of a pre-existing configuration, not a regression introduced by the grant. The grant is defensible on its own terms (hold-, booking- and payment-bound), and the path was hardened in `20261205140000` for the same reason as the other nine.

**Why the separation is load-bearing.** A reader who conflates the two groups draws one of two wrong conclusions: that the 2026-12-05 grant introduced a security defect (it did not — it exposed a latent one to audit), or that the nine were somehow caused by that grant and can be dismissed if it is rolled back (they cannot — they survive any rollback of the grant, and revoking the grant would only remove function 10 from the loop while leaving all nine flagged). Rolling back the grant does **not** restore a green suite; only the `search_path` hardening does, which is why the two forward migrations are independent artifacts with independent justification.
