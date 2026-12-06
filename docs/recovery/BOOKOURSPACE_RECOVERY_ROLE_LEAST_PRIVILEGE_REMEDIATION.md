# Recovery role least-privilege remediation plan

Date: 2026-12-05 (Asia/Kolkata)
Status: **PREPARED — NOT EXECUTED. Owner approval required before any change.**
Scope: `bos_recovery_readonly` on `obkfgxjzlscungkhbyvq` (PostgreSQL 17.11, `ap-south-1`).
Prepared SQL: `supabase/recovery/recovery_role_least_privilege_remediation.sql`
Guard test: `tests/recovery-role-least-privilege.test.mjs` (5/5 pass)
Evidence: `docs/release/evidence/hosted-readonly/20261205T183000Z/` (`acl-inventory.txt`, `grantor-provenance.txt`)

## 1. Exact current state (read-only catalog, 2026-12-05T12:46Z)

Role attributes: `LOGIN`, `NOINHERIT`, no SUPERUSER/CREATEROLE/CREATEDB/BYPASSRLS/REPLICATION,
connection limit 2, no expiry. The role is a member of no role. One provider-managed
relationship exists in the opposite direction: `postgres` is a member of
`bos_recovery_readonly` (grantor `supabase_admin`, `ADMIN=true`, `INHERIT=false`,
`SET=false`); that is provider metadata and is **not** changed here.

### Direct object grants held by the role (125 rows)

| Schema | Objects | Privilege | Classification |
|---|---|---|---|
| `public` | 92 tables + 14 sequences + 1 view | SELECT | intended recovery scope |
| `storage` | `buckets`, `objects` | SELECT | intended recovery scope |
| `auth` | all 16 relation grants below | SELECT | **DRIFT — approved scope is "auth: NOTHING"** |
| any other schema | none | — | OK |
| functions | none direct | — | OK |

Auth relations carrying the drifted direct SELECT (grantor **`postgres`** for every row,
so the owner session can revoke them without provider involvement):

`audit_log_entries`, `flow_state`, `identities`, `instances`, `mfa_amr_claims`,
`mfa_challenges`, `mfa_factors`, `one_time_tokens`, `refresh_tokens`, `saml_providers`,
`saml_relay_states`, `schema_migrations`, `sessions`, `sso_domains`, `sso_providers`, `users`.

The drift is **currently inert**: effective `has_schema_privilege('bos_recovery_readonly','auth','USAGE') = false`,
so a query such as `select * from auth.users` fails with `permission denied for schema auth`.
Nothing is revoked by the drift today, but it is a latent exposure: any future grant of
USAGE on `auth` (or provider-side change) would expose password hashes, MFA factors,
sessions and refresh tokens.

### Direct schema and database grants

| Object | Privilege | Classification |
|---|---|---|
| schema `public` | USAGE | intended |
| schema `storage` | USAGE | intended |
| schema `extensions` | USAGE | **DRIFT — approved scope is "extensions: NOTHING"** |
| schema `auth` | none | OK |
| database `postgres` | CONNECT | intended |

### Default privileges (`pg_default_acl`) for the role

| Schema | Object type | Privilege | Classification |
|---|---|---|---|
| `public` | table | SELECT | intended (keeps future public tables recoverable) |
| `public` | sequence | SELECT | **MISSING** (intended by provisioning; see §6) |
| `auth` | table | SELECT | **DRIFT — future auth tables would become readable** |
| `storage` | table | SELECT | **DRIFT — approved scope is only buckets/objects rows** |

All default ACL entries are owned by `postgres`, so the owner session can alter them.

### Effective checks

`auth_usage=false`, `auth_users_select=true` (ACL only, unreachable), 92/92 public tables
readable, 14/14 public sequences readable, 0 write privileges, `storage.buckets`/`objects`
readable, 0 role memberships, 0 owned relations.

## 2. Target least-privilege state

Keep exactly the approved recovery scope, remove everything else:

| Surface | Target |
|---|---|
| `public` tables/sequences/view | SELECT (unchanged) |
| `storage.buckets`, `storage.objects` | SELECT (unchanged) |
| `auth` | **no direct grant, no default privilege, no USAGE** |
| `storage` default privilege | **none** (explicit two-table SELECT only) |
| `extensions` | **no USAGE** |
| writes anywhere | none |
| role attributes / memberships | unchanged (`LOGIN`, no elevated attributes, no memberships) |
| database CONNECT, `public`/`storage` USAGE | unchanged |
| `public` default SELECT on tables | unchanged (intended) |

## 3. Planned changes (exact, revoke-only)

1. `REVOKE SELECT ON ALL TABLES IN SCHEMA auth FROM bos_recovery_readonly;` (16 grants, grantor `postgres`).
2. `REVOKE SELECT ON ALL SEQUENCES IN SCHEMA auth FROM bos_recovery_readonly;` (no-op today, keeps the invariant).
3. `ALTER DEFAULT PRIVILEGES IN SCHEMA auth REVOKE SELECT ON TABLES FROM bos_recovery_readonly;`
4. `ALTER DEFAULT PRIVILEGES IN SCHEMA storage REVOKE SELECT ON TABLES FROM bos_recovery_readonly;`
5. `REVOKE USAGE ON SCHEMA extensions FROM bos_recovery_readonly;`

No GRANT, no role mutation, no password change, no data or policy change, no effect on
`anon`/`authenticated`/`service_role` or the application.

## 4. Prepared artifact and fail-closed controls

`supabase/recovery/recovery_role_least_privilege_remediation.sql`:

- **Inert by default.** Phase B/C do nothing unless the same session runs
  `set bos.recovery_role_least_privilege_approved = 'yes';`.
- **Owner-only.** The armed path raises if `current_user <> 'postgres'`.
- **Atomic.** Phase B and Phase C share one transaction; a failed postcheck aborts the commit.
- **Revoke-only.** The guard test asserts no `GRANT`, no role/data mutation, and no secrets.
- **Postchecks** cover each drift class, the intended public/storage scope, role attributes and memberships.
- **Validated inertly** on a disposable PostgreSQL 17.11 cluster: unarmed run exits `0`,
  prints `Phase B skipped` / `Postchecks skipped`, and changes nothing.

## 5. Execution preconditions (all required)

1. Recorded owner approval naming this change, approver, date and change reference.
2. Verified recovery point immediately before the change: fresh WAL-G backup status and
   newest recovery point (current newest: `2026-12-05T02:38:54Z`, PITR disabled, RPO ≤ 24 h).
3. Approved owner SQL session over TLS (the available Management API session runs as
   `postgres`; the local `postgres` password is stale and is not used).
4. Produce the armed payload **only** through the fail-closed guard:
   `node scripts/prepare-r1-remediation.mjs --gate1-evidence <gate1.json>`.
   It refuses (exit 2, no SQL on stdout) unless the canonical approval record, pinned SQL
   hash, target `obkfgxjzlscungkhbyvq` and the recorded before-state all match. Gate 1
   evidence JSON:
   `{"target_ref":"obkfgxjzlscungkhbyvq","sql_sha256":"cbc7f2af…87e3","captured_at":"<ISO-8601>","before_state":{"auth_grants":16,"outer_defaults":2,"extensions_usage":true,"public_readable":92,"public_total":92,"public_writable":0,"role_login":true,"role_memberships":0}}`.
   The underlying SQL file remains inert without the arming flag; raw manual arming bypasses
   only the process guard, not the database-owner identity check.
5. Submit the emitted payload with strict error handling and archive the complete Phase A/B/C
   output as evidence, including the pre-change Phase A rows (the rollback reference). The
   file contains no psql meta-commands, so it can be sent as a single owner Management API
   `database/query` submission; if that path rejects the multi-transaction body, submit
   Phase A and Phase B/C as two separate statements — never skip Phase A. For a psql session
   use `ON_ERROR_STOP=1`.
6. Maintenance window: not required for correctness (no app-role or data change), but
   record the window because the change touches a hosted database.

## 6. Deferred scope completion (separate approval, not part of this remediation)

These are **intended grants that are missing today**; adding them would be a GRANT change
and is deliberately excluded from the revoke-only artifact:

- `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO bos_recovery_readonly;`
  (future public sequences would otherwise silently drop out of the recovery scope).
- `GRANT USAGE ON SCHEMA supabase_migrations` + `GRANT SELECT ON supabase_migrations.schema_migrations`
  (only if logical ledger assessment is required; the Management API already lists migrations).

## 7. Verification after an approved execution

Re-run the remediation file unarmed (Phase A) and require:

- 0 rows: auth relation grants for the role.
- 0 rows: default ACLs in `auth`/`storage`; exactly 1 row: `public` table SELECT.
- `auth_usage=false`, `extensions_usage=false`.
- `public` tables readable 92/92 and writable 0; sequences 14/14 SELECT; `storage.buckets`/`objects` SELECT.
- Role attributes unchanged; 0 memberships; 0 owned relations.
- Certifying preflight (see §8) then reaches the RLS-completeness gate instead of the auth-ACL gate.

## 8. Certifying preflight command after the change

Run on the approved direct TLS endpoint (no secrets in output):

```
BOS_RECOVERY_PROJECT_REF=obkfgxjzlscungkhbyvq \
BOS_RECOVERY_HOST=db.obkfgxjzlscungkhbyvq.supabase.co \
BOS_RECOVERY_PORT=5432 BOS_RECOVERY_DBNAME=postgres \
BOS_RECOVERY_DBUSER=bos_recovery_readonly \
PGPASSFILE="$HOME/.config/bos/pgpass" \
PGSSLROOTCERT="$HOME/.config/bos/ca.pem" \
bash supabase/recovery/logical_recovery_preflight.sh
```

`PASS:` is mandatory before any dump, restore or migration. Current expected result after the
approved revoke: identity/role/privilege gates pass and the run stops at the RLS completeness
gate (`100 in-scope table(s) have RLS enabled with no SELECT-applicable policy`), which is the
separate decision in `BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md`.

## 9. Rollback

The transaction aborts on any postcheck mismatch. If the change commits and must be reversed,
the drift grants would have to be re-created with a **new, separately approved** GRANT change
using the exact pre-change inventory in §1 — restoring auth grants is not a normal rollback and
should not be done without a written reason. Capturing Phase A output before arming is the
rollback reference.

## 10. Risks and blast radius

| Risk | Assessment |
|---|---|
| Application impact | **None** — the role is not an application role and holds no write grants |
| Assessment tooling impact | Low — the assessment SQL uses `public`/`storage`/ledger only; it does not read `auth` |
| Lock/deployment impact | None — `REVOKE`/`ALTER DEFAULT PRIVILEGES` are catalog-only |
| Irreversibility | Reversible only by a new approved GRANT; the pre-change inventory is captured |
| Residual risk if not executed | Latent auth exposure if schema USAGE is ever granted to this role |

## 11. Decisions requested from the owner

1. Approve this revoke-only remediation (with change reference and window).
2. Decide whether to add the deferred scope-completion grants in §6 (separate approval).
3. Decide the RLS recovery option in `BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md`.
