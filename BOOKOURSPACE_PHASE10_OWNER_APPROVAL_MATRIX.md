# Phase 10 Owner Approval Matrix

| ID | Exact decision | Evidence required | Rollback/containment | Status |
|---|---|---|---|---|
| F-01 | Apply the five-function search-path migration to `obkfgxjzlscungkhbyvq` | Project identity, migration ledger, backup evidence, pre/post `pg_proc`, app tests | Restore captured prior function configs | AWAITING OWNER APPROVAL |
| F-02 | Change/revoke a specific `SECURITY DEFINER` grant | Function body, caller map, signature-specific ACL, positive/negative tests | Restore exact prior ACL | BLOCKED BY EVIDENCE |
| R-01 | Add or retain any policy on the eight no-policy tables | Sensitivity, consumers, row predicate, cross-account tests | Drop only the newly approved policy | BLOCKED BY EVIDENCE |
| A-01 | Enable leaked-password protection | Owner/provider access and disposable Auth test plan | Provider-supported setting rollback if needed | AWAITING OWNER APPROVAL |
| E-01 | Relocate `pg_trgm` from `public` | Dependency graph, version/owner/grants, schema-qualified queries | Restore extension placement through provider-supported method | AWAITING OWNER APPROVAL |

Silence is not approval. `cli_login_postgres` remains `NOLOGIN`; no credential, role, deployment, or hosted database operation is included here.
