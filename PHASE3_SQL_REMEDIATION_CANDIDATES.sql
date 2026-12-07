-- Phase 3 reviewed candidates. NOT FOR PRODUCTION EXECUTION.
-- No statement in this file has been executed.
-- First reconcile hosted migration identity with the local 82-file manifest.

-- Candidate A: only if isolated role tests prove a zero-policy table needs
-- direct client reads. Derive the exact predicate per table; do not use a
-- blanket policy. The current local contract intentionally denies client roles.

-- Candidate B: for any hosted function still flagged with mutable search_path,
-- replace its definition with an explicitly schema-qualified body and a fixed
-- path such as `pg_catalog, public, auth, storage` only when each schema is
-- required. Re-run function-body and privilege tests before promotion.

-- Candidate C: revoke EXECUTE from PUBLIC/anon/authenticated for trigger-only
-- and server-only SECURITY DEFINER functions, then grant only the role required
-- by the verified application flow. Do not revoke public quote/availability RPCs
-- without a product-approved anonymous access contract.
