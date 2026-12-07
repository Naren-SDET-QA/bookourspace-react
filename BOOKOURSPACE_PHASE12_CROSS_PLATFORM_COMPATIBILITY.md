# Phase 12 Cross-Platform Compatibility

## Shared contracts

- Web and Capacitor shells use the same React/Vite application and server APIs.
- Supabase browser configuration is public-key-only; privileged operations remain server-side.
- Session and role authority are server/database-derived in the React contract tests.
- Booking, inventory, payment signature/idempotency, storage and authorization-negative tests pass locally.
- No deployed Edge Functions were returned for the target Supabase project.

## Gaps

Hosted RLS/effective grants, production Supabase target, deployed API origin, OAuth allowlists, payment provider configuration, storage policies and notification infrastructure are not verified. Cross-platform hosted compatibility therefore remains blocked.

## Verdict

**BLOCKED BY EVIDENCE.**
