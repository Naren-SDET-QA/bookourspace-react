# Hosted read-only recovery evidence — 2026-12-05 12:37Z

Scope: P0-1 (direct TLS read-only access as `bos_recovery_readonly`), P0-3
(fresh WAL-G backup observation). No migration, grant, membership, restore or
deployment was performed. One credential step is disclosed in
`role-credential-evidence.txt`.

| Evidence | File | Result |
|---|---|---|
| Direct TLS identity/role audit | `role-audit.txt` | `current_user = session_user = bos_recovery_readonly`, PG 17.11, `transaction_read_only=on`, `ssl=t`; 0 memberships; 0 owned relations; auth USAGE=false |
| Privilege probe | `role-privilege-verify.txt` | 92/92 public tables SELECT, 0 writable; 14/14 sequences SELECT, 0 advance; storage.buckets + storage.objects SELECT; 0 direct TEMP; 0 schema CREATE |
| RLS completeness | `role-privilege-verify.txt` | 102 RLS tables; 100 unreadable by the role; `row_security=off` probe fails: `query would be affected by row-level security policy for table "profiles"` |
| Auth ACL drift | this summary | 16 direct SELECT ACLs on `auth.*` (owner `supabase_auth_admin`) + default-ACL SELECT in `auth`, `public`, `storage`; unreachable today (no schema USAGE) but latent scope violation |
| Preflight (pooler) | `preflight-pooler-attempt.txt` | BLOCKED: `pg_stat_ssl=false` — Supavisor terminates TLS, so the pooler cannot serve server-side TLS proof |
| Preflight (direct, before fix) | `preflight-direct-attempt.txt` | BLOCKED by obsolete host pin |
| Preflight (direct, after fixes) | `preflight-direct-final.txt` | reaches all identity/role/privilege gates, then BLOCKED by the 16 auth ACL grants |
| Fresh WAL-G inventory | `walg-backup-inventory.txt` | `pitr_enabled=false`, `walg_enabled=true`, 8/8 backups COMPLETED, newest `2026-12-05T02:38:54.272Z` (10.0 h old at capture) |

Fix defects found and corrected in `supabase/recovery/logical_recovery_preflight.sh`
(guard suite `supabase/tests/logical_recovery_preflight_guard_test.sh` 49/49 pass):
1. endpoint pinned to the pooler, whose backend `pg_stat_ssl=false` makes the TLS gate unpassable;
2. TLS probe compared `ssl::text` (`true`/`false`) against `t`/`f`;
3. role-attribute probe concatenated raw booleans (`true`/`false`) against `t`/`f`;
4. auth gate message described ACL-holding as reachability.

Remaining owner decisions: (a) approve `REVOKE` of the auth ACLs + default ACLs;
(b) choose the RLS extraction strategy (BYPassRLS dump identity — currently
rejected by the guard — versus ~100 per-table SELECT policies versus
provider-physical-only recovery); (c) accept the ≤24 h WAL-G RPO or approve
PITR; (d) approve a disposable restore rehearsal target.
