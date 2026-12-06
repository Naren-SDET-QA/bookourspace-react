# `cli_login_postgres` — provider/support action plan

Date: 2026-12-05 (Asia/Kolkata)
Status: **OPEN / VERIFIED-CONTAINED, REMEDIATION BLOCKED on provider/support — no blind revoke.**
Scope: role `cli_login_postgres.obkfgxjzlscungkhbyvq` on `obkfgxjzlscungkhbyvq`.
Evidence: `docs/release/evidence/hosted-readonly/20261205T183000Z/acl-inventory.txt`,
`grantor-provenance.txt`; prior log classification in the closure report (2026-12-04).

## 1. Authoritative current state (read-only catalog, 2026-12-05T12:46Z)

| Attribute | Value |
|---|---|
| `rolcanlogin` | `false` (NOLOGIN) |
| `rolsuper` / `rolcreaterole` / `rolcreatedb` / `rolbypassrls` / `rolreplication` | all `false` |
| `rolinherit` | `false` |
| `rolvaliduntil` | `2026-12-05T06:07:49.634583Z` (past — expired) |
| Membership | member of `postgres`: `SET=true`, `ADMIN=false`, `INHERIT=false`, grantor **`supabase_admin`** |
| Active sessions | none observed in prior checks |
| Direct ACL dependencies | none held by the role |

**Containment status:** because the role is `NOLOGIN`, PostgreSQL refuses login even with
the leaked password; the expired validity adds a second stop. Operational exposure today is
therefore **contained**. The residual risk is latent: if the provider or a CLI operation
re-enables `LOGIN`, the leaked password plus `SET ROLE postgres` would re-open the incident.

## 2. Why the owner SQL session cannot fix this

`REVOKE postgres FROM cli_login_postgres` requires authority over the granted role
(`postgres`) — the revoker must hold `ADMIN OPTION` on it or be superuser. The membership
was granted by `supabase_admin`; the `postgres` session lacks the required authority and a
prior atomic attempt failed with SQLSTATE `42501` and rolled back. Repeating it is not safe
or productive, and a blind `DROP ROLE` could conflict with CLI re-creation behaviour.

## 3. Requested provider investigation (owner submits; no secrets)

Use the existing owner-controlled draft `BOOKOURSPACE_CLI001_SUPABASE_SUPPORT_REQUEST.md`
and the steps recorded in the closure report. Authorize **investigation/advisory handling
only** — do not authorize role, credential, migration, data or infrastructure changes in
the case. Do not paste passwords, tokens, connection strings, query text or customer data.

Ask Supabase Support, for this project only:

1. Is `cli_login_postgres` a provider/CLI-managed role? What workflow creates and removes it?
2. What is the supported procedure to remove its residual membership in `postgres`
   (or to remove the role), and does that break the CLI's next privileged operation?
3. What is the documented lifecycle/recreation behaviour if the role is dropped?
4. Provide redacted access history for the role for the incident window (logins, creation,
   deletion, membership changes) and a written incident disposition.
5. If removal is not supported, what compensating control does the provider recommend
   (NOLOGIN pinning, connection-limit 0, password invalidation, other)?

## 4. Acceptable outcomes, ranked

1. **Provider revokes the `postgres` membership** (as `supabase_admin`) and confirms
   `cli_login_postgres` remains or becomes `NOLOGIN` with zero memberships.
2. **Provider drops the role** and confirms the CLI re-creates a fresh role only when a
   privileged operation runs; owner accepts the re-creation behaviour.
3. **Provider documents the relationship as managed metadata** and supplies a supported
   containment control plus incident disposition; owner records the risk acceptance.
4. **Compensating credential rotation** (database password) as a separate approved change if
   the provider cannot remove the membership; this invalidates all derived pooler logins.

## 5. Pre-change capture (read-only, owner session; archive output)

```sql
begin read only;
select rolname, rolcanlogin, rolsuper, rolinherit, rolcreaterole, rolcreatedb,
       rolbypassrls, rolreplication, rolconnlimit, rolvaliduntil
from pg_roles where rolname = 'cli_login_postgres';
select member.rolname, parent.rolname, m.inherit_option, m.set_option, m.admin_option,
       pg_get_userbyid(m.grantor) as grantor
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname = 'cli_login_postgres';
select count(*) from pg_stat_activity where usename = 'cli_login_postgres';
rollback;
```

## 6. Post-change verification (read-only; require all of these)

```sql
begin read only;
-- either the role is absent, or it exists with LOGIN disabled and no memberships
select count(*) as postgres_membership_rows
from pg_auth_members m
join pg_roles member on member.oid = m.member
join pg_roles parent on parent.oid = m.roleid
where member.rolname = 'cli_login_postgres' and parent.rolname = 'postgres';   -- expect 0
select count(*) as active_sessions
from pg_stat_activity where usename = 'cli_login_postgres';                    -- expect 0
rollback;
```

Also verify: the Supabase CLI can still run its next **approved** operation (or a documented
dry equivalent); no new PostgreSQL log events for the role; the owner records the case id,
provider response and evidence location. Restoration of any access requires a new approval.

## 7. Monitoring until closure

- Alert if `cli_login_postgres.rolcanlogin` becomes `true`.
- Alert on any `pg_stat_activity` session where `usename = 'cli_login_postgres'`.
- Keep the role's password invalidated/rotated as a secondary control once the provider
  confirms it is safe; never re-use or print the leaked value.

## 8. Explicitly prohibited

- Blind `REVOKE`/`DROP ROLE` from the available SQL session (fails or can break CLI tooling).
- Enabling `LOGIN`, re-minting credentials, or granting any membership.
- Using the leaked credential for any purpose.
- Disabling support/CLI tooling to "solve" the finding.
- Treating catalog containment as incident closure.

## 9. Current status

No role, membership, credential or grant change was made. The incident remains
**OPEN / UNVERIFIED**; containment (`NOLOGIN`, expired, zero sessions) holds. Closure
requires the provider response in §3 and the evidence in §6.
