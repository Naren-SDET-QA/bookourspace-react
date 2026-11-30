# BookOurSpace Phase 52C.17 — Access Unblock Report
Date: 2026-12-01

## Result
**Production access remains blocked.** Discovery permissions were tested without enabling APIs or changing resources. No production target was identified and no hosted modification occurred.

## Supabase
Authenticated organizations:
- Babu: xmdplhsezwoxmoxkciow
- ap-south-1: qecpaywxwprftaaminzf

Authenticated project inventory returned only:
- obkfgxjzlscungkhbyvq / React / ap-south-1 / ACTIVE_HEALTHY / linked.

This project is development/shared Mumbai by repository guard and deployment documentation. The second organization returned no project inventory. Historical refs ezrxykyocgbolpaebnqx and sfoizxarbljhldmkgsma are documented as legacy/retired development. No production ref or provider audit evidence for LOGIN was available.

## Google Cloud
Authenticated account: monapatisravya28@gmail.com.

Six visible projects:
| ID | Name | Number |
|---|---|---:|
| bookmyspace-42c8e | BookMySpace | 1087834007247 |
| gen-lang-client-0546443421 | BookMySpace | 578759561039 |
| numeric-pilot-455916-n2 | My First Project | 135040041467 |
| project-31b76c44-e77f-4fc1-a98 | My First Project | 67668919971 |
| project-55f7dbac-cb4d-41e4-ac2 | My First Project | 118898911415 |
| project-ed76611f-e2ae-4e3f-a59 | My First Project | 863397314332 |

Project metadata listing works. Billing inspection is blocked because cloudbilling.googleapis.com is disabled/inaccessible and the CLI offered API enablement; no enablement was performed. Cloud Run, Cloud Build, Artifact Registry, Cloud Asset, Secret Manager, IAM and detailed logging/monitoring inventory are disabled or permission-limited. No BookOurSpace service can be declared absent.

## Cross-reference
- Repository remote: https://github.com/Naren-SDET-QA/bookourspace-react.git
- Deployment files contain templates only: bookourspace-api in asia-south1, placeholder PROJECT_ID, placeholder production Supabase ref.
- No concrete production GCP ID, active Cloud Run revision, image, URL, domain, service account or deployment history exists in repository evidence.
- The two BookMySpace-named projects are candidates by name only; no accessible resource evidence links either to the customer-facing application.

## Exact missing access/evidence
1. Supabase provider audit access for v1.createLoginRole request status and role lifecycle.
2. Supabase project visibility/ownership confirmation for organization qecpaywxwprftaaminzf and the dedicated production project.
3. Google Cloud project-owner confirmation of the production project, or organization-level read-only access.
4. Read-only permissions: run.viewer, cloudbuild.builds.viewer, artifactregistry.reader, cloudasset.viewer, secretmanager.viewer, logging.viewer, monitoring.viewer, serviceusage.services.get/list, and billing.viewer.
5. Permission to inspect Cloud Run regions, revisions, traffic, service accounts, IAM bindings, Secret Manager metadata, Cloud Build history and Artifact Registry images without secret payloads.

## Safety
No API was enabled, no IAM changed, no secret accessed, no migration, role cleanup, credential rotation, backup, restore, deployment or production action occurred.
