# BookOurSpace Production Cutover Runbook

Date: 2026-12-15 (Asia/Kolkata)  
Architecture: React + TypeScript + Capacitor + Supabase + Cloudflare Pages

This is a gated execution plan, not authorization. It must be executed only
after the corresponding rows in
`docs/release/BOOKOURSPACE_EXTERNAL_APPROVAL_REGISTER.md` are CLOSED with fresh
evidence. GCP, Cloud Run and live payment transactions are outside this runbook.

## Preconditions

1. Owner confirms Supabase project `obkfgxjzlscungkhbyvq`, release artifact,
   launch scope and maintenance window.
2. Release manager records executor, verifier, rollback authority and incident
   contact.
3. DBA records a fresh completed backup/recovery point and accepted RPO/RTO.
4. Security owner provides fresh read-only evidence for
   `cli_login_postgres`; role removal is a separate approved operation.
5. Migration approvals contain exact hashes for A30/A31. A32/A33 decisions are
   explicit and independent.
6. Pages and Supabase environment secrets are provisioned out-of-band by name;
   secret values never enter the repository, browser bundle or logs.

## Ordered execution

### 1. Freeze and verify artifact

- Freeze the approved release revision.
- Verify the production build hash and route coverage artifact.
- Confirm Movies V1 remains display-only and six disabled routes remain disabled.
- Stop on any unexpected working-tree or artifact drift.

### 2. Read-only target preflight

- Verify Supabase project identity, PostgreSQL version, migration ledger head,
  extensions, RLS, grants, Storage buckets and Edge Function inventory.
- Verify the target is TLS-protected and the session is the approved operator.
- Abort before any write on target mismatch or stale recovery evidence.

### 3. Apply approved migrations only

- Apply A30, then validate transition RPCs, grants, audit rows and rollback
  behavior.
- Apply A31 only after A30 postchecks pass; validate append-only ledger rules,
  service-role-only writes and rollback behavior.
- Perform A32 only if the written Finance decision includes a reviewed mapping
  and reconciliation procedure.
- Perform A33 only after payment cutover approval; keep unsupported modes
  fail-closed.
- Record each migration ledger row and postcheck result.

### 4. Deploy Supabase Edge Functions

- Deploy the reviewed gateway and any required companion functions using the
  approved Supabase project.
- Configure only approved secret names: Edge proxy secret, Supabase server
  secret, Razorpay secrets if enabled, webhook secrets and email provider key.
- Verify direct invocation is rejected, proxy authentication is required,
  rate limits fail closed and health routes do not expose private data.
- Record deployment identifiers and rollback version.

### 5. Configure Cloudflare Pages

- Set the approved HTTPS API origin and Edge Function path in the Pages
  environment.
- Set the proxy secret out-of-band.
- Confirm the proxy rejects unset, non-HTTPS, unapproved or cross-origin targets;
  private responses are not cached and upstream cookies are not leaked.
- Deploy the approved React artifact and record deployment ID.

### 6. Configure optional providers

- If Google login is in scope, configure exact production redirect/origin values
  and run one controlled login/logout smoke journey.
- If Razorpay is in scope, configure server-side live keys and webhook secret,
  register the exact webhook endpoint, and run only the provider-approved
  non-production/live verification procedure. Never use client-supplied status,
  amount or refund values.
- If native release is in scope, build with the approved canonical API origin
  and run the required signed artifact/device checks.

### 7. Smoke verification

Run in order:

1. Pages home and static assets.
2. `/api/health/live` and authenticated readiness checks.
3. Anonymous public listing/config reads.
4. Google authentication and session revocation.
5. Customer stay/service read and booking flow in the enabled payment mode.
6. Provider-owned operation and admin audit/authorization checks.
7. Storage public/private boundary checks.
8. Payment signature, replay, amount, refund and reconciliation checks if enabled.

Record status, timestamp, actor class, request ID and safe error code only.

## Abort criteria

Abort and do not cut over if any of the following occurs:

- Target project, migration head or backup point differs from approval.
- Any migration postcheck, RLS/grant check or rollback check fails.
- Edge or Pages proxy is reachable without the approved boundary.
- Any secret appears in logs, response bodies or browser assets.
- Auth, ownership, Storage or payment smoke test fails.
- Razorpay webhook signature/replay/amount checks are not proven.
- DNS/SSL or cache behavior is not verified.

## Rollback

1. Stop new traffic and preserve logs/request IDs.
2. Revert Pages to the previous approved deployment.
3. Revert Edge Functions to the previous verified version.
4. Do not improvise reverse SQL. Use the migration-specific rollback only when
   approved and validated; otherwise restore into a disposable target and use
   the named DBA/recovery authority.
5. If payment cutover occurred, freeze settlement/refund operations and use the
   reconciliation owner’s runbook; never downgrade verified payment state.
6. Restore DNS/cache configuration only under the approved window authority.
7. Record the incident, evidence and final state before resuming traffic.

## Success criteria

Cutover is successful only when all mandatory approval-register rows for the
chosen launch scope are CLOSED, every smoke test passes against the actual
target, recovery evidence is current, and the release manager records an
explicit GO. Until then, production remains **NO-GO** and hosted verified stays
**0**.

