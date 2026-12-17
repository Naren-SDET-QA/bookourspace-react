# BookOurSpace External Approval Requests

Draft package — not sent, not an authorization, and not evidence of execution.  
Date: 2026-12-15 (Asia/Kolkata)  
Target: Supabase project `obkfgxjzlscungkhbyvq` / Mumbai ap-south-1, plus the
approved Cloudflare Pages production project. No secrets are included.

## 1. DBA / Supabase — A30–A33

- **Blocker IDs:** A30, A31, A32, A33 / EXT-DB-30, EXT-DB-31,
  EXT-FIN-32, EXT-FIN-33.
- **Business reason:** authorize the reviewed service lifecycle and payment
  ledger changes only if they are part of the launch scope.
- **Requested decision:** approve or reject each item independently; A30 before
  A31; A32 backfill and A33 endpoint cutover are separate decisions.
- **Exact checksums:**
  - A30 `20261214120000_service_booking_transition_rpc.sql` —
    `be0f409403a07ef0b5e6cbb1b10cf7bd8eb44f47a997f9e50d78c40b93a359b1`
  - A31 `20261214130000_legacy_payment_ledger_rpc.sql` —
    `029eb0839ca8cc13ed1c792256a84a0fe4051dc242441efd29a6cd2a288e07bb`
- **Prerequisites:** confirmed target, fresh recovery evidence, checksum
  preflight, lock/timeout plan, named executor/verifier and rollback owner.
- **Risk:** lifecycle or payment-state incompatibility if applied out of order;
  A32 may alter historical financial reconciliation; A33 changes payment
  authority.
- **Rollback:** migration-specific reverse SQL only after checking dependent
  writes; otherwise use the approved recovery procedure. Never improvise a
  payment-state downgrade.
- **Evidence required:** signed per-file approval, preflight output, migration
  ledger rows, RLS/grant/RPC checks, postchecks and rollback record.
- **Approver:** Supabase owner + DBA; Owner/Finance for A32; Backend owner +
  Finance for A33.

## 2. Recovery owner — backup and restore

- **Blocker IDs:** P5-REC-GPG, P5-REC-WALG, P5-REC-R3 / EXT-DR-01.
- **Business reason:** establish recoverability before any production write.
- **Requested decision:** approve the release-window recovery point, accepted
  RPO/RTO, restore authority and whether PITR remains disabled under R-5.
- **Prerequisites:** approved recovery identity, fresh completed WAL-G backup,
  GPG artifact outside the repository, storage/custody record and isolated
  restore target.
- **Risk:** migration or deployment without recoverability can extend outage or
  cause unrecoverable financial inconsistency.
- **Rollback:** abort the release; restore only to an isolated target unless a
  separate production restore authorization exists.
- **Evidence required:** backup status/time, checksum/custody, restore result,
  row/schema checks, RPO/RTO record and named recovery authority.
- **Approver:** Supabase owner + DBA / recovery owner.

## 3. Security owner — `cli_login_postgres`

- **Blocker ID:** P5-SEC-A29 / EXT-SEC-29.
- **Business reason:** close the residual privileged-login incident.
- **Requested decision:** authorize dependency verification and removal of the
  role and residual membership using an authorized `supabase_admin` connection.
- **Prerequisites:** fresh read-only catalog evidence, session/dependency check,
  rollback/emergency recovery owner and approved maintenance window.
- **Risk:** premature removal could affect an undiscovered dependency; leaving
  the inert role/membership open leaves incident closure incomplete.
- **Rollback:** recreate only through the approved security incident procedure;
  never restore a password or LOGIN capability from this request.
- **Evidence required:** before/after role attributes, memberships, grants,
  ownership, active sessions and incident closure record.
- **Approver:** Security owner + Supabase administrator.

## 4. Supabase owner — Edge Functions

- **Blocker ID:** P5-DEV-EDGE / EXT-EDGE-01.
- **Business reason:** make the reviewed Edge gateway reachable for the approved
  launch scope.
- **Requested decision:** authorize deployment of the reviewed Edge Function
  artifact to the confirmed Supabase project.
- **Prerequisites:** release artifact/hash, recovery gate, deployment identity,
  environment variable inventory and secret provisioning outside Git/browser.
- **Required secret names only:** Edge proxy secret, server-side Supabase key,
  Razorpay/webhook secrets if enabled, and approved email provider key.
- **Risk:** incorrect target or secret binding can expose or disable APIs.
- **Rollback:** redeploy the previous verified function version and disable the
  new route boundary if smoke tests fail.
- **Evidence required:** deployment ID, target, version/hash, secret-name
  inventory, direct-invocation denial and authenticated smoke results.
- **Approver:** Supabase owner / release operator.

## 5. Cloudflare owner — Pages, origin, SSL and DNS

- **Blocker IDs:** P5-DEV-PAGES, P5-DNS / EXT-PAGES-01, EXT-DNS-01.
- **Business reason:** connect the approved frontend to the approved API without
  creating an open proxy or exposing private responses.
- **Requested decision:** approve the HTTPS API origin, Edge path, proxy secret,
  SSL configuration and cutover window.
- **Prerequisites:** Edge deployment evidence, canonical origin, Pages project
  access, cache rules, certificate validation and rollback deployment.
- **Risk:** wrong origin, caching or DNS can break auth or expose private data.
- **Rollback:** revert Pages deployment/configuration and DNS records to the
  previous approved state; preserve cache purge instructions.
- **Evidence required:** environment/project IDs, HTTPS origin, proxy smoke,
  cache/header checks, certificate and DNS results.
- **Approver:** Cloudflare/domain owner + release manager.

## 6. Payment owner — Razorpay

- **Blocker ID:** P5-PAY-A5 / EXT-PAY-01.
- **Business reason:** enable live payment only with server-side verification and
  replay-safe settlement/refund behavior.
- **Requested decision:** authorize live Razorpay configuration, exact webhook
  registration and controlled transaction verification.
- **Prerequisites:** A33 decision if ledger cutover is in scope, canonical API
  origin, server-only key provisioning, webhook secret, finance test accounts,
  reconciliation owner and refund procedure.
- **Risk:** live money movement, duplicate settlement or incorrect refunds.
- **Rollback:** disable live payment modes and webhook processing while retaining
  immutable provider/audit evidence; never mark a payment settled manually.
- **Evidence required:** provider account/config reference, webhook registration,
  signed capture/failure/refund/replay tests, amount/currency checks and
  reconciliation output. No secret values in evidence.
- **Approver:** Payment owner + Finance.

## 7. Identity owner — Google OAuth

- **Blocker ID:** EXT-AUTH-01.
- **Business reason:** enable production authentication with canonical callback
  and origin restrictions.
- **Requested decision:** authorize production callback/origin configuration and
  server-side credential provisioning.
- **Prerequisites:** approved HTTPS origin, Supabase Auth project confirmation,
  provider console access and rollback to disabled login if validation fails.
- **Risk:** redirect misconfiguration or identity takeover through broad origins.
- **Rollback:** disable the provider configuration and retain existing session
  revocation controls.
- **Evidence required:** callback/origin configuration by non-secret metadata,
  successful login/logout/revocation smoke and rejection of unsafe origins.
- **Approver:** Supabase/Auth owner + identity owner.

## 8. Mobile release owner — Android/iOS

- **Blocker ID:** EXT-NATIVE-01 / A25/A26.
- **Business reason:** release native shells only after the canonical API origin
  and signing/reviewer controls are established.
- **Requested decision:** approve signing workflow, production API origin, store
  release channel and device acceptance scope.
- **Prerequisites:** Edge/Pages/DNS readiness, signing access, required
  reviewers, store credentials and physical-device test plan.
- **Risk:** shipping a signed app pointed at the wrong API or without rollback.
- **Rollback:** halt store promotion and use the prior approved artifact; do not
  rotate signing material during this request.
- **Evidence required:** artifact hash/certificate, origin configuration,
  reviewer/workflow evidence and Android/iOS device results.
- **Approver:** Mobile release owner + store administrators.

## 9. Product owner — launch scope and deferred APIs

- **Blocker ID:** EXT-SCOPE-01.
- **Business reason:** distinguish launch-critical behavior from post-launch work
  without forcing route-count expansion.
- **Requested decision:** approve the initial enabled modules, payment modes,
  provider/admin journeys and explicitly deferred API routes.
- **Prerequisites:** review current 137 verified / 144 pending / 6 disabled
  route inventory and the frontend dependency handoff.
- **Risk:** enabling unsupported workflows can create unsafe or misleading user
  journeys; deferring too much can make the launch commercially incomplete.
- **Rollback:** disable the affected module/feature flag and preserve Movies V1
  display-only behavior.
- **Evidence required:** signed scope list, enabled payment modes, deferred
  route list and acceptance owners.
- **Approver:** Product owner + release manager.

## Submission and status

These are drafts for direct owner review. They have not been sent, and no row in
`BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md` is changed to approved by this
package. Production remains **NO-GO** and hosted verification remains **0**.

