# Phase 10 Auth and Extension Closure

## Leaked-password protection

The provider security check still reports this disabled. It is a Supabase Auth setting, not a local SQL or React setting. Required action: owner enables it through the supported Dashboard/API flow, then verifies with disposable non-production signup/reset tests and reruns the advisor.

Status: **AWAITING OWNER APPROVAL**.

## `pg_trgm`

The provider reports `pg_trgm` in `public`; local location-search migrations depend on it. Relocating it requires dependency, schema-qualification, extension ownership, and rollback validation. No extension change is safe to execute without explicit approval.

Status: **AWAITING OWNER APPROVAL**.
