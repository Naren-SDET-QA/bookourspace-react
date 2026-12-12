# Phase 10 Validation Runbook

No production operation is part of this runbook.

## Session validation

Use an owner-approved disposable/staging Supabase project and test accounts A/B. Exercise the existing server with a valid session, missing header, malformed signature, expired token, revoked session, then switch from A to B and reuse A's conversation ID. Record status and sanitized error code only. Pass requires valid A success, invalid/expired/revoked 401, and no B access to A context or listings.

## Retrieval benchmark

Obtain owner-approved JSON at `tests/fixtures/phase10-retrieval-corpus.json` using the schema template. Every case must include category, language, query, hard constraints, relevant listing IDs, and unauthorized IDs. Run:

```bash
node scripts/ai-retrieval-evaluate.mjs tests/fixtures/phase10-retrieval-corpus.json
```

Do not populate labels from generated answers; labels must come from authoritative listing review.

## Full API performance

Run only against a disposable local/staging endpoint with a dedicated test session:

```bash
BOS_AI_BASE_URL=http://127.0.0.1:3000 \
BOS_AI_SESSION_TOKEN='<approved-disposable-session>' \
BOS_AI_RUNS=100 node scripts/ai-api-load-test.mjs
```

Capture output, Ollama logs, PostgreSQL timings, CPU, and peak RSS. Never use a production token or endpoint.

## Recovery

Start Ollama, disposable PostgreSQL, and API on dedicated ports. Run `node scripts/ai-recovery-smoke.mjs`; stop one dependency, verify bounded 503/timeout, restart it, and rerun the authenticated probe. Repeat for Ollama, PostgreSQL, API, embedding timeout, LLM timeout, and pool exhaustion. The script does not stop services automatically.

## Mobile

Build with the existing Capacitor commands, install on owner-provided devices, authenticate with disposable accounts, run English/Telugu searches, background/resume, disable network, restore network, and confirm AI-unavailable UI. Record device OS, app build, timestamps, and sanitized outcomes.
