# Phase 15 — Owner Approval Matrix

| Blocker | Required action | Responsible owner | Evidence required | External access | Explicit approval |
|---|---|---|---|---|---|
| Supabase security | Review/apply hosted SQL/Auth/security remediation | Supabase/DB owner | Backup, SQL review, rollback and post-checks | Yes | Yes |
| Supabase recovery | Perform isolated restore rehearsal | DBA/provider owner | PITR/backup and disposable target | Yes | Yes |
| GoDaddy | Confirm hosting, DNS, SSL and deployment | Web owner | Redacted console metadata and rollback plan | Yes | Yes |
| Android | Sign and upload release AAB | Android owner | Keystore custody, Play package and store checklist | Yes | Yes |
| iOS | Sign/archive/upload release | iOS owner | Apple team, provisioning and privacy checklist | Yes | Yes |
| OAuth/payment | Provider sandbox/live verification | Provider owners | Redirect/webhook/signature/idempotency evidence | Yes | Yes |
| Credentials | Any secret creation/rotation/revocation | Security owner | Consumer inventory and rollback | Yes | Yes |

No prior report is treated as consent for these actions.

