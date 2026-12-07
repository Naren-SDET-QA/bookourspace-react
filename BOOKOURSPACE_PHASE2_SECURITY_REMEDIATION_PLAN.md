# BookOurSpace Phase 2 Security Remediation Plan

Date: 2026-12-01
Project: `obkfgxjzlscungkhbyvq`
Status: planning only; no hosted changes executed

## Phase A — CLI login-role incident

**Evidence:** read-only verification shows `cli_login_postgres` exists with `rolcanlogin=false`, expired validity, `CONNECT=true`, `CREATE=false`, and membership in `postgres` with `set_option=true`; no active suspect session was returned. Repository and CI searches found no dependency. Provider logs did not establish creation, use or deletion outcome.

**What NOLOGIN protects:** it prevents the role from initiating new password-authenticated sessions. It does not remove the role, membership, inherited/SET capability, existing sessions, provider recreation behavior or historical-use risk.

**Remaining risk:** membership with `set_option=true` preserves a latent privilege path if LOGIN is re-enabled or a provider workflow authenticates as the role. It is not proof that `SET ROLE` occurred.

**Plan:** obtain Support confirmation; capture a fresh catalog snapshot; obtain owner approval for the official experimental/Beta `DELETE /v1/projects/{ref}/cli/login-role` endpoint; execute only that approved provider path; re-query role, membership, ownership, grants and sessions; observe CLI/provider/application behavior. Manual DROP/REVOKE/GRANT/ALTER remains prohibited.

**Rollback/containment:** keep NOLOGIN; if the approved provider operation causes an issue, stop further actions, preserve logs, and use Support/recovery. Do not recreate the role.

Classification: **CONDITIONALLY VERIFIED; OWNER APPROVAL REQUIRED; provider evidence BLOCKED**.

## Phase B — Service-role credential incident

**Evidence:** templates and source name server-only consumers including `SUPABASE_SECRET_KEY`/legacy service-role compatibility, database URL, HMAC, OAuth and payment secrets. Client guards reject secret/service-role keys and production bundle review found no credential material. Actual secret stores, Cloud Run revisions, CI/CD bindings, Flutter deployment and external consumers are unavailable.

**Plan:** inventory secret names and versions (values never copied), map frontend/backend/CI/CD/Flutter/deployment consumers, create replacement versions, stage cutover, verify startup/API/Auth/database/webhook/negative authorization flows, then revoke old versions after an observation window.

**Rollback:** restore the prior secret version only if owner-approved and only after stopping the cutover; revoke compromised versions after dependency confirmation.

Classification: **OWNER APPROVAL REQUIRED / BLOCKED**.

## Phase C — Recovery

**Evidence:** no authoritative backup/PITR timestamp, freshness, restore artifact or measured RPO/RTO is available. Local disposable PostgreSQL rehearsal passes but is not hosted recovery evidence.

**Plan:** owner identifies retention and restore point; restore only into an isolated disposable target; reconcile schema, migrations, RLS, Auth/storage metadata and business invariants; measure RPO/RTO; preserve evidence and disposal authority.

Classification: **BLOCKED** pending provider/owner evidence.

## Phase D — OAuth and payments

OAuth local contracts pass, but real Google client configuration, callback allowlists, production origin and authorized QA account are missing. Payment signature, idempotency and fail-closed tests pass locally, but Razorpay sandbox credentials, webhook registration and provider transaction evidence are missing.

Plan owner: configure/verify OAuth in the provider consoles and perform a non-production login; configure Razorpay sandbox and run signed test order/webhook/refund/replay checks; reconcile all events. No real/live transaction is permitted.

Classification: OAuth **BLOCKED**; payment code **CONDITIONALLY VERIFIED**, provider evidence **BLOCKED**.

## Phase E — Pending migrations

The two local-only files are `20261129100000_application_session_revocations.sql` and `20261130120000_advertisement_campaigns.sql`. Both use explicit transactions. The advertisement migration creates a NOLOGIN role and grants it to `postgres`; that is a hosted role change and requires separate approval. Review dependencies, RLS, grants, SECURITY DEFINER/search paths, indexes and idempotency; run disposable validation; reconcile the hosted ledger immediately before any approved apply.

Rollback is restore/recovery or a separately reviewed forward fix; no down migration is assumed.

Classification: local package **CONDITIONALLY VERIFIED**; hosted apply **OWNER APPROVAL REQUIRED / BLOCKED**.

## Phase F — Production separation

The repository currently references shared project `obkfgxjzlscungkhbyvq` for development/browser test configuration. Production templates require an explicit production Supabase ref and GCP substitution. Cloud Run architecture is documented, but actual GCP project, service, IAM, revisions and secret bindings are unavailable.

Plan: owner identifies existing approved production resources; set separate development and production environment contracts; prohibit production startup with development ref; use distinct server secrets, database URL, Auth redirect origin and payment mode; verify deployment identity read-only before any change.

Classification: **BLOCKED** until deployment identity is verified.

## Prohibited until explicitly approved

Hosted migrations, role changes/deletion, credential rotation, Auth/OAuth/payment/IAM changes, restore, project creation, deployment, passwordless CLI database login and any command that may recreate the CLI login role.

