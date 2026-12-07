# BookOurSpace — Production Database & Migration Closure

## Local migration inventory

- Baseline: `supabase/schema_and_rls.sql` (sha256 `f37bdbcaf1870a05fe8f45acbf2ec17f0cc99162cd7e60270d5f8d5fabe412c2`)
- Profile backfill: `supabase/backfill_existing_google_profiles.sql`
- Migrations: 88 (versions `20261101000002` … `20261201000000`)
- Manifest: `supabase/MIGRATION_MANIFEST.json` (migrationCount 88)
- Manifest validation: `scripts/migration-apply-preflight.mjs` (requires `--target <loopback postgres url>`; refuses hosted targets by design)

## Locally verified

| Check | Status |
|---|---|
| Migration manifest present with 88 entries + baseline + backfill | PASS (file present) |
| Migration apply preflight refuses hosted targets by design | PASS (safety control) |
| Unit/integration test suite (incl. PG booking concurrency) | PASS (596 pass) |
| Local env secret scan | PASS |
| TypeScript | PASS |

## Pending / blocked

| Item | Required action | Status |
|---|---|---|
| Production migration ledger reconciliation | Read-only compare of `supabase_migrations.schema_migrations` vs local manifest (`supabase/tests/compare_migration_history.sh`, `migration_history_reconcile.mjs`) | BLOCKED |
| Apply missing migrations to production | Owner-approved migration plan + backup evidence + maintenance window | BLOCKED |
| Booking overlap & inventory integrity (hosted) | Hosted RLS/constraint verification | BLOCKED |
| Session revocation (hosted) | Migration `20261129100000_application_session_revocations.sql` pending apply | BLOCKED |
| Payment/refund state consistency (hosted) | Hosted reconciliation | BLOCKED |
| Indexes/constraints review | Hosted schema audit | BLOCKED |

## Safety rules

- No migrations applied to production in this session.
- No destructive tests, resets, fake bookings, or test cleanup against production.
- Every migration must be reviewed for SQL, dependencies, destructive/data-changing operations, rollback/recovery instructions, and verified against a disposable local PostgreSQL/Supabase harness first.
- Rollback instructions must accompany each migration before approval.

## Verdict

**BLOCKED** — local inventory complete and tests pass; production ledger reconciliation and any apply require owner approval and hosted read-only evidence. No migration applied.