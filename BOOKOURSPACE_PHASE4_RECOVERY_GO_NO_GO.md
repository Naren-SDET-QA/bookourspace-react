# BookOurSpace Phase 4 — Recovery GO / NO-GO

## Decision

**RECOVERY READINESS: BLOCKED.**

The repository can support a local/disposable verification rehearsal, but hosted recovery cannot be declared ready without provider backup/PITR evidence and an approved isolated target.

## GO for rehearsal only when all are true

- Latest backup/PITR point and retention are documented by the owner/provider.
- PostgreSQL 17.11 restore compatibility is confirmed for the selected method.
- Isolated target, permissions, cost and data handling are approved.
- Source baseline and migration/RLS/storage/Auth inventories are captured.
- RPO/RTO measurement criteria and acceptance owner are named.
- No source write, migration, role operation or credential rotation is required.

## NO-GO conditions

- Restore point, retention or PITR status is unknown.
- Restore target would be the shared project.
- Credentials, secrets or suspect-role access would be required.
- Provider procedure or PostgreSQL version compatibility is unclear.
- Backup artifact integrity/encryption cannot be validated.
- Owner has not approved cost, data handling and disposal.

## Immediate safe actions

- Request/read provider backup and PITR metadata through the approved Dashboard/Support channel.
- Preserve the existing local harness and reports.
- Record an owner decision on target, RPO/RTO objectives and rehearsal scope.

## Prohibited

Do not initiate restore, clone, backup export, PITR or backup-setting changes; do not apply migrations; do not change roles or credentials; do not use the passwordless CLI database path; keep `cli_login_postgres` NOLOGIN.

