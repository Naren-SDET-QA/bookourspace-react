# PHASE 52C.19 — Master readiness tracker (update)

Date: 2026-12-01
Supersedes stale “86 files / two pending” and “dedicated second Supabase project” instructions.

| ID | Item | Status |
|---|---|---|
| ENV-01 | Hosted `obkfgxjzlscungkhbyvq` designated production | **DONE** |
| ENV-02 | Local Mac PostgreSQL/React designated development | **DONE** |
| ENV-03 | No second Supabase project | **DONE** |
| ENV-04 | `.env.local` uses local services | **DONE** (client key placeholder; Auth stack not started) |
| MIG-01 | Reconcile local vs hosted ledger | **DONE** — 128 local / 85 hosted / 47 missing / 3 hosted-only |
| MIG-02 | Resolve two pending migrations | **SUPERSEDED** — gap is 47 files, not two |
| MIG-03 | Apply hosted migrations | **NO-GO** until backup + hosted-only files are in git |
| SEC-01 | RLS 100% on public tables | **PASS** (92/92) |
| SEC-02 | Storage not public | **PASS** |
| SEC-03 | LOGIN `cli_login_postgres` expiry | **PASS** (expired 2026-11-29) |
| SEC-04 | LOGIN role dropped | **BLOCKED** |
| SEC-05 | Hosted credential rotation | **OPEN** (owner dashboard) |
| BAK-01 | Daily WAL-G backups | **PASS** |
| BAK-02 | PITR | **ABSENT** (not purchased) |
| BAK-03 | Fresh dump + restore drill this phase | **OPEN** |
| DATA-01 | Test user / media cleanup | **OPEN** (8 users, 1 test asset) |
| DEP-01 | Identify GCP project for `bookourspace-api` | **BLOCKED** |
| DEP-02 | Deploy / HTTPS / Secret Manager | **BLOCKED** |
| APP-01 | Legal pages | **DRAFT** |
| APP-02 | Payments on production | **BLOCKED** (no API URL) |
| TEST-01 | Config/separation unit tests | **PASS** |
| TEST-02 | Full npm / Playwright / tsc / Vite | **IN PROGRESS / PARTIAL** |
| GIT-01 | Preserve dirty work; no reset/force-push | **IN FORCE** |

Launch: **NO-GO**.
