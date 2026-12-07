# BookOurSpace Phase 6D — Approval Matrix

| Activity | Responsible owner | Access required | Evidence allowed | Approval status |
|---|---|---|---|---|
| Supabase credential metadata | Supabase/project owner | project read/audit or Support | name/version/status/timestamps only | OWNER APPROVAL REQUIRED |
| Supabase Edge Function inventory | Supabase owner | function/config read access | names and secret references only | OWNER APPROVAL REQUIRED |
| Cloud Run revision inventory | DevOps | GCP viewer/run.viewer | revision/image/traffic metadata | OWNER APPROVAL REQUIRED |
| Secret Manager/IAM inventory | DevOps/security | secret metadata + IAM viewer | names, version state, bindings; no payload | OWNER APPROVAL REQUIRED |
| CI/CD secret binding inventory | repository/DevOps owner | repo/environment read access | names, workflow references and redacted logs | OWNER APPROVAL REQUIRED |
| Flutter/native inventory | mobile owner | CI/build configuration read access | variable names/classification | OWNER APPROVAL REQUIRED |
| External/backup inventory | security/data owner | approved vendor/password-manager metadata access | consumer/owner/name/version metadata | OWNER APPROVAL REQUIRED |
| Evidence reconciliation | security owner | access to redacted evidence | completeness decision only | OWNER APPROVAL REQUIRED |
| Credential replacement | project/security owner | provider write + secret manager write | no payload in reports | NOT AUTHORIZED |
| Consumer update/deployment | DevOps/app owners | deployment/write access | post-change health evidence | NOT AUTHORIZED |
| Old credential invalidation | provider/security owner | provider write | status/rejection evidence | NOT AUTHORIZED |

## Safety conditions

Read-only evidence collection must not use `cli_login_postgres`, passwordless CLI database commands, secret access APIs, deployment commands, migrations or role operations. `cli_login_postgres` remains NOLOGIN.

## Current verdict

All hosted evidence items are either **OWNER APPROVAL REQUIRED** for collection or **BLOCKED** by unavailable access. No rotation approval is implied. SR-001, SR-002 and SR-003 remain separate decisions.

