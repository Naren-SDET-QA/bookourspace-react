# BookOurSpace Phase 3 Remediation Log

Date: 2026-11-27  
Scope: local repository only; no hosted Supabase access.

## Findings investigated

| Finding | Local evidence | Classification | Action |
|---|---|---|---|
| Seven public tables with no RLS policies | Each migration enables RLS and revokes client access; writes are service-role, trigger, or controlled SECURITY DEFINER paths | PASS — intentional server-only contract, pending isolated DB tests | Added source regression guard; no policy added. |
| `private.api_rate_limit_windows` has no policy | Migration forces RLS, revokes client roles, grants only service role | PASS — intentional server-only contract, pending isolated DB tests | Added source regression guard; no policy added. |
| Five hosted mutable-search-path findings | Local migrations pin explicit paths for catalog helpers; `business_module_for_listing` is immutable and not SECURITY DEFINER | NEEDS RECONCILIATION | No local SQL change; hosted/local migration identity must be reconciled in an authorized environment. |
| Anonymous/authenticated SECURITY DEFINER surface | Local migrations contain explicit revoke/grant hardening and existing SQL audit tests | NOT VERIFIED locally at runtime | Existing DB tests retained; no grant changes without a disposable database. |

## Local changes made

- Added `supabase/tests/local_security_contract_test.sh`.
- Added this remediation log, test matrix, and SQL candidates.
- No application code, migration, policy, grant, credential, or Git history was changed.

## Remaining blockers

- Node is not on PATH; safe checks require the repository's existing fallback package manager/runtime.
- No local PostgreSQL/Supabase runtime was started, per instruction.
- No isolated non-Production database or test accounts were provided.
- Hosted verification is explicitly prohibited for this phase.

