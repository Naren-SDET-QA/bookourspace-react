# BookOurSpace Phase 52C.16 — Full Production Resource Discovery Report
Date: 2026-12-01

## Preflight
- Repository: /Users/aa/Downloads/bookourspace-react
- Branch: feat/universal-gps-tracking
- HEAD: 6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0
- Current status: 154 lines; existing changes preserved.
- Discovery used two isolated read-only agents. No files or hosted resources were modified.

## Supabase organizations and projects
Authenticated Supabase CLI: /Users/aa/.local/bin/supabase v2.117.0.

| Organization | Accessible project inventory | Classification |
|---|---|---|
| Babu / xmdplhsezwoxmoxkciow | obkfgxjzlscungkhbyvq, React, ap-south-1, ACTIVE_HEALTHY, linked | Development/shared Mumbai; not production |
| ap-south-1 / qecpaywxwprftaaminzf | No project returned by authenticated project inventory | No production evidence; project access/state unknown |

Historical repository references: ezrxykyocgbolpaebnqx is legacy development; sfoizxarbljhldmkgsma is retired development. No authoritative production Supabase ref was found. BOS_PRODUCTION_SUPABASE_PROJECT_ID remains unset.

LOGIN provider audit evidence was not exposed by the available CLI session. Existing local evidence still proves only that CLI v2.117.0 entered a createLoginRole(..., read_only:false) path; acceptance, role lifecycle, grants, cleanup, and effects remain unknown.

## Google Cloud projects
Authenticated gcloud account: monapatisravya28@gmail.com. Active configuration has no selected project.

| Project ID | Number | Name | Candidate status |
|---|---:|---|---|
| bookmyspace-42c8e | 1087834007247 | BookMySpace | Possible by name only; unverified |
| gen-lang-client-0546443421 | 578759561039 | BookMySpace | Possible by name only; unverified |
| numeric-pilot-455916-n2 | 135040041467 | My First Project | No production evidence |
| project-31b76c44-e77f-4fc1-a98 | 67668919971 | My First Project | No production evidence |
| project-55f7dbac-cb4d-41e4-ac2 | 118898911415 | My First Project | No production evidence |
| project-ed76611f-e2ae-4e3f-a59 | 863397314332 | My First Project | No production evidence |

Cloud Run, Cloud Build, Artifact Registry, and Cloud Asset metadata could not be enumerated because required APIs were disabled or access returned PERMISSION_DENIED/SERVICE_DISABLED. Therefore no Cloud Run service can be positively declared absent.

Repository templates identify only an intended service bookourspace-api in asia-south1, artifact pattern asia-south1-docker.pkg.dev/$PROJECT_ID/bookourspace/api:<sha>, and service-account pattern bookourspace-api@$PROJECT_ID. These are not active deployment evidence. No production URL, revision, image, source revision, service account, IAM, Secret Manager metadata, domain, or deployment history was found.

## Permission gaps
- Supabase: provider audit/request access for LOGIN; project visibility for organization qecpaywxwprftaaminzf; safe read-only catalog/ledger access.
- Google Cloud: Cloud Run viewer, Cloud Build viewer, Artifact Registry reader, service-account/IAM viewer, Secret Manager metadata viewer, Logging/Monitoring viewer, and Cloud Asset Inventory access; exact owning organization/project must be supplied.
- Production owner: authoritative mapping between production Supabase ref, GCP project, Cloud Run service, canonical domain, and deployment source.

## Candidate conclusion
Definitive production candidates: **none**. BookMySpace-named GCP projects are candidates by name only and must not be classified as production. Mumbai Supabase is definitively development/shared for repository purposes. The actual production resources are either outside the authenticated accounts or lack required read-only permissions.

## Exact remediation actions
1. Obtain the owner-approved production Supabase ref/org/region and GCP project ID/service/region.
2. Grant read-only metadata permissions listed above.
3. Re-run resource discovery across all Cloud Run regions and asset inventory.
4. Cross-map production Supabase, Cloud Run revision/source, domain, service account, and Secret Manager references.
5. Only after this mapping is independently verified, prepare remediation operations; do not execute them during discovery.

Production remains **NO-GO**.
