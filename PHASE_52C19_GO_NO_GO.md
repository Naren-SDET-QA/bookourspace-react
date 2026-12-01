# PHASE 52C.19 — GO / NO-GO

Date: 2026-12-01 (UTC)
Architecture decision: **accepted**. Hosted `obkfgxjzlscungkhbyvq` is production. Local Mac is development. No second project created. No extra subscription charged.

## Verdict: **NO-GO for customer launch**

The conversion of *identity* (this project is production; local is development) is in place. The conversion of *readiness* is not. Opening this project to customers now would expose an incomplete schema, leftover test identities, no PITR, and no verified API deploy.

## Gates

| Gate | Result | Notes |
|---|---|---|
| No second Supabase project | PASS | |
| Existing project ID preserved | PASS | `obkfgxjzlscungkhbyvq` |
| Local isolated from production | PASS | `.env.local` loopback; tests strip hosted URLs; production ref cannot be a dev allowlist |
| Migration ledger reconciled | PASS (audit) / **NO-GO (apply)** | 47 missing, 3 hosted-only — not two pending |
| Pending migrations resolved | **NO-GO** | Gap is 47 files plus hosted-only drift |
| RLS | PASS | 92/92 public tables |
| Storage buckets non-public | PASS | 3 buckets |
| Edge Functions | PASS (none) | |
| LOGIN role expired | PASS | |
| LOGIN role dropped | **FAIL / BLOCKED** | Privilege |
| Credential rotation complete | **PARTIAL** | Local isolation done; hosted DB/API/OAuth/Razorpay live not rotated |
| Backup | PASS (daily WAL-G) | |
| PITR | **ABSENT** | Do not assume PITR. Addon not enabled (cost) |
| Fresh encrypted dump this phase | **NOT TAKEN** | |
| Isolated restore rehearsal this phase | **NOT RUN** | Historical 2026-11-08 restore exists |
| Cloud Run `bookourspace-api` | **BLOCKED** | GCP project unidentified; APIs not enabled |
| Payments sandbox/live | **BLOCKED** | No production API URL |
| Legal pages | **NO-GO** | Draft copy |
| Test data cleanup | **OPEN** | 8 Auth users, 1 media test asset, 1 `@bookourspace.local` user |
| Full regression this phase | **PARTIAL** | `tsc --noEmit` PASS; `npm test` 895/895 PASS (disposable Postgres, 128 migrations); `vite build` PASS; Playwright and `build:production` not run |

## Plan limitation (must not be papered over)

The organization is on **Pro**. Daily physical backups exist. **PITR is off.** Enabling PITR is a paid addon (~$100/month for 7-day). This phase did not change the plan. Recovery is daily-backup restore, not point-in-time.

The Pro plan can host production **if** the owner accepts daily (not PITR) recovery, the 47-file schema gap is applied only after backup + review, test users are cleaned up, and Cloud Run is verified on the real GCP project. Those are remaining launch blockers, not reasons to buy a second Supabase project.

## Required owner actions before GO

1. Confirm Super Admin and decide the fate of the other seven Auth users.
2. Approve a backup-then-apply plan for the real 47-file gap; check the three hosted-only versions into git first.
3. Drop `cli_login_postgres` as `supabase_admin`.
4. Rotate hosted DB password + secret keys + OAuth/Razorpay if those were ever exposed; update Keychain and Secret Manager.
5. Sign in with the GCP account that owns `bookourspace-api` / `asia-south1`. Do not enable Cloud Run on BookMySpace projects.
6. Complete legal copy.
7. Start local Supabase on free ports (55422 is currently occupied) and replace the placeholder publishable key.
8. Re-run full `npm test`, Playwright, `tsc`, and Vite build against local services.
