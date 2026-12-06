# Overlapping PostgreSQL Login Role Feasibility Audit

Date: 2026-11-29  
Scope: read-only repository and official-documentation review  
Hosted project: `obkfgxjzlscungkhbyvq`, `ap-south-1` (owner-confirmed shared Development/Production project)

## 1. Executive verdict

**CONDITIONALLY FEASIBLE — technical requirements are identified, but verification is incomplete.**

Supabase documents creation of separate PostgreSQL `LOGIN` users with passwords and grants, so an overlapping application login is a supported PostgreSQL pattern. That does not establish that this project can safely use one: the affected role's current attributes and grants, pooler username format, RLS behavior, Cloud Run revision, backup consumer, CI/CD consumers, and external copies have not been verified. No hosted connection, authentication attempt, SQL query, role operation, migration, or credential access was performed.

Strategy A must remain a conditional recommendation. The old credential must remain valid until every confirmed and unresolved consumer has migrated and passed verification. If a separate login role cannot be created or cannot reproduce the required access, use the separately documented immediate-reset strategy with an approved maintenance window; do not treat a password reset as reversible.

## 2. Affected credential and role

| Item | Finding | Status |
|---|---|---|
| Credential type | PostgreSQL-equivalent database connection credential, not a Supabase browser publishable/anon key | Confirmed by incident evidence |
| Role | Historical evidence identifies the `postgres` role; `cli_login_postgres` is a separate Supabase CLI temporary login role | Historical; current state NOT VERIFIED |
| Current password validity | Not tested and not inferable from timestamps or filenames | NOT VERIFIED |
| Current role attributes/grants | No authorized role query was made | NOT VERIFIED |
| Production identity | Owner identified the one shared project as both Development and Production | Confirmed by owner; no hosted access performed |

The application connection reference is `BOS_LISTINGS_DATABASE_URL` in [`src/server/venueBookingRepository.ts`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:29). Cloud Run injects that value from Secret Manager secret `bos-listings-database-url` in [`deploy/cloudrun/service.yaml`](/Users/aa/Downloads/bookourspace-react/deploy/cloudrun/service.yaml:80). Historical backup, local, CLI, CI/CD, and Keychain consumers are recorded in [`docs/security/PRODUCTION_CREDENTIAL_INCIDENT_REASSESSMENT.md`](/Users/aa/Downloads/bookourspace-react/docs/security/PRODUCTION_CREDENTIAL_INCIDENT_REASSESSMENT.md:54).

## 3. Consumer and privilege map

### Confirmed repository references

- Cloud Run application runtime: `BOS_LISTINGS_DATABASE_URL` from `bos-listings-database-url`; deployed revision and secret payload/version are not verified.
- Local application/server: `BOS_LISTINGS_DATABASE_URL`; the local development script deliberately uses a loopback `postgres` connection in [`scripts/dev-with-stays-db.sh`](/Users/aa/Downloads/bookourspace-react/scripts/dev-with-stays-db.sh:105).
- Development and historical hosted variables: `BOS_DEV_DATABASE_URL`, `BOS_HOSTED_DATABASE_URL`, and `BOS_MUMBAI_DATABASE_URL`.
- Backup tooling: `BOS_BACKUP_DATABASE_URL`, `BOS_PRODUCTION_DATABASE_URL`, and the documented Keychain references. Current target and credential are not verified.
- Supabase CLI: historical `cli_login_postgres` is a provider/CLI login role, not proof that an application replacement role can or should replace it.

### Unresolved consumers

CI/CD secret versions, deployed Cloud Run revisions, external processes, backup jobs, Keychain payloads, current CLI linked targets, and any other worktrees remain unresolved. These must be inventoried before invalidation.

### Runtime versus administration

The server explicitly connects with a database URL, begins a transaction, sets `LOCAL ROLE authenticated` or `anon`, and sets request JWT claim settings before RLS-protected operations ([`src/server/venueBookingRepository.ts`](/Users/aa/Downloads/bookourspace-react/src/server/venueBookingRepository.ts:46)). Therefore a replacement login must be able to connect and must be permitted to assume the roles used by this server path, or the application design must be changed and separately reviewed. A login role is not automatically equivalent to `postgres`, `service_role`, `authenticated`, or `anon`.

Migrations, backups, ownership-dependent DDL, Supabase CLI operations, and administrative recovery are separate consumers. They should retain separately controlled administrative access rather than receive the application's broad owner/superuser privileges.

## 4. Compatibility requirements

The following are required for Strategy A and are not currently proven for the hosted project:

1. **Login and connection:** replacement role has `LOGIN`, a securely managed password, `CONNECT` to the database, and a connection string accepted by the chosen direct or Supabase pooler endpoint. If the pooler requires a project-qualified username, its exact syntax and behavior must be verified for this project; it must not be guessed.
2. **Schema access:** `USAGE` on every schema used by the runtime, including `public` and any application/private schemas actually queried.
3. **Table access:** exact `SELECT`, `INSERT`, `UPDATE`, and `DELETE` grants required by the server's query and RPC paths. Broad grants must not be substituted for an inventory.
4. **Sequences and generated values:** required sequence `USAGE`/`SELECT` privileges for inserts that use serial or identity-backed values.
5. **Functions:** `EXECUTE` on required functions, including booking and helper RPCs. `SECURITY DEFINER` functions must retain safe ownership and `search_path` behavior; granting execute on every function is unsafe.
6. **RLS and role identity:** policies commonly target `anon`, `authenticated`, or `service_role` and inspect `auth.uid()`/JWT claims. The replacement login must reproduce the intended execution path without bypassing RLS. The repository's local setup creates these nologin roles and grants `auth.uid()`/`auth.role()` execution in [`scripts/dev-with-stays-db.sh`](/Users/aa/Downloads/bookourspace-react/scripts/dev-with-stays-db.sh:41), but that is local test scaffolding, not hosted proof.
7. **Membership and inheritance:** any membership needed for `SET ROLE`, inherited grants, or application execution must be explicitly reviewed. Membership must not accidentally grant administrative access.
8. **Ownership:** migration DDL, `ALTER TABLE`, extension management, ownership changes, and some backup operations may require object ownership or elevated roles. These are not application-runtime requirements and must remain on a separate administrative path.
9. **Future objects:** `ALTER DEFAULT PRIVILEGES` must be assessed for each object-creating owner. Existing grants do not automatically cover future tables, sequences, functions, or schemas.
10. **Non-database consumers:** Cloud Run, backup tooling, CI/CD, local tools, and any external process must each migrate independently and be verified before the old credential is invalidated.

Repository evidence shows explicit privilege hardening and default-privilege review, including `SECURITY DEFINER` functions and role-specific grants in [`supabase/schema_and_rls.sql`](/Users/aa/Downloads/bookourspace-react/supabase/schema_and_rls.sql:324), [`supabase/tests/ownership_and_privileges_test.sql`](/Users/aa/Downloads/bookourspace-react/supabase/tests/ownership_and_privileges_test.sql:247), and [`DEV_DEFAULT_PRIVILEGE_REMEDIATION_PROPOSAL.md`](/Users/aa/Downloads/bookourspace-react/DEV_DEFAULT_PRIVILEGE_REMEDIATION_PROPOSAL.md:1). This makes privilege cloning a material review task, not a password-only substitution.

## 5. Provider constraints and documented facts

The official [Supabase Postgres roles documentation](https://supabase.com/docs/guides/database/postgres/roles) documents PostgreSQL roles/users, `LOGIN` roles with passwords, per-service users, and grants. It also distinguishes the project database password (the `postgres` role password) from separately created users and warns that externally hardcoded username/password consumers require manual updates.

The official [Supabase connection documentation](https://supabase.com/docs/guides/database/connecting-to-postgres) describes direct and pooler connection paths, but the exact custom-role pooler behavior for this project requires verification. The [Supabase troubleshooting guidance](https://supabase.com/kb/troubleshooting/fatal-password-authentication-failed) confirms custom `LOGIN` roles are supported while documenting possible password-authentication issues through shared poolers. These documents support feasibility in principle; they do not prove project-specific privileges, pooler compatibility, RLS behavior, or operational ownership.

`cli_login_postgres` must be treated separately. Supabase local/hosted-project documentation describes CLI temporary login roles for CLI operations; that role's historical presence does not establish that it is the application's credential, nor that it should be removed as part of application-role rotation.

## 6. Required local verification plan (not executed)

Use a uniquely named disposable local Supabase stack only. Do not use the shared hosted project, hosted credentials, or the production project reference.

1. Record the clean baseline of Docker resources and disk space; start one isolated local stack with generated ownership labels.
2. Create a synthetic replacement `LOGIN` role locally, with a test-only password, and grant only the minimum database, schema, table, sequence, and function privileges derived from the application query inventory. Do not copy `SUPERUSER`, `CREATEDB`, `CREATEROLE`, `BYPASSRLS`, or object ownership.
3. Test direct and pooler-like connection paths supported by the local stack. Confirm the exact username/database/SSL behavior that production configuration would require, without contacting hosted Supabase.
4. Run representative anonymous, authenticated customer, provider, and administrative server operations. Verify the application sets claims and `SET LOCAL ROLE` as expected and that RLS allows intended rows while denying cross-tenant reads/writes.
5. Test representative inserts using generated IDs, sequence-backed values, RPC calls, `SECURITY DEFINER` functions, and storage/media metadata paths. Verify unauthorized operations remain denied.
6. Test a read-only backup/dump consumer locally with the proposed role. Record any catalog, sequence, schema, large-object, or ownership privileges it requires. Keep restore/admin operations on a separate local admin role.
7. Run migration/admin operations with the separate migration role and confirm the replacement application role cannot perform them.
8. Test future-object behavior by creating representative objects under each relevant owner and checking default privileges. Do not infer this from current grants.
9. Test Cloud Run-equivalent startup locally with a synthetic replacement connection string and confirm startup, health checks, reconnects, and rollback to the old synthetic credential while both exist.
10. Verify the disposable stack's owned resources are cleaned up and unrelated Docker resources are unchanged.

This plan is not evidence of execution. No local role was created and no migrations were run for this audit.

## 7. Hosted verification required before approval

An owner-approved, separately logged verification window must establish, without exposing secret values:

- exact current role name, `LOGIN`, inheritance, memberships, ownership, superuser/bypass-RLS and relevant grants;
- whether a second login role may be created and whether the chosen direct/pooler endpoint accepts it;
- required grants/default privileges for current and future application objects;
- RLS and RPC behavior for representative customer/provider/admin operations;
- Cloud Run secret version and revision consumers;
- backup tooling and restore prerequisites;
- CI/CD, CLI, Keychain, worktree, and external consumer inventory;
- a tested encrypted backup and recovery path before any invalidation.

Hosted verification must be performed only after explicit approval and with synthetic or read-only checks wherever possible. This audit does not authorize it.

## 8. Owner approvals and decision gate

Before any execution, the owner must approve: the exact project and role target; Strategy A role creation; privilege scope; pooler path; Cloud Run/backup/CI/CD/local migration order; maintenance and monitoring window; backup/restore evidence; treatment of `cli_login_postgres`; snapshot containment; and the explicit invalidation point.

**Decision:** Strategy A is conditionally feasible and is the preferred path only if local verification passes and authorized hosted checks confirm the same requirements. Until then, the runbook remains **not ready for execution**. No credential rotation, reset, revocation, role creation, hosted access, or infrastructure change was performed.

## 9. Evidence limitations

- Local Auth, Storage, and Realtime isolation evidence (43/43 functional assertions, safety contract separately) proves isolated local-stack behavior only; it does not prove hosted database role compatibility.
- Repository SQL shows policy and privilege design, but not the current hosted catalog state.
- Historical incident evidence is not current credential-validity evidence.
- No secret values, Secret Manager payloads, Keychain payloads, hosted role metadata, pooler authentication, Cloud Run revisions, CI/CD secret versions, or backup connection were accessed.

