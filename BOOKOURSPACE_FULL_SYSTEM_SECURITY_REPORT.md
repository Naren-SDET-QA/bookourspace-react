# BookOurSpace Full System Security Report

Date: 2026-12-01

## Executive result

Local React security is conditionally verified. The repository has strong authentication, authorization-negative, payment, media, migration-safety, and production-separation coverage. Hosted production readiness remains **BLOCKED** because provider-side authorization findings, recovery evidence, deployment identity, credential consumers, OAuth/payment evidence, and the CLI login-role lifecycle are not closed.

## Repository and project identity

- React repository: `/Users/aa/Downloads/bookourspace-react`
- Branch: `feat/universal-gps-tracking`
- HEAD: `c2740d4c1f8a05c865973cf846a0020e29801818`
- Supabase project: `obkfgxjzlscungkhbyvq` (`React`), `ap-south-1`, `ACTIVE_HEALTHY`, PostgreSQL `17.11.0.011`
- Deployed Edge Functions visible through the approved Supabase read-only inventory: none
- `cli_login_postgres`: preserved as `NOLOGIN`; no role mutation was attempted

## Verified local controls

| Area | Result |
|---|---|
| React auth/session and role escalation negatives | PASS locally |
| Server-side role/account-status enforcement | PASS locally for covered routes |
| Service-role boundary and client secret rejection | PASS locally |
| Browser bundle/source-map scan | PASS; 220 artifacts scanned |
| Payment/webhook signature and idempotency contracts | PASS locally; provider evidence absent |
| Cloud Run configuration | PASS statically; deployed state absent |
| Dependency audit | PASS; 0 production high/critical vulnerabilities reported |

## Verified hosted findings

Supabase security checks currently report: 12 anonymous-callable `SECURITY DEFINER` functions, 64 authenticated-callable `SECURITY DEFINER` functions, 5 functions with mutable `search_path`, leaked-password protection disabled, `pg_trgm` in `public`, and 8 RLS-enabled tables with no policies. These findings require function-by-function business review; no hosted change was made.

Read-only logs also show the attempted role cleanup, including `NOLOGIN`, failed `REVOKE postgres`, and failed `DROP ROLE` attempts. This is evidence of attempted operations, not proof of permanent cleanup.

## Flutter and external systems

Candidate Flutter trees exist outside this Git worktree. Prior evidence identifies `/Users/aa/Downloads/bookmyspace (5)` as a Flutter source tree and records a client-side role-derivation weakness, but it is not the canonical React repository and was not modified. Its hosted RLS, Edge Function, deletion, and integration behavior remain unverified.

## Final classification

- Fixed and verified: local React controls and artifact/dependency checks.
- Fixed but not fully verified: CI artifact scanning and dependency audit are locally configured; hosted execution remains unverified.
- Blocked by unavailable evidence: hosted consumers, Cloud Run/Secret Manager/IAM, backups/PITR, OAuth/payment provider state, Flutter backend boundary, historical credential use, and production deployment identity.
- Awaiting owner approval: all hosted writes, credential operations, migrations, role cleanup, provider setting changes, and deployments.
