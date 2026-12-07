# Phase 10 RLS Closure

## Current hosted evidence

Eight tables remain RLS-enabled with no policies: `private.api_rate_limit_windows`, `public.account_closure_audit`, `public.business_backfill_review`, `public.india_locations`, `public.media_asset_publication_audit`, `public.service_delivery_otps`, `public.user_access_audit_events`, and `public.venue_payment_events`.

Read-only grants showed no anon/authenticated table grants for these tables; access is primarily `postgres` and/or `service_role`. This supports backend-only or intentionally inaccessible classification.

## Closure decision

No policy is justified from the current evidence. Adding `USING (true)` or broad public policies would be unsafe, especially for audit, OTP, payment-event, rate-limit, and backfill data. `india_locations` must remain behind its controlled application/API contract unless a precise public-read policy is separately proven necessary.

## Status

Local RLS negative tests pass. Hosted effective policy verification and any policy change remain **BLOCKED BY ACCESS/EVIDENCE / AWAITING OWNER APPROVAL**.
