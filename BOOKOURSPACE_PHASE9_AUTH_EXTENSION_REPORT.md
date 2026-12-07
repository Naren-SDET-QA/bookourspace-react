# BookOurSpace Phase 9 Auth and Extension Report

## Leaked-password protection

Supabase’s read-only security checks report leaked-password protection disabled. This is a provider Auth setting and cannot be safely enabled through local SQL or application code. Status: **AWAITING OWNER APPROVAL**.

Required owner procedure: enable the provider-supported Auth password-security option, test with disposable non-production credentials, confirm reset/signup behavior, and re-run the advisor. Do not record passwords or tokens.

## `pg_trgm`

The advisor reports `pg_trgm` installed in `public`. Local migration usage requires this extension for location search. Relocation may be possible but must be dependency-checked and approved; no extension change was made. Status: **AWAITING OWNER APPROVAL**.

## Other checks

Dependency audit and local secret/bundle checks passed. No hosted Auth, extension, role, or credential operation occurred.
