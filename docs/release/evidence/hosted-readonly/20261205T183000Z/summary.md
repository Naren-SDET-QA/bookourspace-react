# Owner-decision evidence — 2026-12-05 12:46Z

Read-only inspection only. No hosted write, grant, policy, role change, PITR change,
restore or deployment was performed in this pass.

| File | Contents |
|---|---|
| `acl-inventory.txt` | Exact direct object grants (125 rows), schema grants, database grants, function grants, default privileges, auth schema ACL, effective checks |
| `grantor-provenance.txt` | Grantor and ownership provenance: auth SELECT grants granted by `postgres`; default ACLs owned by `postgres`; schema owners; auth relation owners |
| `../20261205T123752Z/*` | Prior P0 execution evidence (direct TLS identity/privileges, preflight attempts, WAL-G inventory) |

## Key findings

- 125 direct object grants: 92 public tables + 14 public sequences + 1 public view,
  2 storage tables, **16 auth table SELECT grants (drift)**, 0 function grants.
- Schema grants: public USAGE, storage USAGE, database CONNECT (intended);
  **extensions USAGE (drift)**; no auth USAGE.
- Default privileges: public-table SELECT (intended); **auth-table and storage-table
  SELECT (drift)**; intended public-sequence SELECT default is **missing**.
- Every auth SELECT grant's grantor is `postgres`, so the owner session can revoke it.
- Auth drift is inert: effective auth USAGE is false; `auth.users` SELECT is ACL-only.
- Role attributes and memberships unchanged; 0 owned relations; 0 write privileges.

## Deliverables prepared (none executed)

- `docs/recovery/BOOKOURSPACE_RECOVERY_ROLE_LEAST_PRIVILEGE_REMEDIATION.md`
- `supabase/recovery/recovery_role_least_privilege_remediation.sql` (inert unless armed)
- `tests/recovery-role-least-privilege.test.mjs` (5/5 pass)
- `docs/recovery/BOOKOURSPACE_RLS_RECOVERY_OPTIONS_DECISION.md`
- `docs/recovery/BOOKOURSPACE_DISPOSABLE_PG17_RESTORE_REHEARSAL_RUNBOOK.md`
- `docs/recovery/BOOKOURSPACE_CLI_LOGIN_POSTGRES_PROVIDER_ACTION.md`
- `GO_NO_GO_REPORT.md` reconciled to NO-GO
