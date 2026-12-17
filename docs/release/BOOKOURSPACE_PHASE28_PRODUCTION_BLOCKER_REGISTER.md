# BookOurSpace Phase 28 — Production Blocker Register

| Blocker | Status | Required evidence/action |
|---|---|---|
| Signed Android AAB | BLOCKED | Owner-controlled upload keystore and protected CI configuration |
| Play Console readiness | BLOCKED | Data Safety, legal URLs, listing assets, rating, access, release approval |
| Backend architecture decision | PENDING OWNER APPROVAL | Confirm Node/Express canonical / Edge Functions unnecessary |
| Storage deletion decision | PENDING OWNER APPROVAL | Confirm Option A or approve another policy |
| Production identity/environment verification | OPEN | Authorized production release evidence, without local test substitution |
| Production auth/RLS evidence | OPEN | Independent production verification and authorization |
| Credential rotation/ownership | OPEN | Secret-manager and rotation evidence |
| Backup/PITR and disaster recovery | OPEN | Provider-backed backup and restore rehearsal evidence |
| Deployment/rollback/monitoring | OPEN | Approved operational runbooks and observed readiness |
| Security incident closure | OPEN | Owner/security sign-off for unresolved incidents |

No production system was accessed or changed.
