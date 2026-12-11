# Phase 8 — Retrieval Quality

## Dataset

15 seeded listings in a disposable PostgreSQL 17 + pgvector database:

| Section | Listings |
|---|---|
| Hotels & Stays | 4 (Hyderabad budget/boutique, Goa beach, Telugu luxury) |
| Function Halls | 4 (Madhapur, Banjara Hills, Secunderabad lawn, Telugu hall) |
| Classes | 3 (NEET, Spoken English, Telugu NEET) |
| Movies | 3 (Pushpa 2, Kalki, Telugu Pushpa) |
| Draft (must not leak) | 1 pending_approval banquet hall |

14 queries: 8 English relevant, 3 Telugu relevant, 3 irrelevant
(helicopter charter, pet grooming, draft listing). Queries cover city, section,
budget, capacity and amenity constraints. Labels are authoritative listing IDs.

Dataset and script: `scripts/phase8-ai-benchmark.mjs` (also embeds via local
Ollama `nomic-embed-text`). Raw results: `docs/ai/evidence/phase8-retrieval.json`.

## Threshold calibration

The previous default `0.72` returned **zero** rows: observed relevance scores
for correct English results were ~0.50–0.65 (Telugu ~0.33–0.41).
Calibrated defaults are now:

- English: **0.48**
- Telugu: **0.30**

## Measured results

| Metric | Result |
|---|---:|
| Precision@5 | **0.3091** |
| Recall@5 | **0.8947** |
| MRR | **1.0000** |
| Retrieval coverage (relevant queries with ≥1 hit) | **1.0000** |
| Category correctness | **1.0000** |
| Location correctness | **1.0000** |
| Budget correctness | **1.0000** |
| Irrelevant queries returning results | **0 / 3** |
| Draft/private listing leakage | **false** |
| Category filter bypass | none observed |

Telugu queries at the calibrated threshold returned the expected Telugu and
English equivalents. Irrelevant queries returned no rows at 0.48/0.30.

## Limitations

- Synthetic 15-listing corpus, not the production catalogue or real user
  queries; labels were authored for this benchmark.
- Precision@5 is low by construction (many expected sets have 1–3 items while
  the denominator is 5) and should not be read as a production precision claim.
- One embedding model (`nomic-embed-text`), one run, no human relevance grading,
  no cross-encoder reranking, no production traffic.
- Telugu quality is threshold-assisted; a native-speaker reviewed query set is
  still required.
- Movie queries are title-heavy; semantic quality for synopsis queries is not
  established.

## Blockers

- No approved production/representative labeled corpus.
- No hosted pgvector/RLS benchmark.
- AI migration remains outside the production package:
  `docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql`.
