# BookOurSpace Security Test Evidence

Date: 2026-12-01

| Check | Result |
|---|---|
| `npm run lint` / TypeScript | PASS |
| `npm run build` | PASS |
| `node scripts/check-client-bundle-secrets.mjs` | PASS; 220 artifacts, including source-map extensions if present |
| `npm run audit:oauth` | PASS; 0 failed checks; offline |
| `python3 deploy/cloudrun/verify-deployment-config.py` | PASS |
| `npm audit --omit=dev --json` | PASS; 0 info/low/moderate/high/critical vulnerabilities in reported production dependency set |
| `npm test` | PASS; 596 tests, 595 passed, 0 failed, 1 skipped |
| Disposable database/RLS contracts | Included in `npm test`; PASS for executed local harnesses |
| Browser E2E | Prior Phase 7 baseline: 154 Chromium passed, 0 failed, 31 skipped; not repeated because no UI code changed |
| Flutter analysis/tests | NOT RUN in this pass; canonical ownership and separate worktree boundary unresolved |

## Hosted evidence

Read-only Supabase inspection verified project identity, migration inventory access, zero deployed Edge Functions, current advisor findings, and recent log records for the CLI-role attempts. It did not establish Secret Manager versions, Cloud Run revisions, CI hosted bindings, backup freshness/PITR, credential active state, or provider historical role use.

## Test limitations

No real OAuth login, payment/refund, provider webhook, hosted migration, role operation, credential operation, deployment, or production data operation was performed.
