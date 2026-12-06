# Overlapping Login Role — Hosted Verification Plan

Date: 2026-11-29  
Project: BookOurSpace React  
Hosted project: `obkfgxjzlscungkhbyvq`, region `ap-south-1`  
Architecture: one owner-confirmed hosted project shared by Development and Production

## Executive summary

The prior audits conclude that a separate PostgreSQL `LOGIN` role is **conditionally feasible**, but all eight compatibility areas remain only partially verified. This document converts those gaps into a controlled evidence-collection plan. It does not authorize execution.

No hosted access, credentials, SQL, infrastructure inspection, deployment, role operation, migration, or configuration change was performed while preparing this plan.

## Outstanding evidence gaps

1. Current hosted role attributes, memberships, ownership, grants, default privileges, and `cli_login_postgres` state.
2. Hosted RLS policy dependencies and representative JWT/RLS behavior without exposing customer data.
3. Exact direct/session-pooler username format and behavior for a custom role, including session identity and role switching.
4. Deployed Cloud Run revision, service account, secret-version references, startup behavior, and runtime connection configuration.
5. Backup/PITR configuration, backup-role requirements, Storage/Auth coverage, and restore evidence.
6. Complete GitHub Actions, deployment, environment-secret, and migration identity inventory.
7. Supabase CLI linked project, migration state, and temporary CLI-role treatment.
8. Flutter, React worktrees, Edge Functions, scheduled jobs, integrations, and third-party consumer inventory.

## Approval gates

These gates are independent. No gate is implied by a prior approval or by the owner-confirmed project identity.

### Gate A — Hosted read-only inspection

Required approval: owner explicitly authorizes read-only access to the named project and region for catalog/configuration inspection.  
Permitted scope: non-secret metadata only; no writes, role changes, migrations, deployment, or customer-data reads.  
Evidence: dated approval naming project ref, region, operator, time window, and permitted interfaces.  
Stop condition: missing or ambiguous authorization.

### Gate B — Production metadata/configuration inspection

Required approval: owner separately authorizes inspection of hosted PostgreSQL metadata, Supabase project settings, Cloud Run metadata, and CI/CD configuration metadata.  
Permitted scope: role/grant catalogs, policy definitions, non-secret revision/environment names, secret names and versions only; never payloads.  
Evidence: redacted command output and immutable operator log.  
Stop condition: any interface would expose secret values or require a write-capable action.

### Gate C — Backup and recovery evidence inspection

Required approval: owner authorizes inspection of backup/PITR status, retention, restore-point metadata, Storage/Auth backup evidence, and prior restore records.  
Permitted scope: metadata and existing evidence only; no backup creation, restore, download of sensitive data, or deletion.  
Evidence: redacted retention/PITR/restore-test records and backup operator confirmation.  
Stop condition: evidence requires downloading or decrypting customer data or secret material.

### Gate D — External-consumer verification

Required approval: owner authorizes inspection of Flutter, React worktrees, Edge Functions, scheduled jobs, integrations, Cloud Run, CI/CD, and third-party provider configuration metadata.  
Permitted scope: variable names, secret references, deployment identifiers, endpoint names, and code/configuration metadata; no secret payloads or transactions.  
Evidence: consumer inventory with owner/system confirmation.  
Stop condition: external account access or secret retrieval is required without separate approval.

## Evidence collection rules

- Confirm the target is exactly `obkfgxjzlscungkhbyvq`; refuse ambiguous or alternate project references.
- Use a secure terminal/session approved by the owner. Never put passwords, tokens, DSNs, or secret payloads in command arguments, shell history, logs, or reports.
- Redirect only redacted metadata to an access-controlled evidence directory outside the repository; do not add evidence dumps to Git.
- Redact usernames if they identify a secret-bearing operator, all password fields, connection URIs, access tokens, JWTs, private endpoints, customer identifiers, and row contents.
- Prefer catalog queries and `describe` commands that return names, booleans, counts, versions, and timestamps only.
- Do not use `supabase db push`, `supabase db reset`, migration apply commands, `CREATE ROLE`, `ALTER ROLE`, `GRANT`, `REVOKE`, `DROP`, `TRUNCATE`, `INSERT`, `UPDATE`, `DELETE`, backup creation, restore, or deployment commands.
- If a command's behavior is uncertain, stop and obtain owner/platform confirmation rather than experimenting against the shared project.

## Eight-area verification matrix and procedures

### 1. PostgreSQL roles, grants, memberships, and ownership

**Evidence required:** role names and non-secret attributes; memberships; database/schema/table/sequence/function privileges; object owners; default privileges; whether the historical role is `postgres`; current status of `cli_login_postgres`.

**Read-only procedure after Gates A and B:** use an owner-approved secure `psql` session with output redirected to a protected, redacted file. Run catalog-only queries equivalent to:

```sql
SELECT rolname, rolcanlogin, rolinherit, rolsuper, rolcreaterole,
       rolcreatedb, rolreplication, rolbypassrls
FROM pg_roles
WHERE rolname IN ('postgres', 'cli_login_postgres', 'anon', 'authenticated', 'service_role')
ORDER BY rolname;

SELECT member.rolname AS member_name, parent.rolname AS parent_name,
       m.admin_option
FROM pg_auth_members m
JOIN pg_roles member ON member.oid = m.member
JOIN pg_roles parent ON parent.oid = m.roleid
WHERE member.rolname IN ('postgres', 'cli_login_postgres', 'anon', 'authenticated', 'service_role')
   OR parent.rolname IN ('postgres', 'cli_login_postgres', 'anon', 'authenticated', 'service_role');

SELECT n.nspname AS schema_name, c.relname AS object_name,
       c.relkind, pg_get_userbyid(c.relowner) AS owner_name
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'private', 'storage', 'auth')
ORDER BY n.nspname, c.relname;

SELECT grantee, table_schema, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE grantee IN ('postgres', 'cli_login_postgres', 'anon', 'authenticated', 'service_role');

SELECT routine_schema, routine_name, grantee, privilege_type
FROM information_schema.role_routine_grants
WHERE grantee IN ('postgres', 'cli_login_postgres', 'anon', 'authenticated', 'service_role');
```

Do not include password columns or `pg_authid`. Capture only the rows needed for the compatibility matrix.  
**Pass:** current role and grant dependencies are known, no application replacement has administrative/bypass-RLS powers, and migration/backup identities are separate.  
**Fail/blocked:** any unknown owner/grant dependency, unexpected privileged membership, or need to create/modify a role.

### 2. RLS and JWT execution

**Evidence required:** policy definitions, policy target roles, `relrowsecurity`/`relforcerowsecurity`, function volatility/security-definer/search-path metadata, and a safe representative execution test.

**Read-only procedure after Gates A and B:** inspect policy catalogs only:

```sql
SELECT schemaname, tablename, policyname, permissive, roles,
       cmd, qual, with_check
FROM pg_policies
WHERE schemaname IN ('public', 'storage')
ORDER BY schemaname, tablename, policyname;

SELECT n.nspname AS schema_name, c.relname, c.relrowsecurity,
       c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'storage', 'auth') AND c.relkind IN ('r','p');
```

Do not query customer rows. Representative allow/deny behavior is **BLOCKED** unless the owner provides a pre-existing synthetic fixture and explicitly authorizes read-only execution that cannot mutate it.  
**Pass:** policies target intended Supabase roles/claims, no unexpected bypass path exists, and an approved synthetic read-only test confirms the same role/claim assumptions.  
**Fail:** unexpected `BYPASSRLS`, broad policy target, unsafe SECURITY DEFINER metadata, or inability to establish claim behavior.

### 3. Connection pooler

**Evidence required:** approved endpoint class, exact custom-role username convention, database name, TLS requirement, session versus transaction mode, prepared-statement behavior, and whether `SET LOCAL ROLE` survives the application transaction path.

**Read-only procedure after Gates A and B:** inspect the approved connection configuration without printing its password. Use provider documentation and non-secret endpoint metadata; if an owner-approved existing client connection is used, log only `current_database()`, `current_user`, `session_user`, `inet_server_port()`, `version()` major/minor, and `ssl_is_used()` where supported. Do not run application queries or `SHOW password`. Do not test a new role because role creation is prohibited.

**Pass:** provider and project evidence agree on the custom-role pooler format and the existing runtime's session/transaction assumptions.  
**Blocked:** actual authentication or custom-role pooler behavior cannot be proven without a replacement role or credential test; record this as unresolved rather than claiming compatibility.

### 4. Cloud Run

**Evidence required:** service/revision names, traffic allocation, image digest, service account, startup/liveness configuration, non-secret environment names, Secret Manager secret names and version references, and runtime health evidence.

**Read-only commands after Gates A and B:**

```bash
gcloud run services describe bookourspace-api --region <approved-region> \
  --format='yaml(metadata.name,metadata.generation,spec.template.metadata,spec.traffic,status.conditions,status.latestReadyRevisionName,status.url)'
gcloud run revisions list --service bookourspace-api --region <approved-region> \
  --format='table(metadata.name,status.conditions[0].status,metadata.creationTimestamp)'
gcloud run revisions describe <approved-revision> --region <approved-region> \
  --format='yaml(metadata.name,spec.serviceAccountName,spec.containers[].env[].name,spec.containers[].env[].valueFrom.secretKeyRef.name,spec.containers[].env[].valueFrom.secretKeyRef.key,status.conditions)'
gcloud secrets describe bos-listings-database-url --format='yaml(name,createTime,labels,replication)'
```

Never use `gcloud secrets versions access`, and never request secret payloads. Redact image/private endpoint details as needed.  
**Pass:** deployed revision and secret reference match reviewed configuration, service is healthy, and no unexpected consumer uses the historical credential.  
**Blocked:** secret payload, runtime connection identity, or revision logs are required; those require separate approval and must remain unverified.

### 5. Backup, PITR, and restore

**Evidence required:** PITR enablement and retention, backup schedule/retention, Storage/Auth coverage, restore-point metadata, prior isolated restore evidence, RPO/RTO, and the identity used by backup jobs.

**Read-only procedure after Gate C:** inspect dashboard/API metadata or provider-supported CLI descriptions only. Use existing redacted backup manifests and restore reports. For repository evidence, inspect scripts without executing hosted paths: [`supabase/install_mumbai_migrations.sh`](/Users/aa/Downloads/bookourspace-react/supabase/install_mumbai_migrations.sh:208) and [`scripts/verify_backup_restore.sh`](/Users/aa/Downloads/bookourspace-react/scripts/verify_backup_restore.sh:1). Do not create a backup, download an archive, decrypt a snapshot, or restore anything.

**Pass:** owner can show encrypted recovery evidence, documented retention/RPO/RTO, and a separate administrative backup identity.  
**Blocked:** provider plan or account does not expose non-secret recovery metadata, or restore evidence requires a new restore operation.

### 6. GitHub Actions and CI/CD

**Evidence required:** all workflow files, repository/environment secret names (not values), deployment identities, migration jobs, protected environments, approvals, and recent deployment provenance.

**Read-only procedure after Gates B and D:** inspect the repository workflow tree and GitHub Actions metadata using read-only UI/API access. Locally, the known workflow is [` .github/workflows/ci.yml`](/Users/aa/Downloads/bookourspace-react/.github/workflows/ci.yml:1); it runs tests, local safety checks, lint, build, and secret scanning but does not show hosted migration execution. Query only secret names and workflow references, never secret values.

**Pass:** no hidden job uses the old database credential; migration identity is separate; production deployments require explicit approval and target checks.  
**Blocked:** inaccessible organization-level workflows, environment secrets, or external CI systems.

### 7. Supabase CLI and migration state

**Evidence required:** linked project ref, local CLI version, migration list/status, remote migration history, current CLI login-role metadata, and role TTL/disposition.

**Read-only procedure after Gates A and B:** from the repository, inspect non-secret local metadata and use only provider-supported read-only commands such as:

```bash
supabase status
supabase migration list --linked
supabase projects list
```

Do not run `supabase link`, `supabase db push`, `supabase db reset`, `supabase migration up`, or any command that requests/stores a database password. Do not infer hosted state from local `supabase status`. If `--linked` requires authentication or could target an ambiguous project, stop.  
**Pass:** linked ref exactly matches the owner-confirmed project, migration state is recorded without applying anything, and `cli_login_postgres` treatment is separately documented.  
**Blocked:** current CLI session, linked target, or role state cannot be inspected without credentials or write-capable access.

### 8. Flutter, React, Edge Functions, and external consumers

**Evidence required:** canonical Flutter repository/path, all React worktrees, Supabase functions and schedules, Cloud Run jobs, webhooks, integrations, and third-party systems; for each, only secret names/references and credential type.

**Read-only procedure after Gate D:** inspect repository source and deployment metadata. Known local paths include `/Users/aa/Downloads/bookourspace-react-capacitor` and the owner-unconfirmed Flutter-oriented candidates `/Users/aa/Downloads/bookmyspace (5)` and `/Users/aa/Downloads/bookmyspace (1)`. Confirm canonical ownership before treating either as production source. Search for variable names and secret references, not values. Inspect Edge Function manifests and schedule names only. Ask each system owner to attest whether it uses the database credential, Supabase API credentials, or an independent secret.

**Pass:** every consumer has an owner, credential type, secret reference, runtime, and migration dependency; no unknown external consumer remains.  
**Blocked:** third-party/cloud account access, secret payload inspection, or owner confirmation is missing.

## Acceptance criteria

The hosted evidence phase may be marked **VERIFIED FOR DECISION** only when:

- all four approval gates are explicitly recorded;
- all eight areas have evidence locations and no unresolved privileged consumer;
- hosted role/grant/membership/ownership metadata is complete and redacted;
- RLS/JWT behavior is supported by safe approved evidence, not documentation alone;
- pooler and application transaction assumptions are reconciled;
- Cloud Run revision and secret-reference mapping are known without payload access;
- backup/PITR and restore evidence are documented with a separate administrative identity;
- CI/CD and CLI migration identities are separate from the proposed application role;
- Flutter, React, Edge Function, scheduled, and external consumers have owners and status;
- no step caused writes, deployment, role changes, credential access, or customer-data exposure.

If any condition is absent, the result remains **NO-GO FOR LOGIN-ROLE CREATION OR CREDENTIAL INVALIDATION**.

## Go/No-Go decision framework

### GO to a separately approved role-design phase only if

All acceptance criteria pass, the owner approves the exact replacement-role scope, and the old credential remains valid during a staged migration plan. This is not authorization to create the role or rotate credentials.

### NO-GO if

Any role/grant dependency, pooler behavior, RLS assumption, backup requirement, deployed consumer, migration identity, or external consumer remains unknown; if a proposed check requires secret retrieval; if a target is not exactly the owner-confirmed project; or if any read-only interface would perform a write.

## Final stop condition

This document is a plan only. No hosted verification was executed. No database or infrastructure changes occurred, and no existing report or application file was modified.

