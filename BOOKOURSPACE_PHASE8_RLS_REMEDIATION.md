# Phase 8 RLS Remediation

## Verified hosted tables

The advisor reports RLS enabled with no policies for eight tables:

`private.api_rate_limit_windows`, `public.account_closure_audit`, `public.business_backfill_review`, `public.india_locations`, `public.media_asset_publication_audit`, `public.service_delivery_otps`, `public.user_access_audit_events`, and `public.venue_payment_events`.

Read-only catalog evidence shows these tables are owned by `postgres`; access is primarily `postgres` and/or `service_role`, with no anon/authenticated table grants in the inspected result. This supports a backend-only or audit/private classification, but does not prove all callers or storage policies.

## Classification

| Table group | Current classification | Safe local action |
|---|---|---|
| `private.api_rate_limit_windows` | Backend-only, forced RLS | Keep deny-by-default; no policy added |
| Audit/event tables | Backend/service-role or trigger writes | Keep deny-by-default; verify server/RPC paths before any policy |
| `india_locations` | Public application reads may be through a controlled function/API | No direct policy added until caller contract is confirmed |
| `business_backfill_review` | Administrative/backfill review | Keep inaccessible to client roles |

## Decision

No permissive policy was added. A missing-policy warning is not evidence that a public policy is required. Any future policy must name the exact actor, row predicate, columns, and negative test; it requires owner approval and hosted verification.
