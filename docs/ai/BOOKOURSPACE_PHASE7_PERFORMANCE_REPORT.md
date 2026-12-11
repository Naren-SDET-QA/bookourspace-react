# BookOurSpace Phase 7 Performance Report

## Local warm measurements

Three sequential requests were run against the local Ollama server:

| Operation | Runs | Min | Average | Max |
|---|---:|---:|---:|---:|
| `nomic-embed-text` embedding | 3 | 14 ms | 165 ms | 465 ms |
| `qwen2.5:3b` chat | 3 | 142 ms | 589 ms | 1,481 ms |

Phase 5.1 recorded a warm disposable API request at 893 ms. These are local warm-cache measurements, not production SLOs.

## Not measured

Cold model startup, PostgreSQL query latency under load, memory/CPU/model resource use, and increasing concurrency were not instrumented. No production system was stressed. Capacity planning and load limits must be established before release.
