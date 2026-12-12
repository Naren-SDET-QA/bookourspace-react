# Phase 9 Recovery Report (updated by Phase 8 execution)

## Executed locally — disposable infrastructure only

Harness: `scripts/phase8-ai-recovery.mjs`  
Evidence: `docs/ai/evidence/phase8-recovery.json`  
No production service and no shared development database was touched.

| Step | Result |
|---|---|
| Baseline | 200, 1 source |
| Ollama unavailable (closed port) | 503 `AI_SERVICE_UNAVAILABLE` |
| Ollama returns | 200, 1 source |
| API process restart | 200 |
| PostgreSQL restart (disposable) | same pool recovered, 200 |
| Embedding timeout | 503 `AI_TIMEOUT` |
| Empty retrieval | 200, 0 sources, no fabrication |

A real defect was fixed: the shared PostgreSQL pool had no idle-client `error`
listener, so a database restart could raise an unhandled EventEmitter error and
terminate the API. It now logs a safe marker and reconnects.

## Still open

- The matrix has not been re-run against staging infrastructure.
- Booking/payment independence during an AI outage is covered by design/unit
  paths, but a staging end-to-end booking during AI downtime is not executed.
- No sustained outage/soak or connection-exhaustion test.
