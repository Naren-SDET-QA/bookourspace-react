# Phase 12 Staging Runbook

## Required inputs

Platform/Auth owner: disposable Supabase project and test accounts A/B. Product/Data owner: non-sensitive real listing IDs and 200+ reviewed bilingual query labels. Performance/Reliability owner: disposable API endpoint, ports and restart approval. Mobile QA owner: physical Android/iOS devices and signing/test credentials.

## Commands

Validate corpus before scoring:

```bash
node scripts/ai-retrieval-validate-corpus.mjs tests/fixtures/phase10-retrieval-corpus.json
node scripts/ai-retrieval-evaluate.mjs tests/fixtures/phase10-retrieval-corpus.json
```

Run the complete API load only against the approved disposable endpoint:

```bash
BOS_AI_BASE_URL=<approved-disposable-url> \
BOS_AI_SESSION_TOKEN=<approved-disposable-session> \
BOS_AI_RUNS=100 node scripts/ai-api-load-test.mjs
```

Run session cases with A/B, then run `scripts/ai-recovery-smoke.mjs` before and after each approved disposable dependency interruption. Record sanitized status codes, latency, errors, CPU/RSS, pool state, and recovery outcome. Never use production endpoints or tokens.
