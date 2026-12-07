# CLI-001 — Cleanup GO / NO-GO Criteria

This document governs a future CLI-002 decision. It does not authorize cleanup.

## NO-GO conditions

Cleanup is NO-GO if any condition applies:

- Support does not explicitly confirm the supported procedure for this project.
- Provider dependency or automatic recreation behavior is unknown.
- The previous deletion attempt is unresolved or conflicts with current state.
- Historical authentication, SET ROLE, DDL/DML or other privileged activity is reported without completed impact review.
- Fresh read-only role/membership/privilege/ownership/session evidence is missing.
- No approved recovery/containment plan or observation window exists.
- The requested action would require raw DROP, ALTER, REVOKE, GRANT or SET ROLE.
- The owner has not approved the exact endpoint, target project, operator, timing and verification plan.

## Conditional GO prerequisites

All of the following must be true before the owner can consider CLI-002:

1. Support provides a project-specific, non-secret answer for Q1–Q7, or explicitly documents each unavailable item and accepts the residual risk.
2. Support confirms whether the experimental/Beta `DELETE /v1/projects/{ref}/cli/login-role` endpoint is the correct procedure and whether Support must execute it.
3. No provider-managed dependency is identified, or an owner-approved dependency mitigation exists.
4. A fresh catalog snapshot confirms NOLOGIN, no active suspect session, no ownership and reviewed effective privileges.
5. Owner approves the exact operation independently of CLI-001.
6. Post-operation checks, observation period and escalation contact are written down.

## GO evidence after an approved cleanup

- Provider request ID and successful status.
- Role state reconciled: absent or provider-confirmed final state.
- No unexpected membership, ownership, grants or active sessions.
- Application, CI/CD and approved database workflows remain functional.
- No unexpected recreation during the observation window.
- Support confirms the result and any residual limitations.

## Rollback and containment

Assume deletion is not automatically reversible. If the request fails or causes impact: stop, preserve request/log evidence, keep the role NOLOGIN, do not recreate it manually, and escalate to Supabase Support/owner recovery. A future recreation would require a separate explicit approval and must not use the unsafe passwordless CLI path.

## Decision record

- Support case ID: ____________________
- Response reviewed by: _______________
- Q1–Q7 complete: `YES / NO`
- Provider procedure confirmed: `YES / NO`
- Provider dependency cleared: `YES / NO`
- Fresh read-only evidence attached: `YES / NO`
- Owner CLI-002 decision: `GO / NO-GO / DEFER`
- Owner/date: _________________________

**Current verdict: READY FOR SUPPORT RESPONSE / BLOCKED BY PROVIDER EVIDENCE.**

