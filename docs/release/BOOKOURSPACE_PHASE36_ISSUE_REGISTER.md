# BookOurSpace Phase 36 — Issue Register

Worktree inventory before remediation: 11 modified tracked files and 125 untracked files, 136 total. No files were reset, cleaned, stashed, overwritten, or broadly staged. Ignored generated directories included `dist`, Android build output, and `node_modules`; no contents were displayed.

| Issue | Classification | Status / evidence |
|---|---|---|
| TypeScript/ESLint/build quality | ALREADY RESOLVED | Phase 32 and Phase 36 lint/build evidence |
| Local Supabase production-target isolation | ALREADY RESOLVED | 18-test regression suite passes |
| Manual protected Android workflow | ALREADY RESOLVED | Workflow test and YAML validation pass |
| Approved certificate fingerprint comparison | FIXABLE IN REPOSITORY | Fixed in Phase 36; protected fingerprint secret and comparison added |
| Missing GitHub `android-release` environment | REQUIRES GITHUB ADMIN | Read-only API returned 404; owner/admin must create protected environment |
| Missing signing keystore/secrets | REQUIRES OWNER CREDENTIAL | No local key or GitHub secrets; workflow remains fail-closed |
| Play Console/legal/Data Safety inputs | REQUIRES PLAY CONSOLE ACCESS | Not available locally; no declarations fabricated |
| Production identity/security verification | REQUIRES PRODUCTION AUTHORIZATION | No production access permitted |
| Production backups/DR/monitoring/rollback evidence | REQUIRES PRODUCTION AUTHORIZATION | Runbooks prepared only |
| Unrelated 136-file worktree changes | PRESERVED | Deliberately not staged or modified |

No production system was accessed or changed.
