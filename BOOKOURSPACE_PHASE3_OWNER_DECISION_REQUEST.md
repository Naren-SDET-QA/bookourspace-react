# BookOurSpace Phase 3 Owner Decision Request

Date: 2026-12-01
Repository: `/Users/aa/Downloads/bookourspace-react`
Target: Supabase project `obkfgxjzlscungkhbyvq`, region `ap-south-1`
Status: decision document only; no remediation executed

## Decision summary

The first candidate is permanent cleanup of the Supabase CLI login role. The current evidence supports containment, but provider lifecycle/dependency evidence is incomplete. The owner must approve or reject each request independently. Blank fields mean **no approval**.

## Approval reconciliation

| Item | Exact owner decision | Prerequisite | Reversible? | Required evidence |
|---|---|---|---|---|
| CLI provider evidence | Approve Support/read-only audit request | project identity and redacted incident timeline | yes; inquiry only | Support case and non-secret response |
| CLI permanent cleanup | Approve official experimental/Beta Management API cleanup after evidence | Support dependency answer, fresh catalog snapshot, recovery/containment plan | not guaranteed; treat as irreversible | post-cleanup catalog/provider/application checks |
| Service-role rotation | Approve coordinated secret-version cutover | complete consumer inventory and rollback window | operationally reversible during window | all consumers healthy; old version unused |
| Recovery rehearsal | Approve isolated restore validation | authoritative backup/PITR point and disposable target | isolated target can be discarded; source unchanged | measured RPO/RTO and invariant checks |
| OAuth verification | Approve non-production provider login test | owner-approved origin, callback URLs and QA account | yes; no production setting change | callback/auth audit evidence |
| Payment sandbox | Approve sandbox transaction/webhook/refund tests | finance/provider owner and sandbox configuration | yes; sandbox only | signed event, idempotency and reconciliation evidence |
| Migration apply | Approve named migration versions only | SQL review, recovery point and hosted ledger reconciliation | no automatic down migration | schema/RLS/role and smoke checks |
| Production separation/deployment | Approve only after identity evidence | GCP/Cloud Run/IAM/secret and production Supabase identity | deployment rollback depends on revision | read-only identity and health evidence |

No item below is pre-approved by this document.

## Approval ID CLI-001 — provider evidence request

**Exact action:** Owner authorizes submission of the existing draft Supabase Support escalation in investigation-only mode, requesting non-secret lifecycle, dependency, historical-use and previous-deletion evidence. It must not request role changes, credential rotation, migrations or deployment.

**Target environment:** shared project `obkfgxjzlscungkhbyvq` only; no database connection through `cli_login_postgres`.

**Risk and impact:** low operational risk; the remaining risk is continued latent membership while evidence is collected. If skipped, cleanup decisions remain based on incomplete evidence.

**Preconditions:** confirm project ref/region, redact all secrets, preserve the current NOLOGIN catalog output, and confirm the Support case is advisory only.

**Execution procedure:** owner submits `docs/security/BOOKOURSPACE_SUPABASE_SUPPORT_ESCALATION.md` through the approved Support channel. The agent must not submit it automatically.

**Verification:** record case ID, timestamp, provider response, retention limitations, role-origin/dependency answer, deletion-attempt outcome and recommended cleanup procedure.

**Rollback or containment:** no hosted change occurs; keep `cli_login_postgres` NOLOGIN and do not invoke passwordless CLI database commands.

**Owner decision:** `APPROVE / REJECT` — Owner: __________ Date: __________ Signature/record: __________

## Approval ID CLI-002 — official provider cleanup, conditional

**Exact action:** If CLI-001 evidence and Support guidance are satisfactory, authorize one controlled call to Supabase's documented experimental/Beta endpoint `DELETE /v1/projects/{ref}/cli/login-role` for `obkfgxjzlscungkhbyvq`.

**Target environment:** shared project `obkfgxjzlscungkhbyvq`; no other project.

**Risk and impact:** the role may be needed by a provider/CLI workflow or the endpoint may have behavior not visible in current documentation. Deletion may be irreversible and may cause future CLI flows to recreate or fail until an approved explicit-credential workflow is used. Existing application traffic has no repository dependency, but provider dependency is unknown.

**Preconditions:** CLI-001 provider response; fresh read-only role/membership/privilege/ownership/session snapshot; no active suspect session; recovery/containment plan; explicit Support statement on whether Support must perform cleanup; owner approval naming the endpoint and observation window. Do not use a raw SQL DROP or membership operation.

**Execution procedure:** an authorized owner or Support operator calls only the official endpoint using an approved Management API credential. The agent is not authorized to call it under this document. Capture request ID/status without secrets.

**Verification:** confirm the role's post-operation state, membership absence or provider-confirmed state, no active sessions, no owned objects/grants, provider request status, and application/CI checks. Do not rerun passwordless CLI database login. Observe for the approved window.

**Rollback or containment:** there is no assumed API rollback. If failure or impact occurs, stop, retain NOLOGIN/avoid recreation, contact Support, and use the approved recovery path. Do not recreate the role manually.

**Owner decision:** `APPROVE / REJECT / DEFER PENDING SUPPORT` — Owner: __________ Date: __________ Signature/record: __________

## Why NOLOGIN is not permanent resolution

`rolcanlogin=false` prevents new password-authenticated sessions by this role, which is the immediate containment. It does not remove the role or its membership. Current evidence shows membership in `postgres` with `set_option=true`; this preserves a possible SET ROLE path if the role is later allowed to authenticate or is used by a provider workflow. It does not prove historical SET ROLE use. No active suspect session was observed at verification time, which is only point-in-time evidence.

## Supported procedure and provider requirement

Supabase documents `DELETE /v1/projects/{ref}/cli/login-role` as an experimental/Beta endpoint for CLI login-role cleanup. The existing Support draft asks Supabase to confirm whether the endpoint is appropriate, whether Support must perform the cleanup, whether the role will be recreated, and what post-change checks are required. Until those answers arrive, permanent cleanup is **BLOCKED BY MISSING PROVIDER EVIDENCE**.

## Evidence package before and after CLI-002

Before: project identity, timestamped role attributes, membership flags, database/schema/table/routine privileges, ownership, active sessions, provider case/request history, local dependency search, recovery/containment plan and exact owner approval.

After: provider request ID/status, role existence and LOGIN state, membership, privileges, ownership, active sessions, provider log/support confirmation, application/CI smoke evidence and observation-window result. No secret-bearing output.

## Prohibited actions

Until a specific approval is recorded, do not run `DROP ROLE`, `ALTER ROLE`, `REVOKE`, `GRANT`, `SET ROLE`, migrations, credential rotation, Auth/OAuth/payment changes, restore, deployment, IAM changes, or any command that may recreate the temporary CLI login role.

## Final verdict

**READY FOR FIRST APPROVAL** for the owner to decide whether to authorize the investigation-only Support evidence request (CLI-001).

**BLOCKED BY MISSING EVIDENCE** for permanent CLI cleanup (CLI-002) and all other hosted remediation. No remediation is authorized by this document.

