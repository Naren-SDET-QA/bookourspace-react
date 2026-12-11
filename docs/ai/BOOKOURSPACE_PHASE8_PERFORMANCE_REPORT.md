# Phase 8 — Performance and Resource Limits

## Environment

Local loopback, one Express process, Node 26, PostgreSQL 17 + pgvector in a
disposable cluster, Ollama with `nomic-embed-text` (768 dims) and `qwen2.5:3b`.
Script: `scripts/phase8-ai-performance.mjs`; raw JSON:
`docs/ai/evidence/phase8-performance.json`.

Command:

```bash
npx tsx scripts/phase8-ai-performance.mjs
```

## Results

### Single request / sequential

| Measurement | Result |
|---|---:|
| First request after explicit qwen unload | **1,813 ms** |
| Warm-up requests | 910 / 1,077 ms |
| 100 sequential — p50 | **850 ms** |
| 100 sequential — p95 | **1,267 ms** |
| 100 sequential — p99 | **1,391 ms** |
| 100 sequential — max | **1,391 ms** |
| HTTP statuses | 100 / 100 = 200 |

### Component latency (163 calls)

| Component | p50 | p95 | p99 |
|---|---:|---:|---:|
| Embedding (`nomic-embed-text`) | 9 ms | 58 ms | 81 ms |
| LLM (`qwen2.5:3b`) | 849 ms | 5,394 ms | 8,625 ms |

### Concurrency (20 requests per level)

| Concurrency | Wall | p50 | p95 | p99 | Status |
|---:|---:|---:|---:|---:|---|
| 1 | 17.1 s | 797 ms | 1,151 ms | 1,151 ms | 200 |
| 5 | 17.2 s | 2,770 ms | 4,616 ms | 4,616 ms | 200 |
| 10 | 17.6 s | 5,249 ms | 8,849 ms | 8,849 ms | 200 |

### Resources

- Node CPU during 100 sequential: **656 ms user + 79 ms system**
- Node RSS: **107 MB → 109 MB**; heap after: **19 MB**
- PostgreSQL pool: total 1, idle 1, waiting 0
- Ollama VRAM: qwen2.5:3b **3.37 GB**, nomic-embed-text **336 MB**

## Bottleneck and changes

Ollama serializes model work: 20 requests take ~17 s at every concurrency level,
while p95 grows from 1.1 s to 8.8 s. The API now caps local concurrency at 4
(`BOS_AI_MAX_CONCURRENCY`) and caps LLM output at 220 tokens; excess requests get
`AI_BUSY` with `Retry-After` instead of joining a long queue. This is an
availability protection, not a throughput fix.

## Not measured / blockers

- No production hardware, autoscaling, load balancer or multi-instance test.
- No cold PostgreSQL/pgvector benchmark or representative catalogue size.
- No memory/CPU telemetry under production concurrency; no sustained soak.
- This is not an SLO and must not be used for capacity promises.
