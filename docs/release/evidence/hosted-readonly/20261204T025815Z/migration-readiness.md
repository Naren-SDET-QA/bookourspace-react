# Pending migration readiness

| Version | Class | Idempotency | Rollback | Data impact | Ready to apply? |
|---|---|---|---|---|---|
| `20261129100000` | Additive (new private table, forced RLS, policy) | `if not exists` guards | Drop table + policies; no data yet | None (no rows) | No — needs verified restore point |
| `20261130120000` | Additive (role, tables, sequence, grants) | Role creation guarded | Revoke membership, drop objects in dependency order | None | No — needs restore point + role review |
| `20261201000000` | Destructive-ish (replaces five function definitions) | `create or replace` | Restore captured prior settings | None (no data) | No — capture prior definitions first |
| `20261203050000` | Behaviour change (raises on non-public listings) | `create or replace` | Restore prior bodies | None | No — needs apply verification |
| `20261203120000` | Behaviour-neutral (`search_path` pin only) | `create or replace` | Restore prior `search_path` | None | No — hosted parity first |

No apply is authorized. Required before any apply: verified backup/restore point, per-migration approval, post-apply verification query set.

Status: **BLOCKED**.
