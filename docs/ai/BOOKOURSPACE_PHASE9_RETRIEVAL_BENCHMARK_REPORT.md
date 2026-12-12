# Phase 9 Retrieval Benchmark Report (updated by Phase 8 execution)

## Provisional local benchmark

Harness: `scripts/phase8-ai-benchmark.mjs`  
Evidence: `docs/ai/evidence/phase8-retrieval.json`

15 seeded listings / 14 queries across Hotels & Stays, Function Halls, Classes
and Movies; English and Telugu; city, budget, capacity and amenity constraints;
three irrelevant queries; one draft listing.

| Metric | Result |
|---|---:|
| Precision@5 | 0.3091 |
| Recall@5 | 0.8947 |
| MRR | 1.0000 |
| Coverage | 1.0000 |
| Category / location / budget correctness | 1.0 / 1.0 / 1.0 |
| Irrelevant queries returning rows | 0 / 3 |
| Draft/private leakage | false |

Thresholds calibrated to English 0.48 / Telugu 0.30; the old 0.72 returned zero
rows.

## Still open

These labels were written for a synthetic local corpus, not approved by a
product/data owner. A reviewed bilingual corpus using real listing IDs is still
required before any production precision claim. The owner-label schema remains
at `tests/fixtures/phase10-retrieval-corpus.schema.json`.
