# BookOurSpace Production Deployment Identity Report

## Findings

**VERIFIED:** the repository prepares a Cloud Run service named `bookourspace-api` in `asia-south1`, with Secret Manager references, startup/liveness probes, scale bounds and an explicit `BOS_PRODUCTION_SUPABASE_PROJECT_ID` guard. The templates intentionally require substitution and do not hard-code a production GCP project or production Supabase ref.

**BLOCKED:** no authenticated `gcloud` project or Cloud Run target was configured in this environment. The correct GCP project, service account, Artifact Registry repository, active revision, domain, IAM bindings and Secret Manager versions were therefore not verified. The target Supabase project is currently the shared `React` project and cannot be assumed to be the production database.

## Required owner evidence

Confirm, read-only, the GCP project ID, region, Cloud Run service/revision URL, runtime service account, Artifact Registry image, invoker policy, deployment pipeline, secret names/versions, production Supabase ref, APP_URL and health status. Redact all secret values.

No deployment, IAM change, secret creation, infrastructure change or hosted migration was performed.

**Status:** **BLOCKED**.

