# BookOurSpace Phase 27 — Owner Decisions

## Status: PENDING OWNER CONFIRMATION

### A. Backend architecture

Evidence supports Node.js/Express as the canonical backend. No required Supabase Edge Function source or active caller was identified in prior inventories, and the current workflows are application-server routes.

Requested decision: confirm that Node.js/Express remains canonical and Supabase Edge Functions are not required.

### B. Storage deletion

Evidence shows upload/download workflows but no application delete caller or user-facing delete action. Existing deletion denial remains unchanged.

Recommended decision: Option A — prohibit application-level Storage deletion until retention and ownership requirements explicitly authorize a workflow.

Requested decision: confirm whether Option A is the permanent product policy.

Neither decision is represented as approved in this report.
