# BookOurSpace Phase 52C.20 — Identity Resolution
Date: 2026-12-01

## Status
**PARTIALLY RESOLVED.** The owner-selected Supabase ref is authenticated and independently identified, but production suitability and hosted security parity are not verified.

## Provider evidence
- Project ref: obkfgxjzlscungkhbyvq
- Name: React
- Organization: xmdplhsezwoxmoxkciow (Babu)
- Region: ap-south-1
- Status: ACTIVE_HEALTHY
- Database: PostgreSQL 17.11.0.011, GA
- Linked project: yes
- Command: supabase projects list, CLI 2.117.0, authenticated read-only inventory

## Repository guards
The guard treats obkfgxjzlscungkhbyvq as development/shared because it appears in development variables and designated development refs, while production requires BOS_PRODUCTION_SUPABASE_PROJECT_ID and a non-development ref. This is an intentional safety control, not stale metadata: local reports and deployment templates explicitly prevent a development target from being used as production.

## Not verified
Organization ownership authority, plan/limits, PITR and recovery, hosted migration ledger/schema, users/data, RLS, Storage policies, Edge Functions/secrets, Auth URLs/email configuration, and current production configuration.

## Safe remediation plan
1. Owner must explicitly approve shared-project production use after reviewing data isolation and recovery risk.
2. Obtain provider read-only metadata for database, Auth, Storage, Edge Functions, billing/plan and recovery.
3. Do not bypass the guard by relabeling the ref. If shared use is approved, implement a reviewed environment-policy change with regression tests and separate production secrets.
4. Keep hosted migrations, credential changes and deployment blocked until evidence and approvals exist.
