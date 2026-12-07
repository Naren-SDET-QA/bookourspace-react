# BookOurSpace — Production Backup & Recovery Closure

## Local verification

| Item | Evidence | Status |
|---|---|---|
| Backup guards test script | `supabase/tests/backup_guards_test.sh` present | PASS (script present) |
| GPG readiness script | `supabase/tests/gpg_readiness.sh`, `owner_gpg_test.sh` present | PASS (script present) |
| Backup production read-only script | `supabase/tests/backup_production_readonly.sh` present | PASS (script present) |
| Backup recovery drill script | `supabase/tests/run_backup_recovery_drill.sh` present | PASS (script present) |
| Keychain-backed DB URL (no plaintext URI) | `check_env_secrets.sh` PASS | PASS |
| Backup producer controls | `supabase/tests/backup_production_readonly.sh` requires explicit backup approval, exact target confirmation, approved role, explicit RLS strategy, read-only transaction, verified TLS, encrypted output, and isolated restore verification | LOCALLY VERIFIED |
| Archive verifier controls | `supabase/tests/verify_backup_archive.sh` rejects plaintext when encryption is required and checks archive integrity/metadata | LOCALLY VERIFIED |
| Producer/guard regression tests | `supabase/tests/backup_guards_test.sh`, `tests/backup-rls-gate.test.mjs` | PASS (5 shell checks; 7 Node tests) |

## Hosted verification required (BLOCKED)

| Item | Required evidence | Status |
|---|---|---|
| Backup schedule & retention | Supabase dashboard/CLI read-only | BLOCKED |
| PITR status | Supabase plan/evidence | BLOCKED |
| Backup coverage (DB + storage) | Coverage report | BLOCKED |
| Encryption & access control | Config evidence | BLOCKED |
| Recovery point objective (RPO) | Documented target | BLOCKED |
| Restore procedure | Documented runbook | BLOCKED |
| Restore rehearsal evidence | Disposable-target restore drill | BLOCKED |

## Rules

- A backup is not proven recoverable until restoration is tested.
- No production restore or destructive recovery operation without explicit approval.
- All recovery tests must use a disposable target, never production.
- `rls_complete=yes` in `identity-preflight.txt` is an assertion emitted after
  the local producer gate accepts the configured role and strategy. It is not
  independent proof that every protected row was covered. Coverage still
  requires an owner-approved RLS-complete strategy and independent verification
  against the source and restored target.
- `pg_read_all_data` grants read privileges but does not bypass RLS.
- Logical backup status remains **BLOCKED** until the owner approves the RLS
  completeness strategy and coverage is independently verified.

## Verdict

**BLOCKED** — local backup scripts and keychain design verified; hosted backup/PITR/restore-rehearsal evidence required. No restore performed.

## Provider backup/PITR gate checklist

This is a read-only planning checklist. No provider API, dashboard, backup,
restore, migration, role change, or credential operation was performed.

### Evidence required from the Supabase owner

Provide a redacted dashboard export or provider API response tied to the exact
production project reference, showing:

1. Project reference, organization, region, database major/patch version, and
   the production designation. The reference must not be the known development
   project `obkfgxjzlscungkhbyvq`.
2. PITR enabled/disabled state, plan/tier, WAL retention window, and the
   earliest/latest recoverable timestamps in UTC.
3. Automated backup schedule, retention period, timezone, last successful
   backup timestamp, backup status, and covered database/storage scope.
4. Encryption-at-rest and backup access-control evidence, with no secrets or
   customer rows.
5. Provider-documented restore limitations, expected restore duration, and the
   recovery target options available for a disposable rehearsal.

The evidence is incomplete until the project identity in the provider record
matches the production project used by deployment configuration and the latest
recoverable timestamp supports the approved RPO.

### Recovery targets and data considerations

- Proposed target: RPO <= 15 minutes for payment, booking, allocation, and
  session-revocation data; RTO <= 60 minutes, subject to owner approval.
- If the owner accepts a weaker RPO, record the business acceptance explicitly
  and require payment-provider ledger reconciliation after recovery.
- Reconcile Razorpay orders, captures, refunds, webhook events, bookings,
  inventory allocations, and session revocations after any restore.
- Treat Auth and Storage metadata separately. Storage object bytes and signed
  URL behavior require an explicit coverage decision; Auth restore into another
  project is not assumed safe.

### Disposable restore rehearsal

1. Obtain separate written approval naming the backup artifact/window, target,
   operator, retention, and deletion method.
2. Use a disposable non-production target isolated from production credentials,
   DNS, queues, webhooks, payment callbacks, and customer traffic.
3. Restore with ownership/privilege remapping appropriate to the rehearsal;
   never overwrite production and never expose the artifact in the repository.
4. Verify migration ledger, row-count/checksum samples, RLS coverage, function
   ownership/search paths, Storage metadata/object references, Auth handling,
   booking uniqueness, payment reconciliation, and session revocation behavior.
5. Record elapsed restore/verification time, failures, cleanup confirmation,
   and evidence hashes. Delete the disposable target and artifact according to
   the approved retention policy.

### Current evidence classification

| Gate | Status | Evidence |
|---|---|---|
| Local backup guard design | VERIFIED LOCALLY | Guard and safety tests passed |
| Hosted project identity | MISSING | No independently verified production project evidence |
| PITR status/window | MISSING | Prior report recorded PITR disabled; provider evidence must be refreshed |
| Backup schedule/retention | MISSING | Prior report recorded completed backups, but current provider evidence is not available |
| Latest recoverable timestamp | MISSING | No current provider timestamp supplied |
| Restore rehearsal | NOT PERFORMED | Requires separate disposable-target approval |
| Logical dump completeness | BLOCKED | RLS completeness strategy is not approved; `rls_complete=yes` is only an assertion, and `pg_read_all_data` does not bypass RLS |

## Exact owner actions to close this gate

1. Name and independently verify the dedicated production Supabase project.
2. Supply redacted PITR, backup schedule/retention, latest recoverable
   timestamp, encryption, and scope evidence.
3. Approve the RPO/RTO and payment/booking reconciliation procedure.
4. Approve a disposable restore target and runbook, then authorize a separate
   restore rehearsal.
5. Decide and document the logical-backup RLS completeness strategy. Keep
   logical dumps blocked until this decision and the restricted recovery role
   are verified.

## Enforced controls — 2026-12-04 18:30 IST

The local table above records script presence only. These are the controls the scripts now **enforce**, with the tests that prove it. No hosted connection, backup, restore, or provider action was performed.

### Producer: `supabase/tests/backup_production_readonly.sh`

| Control | Behavior | Failure mode |
|---|---|---|
| Exact approved identity | `BOS_BACKUP_APPROVED_ROLE` is required and must equal `current_user`. Checked **before any connection**. | exit 3 |
| Explicit RLS strategy | `BOS_BACKUP_RLS_STRATEGY` must be `bypassrls-approved` or `superuser-approved`, and must match the role's real attributes at query time (`bypassrls` without `superuser`, or `superuser`). | exit 3 |
| Least privilege | A role holding `CREATEROLE`, `CREATEDB`, or `REPLICATION` is refused unless `BOS_BACKUP_ALLOW_PRIVILEGED_ROLE=1` explicitly acknowledges it. | exit 3 |
| Ordering | env gate → identity/read-only preflight → role-attribute preflight → `pg_dump`. No dump can precede authorization. | — |
| Session safety | `default_transaction_read_only=on` on every source query and both dumps; `PGSSLMODE=verify-full`; `-w` on every `psql`/`pg_dump` call (no password prompt, no interactive stall). | — |
| Provenance | Writes `backup_role`, `rls_strategy`, `role_flags`, `rls_complete=yes` into `identity-preflight.txt`. | — |

`BYPASSRLS` is treated as a capability, never as authorization. The self-test branch sets its own local defaults (`postgres` / `superuser-approved`); the hosted path has no default role.

### Verifier: `supabase/tests/verify_backup_archive.sh`

An archive is no longer declared complete on checksum/TOC/restore success alone. Section 6 now requires the producer's provenance: `rls_complete=yes`, a non-empty `backup_role`, and an approved `rls_strategy`. Missing provenance yields `ARCHIVE INCOMPLETE` with `row coverage is unproven`, `no approved backup role`, or `no approved RLS strategy`.

### Test evidence

| Command | Exit | Result |
|---|---|---|
| `tsx --test tests/backup-rls-gate.test.mjs` | 0 | 9 tests, 9 passed (includes two behavioral verifier tests using real temp archives) |
| `bash supabase/tests/backup_guards_test.sh` | 0 | 5 passed, 0 failed — no hosted connection attempted |
| `bash -n` on producer and verifier | 0 | clean |
| `git diff --check` | 0 | clean |

### Limitation — do not over-read `rls_complete=yes`

`rls_complete=yes` is a **producer attestation** that the dump ran under a role and strategy the owner approved. It is **not** independent proof that every row was captured. Independent coverage still requires hosted read-only reconciliation (row counts, ledger parity, RLS inventory) and a restore rehearsal on a disposable PG 17 target. Neither has been performed, so this document continues to assert **no backup or recovery readiness**.
