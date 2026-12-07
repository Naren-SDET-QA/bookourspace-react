# BookOurSpace Phase 7 Security Test Report

Date: 2026-12-01

## Executed checks

| Check | Result | Evidence |
|---|---|---|
| TypeScript | PASS | `npm run lint`; `tsc --noEmit` completed successfully |
| Production build | PASS | `npm run build`; Vite build completed |
| Browser artifact scan | PASS | `node scripts/check-client-bundle-secrets.mjs`; 220 artifacts scanned, no privileged pattern found |
| OAuth/security configuration audit | PASS | `npm run audit:oauth`; 0 failed checks, no network call |
| Cloud Run static configuration audit | PASS | `python3 deploy/cloudrun/verify-deployment-config.py` |
| Full unit/API/disposable DB suite | PASS | `npm test`: 596 tests, 595 passed, 0 failed, 1 skipped |

## Security coverage observed

The suite exercised authentication/session rejection, role escalation negatives, provider/admin scoping, service-role boundaries, RLS/ownership contracts, media validation, payment signature/idempotency safeguards, production environment separation, migration safety preflights, and error/log redaction contracts.

## Bundle scope

The new scanner examines built `.js`, `.mjs`, `.cjs`, `.map`, and `.html` files for service-role/secret-key patterns, privileged `VITE_` names, database URLs with passwords, and `sb_secret_` values. It reports artifact paths only and never prints file contents or matches.

## Unavailable evidence

No local test can establish hosted credential activity, provider-side history, Cloud Run revision bindings, Secret Manager versions/IAM, CI hosted secret values/bindings, Edge Function deployment configuration, or external Flutter/native service consumers. These are BLOCKED, not inferred from passing local tests.

## Limitations

No hosted integration, real OAuth provider, payment transaction, deployment, migration, role change, credential retrieval, rotation, or invalidation was attempted.
