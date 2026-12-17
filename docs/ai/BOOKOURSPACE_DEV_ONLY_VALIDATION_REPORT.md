# BookOurSpace DEV-Only Validation Report

## Environment classification

Local configuration and repository evidence identify Supabase project `obkfgxjzlscungkhbyvq` / `React` / Mumbai (`ap-south-1`) / PostgreSQL 17.11 as the production Supabase project. Local Mac, PostgreSQL/pgvector, and Ollama are development infrastructure. There is no hosted development or staging Supabase project. No hosted migration or write was performed.

Credentials were not printed or modified. Environment files were preserved.

## Hosted-production evidence (not accessed)

No hosted production session test was executed in this run. No production test accounts, sessions, RLS/RPC experiments, migrations, load tests, or recovery tests were used.

## Isolated local evidence

- Local Ollama recovery smoke returned HTTP 200; no API endpoint was called.
- Existing local Phase 8 evidence covers full API load, disposable PostgreSQL/pgvector, recovery behavior, and synthetic retrieval scoring.
- Pending migration remains under `docs/ai/pending-migrations` and was not applied to hosted DEV.
- Existing auth, rate-limit, customer AI, and RAG suites remain the local baseline.

## Synthetic/provisional evidence

The 15-listing bilingual benchmark and prior local performance results remain provisional. They are not DEV-hosted or production evidence.

## Remaining production-only prerequisites

Approved hosted session accounts, owner-reviewed 200+ query labels using authorized DEV listing IDs, physical devices, and production deployment/session infrastructure remain required.
