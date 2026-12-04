# Migration reconciliation

Hosted ledger: **UNKNOWN** — no database connection was permitted by the access gate.

Local manifest: `node supabase/tests/migration_manifest.mjs` → **PASS**, baseline + **89** migrations, unique versions, sha256 match (exit 0).

Local migration inventory is 89 files. The following are present locally and are candidates for the hosted backlog; their hosted presence is **unverified**:

| Version | Purpose |
|---|---|
| `20261129100000` | Application session revocations (private table, forced RLS) |
| `20261130120000` | Advertisement campaigns (NOLOGIN server role, tables, sequence) |
| `20261201000000` | Pin catalog function `search_path` (five helper signatures) |
| `20261203050000` | Gate public stay quote/calendar RPCs |
| `20261203120000` | Pin business-helper `search_path` (this repository's hardening) |

No migration was applied. Reconciliation requires section 2 of the assessment SQL against the approved read-only role.

Status: **BLOCKED**.
