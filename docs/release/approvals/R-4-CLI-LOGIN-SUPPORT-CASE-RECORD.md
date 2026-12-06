# R-4 record — `cli_login_postgres` Support case and disposition

| | |
|---|---|
| **Record status** | **PREPARED — AWAITING OWNER SUBMISSION. NO CASE FILED BY THE AGENT.** |
| Subject | Role `cli_login_postgres.obkfgxjzlscungkhbyvq` on `obkfgxjzlscungkhbyvq` |
| Provider plan | `docs/recovery/BOOKOURSPACE_CLI_LOGIN_POSTGRES_PROVIDER_ACTION.md` |
| Draft request | `BOOKOURSPACE_CLI001_SUPABASE_SUPPORT_REQUEST.md` |

**Status ladder:** `PREPARED` → (owner records the authorized submission scope) →
`APPROVED` → (owner submits the case; case id and timestamp recorded) → `EXECUTED` →
(provider response, disposition and post-change verification recorded) → `VERIFIED`.
This record is at **PREPARED**; the agent files no case and performs no role change.

**Execution dependency:** owner-controlled submission to the provider and the provider's
response. Any later role, membership or credential change needs its own separately approved
record; `VERIFIED` requires the field 8 post-check (`NOLOGIN` or role absent, zero `postgres`
memberships, zero sessions) or a recorded owner risk acceptance.

## Verified current state (unchanged)

`NOLOGIN`; `rolvaliduntil 2026-12-05T06:07:49Z` (expired); member of `postgres` with
`SET=true`, `ADMIN=false`, `INHERIT=false`, grantor `supabase_admin`; no active sessions.
Login is impossible while `NOLOGIN` is set. The available owner SQL session lacks the
authority to revoke (prior attempt: SQLSTATE 42501), so this is a provider/support action.

## Owner submission fields (all required)

| # | Field | Owner entry |
|---|---|---|
| 1 | Case id | |
| 2 | Submission date/time (ISO 8601 + timezone) | |
| 3 | Channel / ticket link | |
| 4 | Authorized scope (must be **investigation/advisory only**) | |
| 5 | Provider response summary | |
| 6 | Response evidence location (redacted) | |
| 7 | Provider-recommended disposition (remove membership / drop-recreate / managed metadata / other) | |
| 8 | Post-change verification result (`NOLOGIN` or role absent; 0 `postgres` memberships; 0 sessions) | |
| 9 | Owner risk acceptance or follow-up date if no change is made | |

## Confirmations (owner ticks each)

| # | Confirmation | Owner |
|---|---|---|
| 10 | The case contains **no** credentials, passwords, tokens, connection strings, query text or customer data | ☐ |
| 11 | No blind `REVOKE`/`DROP ROLE` will be attempted; removal must follow provider-supported procedure | ☐ |
| 12 | No role, credential or membership change is authorized by this record itself; any later change needs its own approval | ☐ |
| 13 | The incident remains **OPEN** until the §8 verification is recorded | ☐ |

## Recording

Complete this file and add the matching entry to
`BOOKOURSPACE_PRODUCTION_OWNER_APPROVAL_REGISTER.md`. Does not authorize any hosted change.
