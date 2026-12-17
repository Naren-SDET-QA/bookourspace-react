# BookOurSpace Phase 29 — Go-Live Plan

Publication and deployment are outside this task. The following staged plan is the release-owner runbook.

| Stage | Entry criteria | Exit evidence | Owner / rollback |
|---|---|---|---|
| 1. Signed artifact | Approved keystore, CI secrets, all local gates green | Signed AAB, fingerprint, checksum, version review | Release engineer; discard artifact on mismatch |
| 2. Internal testing | Play app configured, tester access and legal inputs ready | Smoke tests for auth, discovery, booking, payments, AI fallback | QA/release; halt and remove track artifact on critical failure |
| 3. Closed testing | Internal exit criteria met, support and incident channels staffed | Device matrix, crash/error review, security sign-off | QA/security; rollback to prior test artifact |
| 4. Production approval | Production identity, RLS, backups, monitoring, rollback and incident gates verified | Signed release approval record | Product/security/operations; do not deploy without approval |
| 5. Controlled rollout | Approved production artifact and rollback owner on call | Staged rollout metrics and no-go thresholds | Operations; pause rollout on auth, payment, privacy or crash threshold |
| 6. Post-release monitoring | Rollout active with dashboards and alerts | 24/48-hour review, incident log, rollback decision | Operations/security; rollback on material regression |

Hard rollback conditions include authentication failure, cross-user data exposure, unauthorized booking/payment mutation, production Supabase target mismatch, material crash increase, or unresolved security incident.
