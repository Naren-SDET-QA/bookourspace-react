# Phase 25 — Release Blocker Register

| Blocker | Severity | Evidence | Action | Owner | Local release impact | Production impact |
|---|---|---|---|---|---|---|
| TypeScript diagnostics | P1 | `tsc --noEmit` reports 4 diagnostics | Fix or explicitly accept before release | Engineering | BLOCKS strict RC gate | BLOCKS |
| ESLint configuration absent | P2 | ESLint 10 cannot find config | Add reviewed config or document alternate lint gate | Engineering | BLOCKED | BLOCKED |
| Edge Function architecture ownership | P1 | No source or callers found | Owner confirms Node/RPC architecture and zero functions | Product/Platform owner | CONDITIONAL | BLOCKS |
| Storage deletion policy approval | P2 | Delete denied; no caller/cleanup workflow | Owner accepts Option A or approves a designed cleanup workflow | Product/Security owner | CONDITIONAL | BLOCKS |
| Production Supabase evidence | P0 | Prohibited in local work | Separate approved production gate | Release owner | N/A | BLOCKS |

Build, Android, iOS simulator, dependency audit, full tests, local authentication, Storage boundaries and AI integration are not blockers based on current evidence.
