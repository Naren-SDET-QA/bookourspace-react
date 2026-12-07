# BookOurSpace Phase 7 Remaining Blockers

Date: 2026-12-01

| Blocker | Classification | Owner/action required |
|---|---|---|
| Affected service-role credential name/version and current active status are not established | BLOCKED BY MISSING EVIDENCE | Security owner obtains redacted provider-supported metadata |
| Cloud Run revisions and Secret Manager references/IAM are not independently verified | BLOCKED BY MISSING EVIDENCE | GCP owner performs read-only inventory |
| CI/CD secret names and deployment bindings are not verified in hosted settings | BLOCKED BY MISSING EVIDENCE | Repository/CI owner records names and bindings without values |
| Supabase Edge Function consumers are not verified | BLOCKED BY MISSING EVIDENCE | Supabase owner inventories functions and secret references |
| Flutter/native and external consumers are not fully established | BLOCKED BY MISSING EVIDENCE | Mobile/integration owners provide consumer inventory |
| Old credential invalidation and historical use are not provider-confirmed | BLOCKED BY PROVIDER DEPENDENCY | Supabase Support/provider evidence required |
| Credential rotation/invalidation has no explicit per-operation approval | OWNER APPROVAL REQUIRED | Owner approves replacement, rollout, invalidation, and rollback separately |
| `cli_login_postgres` permanent cleanup procedure remains unresolved | PROVIDER DEPENDENCY | Keep `NOLOGIN`; await supported Supabase procedure |

## Not blockers

Local TypeScript, build, security configuration, artifact scan, OAuth contract, disposable database, and full unit/API suite passed for the tested scope. These results do not close hosted blockers.

## Prohibited until approval/evidence

Do not retrieve or print secrets, rotate/revoke credentials, change hosted secrets, deploy, migrate, alter roles, revoke membership, or use the suspect CLI login path.
