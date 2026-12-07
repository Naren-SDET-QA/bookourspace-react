# BookOurSpace Phase 9 Function Privilege Report

## Read-only findings

The provider reports 12 anonymous and 64 authenticated callable `SECURITY DEFINER` functions. Catalog inspection confirmed that many are intentional RPCs with actor/owner/admin checks, while public discovery and quote functions are deliberately callable by public roles.

## Remediation decision

No blanket privilege reduction was executed or prepared. A blanket revoke could break booking, discovery, quote, or authenticated application workflows. The exact safe action for each function requires:

1. caller inventory;
2. body-level authorization review;
3. data-sensitivity review;
4. positive and negative tests;
5. owner approval for hosted grant changes.

## Local evidence

The migration set contains prior security-advisor corrections that pin several privileged functions and restrict server-only operations. Local authorization-negative tests pass. No new function grant was added in Phase 9.

## Status

**BLOCKED BY ACCESS/EVIDENCE** for hosted privilege remediation. No hosted grant or function body change is claimed.
