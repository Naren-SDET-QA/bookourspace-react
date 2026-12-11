# Phase 8 Performance Report

## Local Ollama embedding measurements

Controlled local sampling against `nomic-embed-text` produced:

| Load | Runs | p50 | p95 | p99 |
|---|---:|---:|---:|---:|
| 100 sequential requests | 100 | 18 ms | 31 ms | 73 ms |
| Concurrency 1 | 10 | 21 ms | 27 ms | 27 ms |
| Concurrency 5 | 10 | 71 ms | 99 ms | 99 ms |
| Concurrency 10 | 10 | 63 ms | 84 ms | 84 ms |

Phase 7 warm LLM sampling was 142/589/1,481 ms min/average/max. Phase 5.1 warm API latency was 893 ms.

## Not completed

Cold-start model load, 100 complete LLM/API requests, PostgreSQL retrieval percentiles, CPU/memory/resource telemetry, and production load testing were not run. No production system was stressed. These remain P1 release evidence gaps.
