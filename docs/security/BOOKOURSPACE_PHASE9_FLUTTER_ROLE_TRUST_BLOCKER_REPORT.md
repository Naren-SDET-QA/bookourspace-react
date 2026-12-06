# BookOurSpace Phase 9 Flutter Role-Trust Remediation Blocker

## Decision

Phase 9 is **BLOCKED**. No Flutter source or test files were modified.

The requested change is directionally authorized by the Phase 8 design, but the mandatory implementation preconditions are not all satisfied. In particular, no trusted Flutter role/permission source is documented and available locally, and the Flutter copy is not a Git worktree with an established backend contract.

## Preconditions

| Requirement | Result | Evidence |
|---|---|---|
| Phase 8 authorizes local remediation planning | PASS, planning only | `docs/security/BOOKOURSPACE_AUTHORIZATION_REMEDIATION_DESIGN.md` identifies Flutter metadata removal as a workstream |
| Exact approved scope/files identified | PARTIAL | The affected files are known, but canonical source ownership is not established |
| Trusted role/permission source available locally | FAIL | Prior reports explicitly state the authoritative Flutter profile/business-membership/API contract is unresolved; hosted RLS/API evidence is unavailable |
| Existing tests can verify replacement behavior | FAIL | Existing router/auth tests can verify UI outcomes, but there is no verified replacement source against which legitimate owner/admin behavior can be tested |

## Affected evidence

- `/Users/aa/Downloads/bookmyspace (5)/lib/features/auth/infrastructure/supabase_auth_repository.dart:194-223` merges `userMetadata` and `appMetadata` into application roles.
- `/Users/aa/Downloads/bookmyspace (5)/lib/features/owner/infrastructure/supabase_owner_repository.dart:56-83` derives owner/admin eligibility from metadata.
- `/Users/aa/Downloads/bookmyspace (5)/lib/core/router/app_router.dart:169-185` uses derived roles for UI route gating.
- The authoritative contract requires protected profile/business-membership/backend state and says client roles are hints only; it does not identify a verified Flutter-accessible endpoint or RPC.

## Missing evidence required to unblock

1. Confirm the canonical Flutter repository and authorize changes there.
2. Identify the exact trusted source: protected profile query, business-membership query, backend endpoint, or RPC, including fields and failure behavior.
3. Confirm that the source is available to Flutter with the current local schema/client architecture.
4. Define how owner onboarding transitions from customer to owner without trusting client metadata.
5. Provide local synthetic fixtures or mocks for customer, owner, admin, inactive, revoked, missing, and unknown-role states.
6. Confirm backend/RLS remains authoritative for every privileged operation; UI replacement alone is not a security boundary.

## Tests not run

Because implementation was blocked, focused Flutter auth/router tests and static analysis were not rerun in this phase. Prior evidence remains unchanged: 33 auth/router tests passed, while `flutter analyze` reported 115 pre-existing issues including missing imports/types in `example/owner_app.dart`.

## Safety status

No Supabase CLI, hosted API/database, credentials, migrations, SQL, RLS, Edge Functions, deployments, or infrastructure were accessed or modified. React and Express were not changed. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

