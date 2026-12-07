# BookOurSpace Phase 6B — Final Owner Decision

## Evidence-based decision

The available evidence does not confirm a service-role JWT exposure, but it also cannot exclude exposure in hosted or external systems. Browser/client exposure was not found in local source/build evidence. Server-side use is intentional and bounded locally. The affected JWT's active status is unknown.

## Independent decisions required

### SR-001 — create/obtain replacement

Approve only after the affected secret name/version, project, secret manager and owner are identified without retrieving the value.

Decision: `APPROVE / REJECT / DEFER` — Owner: ______ Date: ______

### SR-002 — update consumers

Approve only after Cloud Run, CI/CD, Edge Function, Flutter/native and external consumer inventory is complete, with a staged verification and rollback window.

Decision: `APPROVE / REJECT / DEFER` — Owner: ______ Date: ______

### SR-003 — invalidate old credential

Approve only after all consumers are healthy, old-version use is absent during observation, and security/provider owners accept the non-reversible impact.

Decision: `APPROVE / REJECT / DEFER` — Owner: ______ Date: ______

## Immediate safe actions

Preserve the current server-only boundary, retain local negative tests, request read-only hosted metadata for secret names/versions/IAM/revisions, and keep all values out of logs/reports. Keep `cli_login_postgres` NOLOGIN.

## Must remain prohibited

Credential retrieval/display, rotation, hosted secret changes, deployment, database writes/migrations, role operations, passwordless CLI database commands and any authorization/RLS weakening.

## Final verdict

**BLOCKED BY MISSING EVIDENCE.** The rotation is technically feasible but not safe to authorize until the hosted/external consumer inventory, affected credential active-state evidence, replacement readiness and owner approvals are complete.

