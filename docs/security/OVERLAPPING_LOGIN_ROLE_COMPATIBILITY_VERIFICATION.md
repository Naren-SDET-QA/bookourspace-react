# Overlapping Login Role — Project Compatibility Verification

Date: 2026-11-29  
Project: BookOurSpace React  
Hosted project: `obkfgxjzlscungkhbyvq`, `ap-south-1` (owner-confirmed shared Development/Production)

## Executive summary

**Final verdict: CONDITIONALLY FEASIBLE.**

Repository evidence supports the architecture in principle: the React server connects through a PostgreSQL pool, then deliberately uses Supabase-style database roles and JWT claim settings for RLS-protected work. Supabase documentation supports separate PostgreSQL `LOGIN` roles with grants. However, the current hosted role catalog, memberships, ownership, exact privileges, pooler behavior, deployed Cloud Run revision, backup consumers, CI/CD secret versions, and external consumers were not accessible under this read-only scope. Compatibility is therefore not proven.

No hosted database or infrastructure was contacted. No credentials or secret payloads were read, no SQL writes or migrations were run, and no role was created or modified.

## Scope and evidence rules

Evidence was limited to repository files, available local sibling-repository source, and the prior feasibility audit. Documentation is treated as architectural guidance, not as proof of hosted state. Findings use:

- **VERIFIED** — directly supported by inspected local source/configuration.
- **PARTIALLY VERIFIED** — local evidence exists, but a required hosted or runtime fact is missing.
- **UNKNOWN** — the repository does not establish the fact.
- **BLOCKED** — verification would require prohibited hosted credentials, hosted access, or infrastructure access.

## Eight-area evidence matrix

| Area | Finding | Status | Risk / missing evidence |
|---|---|---|---|
| PostgreSQL grants | Application and test SQL explicitly use `anon`, `authenticated`, and `service_role`; local setup creates them as nologin roles. Current `postgres` role attributes, memberships, object ownership, and grants are not in the repository. | PARTIALLY VERIFIED | A replacement LOGIN may lack schema/table/sequence/function rights or `SET ROLE` ability. Hosted catalog and grant dependency export are required. |
| RLS | Server sets `LOCAL ROLE authenticated`/`anon` and `request.jwt.claim.*` settings before queries. Policies and SECURITY DEFINER functions are present in `supabase/schema_and_rls.sql`. | PARTIALLY VERIFIED | A replacement login must reproduce this execution path without bypassing RLS. Hosted policy, membership, function ownership, and representative allow/deny behavior remain unverified. |
| Connection pooler | Deployment and target guards use TLS and a project-qualified `postgres.<project-ref>` username for the current session pooler. `pg` uses one shared pool with max 8 connections. | PARTIALLY VERIFIED | Custom replacement-role username syntax, transaction/session pooling behavior, `SET LOCAL ROLE`, prepared statements, and connection identity must be verified against the selected endpoint. |
| Cloud Run | `BOS_LISTINGS_DATABASE_URL` is injected from Secret Manager; startup validates connectivity and required relations. | PARTIALLY VERIFIED | Secret payload/version, deployed revision, restart/reconnect behavior, and actual runtime role are inaccessible. A role change can cause immediate startup or request failures. |
| Backup/restore | Approved scripts require encrypted pre-change backups and isolated local restore verification; the retired backup script is explicitly blocked. | PARTIALLY VERIFIED | Backup-role privileges, ownership/default-privilege behavior, Auth/Storage completeness, and production restore evidence are not established. |
| CI/CD | GitHub Actions runs tests, local safety checks, lint, build, secret scanning, and browser E2E; no database migration/deployment identity is shown in the inspected workflow. | PARTIALLY VERIFIED | Other workflows, repository secrets, deployment history, and external CI consumers require owner/platform verification. |
| Supabase CLI | Repository contains guarded migration/install scripts and historical `cli_login_postgres` evidence. | PARTIALLY VERIFIED | Current linked target, CLI role state, password/role treatment, and whether any CLI job depends on the old credential are not verified. |
| External consumers | A sibling Capacitor worktree references the same Supabase project and local PostgreSQL patterns; a separate Flutter-oriented repository was found, but no confirmed PostgreSQL credential consumer was established from the inspected files. | PARTIALLY VERIFIED | Flutter, Edge Functions, scheduled jobs, integrations, and third-party services may use API roles or independent credentials. Complete owner inventory is required. |

## 1. PostgreSQL grants, memberships, ownership

### Verified local evidence

- [`src/server/venueBookingRepository.ts:29-33`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:29) reads `BOS_LISTINGS_DATABASE_URL` and validates the connection target before creating the pool.
- [`src/server/venueBookingRepository.ts:46-54`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:46) begins a transaction, uses `SET LOCAL ROLE authenticated` or `anon`, and sets `request.jwt.claim.sub`, `request.jwt.claim.role`, and `request.jwt.claims`.
- [`scripts/dev-with-stays-db.sh:41-56`](/Users/aa/Downloads/bookourspace-react/scripts/dev-with-stays-db.sh:41) creates local `anon`, `authenticated`, and `service_role` roles, grants schema/function access, and defines local auth helpers. This is test scaffolding, not hosted proof.
- [`supabase/schema_and_rls.sql:324-342`](/Users/aa/Downloads/bookourspace-react/supabase/schema_and_rls.sql:324) and related sections define SECURITY DEFINER helpers and role-targeted grants.
- [`supabase/tests/ownership_and_privileges_test.sql:247-279`](/Users/aa/Downloads/bookourspace-react/supabase/tests/ownership_and_privileges_test.sql:247) verifies that selected direct privileges and RPC execution are deliberately restricted.

### Unknown or blocked

The repository does not record the current `postgres` role's `rolinherit`, `rolsuper`, `rolbypassrls`, memberships, object ownership, schema privileges, table privileges, sequence privileges, function privileges, or default privileges in the hosted project. A hosted catalog query or approved metadata export is required. Creating a role to discover this is prohibited in this phase.

### Compatibility implication

An overlapping role cannot be approved by copying a password alone. It needs exact grants and carefully reviewed membership. Migration/DDL and recovery access must remain separate from the application role.

## 2. RLS and JWT assumptions

**Status: PARTIALLY VERIFIED.** The local server path clearly depends on database role switching and request claim settings. The local development setup supplies `auth.uid()` and `auth.role()` helpers at [`scripts/dev-with-stays-db.sh:49-56`](/Users/aa/Downloads/bookourspace-react/scripts/dev-with-stays-db.sh:49). The SQL policy surface includes role-specific policies and SECURITY DEFINER functions.

Missing evidence is whether the hosted replacement login may `SET ROLE` to the expected nologin roles, whether memberships are inherited, and whether every representative customer/provider/admin operation behaves identically. A replacement role with `BYPASSRLS` or an indirect privileged membership would be a security failure.

Required evidence: a reviewed hosted role/grant snapshot, plus authorized read-only representative allow/deny tests using synthetic or non-customer data. Local 43/43 security assertions do not prove hosted role equivalence.

## 3. Connection pooler and session behavior

**Status: PARTIALLY VERIFIED.** [`src/server/postgresPool.ts:51-59`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:51) documents a shared pool; [`src/server/postgresPool.ts:90-110`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:90) configures max 8 connections and bounded timeouts. [`supabase/install_mumbai_migrations.sh:137-160`](/Users/aa/Downloads/bookourspace-react/supabase/install_mumbai_migrations.sh:137) recognizes only the current direct endpoint or Mumbai session pooler format and enforces the current `postgres.<project-ref>` username.

This proves current configuration assumptions, not custom-role compatibility. The following remain unknown: whether the selected pooler accepts the replacement username format, how transaction/session pooling affects `SET LOCAL ROLE`, whether prepared statements are used or supported, whether connection identity persists as expected, and whether server-side role switching is permitted. These require an isolated local test and then owner-approved hosted verification; no connection test was performed.

## 4. Cloud Run

**Status: PARTIALLY VERIFIED.** [`deploy/cloudrun/service.yaml:63-84`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:63) injects the Supabase project settings and `BOS_LISTINGS_DATABASE_URL` from Secret Manager. [`src/server/postgresPool.ts:145-180`](/Users/aa/Downloads/bookourspace-react/src/server/postgresPool.ts:145) validates the connection and required relations before accepting traffic. The deployment uses max two instances and a startup probe in [`deploy/cloudrun/service.yaml:20-55`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:20).

Cloud Run revisions, actual secret versions, service-account access, and runtime logs were not inspected. A replacement role requires a staged revision or equivalent controlled startup verification; otherwise a bad grant or pooler username can make all instances fail readiness or requests. No deployment or configuration change is authorized.

## 5. Backup and restore

**Status: PARTIALLY VERIFIED.** [`scripts/backup_database.sh:1-35`](/Users/aa/Downloads/bookourspace-react/scripts/backup_database.sh:1) is retired and refuses to connect. [`supabase/install_mumbai_migrations.sh:208-233`](/Users/aa/Downloads/bookourspace-react/supabase/install_mumbai_migrations.sh:208) requires an encrypted, non-repository pre-change backup and verifies Auth users/identities before a migration. [`scripts/verify_backup_restore.sh:1-10`](/Users/aa/Downloads/bookourspace-react/scripts/verify_backup_restore.sh:1) restores only into an isolated local PostgreSQL cluster and uses `--no-owner --no-privileges` at [`scripts/verify_backup_restore.sh:44-52`](/Users/aa/Downloads/bookourspace-react/scripts/verify_backup_restore.sh:44).

These are strong procedural safeguards but do not prove the replacement role can run the production dump, read all required schemas/catalog objects, preserve ownership metadata, or support a real restore. Backup and restore should use a separate administrative identity; the application replacement role should not be granted owner/superuser access merely to make backup work.

## 6. CI/CD and environment separation

**Status: PARTIALLY VERIFIED.** [` .github/workflows/ci.yml:38-58`](/Users/aa/Downloads/bookourspace-react/.github/workflows/ci.yml:38) runs tests, local safety checks, lint, build, and secret scanning. The inspected workflow does not show database migration or deployment credentials. [`supabase/install_mumbai_migrations.sh:120-160`](/Users/aa/Downloads/bookourspace-react/supabase/install_mumbai_migrations.sh:120) is a guarded hosted migration path requiring explicit project-reference approvals and target validation.

Repository history, other workflows, GitHub environment secrets, deployment logs, and any external CI system were not accessed. It is therefore unknown whether a migration job or release automation still depends on the historical credential. A replacement application role must not be used for migrations; migration identity and deployment identity must be separately inventoried and approved.

## 7. Supabase CLI and migration tooling

**Status: PARTIALLY VERIFIED.** The prior incident documents historical `cli_login_postgres`; the current role state is not verified. The repository's Mumbai installer validates the target, stages credentials in a protected temporary `pgpass`, enforces TLS, and requires an encrypted backup before a write ([`supabase/install_mumbai_migrations.sh:165-233`](/Users/aa/Downloads/bookourspace-react/supabase/install_mumbai_migrations.sh:165)). This is an administrative workflow, not evidence that an application replacement role can execute migrations.

Current linked-worktree metadata, CLI session state, role TTL, and whether any operator automation uses the old credential are unknown. `cli_login_postgres` must be reviewed separately and must not be blindly invalidated as part of application-role migration.

## 8. External consumers

**Status: PARTIALLY VERIFIED.** The sibling Capacitor worktree `/Users/aa/Downloads/bookourspace-react-capacitor` contains the same local PostgreSQL development pattern and a reference to the shared Supabase project in `playwright.config.ts:68`, but this is not proof of a PostgreSQL credential consumer. The Flutter-oriented repository discovered during inventory is `/Users/aa/Downloads/bookmyspace (5)`; its source references `supabase_flutter` and Edge Functions in `docs/ARCHITECTURE.md:21`, but no confirmed BookOurSpace PostgreSQL connection consumer was established from the inspected metadata. A duplicate path `/Users/aa/Downloads/bookmyspace (1)` also exists and must not be treated as canonical without owner confirmation.

No confirmed Edge Function, scheduled job, third-party integration, or payment provider database credential consumer was established in this read-only pass. The owner must confirm whether these systems use Supabase API keys, database credentials, or independent provider secrets. Flutter and external inventory is incomplete; this area cannot be closed from the React repository alone.

## Architecture findings and compatibility gaps

The effective architecture has at least four identity classes:

1. Browser/mobile Supabase client identity using publishable/anon credentials and JWT claims.
2. React server PostgreSQL runtime identity from `BOS_LISTINGS_DATABASE_URL`, with explicit role switching and RLS claims.
3. Migration/administrative identity for DDL, backup, restore, and Supabase CLI operations.
4. Provider-managed temporary CLI identity such as historical `cli_login_postgres`.

A replacement LOGIN role is compatible only with class 2 after exact privilege and pooler verification. It should not replace classes 1, 3, or 4. The main gaps are hosted role metadata, custom-role pooler behavior, exact RLS execution, default privileges for future objects, backup requirements, deployed-secret state, and complete external-consumer inventory.

## Security and operational risks

- Granting the replacement role `SUPERUSER`, `BYPASSRLS`, broad owner membership, or unrestricted `service_role` access would defeat tenant isolation.
- Assuming current `postgres.<project-ref>` pooler syntax also works for a custom role may cause authentication or startup failure.
- Migrating Cloud Run before verifying all grants can take both instances out of service or produce partial request failures.
- Using the application role for `pg_dump`, restore, or migrations may require unsafe privilege expansion and should be rejected.
- Invalidating the old credential before unresolved consumers are identified can cause outages that cannot be rolled back by restoring the old password.
- Treating local isolation results as hosted proof would leave RLS and role behavior unverified on the shared customer-data project.

## Required approvals and evidence

Before Strategy A can be approved, the owner must approve the exact project/role target, replacement-role creation, minimum grant scope, selected pooler path, separate migration/backup identity, staged Cloud Run verification, CI/CD and external-consumer inventory, maintenance/monitoring window, encrypted backup/restore evidence, treatment of `cli_login_postgres`, and the explicit old-credential invalidation point.

Required evidence includes a non-secret hosted role/grant snapshot, successful replacement-role connectivity and RLS checks, backup/restore verification, Cloud Run revision/secret mapping, CI/CD secret inventory, CLI state, and owner-confirmed Flutter/Edge Function/scheduled-job/integration consumers.

## Recommended remediation sequence

1. Keep the incident and rotation gate open; do not invalidate the historical credential.
2. Complete owner inventory and identify every database consumer without reading secret payloads.
3. Run the disposable local role-compatibility plan from the prior feasibility audit, including RLS, pooler-like behavior, backup read access, and denial tests.
4. Obtain owner approval for a hosted metadata/read-only verification window.
5. Verify the hosted role, grants, memberships, ownership, pooler format, and representative RLS behavior.
6. Establish encrypted backup and restore evidence using separate administrative access.
7. Prepare and verify a replacement Cloud Run revision and each confirmed consumer while the old credential remains valid.
8. Obtain explicit migration-complete approval, then invalidate the old credential and verify rejection and service health.
9. Contain stale snapshots and document objective closure evidence.

## Final limitations and stop condition

The audit establishes **conditional architectural compatibility**, not production compatibility. Hosted evidence is blocked by the explicit no-hosted-access restriction. No role creation, SQL migration, credential operation, infrastructure change, database connection, or secret access occurred. The requested report is the only file created by this task.

