# BookOurSpace Phase 52C.15 — Authenticated Environment Discovery Report
Date: 2026-12-01

## Preflight
- Repository: /Users/aa/Downloads/bookourspace-react
- Branch: feat/universal-gps-tracking
- HEAD: 6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0
- Current status: 154 lines; existing changes preserved.
- Two-agent discovery was read-only; no files were modified.

## Supabase authenticated discovery
Command family used: supabase --version, supabase status, supabase projects list --output json. No tokens, passwords, keys, or secret values were printed.

Authenticated result:
- CLI path: /Users/aa/.local/bin/supabase
- CLI version: 2.117.0
- Accessible project count: 1
- Project ref: obkfgxjzlscungkhbyvq
- Project name: React
- Organization slug/ID: xmdplhsezwoxmoxkciow
- Region: ap-south-1
- Database engine/status metadata: PostgreSQL 17 / ACTIVE_HEALTHY
- Linked: true

Classification: this is the repository’s Mumbai development/shared project, not independently verified production. The production guard and deployment plan explicitly prohibit using this ref as production. supabase status also reported a local Docker inspection error for a missing local container; this does not establish hosted production state.

Provider audit evidence for the LOGIN createLoginRole operation was not available through the commands used. No linked database command, migration listing, role query, or hosted schema query was run, because the only exposed project is not verified production and the affected CLI path can create a temporary login role.

## Google Cloud authenticated discovery
Authenticated result:
- Active account: monapatisravya28@gmail.com
- Accessible active projects listed: bookmyspace-42c8e, gen-lang-client-0546443421, numeric-pilot-455916-n2, project-31b76c44-e77f-4fc1-a98, project-55f7dbac-cb4d-41e4-ac2, project-ed76611f-e2ae-4e3f-a59.
- No production project designation was established from project names alone.
- No bookourspace-api Cloud Run service was found in the documented/checked regions asia-south1, us-central1, us-east1, or europe-west1 across the listed projects.
- No active revision, service URL, image, service account, IAM binding, or Secret Manager version metadata was obtained.

Classification: Google authentication and project enumeration PASS; production project/service discovery NOT VERIFIED. Project names such as BookMySpace are not sufficient evidence of production ownership.

## Cross-check against repository configuration
| Repository expectation | Authenticated discovery | Result |
|---|---|---|
| Supabase production ref | Dedicated ref required; Mumbai ref denied by guard | NOT ESTABLISHED |
| Cloud Run project | PROJECT_ID owner-supplied placeholder | NOT ESTABLISHED |
| Cloud Run service | bookourspace-api | No matching active service found in checked regions | NOT VERIFIED |
| Cloud Run region | asia-south1 documented | Target documentation only |
| Secret Manager | Named references in YAML only | Versions/IAM/payloads NOT VERIFIED |

## Safety outcome
No migrations, role queries, role cleanup, credential rotation, backups, restores, IAM changes, Secret Manager changes, deployments, payment/email actions, or customer actions occurred. No secret values were exposed.

## Exact remaining evidence
1. Owner identifies the dedicated production Supabase ref and organization/region through an authoritative provider record.
2. Cloud owner identifies the production Google project, Cloud Run service region, and service account.
3. Read-only metadata access must be granted for provider audit, migration ledger/catalog, Cloud Run revision/IAM, and Secret Manager reference/version inspection.
4. The LOGIN audit must be obtained from provider-side audit evidence; do not rerun the affected passwordless CLI path.

## Verdict
Production identities were not independently established. Production remains **NO-GO**.
