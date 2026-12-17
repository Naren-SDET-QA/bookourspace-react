# BookOurSpace P0.16 Production Supabase Migration Readiness

Date: 2026-12-15  
Repository: `bookourspace-react`  
Decision: **NO-GO**

## Verified identity

Read-only `supabase projects list` reported the linked project as `React`, ref
`obkfgxjzlscungkhbyvq`, region `ap-south-1`, status `ACTIVE_HEALTHY`, PostgreSQL
`17.11.0.011`, PostgreSQL engine 17. The owner approval register independently
designates the same project as authoritative production (A28/production
designation). No secrets were printed.

The local CLI link is readable. `supabase status` was not used as production
evidence because it is a local Docker health command and Docker is unavailable.

## Migration reconciliation

Local evidence:

- 99 timestamped migration files.
- `MIGRATION_MANIFEST.json`: migration count 99; checksum baseline present.
- `migrations.sha256`: present and locally pinned.

Hosted read-only evidence:

- PostgreSQL 17.11.
- `supabase_migrations.schema_migrations`: 98 rows including baseline
  `00000000000000`; latest applied version `20261213090000`.
- Hosted extensions observed: `btree_gist`, `pg_stat_statements`, `pg_trgm`,
  `pgcrypto`, `plpgsql`, `supabase_vault`, `uuid-ossp`.
- Hosted public policy count observed: 177.

The local chain is ahead by exactly two timestamped migrations:

| Version | File | Status | Approval |
|---|---|---|---|
| `20261214120000` | `service_booking_transition_rpc.sql` | Local/disposable only; absent from hosted ledger | A30 blocked |
| `20261214130000` | `legacy_payment_ledger_rpc.sql` | Local/disposable only; absent from hosted ledger | A31 blocked |

No partial application was inferred. Exact file checksums are recorded in the
manifest and approval register. No hosted migration was executed.

## Recovery readiness

Repository documents record a daily-RPO decision and prior backup/restore
rehearsal evidence, but this phase did not independently verify a current
recoverable backup artifact, current PITR/retention state, or restore point
against the production provider. Recovery readiness is therefore **BLOCKED**.

## Security and compatibility

No production schema, RLS, grant, function, storage policy or Edge deployment
was changed. The two pending migrations require review of actor-bound service
transitions and additive payment-ledger permissions before application. A32
legacy JSON backfill and A33 payment endpoint cutover remain separate owner and
finance decisions.

## Approval status

- A30: **BLOCKED — owner/DBA approval required**
- A31: **BLOCKED — owner/DBA approval required**
- A32: **BLOCKED — owner/Finance backfill decision required**
- A33: **BLOCKED — separate backend/Finance cutover approval required**

## Ordered execution plan (not executed)

1. Obtain explicit A30/A31 approvals tied to the exact checksums.
2. Obtain fresh provider backup/recovery evidence and record the recovery point.
3. Re-run a read-only ledger/schema/RLS comparison immediately before the window.
4. Apply A30 alone in an owner-approved window; verify ledger, functions, grants,
   transition tests and rollback evidence.
5. Apply A31 alone only after A30 verification; verify append-only ledger rules,
   service-role boundaries and rollback evidence.
6. Treat A32 backfill and A33 endpoint cutover as separately gated work.

## Commands executed

- `supabase projects list` — read-only identity/status/version check.
- `supabase db query --linked ...` — read-only transactions for PostgreSQL
  version, migration ledger, extensions and policy count.
- Local manifest/checksum and approval-register inspection.

No `db push`, migration execution, deployment, credential change, DNS change,
storage write or production data write was performed.

## Final decision

**NO-GO.** Production identity and ledger parity are sufficiently identified,
but current recovery evidence and migration-specific approvals are incomplete.
Hosted verified routes remain 0. Production remains NO-GO.
