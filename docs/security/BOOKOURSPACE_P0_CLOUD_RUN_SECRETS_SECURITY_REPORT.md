# BookOurSpace P0 Cloud Run Secrets & Runtime Security Report

## Executive summary

The repository establishes a reasonable intended boundary: public Vite values are build inputs, while database, HMAC, Supabase secret/service-role, and payment secrets are runtime Secret Manager references. No concrete locally verifiable secret exposure or unsafe source configuration was identified, so no source remediation was made.

This is not proof that the deployed Cloud Run service is secure. Runtime IAM, active revisions, secret versions, Cloud Run ingress, and deployed environment values remain UNKNOWN without separately authorized hosted inspection. The unresolved LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

## Configuration inventory

| Area | Evidence | Classification | Risk / limitation |
|---|---|---|---|
| Runtime secret injection | `deploy/cloudrun/service.yaml:80-94` maps database URL, HMAC secret, and Supabase secret key through `valueFrom.secretKeyRef` | VERIFIED in template | Secret Manager IAM and active secret versions are not verified |
| Build-time inputs | `deploy/cloudrun/Dockerfile:18-28` accepts only `VITE_*` public values and demo flag | VERIFIED in source | Build logs and artifact contents are not independently inspected here |
| Image runtime | `deploy/cloudrun/Dockerfile:30-55` uses a separate runtime stage, non-root `nodejs` user, health check, and production environment | VERIFIED in source | Deployed image digest and runtime settings are UNKNOWN |
| Runtime service account | `deploy/cloudrun/service.yaml:26-28` takes `${SERVICE_ACCOUNT}`; `deploy/cloudrun/README.md:38-43,64-71` documents a dedicated account and narrow secret access | PARTIALLY VERIFIED | Actual account identity and IAM bindings are UNKNOWN |
| Build/deploy separation | `deploy/cloudrun/cloudbuild.yaml:22-46` builds and pushes only; README says deployment is a separate human-approved step | VERIFIED in repository | Cloud Build identity and repository IAM are UNKNOWN |
| Production target guard | `cloudbuild.yaml:8-20,48-54` and `verify-deployment-config.py` reject placeholders/development references | VERIFIED locally | Does not prove the deployed project target |
| Environment flags | `service.yaml:98-114` disables demo/local/sandbox behavior; `service.yaml:115` disables owner manual settlement | VERIFIED in template | Effective deployed values are UNKNOWN |
| OAuth/API origin | `service.yaml:61-79` uses explicit substitutions; `deploy/POST_DEPLOY.md` documents canonical URL discovery | PARTIALLY VERIFIED | Actual URL and redirect configuration are UNKNOWN |
| Logging/error boundary | Server comments and handlers avoid logging secret values; configuration errors are summarized | PARTIALLY VERIFIED | Production log sink, retention, access, and redaction are UNKNOWN |
| Rollback | `deploy/CHECKLIST.md:174-180` documents revision traffic rollback | PARTIALLY VERIFIED | Previous revision health and rollback evidence are UNKNOWN |

## Secret flow

```text
public Vite values -> Docker build args -> browser bundle

Secret Manager -> Cloud Run runtime service account -> process environment
  ├─ BOS_LISTINGS_DATABASE_URL -> server PostgreSQL pool
  ├─ BOS_SERVER_HMAC_SECRET -> server session/API authentication
  └─ SUPABASE_SECRET_KEY -> server-only Supabase operations
```

`server.ts:1909-1919` passes the Supabase server key only to server-side handlers. `src/lib/supabaseConfig.ts:139-182` rejects service-role-shaped or `sb_secret_` browser keys. No secret-bearing `VITE_` assignment was found in the inspected deployment files.

## Security assessment

1. **Secret Manager integration — PARTIALLY VERIFIED.** The template references Secret Manager correctly, but the repository cannot prove that the named secrets exist, are versioned safely, or are readable only by the intended runtime account.
2. **Runtime versus build-time secrets — VERIFIED locally.** Sensitive values are not Docker build arguments in the Dockerfile or Cloud Build file. Public Supabase values are intentionally build-time inputs.
3. **Service-account least privilege — PARTIALLY VERIFIED.** Documentation specifies `roles/secretmanager.secretAccessor` on three secrets and rejects broad roles, but no IAM policy evidence is present.
4. **Service-role boundary — VERIFIED locally / deployed state UNKNOWN.** Source references are server-side; browser configuration rejects privileged keys. Cloud Run revision inspection is still required.
5. **Environment separation — PARTIALLY VERIFIED.** Guards reject placeholders and designated development references, but the owner-confirmed shared hosted-project architecture must be reconciled with templates that repeatedly say “dedicated production project” (`deploy/env.production.example:3,20-24`, `deploy/cloudrun/cloudbuild.yaml:12-15`). This is a deployment-readiness/documentation dependency, not an invented hosted state.
6. **Secret rotation — UNKNOWN.** No local evidence proves version rotation, consumer migration, or old-version invalidation.
7. **Logging/error leakage — PARTIALLY VERIFIED.** No direct secret logging was found in inspected paths; hosted log access and sink configuration are not available locally.
8. **Container permissions — VERIFIED in Dockerfile.** Runtime uses non-root UID/GID 1001 and a multi-stage image. Container runtime hardening beyond this is UNKNOWN.
9. **Deployment identity — UNKNOWN.** Cloud Build and Cloud Run service-account IAM are not verifiable from source alone.
10. **Rollback/revision safety — PARTIALLY VERIFIED.** A manual rollback procedure exists, but no deployed revision or recovery evidence is available.

## Remediation decision

No concrete locally verifiable defect justified a source change. Do not weaken the existing checks or replace Secret Manager references with committed configuration. Before production use, obtain owner-approved evidence for:

- runtime service-account IAM, including secret-level access only;
- active Cloud Run revision, image digest, ingress and environment metadata without secret payloads;
- Secret Manager version state and rotation history without retrieving values;
- Cloud Build identity and Artifact Registry permissions;
- effective shared-project target and callback configuration;
- log redaction/access controls and tested revision rollback.

## Validation

- `python3 deploy/cloudrun/verify-deployment-config.py`: PASS.
- `npm run lint`: PASS.
- `npm run build`: PASS, with a non-failing large-chunk warning.
- `node scripts/check-google-oauth.mjs`: PASS; it reported no credential output and no network call.
- Focused service-role tests: 14 assertions passed; 2 test files remained blocked by existing extensionless TypeScript import resolution. They are not counted as passed.
- `git diff --check`: PASS.
- Secret-leak scan of this report: PASS; only variable names, file paths, and redacted placeholders are mentioned.

## Changes and remaining status

Only this documentation report was added. No Cloud Run service, IAM policy, Secret Manager value, credential, migration, database, or hosted resource was modified. The prior service-role report and all unrelated dirty/untracked work were preserved.

AUTH-03 remains **PARTIALLY VERIFIED / OPEN** pending deployed-runtime evidence. The LOGIN-role incident remains **POSSIBLE WRITE — UNRESOLVED**.

