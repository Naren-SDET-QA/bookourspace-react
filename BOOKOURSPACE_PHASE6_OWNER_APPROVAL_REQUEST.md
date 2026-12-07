# BookOurSpace Phase 6 — Owner Approval Request

No approval is implied by this document. Blank fields mean no authorization.

## SR-001 — establish replacement credential

**Action:** authorize creation/obtaining of a replacement server-only Supabase credential for the named affected secret, without revealing its value.

**Prerequisites:** exposure channel and consumers identified; provider/project confirmed; secret manager and rollback owner named.

**Risk if skipped:** continued exposure risk. **Risk if done incorrectly:** outage or wrong-project access.

Decision: `APPROVE / REJECT / DEFER` — Owner: ______ Date: ______

## SR-002 — update hosted/configuration consumers

**Action:** authorize updating the approved Cloud Run, CI/CD, Edge Function, native or external consumers to the replacement version.

**Prerequisites:** consumer inventory complete; staging verification; deployment and secret-store approvals; no client bundle use.

**Verification:** startup/API/database/Auth/authorization/webhook tests and no old-version use.

Decision: `APPROVE / REJECT / DEFER` — Owner: ______ Date: ______

## SR-003 — invalidate old credential

**Action:** authorize provider-side invalidation/revocation of the old credential after cutover evidence.

**Prerequisites:** every consumer healthy; rollback window closed; no-old-use evidence; security incident owner approval.

**Rollback:** generally not reversible; a new replacement must be issued if failure occurs.

Decision: `APPROVE / REJECT / DEFER` — Owner: ______ Date: ______

## Required approvers

Security owner, application owner, DevOps/deployment owner, Supabase/project owner and any CI/CD, Flutter/native, Edge Function, backup or payment owners affected by the inventory. Previous planning documents do not authorize execution.

