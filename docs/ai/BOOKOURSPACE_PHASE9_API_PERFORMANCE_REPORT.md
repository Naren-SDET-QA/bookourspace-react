# Phase 9 API Performance Report (updated by Phase 8 execution)

## Complete authenticated API load — local

Harness: `scripts/phase8-ai-performance.mjs`  
Evidence: `docs/ai/evidence/phase8-performance.json`

| Measurement | Result |
|---|---:|
| First request after qwen unload | 1,813 ms |
| 100 sequential p50 / p95 / p99 | 850 / 1,267 / 1,391 ms |
| Sequential errors | 0 / 100 |
| Concurrency 1 p95 | 1,151 ms |
| Concurrency 5 p95 | 4,616 ms |
| Concurrency 10 p95 | 8,849 ms |
| Embedding p95 | 58 ms |
| LLM p50 / p95 | 849 / 5,394 ms |
| Node CPU (100 seq) | 656 ms user + 79 ms system |
| Node RSS | 107 → 109 MB; heap 19 MB |
| Ollama VRAM | qwen 3.37 GB + nomic 336 MB |

Bottleneck: Ollama serializes inference; concurrency 10 produces ~8.8 s p95.
The API caps local concurrency at 4 and returns `AI_BUSY` with `Retry-After`
instead of unbounded queueing.

## Still open

No staging hardware, multi-instance test, sustained soak, production SLO or
production traffic measurement. These are external gates, not local defects.
