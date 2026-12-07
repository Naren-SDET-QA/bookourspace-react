# BOOKOURSPACE AGENT 2 — Local PostgreSQL / Supabase test report

Date: 2026-11-30  
HEAD: `6c3fb058f53908ec2f6a6f45c0f5e0b3d36940e0`  
Harness: `bash supabase/tests/run_local_validation.sh`  
**Never connected to hosted Mumbai or production.**

**Verdict: PASS on disposable PostgreSQL 17.11. Schema, RLS, triggers, functions, and concurrency checks green.**

---

## 1. Harness

Throwaway Homebrew cluster created by `run_local_validation.sh`:

- Server: `PostgreSQL 17.11 (Homebrew) on aarch64-apple-darwin25.6.0`
- Database: `bos_dev` (dropped if present, recreated)
- Supabase-compatible stubs (roles `anon`, `authenticated`, `service_role`, `supabase_auth_admin`, schemas `auth`/`storage`/`private`, etc.)
- Baseline `supabase/schema_and_rls.sql` then all **86** files in filename order
- Fault-injection reapply of selected later migrations
- SQL suites + Node HTTP integration against **loopback only**
- Cluster torn down with the work directory (`/var/folders/…/bos-local-validation.86yfF2/`)

Connection string is local Unix/TCP invented by the script. `BOS_LISTINGS_DATABASE_URL` for production / Mumbai was not used.

---

## 2. Versions and dependencies

| Item | Evidence |
|---|---|
| PostgreSQL | 17.11 Homebrew (matches hosted Mumbai PG 17.11 from prior read-only compares) |
| Node | v26.7.0 |
| npm | 11.19.0 |
| `pg` | ^8.23.1 |
| Manifest | baseline + 86, unique versions, sha256 match |
| History selftest | `BOS_HISTORY_SELFTEST=1` MATCH + drift of `20990101000000` **PASS** (no hosted access) |

---

## 3. Apply result

- Baseline: 14 tables
- All 86 migrations applied, including `20261129100000_application_session_revocations.sql` and `20261130120000_advertisement_campaigns.sql`
- Public tables after chain: **94**
- Fault-injection PASS for media byte validation, published-listing visibility, profile media/account closure, stay discovery filters, restore pg/hostel property type

---

## 4. RLS, triggers, functions (selected)

| Suite | Result |
|---|---|
| Distributed API rate limiter privileges + atomic + concurrent | PASS (service_role execute; anon/authenticated denied; allowed=1 denied=1) |
| Stay inventory / holds / confirm / module flags / admin atomic inventory | functional **64 PASS / 0 FAIL** |
| Stay owner onboarding Super Admin approval | PASS |
| Provider contact (consent, unpublished hide, module disable) | **25 PASS** |
| Farm & Village listing authorization | **10 PASS** |
| Provider registration cannot self-approve | **2 PASS** |
| Classes batch/enrollment SQL | **26 PASS** (online payment refused without provider; 48h cancel quote; closed account blocked) |
| Profile privacy + SECURITY DEFINER grants | **10 PASS** |
| Hosted security-advisor / definer assertions | **8 PASS** |
| Public RPC exposure + payment-ledger immutability | **30 PASS** |
| Super Admin role management | **12 PASS** |
| Owner-only bootstrap | **6 PASS** |
| Media finalization / anon published reads | **20 PASS** |
| Account closure: PII scrub, session revoke, payment retention | PASS |
| Live Edit HTTP + SQL negatives | Node **20 PASS** |
| Venue booking concurrency / quote / cancel | Node **1 PASS** |
| Provider listing HTTP | Node **14 PASS** |
| Classes HTTP enroll → cancel | Node **1 PASS** |
| Two-guest stay concurrency | session A hold 2 units; session B `SEAT_TAKEN_BY_ANOTHER_GUEST`; no double booking |

Script verdict:

```
ALL CHECKS PASSED (functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1, no double booking)
```

Exit code **0**. Duration ~27s after a warm machine (this run).

---

## 5. Integration tests added or exercised this session

Existing harness already covers inventory, RLS, and money RPCs. Agent 2 added **Node** tests that do not touch hosted:

- `tests/pg-razorpay-ready.test.mjs` — live PG Razorpay requires webhook secret
- `tests/legal-pages.test.mjs` — refund policy + public HTML routes
- `tests/transactional-email.test.mjs` — fail-closed SMTP/Resend + templates

Run with `npx tsx --test`: **13 pass / 0 fail**.

---

## 6. Limits

- Local superuser pools can hide missing `SET LOCAL ROLE service_role` (fixed in `serviceCommerceApi.ts` this session; hosted restricted roles still need a hosted check after apply).
- India location 125k seed is not part of this harness.
- Hosted two-account RLS is still UNVERIFIED.
- Harness is not a substitute for PITR.

---

## 7. Safety

No production DSN. No Mumbai URL. Cluster destroyed at end of script.
