# BookOurSpace Hosted Migration Approval Plan

## Reconciliation

**VERIFIED:** the canonical repository contains two local-only migrations beyond the previously recorded hosted ledger:

- `20261129100000_application_session_revocations.sql`
- `20261130120000_advertisement_campaigns.sql`

They are untracked in the current dirty checkout. No hosted migration was run.

## Review gates

1. Preserve the exact SQL and hashes from the owner-approved checkout.
2. Review dependencies, ordering, idempotency, RLS, SECURITY DEFINER search paths, indexes, grants and transaction boundaries.
3. Apply each migration first to a disposable clone/local harness and run the full relevant authorization, session-revocation and advertisement tests.
4. Obtain a current hosted backup/PITR point and owner approval naming both versions and the target project.
5. Reconcile hosted migration history immediately before any apply; stop on drift or unknown entries.
6. Apply through the approved mechanism in a maintenance window, then run read-only schema/RLS and application smoke verification.
7. Record rollback as restore/recovery or a separately reviewed forward fix; do not invent down migrations.

**Status:** migration package is **CONDITIONALLY VERIFIED locally**; hosted execution is **OWNER APPROVAL REQUIRED / BLOCKED**.

