#!/usr/bin/env node
import fs from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('Usage: node scripts/ai-retrieval-evaluate.mjs path/to/corpus.json'); process.exit(2); }
const corpus = JSON.parse(fs.readFileSync(file, 'utf8'));
if (!Array.isArray(corpus.cases) || corpus.cases.length === 0) throw new Error('Corpus must contain non-empty cases');
const ks = 5; let pSum = 0; let rSum = 0; let rrSum = 0; let leakage = 0;
for (const item of corpus.cases) {
  if (!item.query || !Array.isArray(item.relevantListingIds) || !Array.isArray(item.retrievedListingIds)) throw new Error(`Invalid case ${item.id}`);
  const expected = new Set(item.relevantListingIds); const top = item.retrievedListingIds.slice(0, ks); const hits = top.filter((id) => expected.has(id));
  pSum += hits.length / ks; rSum += expected.size ? hits.length / expected.size : 0; const first = top.findIndex((id) => expected.has(id)); rrSum += first < 0 ? 0 : 1 / (first + 1);
  if ((item.unauthorizedListingIds ?? []).some((id) => item.retrievedListingIds.includes(id))) leakage += 1;
}
const n = corpus.cases.length;
console.log(JSON.stringify({ corpusVersion: corpus.version, cases: n, precisionAt5: pSum / n, recallAt5: rSum / n, mrr: rrSum / n, unauthorizedLeakageCases: leakage }, null, 2));
