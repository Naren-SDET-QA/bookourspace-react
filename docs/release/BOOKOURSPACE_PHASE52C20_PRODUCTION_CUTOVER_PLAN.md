# BookOurSpace Phase 52C.20 — Production Cutover Plan
Date: 2026-12-01

## Current decision
**BLOCKED / NO-GO.** The selected Supabase identity is known, but shared-project suitability, recovery, hosted security, LOGIN incident closure, and Cloud Run target evidence are incomplete.

## Preparation completed
- Local development remains isolated and guarded against production targets.
- Production templates require an explicit Supabase ref and server-side secrets.
- Cloud Run static configuration audit passes for bookourspace-api in asia-south1, but no active service/revision/project was verified.
- Migration validators and local security contracts pass.

## Required before cutover
- Authoritative owner approval for shared-project production use.
- Read-only hosted evidence for schema/ledger, Auth, RLS, Storage, Edge Functions, plan and recovery.
- LOGIN provider audit evidence and approved credential sequence.
- Verified GCP project, service, revision, image, IAM, service account, Secret Manager metadata, health and rollback.
- Migration approval after recovery point validation.

## Cutover sequence
1. Freeze and record evidence.
2. Validate recovery and migration plan.
3. Rotate credentials with consumer-by-consumer verification.
4. Apply only separately approved hosted changes.
5. Deploy only the verified Cloud Run target.
6. Run auth, booking, payment/webhook, refund, email and monitoring smoke tests.
7. Confirm rollback readiness and owner sign-off.

No customer deployment is authorized by local evidence alone.
