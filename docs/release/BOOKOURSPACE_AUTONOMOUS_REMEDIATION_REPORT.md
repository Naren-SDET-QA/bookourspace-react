# BookOurSpace — Autonomous Production Readiness Remediation

Date: 2026-12-17  
Overall decision: **NO-GO**

## Local verification completed

The current remediation pass found no new local defect requiring a source change.

| Check | Result |
|---|---|
| `npm run lint` | PASS — TypeScript/ESLint and Supabase CLI safety guard |
| `npm run build` | PASS — Vite production build; chunk-size warnings only |
| Focused migration, Services and auth/authorization contracts | PASS — 42 tests, 0 failures |
| Hosted migration execution | NOT RUN — approval and recovery evidence required |
| Restore rehearsal | NOT RUN — R-3 approval and disposable target unavailable |

Previously completed remediation remains in force: Services booking creation uses
the actor-bound RPC with duplicate/idempotency protection; the 15-file hosted
package is checksum-validated; and the Services migration remains local-only with
SHA-256 `056a0f18a8d15093e6e532de9cbbbfa4ae60ce3378219da9f42b42f77f3755c4`.

## Remaining blockers

- R-3 owner approval is blank and therefore not authorized.
- A disposable PostgreSQL 17 restore target is unavailable; Docker is unavailable
  and native `initdb` previously hit shared-memory exhaustion.
- Hosted migration authorization and execution remain pending recovery evidence and
  DBA/owner approval.
- Edge/Pages authorization, payment activation, native release signing, and
  production smoke/rollback authorization remain external release gates.

No hosted writes, production data changes, credential changes, commits or pushes
were performed.

## Targeted blocker-closure evidence

- Read-only physical-backup inventory passed: 8 completed backups were reported
  for `obkfgxjzlscungkhbyvq`; newest inventory timestamp was
  `2026-12-17T02:38:54.683Z`. This does not prove restore integrity.
- PostgreSQL 17.11 native tools are installed. Docker remains unavailable and
  native cluster bootstrap is blocked by the previously observed shared-memory
  exhaustion (`kern.sysv.shmmni=32`, `kern.sysv.shmseg=8`). No retry was made.
- Added `supabase/recovery/validate_disposable_restore.sh`. It is loopback-only,
  read-only, PostgreSQL-17-only, and checks schemas, migration ledger, tables,
  indexes, RLS, policies, functions, extensions, constraints, role attributes,
  grants and unvalidated foreign keys. It fails closed without disposable-target
  and owner-approval environment gates.
- The read-only CLI migration-ledger query did not complete past login
  initialization in the available session. Hosted migration history therefore
  remains unverified in this pass.

The recovery rehearsal remains **NOT EXECUTED**, R-3 remains **BLOCKED**, and
hosted migration authorization remains **BLOCKED**.

Native PostgreSQL investigation found PostgreSQL 17.11 supports mmap-backed main
and dynamic shared memory. The disposable restore harness now requests both
settings for its process-owned loopback cluster. This avoids modifying host
SysV limits and does not affect production. Restore execution remains blocked by
the missing R-3 approval and approved backup selection.
