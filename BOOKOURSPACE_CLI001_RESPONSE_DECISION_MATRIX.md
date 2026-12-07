# CLI-001 — Response Decision Matrix

CLI-001 is an investigation-only approval. A Support response does not itself authorize remediation.

| Support response | Decision | Required owner action | Cleanup status |
|---|---|---|---|
| Confirms CLI origin, no provider dependency, supported endpoint and no historical use or impact | Consider separate CLI-002 approval after fresh catalog snapshot and recovery plan | Record case and approve/reject CLI-002 independently | Still not executed |
| Confirms CLI origin but dependency/recreation behavior is unclear | Do not approve cleanup | Request clarification; keep NOLOGIN | BLOCKED |
| Confirms provider-managed dependency | Reject/defer cleanup | Obtain supported provider remediation design | BLOCKED |
| Reports historical SET ROLE/DDL/DML or authentication use | Escalate security review | Scope impact and preserve audit evidence | BLOCKED |
| Confirms prior deletion succeeded but role exists now | Treat as recreation or conflicting evidence | Request lifecycle reconciliation; do not retry deletion | BLOCKED |
| Confirms prior deletion failed/rolled back with dependency error | Do not manually DROP or alter membership | Follow Support's documented path only after approval | BLOCKED |
| States audit data is unavailable | Treat as unresolved | Use current containment and owner risk decision; no blind cleanup | BLOCKED |
| Provides conflicting or incomplete answers | Stop and escalate | Reconcile with Support; no endpoint call | BLOCKED |
| No response | No decision inferred | Follow up through approved channel; keep NOLOGIN | BLOCKED |

## Independent decision fields

### CLI-001 — submit investigation-only Support request

- Decision: `APPROVE / REJECT`
- Owner: __________
- Date: __________
- Case ID: __________
- Conditions: ______________________________________________

### CLI-002 — permanent cleanup

This is a separate future decision and is not granted by CLI-001.

- Decision: `APPROVE / REJECT / DEFER`
- Exact approved method: ___________________________________
- Support confirmation attached: `YES / NO`
- Fresh catalog snapshot attached: `YES / NO`
- Observation window: ______________________________________
- Owner: __________
- Date: __________

## Technical interpretation

NOLOGIN blocks new password-authenticated sessions but does not remove the role or its membership. `set_option=true` preserves a potential SET ROLE path if authentication is later enabled or a provider workflow uses the role. It does not prove that SET ROLE was executed. No active session is only point-in-time evidence.

The documented `DELETE /v1/projects/{ref}/cli/login-role` operation is experimental/Beta. Its scope, provider dependency behavior, rollback characteristics and whether Support must execute it must be confirmed before any separate cleanup approval.

**Current decision:** CLI-001 may be approved for owner review/submission; permanent cleanup remains **BLOCKED BY MISSING PROVIDER EVIDENCE**.

