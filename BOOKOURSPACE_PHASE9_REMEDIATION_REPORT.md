# BookOurSpace Phase 9 Remediation Report

Date: 2026-12-01

## Executed local remediation

- Retained the Phase 8 search-path migration and verified it in the migration manifest.
- Added no speculative `SECURITY DEFINER` revocations or RLS policies.
- Preserved deny-by-default behavior for backend-only/audit tables.
- Preserved `cli_login_postgres` as `NOLOGIN`.
- No hosted write, migration, grant, revoke, Auth change, credential action, deployment, or role operation was performed.

## Classification

| Issue | Classification | Basis |
|---|---|---|
| Five mutable helper search paths | FIXED AND VERIFIED locally | Prepared migration, manifest, checksum, regression test, disposable validation |
| 12 anon / 64 authenticated `SECURITY DEFINER` advisor findings | BLOCKED BY ACCESS/EVIDENCE | Function-by-function caller and business review required; blanket revocation unsafe |
| Eight RLS-enabled/no-policy tables | BLOCKED BY ACCESS/EVIDENCE | Catalog shows backend/service-role access, but hosted consumer and policy intent require owner review |
| Leaked-password protection disabled | AWAITING OWNER APPROVAL | Provider Auth setting; not locally changeable |
| `pg_trgm` in `public` | AWAITING OWNER APPROVAL | Extension relocation needs dependency and rollback approval |

## Residual production risk

Hosted security advisor findings, Auth configuration, recovery, credentials, deployment identity, OAuth/payment evidence, and CLI-role cleanup remain open. Production readiness remains blocked.
