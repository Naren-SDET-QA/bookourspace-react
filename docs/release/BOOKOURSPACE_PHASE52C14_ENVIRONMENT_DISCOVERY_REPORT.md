# BookOurSpace Phase 52C.14 — Environment Configuration Discovery Report
Date: 2026-12-01

## Repository identity
- Path: /Users/aa/Downloads/bookourspace-react
- Branch: feat/universal-gps-tracking
- HEAD: 6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0
- Current status count: 154 lines; existing changes preserved.
- No environment files or deployment targets were modified. No hosted operation occurred.

## Environment files discovered
| File | Key-only finding | Classification |
|---|---|---|
| .env | Contains Mumbai ref, development project ID/URL, localhost APP_URL | Development/local; not production |
| .env.local | Contains Mumbai ref, development project ID/URL, localhost APP_URL and local runtime keys | Local development; not production |
| .env.example | Generic development/template keys, including Supabase and provider names | Template; not active environment |
| deploy/env.production.example | Placeholder dedicated production ref and placeholder runtime values | Production template only; no active values |
| deploy/native/env.production.example | Placeholder production project/API values | Native template; Flutter/mobile out of scope |
| .env.production | Not present | Unknown/not configured locally |
| .env.production.local | Not present | Unknown/not configured locally |

Only variable names were inspected for secret-bearing files; secret values, tokens, passwords, keys, and service-role values were not printed or copied.

## Supabase identity
| Identifier | Result | Source |
|---|---|---|
| Mumbai project reference | obkfgxjzlscungkhbyvq | .env, .env.local, local guard/docs |
| Mumbai project URL | https://obkfgxjzlscungkhbyvq.supabase.co | .env, .env.local |
| BOS_PRODUCTION_SUPABASE_PROJECT_ID | Not set in local active environment; template remains placeholder | deploy/env.production.example, deployment guard |
| Dedicated production project | Not identified | deployment plan and prior reports explicitly state missing |

The Mumbai reference is explicitly classified as development by the production guard and deployment documentation. It must not be treated as production.

## Google Cloud Run identity
| Identifier | Result | Source | Active verification |
|---|---|---|---|
| Cloud Run service | bookourspace-api | deploy/cloudrun/service.yaml, CHECKLIST.md, POST_DEPLOY.md | Documented target only |
| Region | asia-south1 | deployment docs and scripts | Documented target only |
| Google Cloud project ID | No concrete value found; PROJECT_ID remains owner-supplied placeholder | CHECKLIST.md, README, scripts | NOT VERIFIED |
| Runtime service account | bookourspace-api@PROJECT_ID.iam.gserviceaccount.com template | CHECKLIST.md/README | NOT VERIFIED |
| Active revision/image/URL | No active metadata found locally | deployment docs only | NOT VERIFIED |

## CI/CD and deployment cross-check
- CI workflow present: .github/workflows/ci.yml; no concrete production project ID or active Cloud Run revision was found in the inspected configuration.
- deploy/cloudrun/cloudbuild.yaml requires a production Supabase substitution and uses a build-only pipeline; it does not identify an active production project.
- deploy/cloudrun/service.yaml uses substitutions for project identity and Secret Manager references; it contains no concrete production project host.
- deploy/cloudrun/apply-service.sh intentionally stops before deployment pending owner approval.
- deploy/CHECKLIST.md and deploy/cloudrun/README.md describe asia-south1/bookourspace-api, but explicitly require owner-supplied PROJECT_ID, image, service account, and production Supabase ref.
- Static configuration therefore establishes intended deployment shape, not active production identity or deployment history.

## Conflicting or obsolete configurations
- Local .env/.env.local point to Mumbai development while production templates require a dedicated, different project.
- Historical reports and tracker entries reference Mumbai as a shared/hosted project, but current production guard and deployment plan classify it as development-only.
- No production environment file exists locally; template placeholders cannot establish active values.
- The service name and region are repeated consistently, but repetition is not proof of an active Cloud Run service.

## Remaining unknowns and exact evidence needed
1. Owner/provider confirmation of the dedicated production Supabase project reference, organization, region, and endpoint.
2. Read-only Cloud Run metadata for Google project ID, service, region, active revision, image digest/source revision, service account, IAM, health URL, and traffic.
3. Redacted Secret Manager reference/version metadata for the production service; never secret payloads.
4. Confirmation that CI/CD deployment history and substitutions target the same Google project and Supabase production reference.
5. Confirmation of production auth redirect, database pooler target, payment/email configuration, and monitoring ownership.

## Conclusion
Verified production identifiers: **none**. Verified documented deployment target: Cloud Run service bookourspace-api in asia-south1. Verified local Supabase identifier: Mumbai development project obkfgxjzlscungkhbyvq. Production Supabase and Google Cloud project identities remain **NOT VERIFIED**.

Production remains **NO-GO**. No hosted operations or deployments occurred.
