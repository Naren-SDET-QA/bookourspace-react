# CLI-001 — Support Response Evaluation

Purpose: evaluate an official Supabase response without assuming approval. CLI-001 is evidence collection only; `cli_login_postgres` remains NOLOGIN.

## Provider questions and evidence standard

| Q | Required explicit answer | Sufficient confirmation | Ambiguous/incomplete response |
|---|---|---|---|
| 1 | Origin and request lifecycle | Project-specific request ID, status, timestamp, role/TTL and `read_only` value connect the CLI request to this role | “CLI may create roles” without project-specific linkage |
| 2 | Provider dependency/recreation | Explicit statement naming dependent services or confirming none, plus recreation behavior | “Should be temporary” or silence about managed workflows |
| 3 | Historical use | Retention-scoped audit result for auth, connections, SET ROLE and DDL/DML, with timestamps/status | “No logs found” without time range/retention or no answer about SET ROLE |
| 4 | Membership lifecycle | Actor/source, timestamp and result for postgres membership and `set_option` | Current-state explanation only; no lifecycle provenance |
| 5 | Previous deletion | Request ID/status and whether committed, rolled back, failed or partially changed state | “It should have deleted” or current role existence used as sole proof |
| 6 | Supported cleanup | Exact endpoint/procedure, permitted operator, scope, side effects and whether Support must execute | Link to experimental API without project eligibility or operator guidance |
| 7 | Impact and observation | Expected impact, recreation behavior, post-change checks and observation duration | Generic “no impact” without validation criteria |

## Response handling

1. Preserve the original response and case ID in a restricted owner record; redact secrets and customer data.
2. Map every sentence to Q1–Q7. Mark unanswered, conditional and provider-unknown statements separately.
3. Reject implied authorization. A provider description is not owner approval for CLI-002.
4. If any answer is conflicting, ask Support for clarification and keep NOLOGIN.
5. Only after all cleanup prerequisites are satisfied may the owner review the separate CLI-002 decision.

## Escalate back to Support when

- the response cannot distinguish this project/role from a generic CLI role;
- audit retention or permissions are not stated;
- deletion outcome conflicts with current role state;
- provider-managed dependency or automatic recreation is unclear;
- the cleanup endpoint's exact scope, operator or rollback is unspecified;
- Support recommends manual SQL contrary to the approved boundary;
- historical privileged activity is identified.

## Current standing

Until a complete, project-specific response is received, the status is **BLOCKED BY PROVIDER EVIDENCE**. Maintain NOLOGIN. Do not call the Management API, modify membership, rotate credentials or run passwordless CLI database commands.

