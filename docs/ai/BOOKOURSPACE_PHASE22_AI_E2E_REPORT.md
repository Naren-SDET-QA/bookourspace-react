# Phase 22 — AI E2E Report

## PASS

Using the loopback-contained `bos-phase22` stack, a temporary corrected harness executed:

`local PostgreSQL → Ollama nomic-embed-text → pgvector search → Ollama qwen2.5:3b → grounded API response`

Observed result: HTTP 200, `localAi=true`, 1 candidate, 1 source reference, answer length 369 characters, total latency 2958 ms.

The AI embeddings table was populated from a real Ollama 768-dimensional embedding. No mock provider was used.

## NOT TESTED / BLOCKED

The full React server session verifier was not started in this run, so valid/expired/revoked token behavior at the application API boundary remains NOT TESTED. Ollama stop/restart recovery and conversation ownership through the production server route remain NOT TESTED. Existing offline AI tests remain passing.

The old Phase 5 harness had a positional-schema defect; it was corrected to use explicit columns and a disposable Auth owner in `tests/phase5-local-e2e.mts`.
