# BookOurSpace Phase 11 Owner Approval Matrix

| ID | Exact operation/target | Evidence and risk | Rollback/recovery | Status |
|---|---|---|---|---|
| SUP-01 | Apply pinned search-path migration to Supabase `obkfgxjzlscungkhbyvq` | Current project identity, migration parity and backup prerequisite; risk is function incompatibility | Restore captured prior function configs | AWAITING OWNER APPROVAL |
| SUP-02 | Change specific SECURITY DEFINER ACL/body for named functions only | Function caller/body/data review and negative tests; risk is broken booking or privilege exposure | Restore exact ACL/body | BLOCKED BY EVIDENCE |
| SUP-03 | Add any RLS policy to named table only | Data sensitivity and row predicate evidence; risk is cross-user data disclosure | Drop newly approved policy | BLOCKED BY EVIDENCE |
| AUTH-01 | Enable leaked-password protection | Provider Auth access and disposable test plan | Provider-supported rollback | AWAITING OWNER APPROVAL |
| EXT-01 | Relocate `pg_trgm` from `public` | Dependency/schema/owner/grant evidence | Provider-supported restoration | AWAITING OWNER APPROVAL |
| CRED-01 | Rotate/revoke affected credential | Complete consumer/revision/version inventory | Coordinated rollback/containment | BLOCKED BY EVIDENCE |
| CLI-01 | Permanently clean CLI login role | Supabase Support procedure and exact scope | Provider recovery path | AWAITING OWNER APPROVAL |
| REC-01 | Run isolated restore rehearsal | Backup/PITR point, target and maintenance approval | Dispose isolated target | AWAITING OWNER APPROVAL |
| OAUTH-01 | Change Google OAuth settings | Client/allowlist owner and environment mapping | Restore prior allowlists | AWAITING OWNER APPROVAL |
| PAY-01 | Configure Razorpay sandbox/webhook | Sandbox account and endpoint evidence | Remove sandbox binding | AWAITING OWNER APPROVAL |
| GCP-01 | Inspect or change deployment/IAM/secrets | Authoritative GCP project and read-only access | Provider rollback | BLOCKED BY EVIDENCE |
| MIG-01 | Apply pending hosted migrations | Ledger parity, backup and owner approval | Migration-specific recovery | AWAITING OWNER APPROVAL |

Each approval is independent. No hosted operation was executed.
