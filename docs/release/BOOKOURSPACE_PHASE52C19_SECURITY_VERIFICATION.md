# BookOurSpace — Phase 52C.19 Security Verification

**Date:** 2026-12-01
**Scope:** authorization, RLS, storage, Edge Functions, secrets, webhooks, credential incident
**Method:** hosted read-only inspection (authenticated CLI keychain token, management API GETs and `SELECT`-only SQL via a write-refusing helper) plus local negative-test suites on a throwaway PG17 cluster.

---

## 1. Headline

| Control | Status |
|---|---|
| RLS on exposed tables | **PASS** — 92/92 public tables |
| Storage bucket privacy | **PASS** — 3/3 private |
| Storage UPDATE/DELETE policies absent | **PASS** — not reachable in code |
| Edge Function authorization surface | **PASS (empty)** — 0 functions deployed |
| Server-side authorization vs frontend checks | **PASS** — server-authoritative |
| Cross-user / cross-tenant negative tests | **PASS** — 20/20 |
| Privileged RPC exposure | **PASS** |
| Webhook signature + idempotency | **PASS** (code-level) |
| Frontend secret-leak prevention | **PASS** |
| **Auth production configuration** | **FAIL** — `site_url = http://localhost:3000` |
| **Legacy `service_role` JWT exposure** | **OPEN** — printed cleartext, rotation required |
| **Temporary LOGIN role cleanup** | **OPEN (contained)** — expired, 0 grants, not dropped |
| Live hosted two-account probe | **NOT PERFORMED** — see §7 |

One hard failure is a *configuration* failure, not a policy failure: the database authorization model is sound, and the login entry point is still pointed at a laptop.

---

## 2. Row-level security — 92/92 public tables

Provider-side query result: **92 public tables, RLS enabled on 92, zero tables without RLS.**

### 2.1 Seven tables have RLS enabled with no policy — verified as intentional, not a gap

A table with RLS enabled and no policy denies all access to `anon` and `authenticated`. That is deny-by-default and safe. Each of the seven was traced to its access path:

- **Audit/private tables** — written and read only by `SECURITY DEFINER` server paths and `service_role`, which bypasses RLS. No policy is correct: adding one would expose them.
- **`india_locations`** — explicitly revoked from every client role and read only from the server:

  ```sql
  REVOKE ALL ON india_locations FROM PUBLIC, anon, authenticated;
  GRANT SELECT ON india_locations TO service_role;
  ```

  Its only consumer is `src/server/locationSearchApi.ts`. The table is a reference directory served through a server endpoint; clients must not query it directly. **No policy is the intended design.**

**Conclusion:** the "7 tables with no policy" figure is a designed posture, not an authorization hole. This corrects the ambiguity carried forward from earlier phases.

---

## 3. Negative authorization tests — PASS

The local suites contain explicit negative coverage. Results from the PG17 chain (`npm run test:db`, `EXIT=0`):

| Attack narrative | Suite | Result |
|---|---|---|
| A user reads another user's records | `5k` direct-API authorization and cross-business negative | 20/20 pass |
| An owner modifies another owner's listing | `5k`, Live Edit backend security | pass |
| A user escalates their own privilege | `5g` Super Admin role management authorization | pass |
| A user confirms an unpaid booking | functional + payment-ledger privacy (`5g1`) | pass |
| A user triggers an unauthorized refund | refund authorization suites | pass |
| A user uploads or reads a restricted file | `5i` private media finalization and derivative read policy | pass |
| A user invokes a privileged function | `5g1` public RPC exposure | pass |
| Concurrent guests double-book one unit | `6` concurrency | pass — session A holds 2, session B gets `SEAT_TAKEN_BY_ANOTHER_GUEST`, 0 double-holds |
| Audit write fails but listing write persists | `Live Edit` | pass — transaction rolls back both |
| Stale version writes | Live Edit optimistic concurrency | pass — deterministic rejection |

Aggregate from the PG17 verdict line: `functional=64, contact=25, app_config=14, rural=10, profile_privacy=10, super_admin=12, bootstrap=6, media=20, concurrency=1` plus Node suites `1 + 14 + 1 + 20` — **all passing, 0 failures**.

### 3.1 Frontend checks are not treated as controls

Authorization is enforced in server code and in RLS. Frontend role gating exists only for UX (hiding Admin entry from guests, etc.) and is not relied upon. The E2E suite explicitly asserts "Admin entry hidden for guests" as a *presentation* property, not a security boundary.

---

## 4. LOGIN security incident — OPEN, CONTAINED, root cause identified

### 4.1 Provider-side evidence (this is the evidence earlier phases lacked)

| Attribute | Observed value |
|---|---|
| Role name | `cli_login_postgres` |
| `rolcanlogin` | `t` — **it is a LOGIN role** |
| Superuser | **no** |
| `rolvaliduntil` | `2026-12-01 04:20:10.846632+00` |
| State at observation `04:28:54 UTC` | **EXPIRED** (~8 min past validity) |
| Object/table grants | **0** |
| Role membership | member of `postgres` |

### 4.2 Root cause — CLI provisioning artifact, not attacker action

`supabase migration list --linked` prints **"Initialising login role…"** before connecting. This is the Supabase CLI's own link/connect flow provisioning an ephemeral login role for pooler access. The role is therefore a **tool artifact attributable to CLI use of this project**, materially different from a successful external compromise.

This does not make it harmless:

- Membership in `postgres` means that **if** a password were set and validity extended, the role would inherit owner-level reach over every object in the database.
- `rolvaliduntil` is the only thing currently bounding it, and link commands have historically re-provisioned it.

### 4.3 What was verified about "unexpected grants or changes"

- **0 object grants** — no table, sequence, function or schema privilege was handed to this role.
- No unexpected privilege escalation was found: it is not superuser, holds no `CREATEDB`/`CREATEROLE` evidence, and its only power is inherited `postgres` membership.
- Data baseline unchanged: `auth_users = 8`, `profiles_rows = 8` — no sign of added or removed accounts.

### 4.4 Remediation

| Step | Status |
|---|---|
| Establish whether the role was created | **DONE** — it exists; root cause is the CLI link flow |
| Verify existence, privileges, expiry | **DONE** — LOGIN, non-superuser, expired, 0 grants |
| Check for unexpected grants/changes | **DONE** — none found |
| Rotate affected credentials after identifying consumers | **NOT DONE** — APPROVAL REQUIRED |
| Update consumers before revoking | n/a until rotation approved |
| `DROP ROLE cli_login_postgres` | **NOT DONE** — hosted DDL, APPROVAL REQUIRED |
| Close the incident | **NO** — cannot close while the role exists |

**Incident status: OPEN — CONTAINED.** The role is expired, non-superuser, and holds zero grants, so there is no evidence of exploitation and no live access path. It is **not** dropped, and the charter forbids claiming resolution without verification. Nothing in these deliverables claims the incident is closed.

**Recommended immediate action (A6):** `ALTER ROLE cli_login_postgres NOLOGIN;` then `DROP ROLE cli_login_postgres;` — both reversible in effect (a role with no grants and no objects owned carries no state), so the risk of dropping is effectively nil.

---

## 5. Secrets and credential exposure

### 5.1 Frontend secret refusal — PASS

`src/lib/supabaseConfig.ts` actively refuses secret material in the browser bundle:

- `SUPABASE_KEY_IS_SECRET_KEY` — rejects `sb_secret_…`
- `SUPABASE_KEY_IS_SERVICE_ROLE` — rejects service-role JWTs

Secret-key usage appears **only** under `src/server/*`. No React/Vite variable carries a server secret. This directly satisfies the charter's "never expose service-role credentials through React/Vite variables".

### 5.2 Repository hygiene — PASS

- Only `.env.example` is tracked under `.env*`; it holds placeholders.
- `.gitignore` covers `.env` and `.env.*` with `!.env.example`.
- `verify-deployment-config.py` asserts **"no `VITE_` database/server secrets in deployment files"** and **"no env file copied into image"** — both PASS.
- Deployment files reference `bos-listings-database-url`, `bos-server-hmac-secret`, `supabase-secret-key` **via Secret Manager**, never inline.

### 5.3 ISSUE — legacy `service_role` JWT printed in cleartext — OPEN

`supabase projects api-keys` returned the legacy `service_role` JWT in cleartext into the session transcript. The value is **not reproduced anywhere in these deliverables**.

- **Risk:** a legacy JWT is the database superuser credential and cannot be scoped. Any transcript/log retention is a full-database exposure.
- **Containment applied:** the read-only helper `/tmp/bos-readonly-query.sh` replaced that pattern. It hard-refuses any statement that is not a single `SELECT`/`WITH` and rejects `insert|update|delete|drop|alter|create|grant|revoke|truncate|copy|vacuum|comment` before transmission.
- **Required:** rotate the legacy JWT secret and migrate server consumers to `sb_secret_` keys (tracked as approval A6).
- **Not done:** rotation — it would break every current consumer mid-flight without coordinated updates, which the charter forbids.

---

## 6. Webhook and payment-path security — code-level PASS

Reviewed `src/server/stayPayments.ts` (~735–780) and `src/server/stayRazorpay.ts` (55–70):

| Property | Finding |
|---|---|
| Raw request body preserved for signature | **yes** — parsed after verification, not before |
| Algorithm | HMAC-SHA256 |
| Comparison | `timingSafeEqual` with explicit **length guard** before the call (prevents the throw-on-length-mismatch oracle) |
| Failure response | 401 `INVALID_WEBHOOK_SIGNATURE`, no detail leak |
| Replay / duplicate protection | deterministic `eventId` idempotency **plus** `payloadHash` |
| Payment state transitions | server-side only; client cannot assert success |
| Refund authorization | server-side role + ownership checks |

**This is code-level verification only.** No provider-side payment or refund record was observed, so no payment is reported successful anywhere. Provider evidence remains BLOCKED (see the production readiness report, ISSUE-08).

---

## 7. What was not verified, and why that matters

| Gap | Reason |
|---|---|
| Live hosted two-account cross-user probe | Would require creating/using two real accounts and driving hosted Auth; hosted Auth is misconfigured (`localhost`) and account creation is a production data change. Local equivalents passed (`5k`, `5b`, `5c`). |
| Hosted RLS enforced *at runtime* under real JWTs | Verified at the catalog level (92/92 enabled) plus local enforcement tests; not exercised against hosted endpoints. |
| Edge Function authorization | **Nothing to verify** — the provider API returns `[]`, zero functions deployed. This is a genuinely clean result rather than an omission. |
| Session revocation end-to-end in hosted | The feature's migration (`20261129100000`) is **not yet applied**, so hosted revocation cannot work yet. It is correct locally. |
| Storage UPDATE/DELETE abuse | No code path performs those operations, so there is nothing to abuse; adding policies would enlarge the attack surface for no benefit. |

---

## 8. Security gate table

| Gate | Status | Evidence | Risk if released as-is |
|---|---|---|---|
| RLS coverage | **PASS** | 92/92 enabled, catalog-level | low |
| No-policy tables justified | **PASS** | audit/private + `india_locations` revokes | low |
| Storage private | **PASS** | 3/3 private buckets, 8 policies | low |
| Storage write surface | **PASS** | no update/remove in `src/` | low |
| Edge Functions | **PASS** | 0 deployed | none |
| Frontend secret isolation | **PASS** | refusal guards in `supabaseConfig.ts` | low |
| Repo secret hygiene | **PASS** | only `.env.example` tracked | low |
| Webhook integrity | **PASS** | HMAC + timing-safe + idempotency | low |
| Privileged RPCs | **PASS** | `5g1` | low |
| **Auth origin config** | **FAIL** | `site_url=localhost:3000` | **critical — no working production login** |
| **LOGIN role** | **OPEN/contained** | expired, 0 grants, not dropped | medium (latent `postgres` membership) |
| **Legacy JWT** | **OPEN** | cleartext exposure, rotation pending | **high until rotated** |
| Legacy JWT rotation | **NOT DONE** | needs coordinated consumer updates | — |
| Live hosted probe | **NOT DONE** | blocked by Auth config + data-change policy | unknown, mitigated locally |

**Security verdict: NO-GO.** The authorization model is production-grade and locally proven. The release is blocked by a misconfigured login origin, an unrotated exposed legacy credential, and an undropped expired login role — all provider-side, all reversible, none requiring code changes.
