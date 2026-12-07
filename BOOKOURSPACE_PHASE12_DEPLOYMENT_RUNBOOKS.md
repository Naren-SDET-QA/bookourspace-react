# Phase 12 Deployment Runbooks

## Web

Confirm GoDaddy Node/static product, domain/DNS/SSL, production API origin, Supabase target, environment variables, CORS, SPA rewrites and backend hosting. Build `dist`, deploy frontend and backend through the approved channel, verify auth, API, storage, booking and webhook health, and retain a prior artifact for rollback. Owner approval required.

## Android

Confirm production variables, version code/name, privacy/Data Safety declarations, OAuth/payment endpoints and release signing. Build a signed AAB, test internally, verify auth/booking/payment/media flows, then stage rollout with rollback to the prior version. No signing or Play operation was performed.

## iOS

Confirm bundle/team/provisioning, privacy manifest/disclosures, production variables, OAuth/payment endpoints and archive metadata. Build/sign an archive, distribute through TestFlight, verify critical flows, then submit staged release. No signing or App Store operation was performed.

## Backend dependencies

Before any release: reconcile Supabase migrations, RLS/grants/Auth, backups/PITR, credential consumers, Cloud Run identity, OAuth, Razorpay sandbox and monitoring. These remain approval-gated.
