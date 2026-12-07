# Phase 14 — Owner Approval Matrix

| Area | Decision required | Evidence before approval | Status |
|---|---|---|---|
| Supabase security | Approve reviewed hosted migrations/Auth remediation | SQL review, backup/recovery evidence, maintenance window | REQUIRED |
| Credentials | Approve any rotation or hosted secret change | Complete consumer inventory and rollback plan | REQUIRED |
| GoDaddy | Confirm product, domain, DNS, SSL and deployment path | Console screenshots/metadata without secrets | REQUIRED |
| Android | Approve signing and Play release process | Keystore custody, package ownership, release checklist | REQUIRED |
| iOS | Approve Apple signing and App Store process | Team, provisioning, privacy and archive evidence | REQUIRED |
| OAuth/payment | Approve provider sandbox/live verification | Redirect, webhook, signature and idempotency evidence | REQUIRED |
| Recovery | Approve disposable restore rehearsal | Backup/PITR and isolated target evidence | REQUIRED |

No approval is inferred from prior planning documents. No hosted or external action was taken.

