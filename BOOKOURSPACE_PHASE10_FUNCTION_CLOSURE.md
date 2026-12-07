# Phase 10 Function Closure

Date: 2026-12-01

## Current hosted evidence

The active project is `obkfgxjzlscungkhbyvq` (`React`, `ap-south-1`, PostgreSQL 17.11). Supabase security checks still report 12 anonymous-callable and 64 authenticated-callable `SECURITY DEFINER` functions. No Edge Functions are deployed.

## Closure decision

These are advisory exposure findings, not proof that every function is exploitable. The inspected functions include public discovery/quote helpers and authenticated booking/admin RPCs whose bodies perform actor, owner, account-status, or Super Admin checks. A blanket revoke would break intended workflows and is rejected.

## Required exact remediation

For each listed function, the owner must approve one of: retain grant with documented caller/body evidence; change to `SECURITY INVOKER`; revoke a specific role; or move the function out of the exposed API schema. Before any hosted write, capture function definition, owner, ACL, dependent application call sites, and negative tests.

## Status

**BLOCKED BY ACCESS/EVIDENCE / AWAITING OWNER APPROVAL.** No hosted grant, revoke, function change, or migration was executed.
