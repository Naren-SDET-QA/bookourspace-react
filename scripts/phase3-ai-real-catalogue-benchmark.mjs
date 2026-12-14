#!/usr/bin/env node
/**
 * Phase 3 real-catalogue bilingual retrieval benchmark.
 *
 * Uses the repository's representative catalogue fixtures (181 active listings,
 * including Telugu titles/descriptions) instead of a synthetic corpus. Indexes
 * them with real local nomic-embed-text into a disposable PostgreSQL 17 +
 * pgvector cluster and measures Recall@5 / Precision@5 / MRR / routing /
 * unsupported behaviour per language.
 *
 * Usage: npx tsx scripts/phase3-ai-real-catalogue-benchmark.mjs
 */
import fs from 'node:fs';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { searchPublishedRagListings, upsertListingEmbedding } from '../src/server/ai/ragRepository.ts';
import { classifyIntent } from '../src/server/ai/supervisor.ts';
import { buildRetrievalPlan, hasEvidenceSupport, preferExactExpansionMatches } from '../src/server/ai/retrievalPlanner.ts';

const OUTPUT = process.env.BOS_BENCH_OUTPUT || 'docs/ai/PHASE3_REAL_CATALOGUE_BENCHMARK_RESULTS.json';
const EMBED_MODEL = process.env.BOS_BENCH_EMBED_MODEL || 'nomic-embed-text';
const EMBED_DIMS = Number(process.env.BOS_BENCH_EMBED_DIMENSIONS || 768);
const OWNER = '00000000-0000-4000-8000-0000000000dd';
const EN_THRESHOLD = Number(process.env.BOS_BENCH_EN_THRESHOLD || 0.48);
const TE_THRESHOLD = Number(process.env.BOS_BENCH_TE_THRESHOLD || 0.3);
const provider = createEmbeddingProvider({ provider: 'ollama', model: EMBED_MODEL, dimensions: EMBED_DIMS, timeoutMs: 90000 });

function normalise(id, listing) {
  const payload = {
    city: listing.location?.city || 'Hyderabad',
    area: listing.location?.area || '',
    capacity: Number(listing.capacity || listing.customFieldValues?.capacity || 0) || undefined,
    amenities: Array.isArray(listing.amenities) ? listing.amenities : [],
    description: listing.description || '',
    titleTe: listing.titleTe || '',
    descriptionTe: listing.descriptionTe || '',
    price: listing.price,
    priceUnit: listing.priceUnit,
  };
  return {
    id: String(id),
    title: String(listing.title || 'Listing').slice(0, 200),
    titleTe: String(listing.titleTe || ''),
    descriptionTe: String(listing.descriptionTe || ''),
    sectionType: String(listing.entityType || 'service'),
    categoryId: String(listing.categoryId || ''),
    subcategory: String(listing.subcategory || ''),
    subcategoryTe: String(listing.subcategoryTe || ''),
    city: payload.city,
    area: payload.area,
    price: Number(listing.price || 0),
    priceUnit: String(listing.priceUnit || ''),
    description: payload.description,
    amenities: payload.amenities,
    capacity: payload.capacity,
    published: true,
    sourceRef: `listing:${id}`,
  };
}

function sample(list, count) {
  if (list.length <= count) return list;
  const step = list.length / count;
  return Array.from({ length: count }, (_, index) => list[Math.floor(index * step)]);
}

function buildCases(catalogue) {
  const cases = [];
  const categorySet = (sectionType, subcategory) => catalogue
    .filter((item) => item.sectionType === sectionType && item.subcategory === subcategory)
    .map((item) => item.id);

  const byType = new Map();
  for (const item of catalogue) {
    if (!byType.has(item.sectionType)) byType.set(item.sectionType, new Map());
    const categories = byType.get(item.sectionType);
    if (item.subcategory) categories.set(item.subcategory, (categories.get(item.subcategory) || []).concat(item));
  }

  // 1) English category discovery (expected = whole real subcategory).
  for (const [sectionType, categories] of byType) {
    for (const subcategory of sample([...categories.keys()], Math.min(12, categories.size))) {
      cases.push({
        id: `en-category-${sectionType}-${subcategory}`,
        query: `find ${subcategory} in Hyderabad`,
        language: 'en', kind: 'category', intent: 'discovery',
        filters: { city: 'Hyderabad', sectionType },
        expected: categorySet(sectionType, subcategory),
      });
    }
  }

  // 2) English exact-title lookups.
  for (const listing of sample(catalogue, 40)) {
    cases.push({
      id: `en-title-${listing.id}`,
      query: `details for ${listing.title}`,
      language: 'en', kind: 'title', intent: 'discovery',
      filters: { city: 'Hyderabad', sectionType: listing.sectionType },
      expected: [listing.id],
    });
  }

  // 3) Telugu category-style queries built from real subcategoryTelugu, with the
  // Latin-script fragments removed to force genuine Telugu input.
  const seenTelugu = new Set();
  const teluguCategories = [];
  for (const item of catalogue) {
    const telugu = String(item.subcategoryTe || '').replace(/[A-Za-z][A-Za-z0-9/&.'\u2019-]*/g, ' ').replace(/\s+/g, ' ').trim();
    if (!telugu || seenTelugu.has(telugu)) continue;
    seenTelugu.add(telugu);
    teluguCategories.push({ telugu, sectionType: item.sectionType, subcategory: item.subcategory });
  }
  for (const entry of teluguCategories.slice(0, 60)) {
    cases.push({
      id: `te-category-${entry.sectionType}-${entry.subcategory}`,
      query: `హైదరాబాద్‌లో ${entry.telugu} కావాలి`,
      language: 'te', kind: 'category', intent: 'discovery',
      filters: { city: 'Hyderabad', sectionType: entry.sectionType },
      expected: categorySet(entry.sectionType, entry.subcategory),
    });
  }

  // 4) Telugu exact-title lookups with the real Telugu titles.
  for (const listing of catalogue.filter((item) => item.titleTe).slice(0, 40)) {
    cases.push({
      id: `te-title-${listing.id}`,
      query: `హైదరాబాద్‌లో ${listing.titleTe} గురించి చెప్పండి`,
      language: 'te', kind: 'title', intent: 'discovery',
      filters: { city: 'Hyderabad', sectionType: listing.sectionType },
      expected: [listing.id],
    });
  }

  // 5) Budget-constrained English queries from real prices.
  for (const listing of sample(catalogue.filter((item) => item.price > 0), 16)) {
    const budget = Math.max(1, Math.round(Number(listing.price) * 1.1));
    cases.push({
      id: `en-budget-${listing.id}`,
      query: `affordable ${listing.subcategory || listing.sectionType} under ${budget} in Hyderabad`,
      language: 'en', kind: 'budget', intent: 'pricing',
      filters: { city: 'Hyderabad', sectionType: listing.sectionType, maxBudget: budget },
      expected: catalogue.filter((item) => item.sectionType === listing.sectionType && item.price <= budget).map((item) => item.id),
    });
  }

  // 6) Unsupported queries must not produce evidence.
  for (const query of ['helicopter charter in Dubai', 'pet grooming near me', 'private jet rental in Hyderabad', 'space tourism to Mars']) {
    cases.push({ id: `unsupported-${query}`, query, language: 'en', kind: 'unsupported', intent: 'discovery', filters: {}, expected: [], unsupported: true });
  }
  return cases;
}

const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

async function main() {
  const { buildComprehensiveListings } = await import('../src/data/comprehensiveListings.ts');
  const raw = buildComprehensiveListings();
  const catalogue = raw.map((listing, index) => normalise(listing.id || `real-${index}`, listing));
  const cases = buildCases(catalogue);
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase3-real.', database: 'phase3_real' });
  const pool = new Pool({ connectionString: db.url });
  const startedAt = Date.now();
  try {
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    await pool.query(`insert into auth.users (id,email) values ($1,'real@test') on conflict (id) do nothing`, [OWNER]);
    for (const item of catalogue) {
      await pool.query(
        `insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload)
         values ($1,$2,$3,$4,$5,$6,$7,$8,'active',$9::jsonb)`,
        [item.id, OWNER, item.title, item.categoryId, item.subcategory, item.sectionType, item.price, item.priceUnit,
          JSON.stringify({ city: item.city, area: item.area, capacity: item.capacity, amenities: item.amenities,
            description: item.description, titleTe: item.titleTe, descriptionTe: item.descriptionTe })],
      );
      await upsertListingEmbedding(pool, provider, item);
    }

    const metrics = {
      en: { category: { recall: [], precision: [], rr: [], routing: [0, 0] }, title: { hit: [], rr: [] } },
      te: { category: { recall: [], precision: [], rr: [], routing: [0, 0] }, title: { hit: [], rr: [] } },
    };
    const results = [];
    let unsupportedWithEvidence = 0;
    let unsupportedTotal = 0;
    for (const item of cases) {
      const actualIntent = classifyIntent({ query: item.query, language: item.language, filters: item.filters }).intent;
      if (!item.unsupported) {
        metrics[item.language].category.routing[1] += 1;
        if (actualIntent === item.intent) metrics[item.language].category.routing[0] += 1;
      }
      const plan = buildRetrievalPlan({ query: item.query, language: item.language, filters: item.filters });
      const queryText = plan.changed ? plan.rewrittenQuery : item.query;
      const [embedding] = await provider.embed([queryText]);
      if (item.unsupported) {
        unsupportedTotal += 1;
        const rows = await searchPublishedRagListings(pool, { queryText, queryEmbedding: embedding, matchThreshold: EN_THRESHOLD, matchCount: 5 });
        if (rows.length > 0 && hasEvidenceSupport(item.query, rows, plan.expansionTerms)) unsupportedWithEvidence += 1;
        results.push({ id: item.id, query: item.query, language: item.language, actualIntent, unsupported: true, top5: rows.map((row) => row.id) });
        continue;
      }
      const threshold = item.language === 'te' ? TE_THRESHOLD : EN_THRESHOLD;
      const rows = await searchPublishedRagListings(pool, {
        queryText, queryEmbedding: embedding, matchThreshold: threshold, matchCount: 20,
        sectionType: item.filters.sectionType, city: item.filters.city,
      });
      const budget = Number(item.filters.maxBudget);
      const filtered = preferExactExpansionMatches(rows, plan.expansionTerms).filter((row) => !budget || !row.price || row.price <= budget);
      const expected = new Set(item.expected);
      const top5 = filtered.slice(0, 5).map((row) => row.id);
      const hits = top5.filter((id) => expected.has(id)).length;
      const firstHit = top5.findIndex((id) => expected.has(id));
      const rr = firstHit >= 0 ? 1 / (firstHit + 1) : 0;
      if (item.kind === 'title') {
        metrics[item.language].title.hit.push(firstHit >= 0 ? 1 : 0);
        metrics[item.language].title.rr.push(rr);
      } else {
        const recall = expected.size ? hits / expected.size : null;
        const precision = top5.length ? hits / top5.length : null;
        if (recall !== null) metrics[item.language].category.recall.push(recall);
        if (precision !== null) metrics[item.language].category.precision.push(precision);
        metrics[item.language].category.rr.push(rr);
      }
      results.push({ id: item.id, query: item.query, language: item.language, actualIntent, expectedIntent: item.intent, kind: item.kind, expected: [...expected], top5, recallAt5: item.kind === 'title' ? null : (expected.size ? hits / expected.size : null), precisionAt5: item.kind === 'title' ? null : (top5.length ? hits / top5.length : null) });
    }
    const summarise = (lang) => ({
      categoryCases: metrics[lang].category.routing[1],
      recallAt5: Number(mean(metrics[lang].category.recall).toFixed(4)),
      precisionAt5: Number(mean(metrics[lang].category.precision).toFixed(4)),
      mrr: Number(mean(metrics[lang].category.rr).toFixed(4)),
      routingAccuracy: Number((metrics[lang].category.routing[0] / Math.max(metrics[lang].category.routing[1], 1)).toFixed(4)),
      exactTitleCount: metrics[lang].title.hit.length,
      exactTitleHitAt5: Number(mean(metrics[lang].title.hit).toFixed(4)),
      exactTitleMrr: Number(mean(metrics[lang].title.rr).toFixed(4)),
    });
    const allRecall = [...metrics.en.category.recall, ...metrics.te.category.recall];
    const allPrecision = [...metrics.en.category.precision, ...metrics.te.category.precision];
    const allRr = [...metrics.en.category.rr, ...metrics.te.category.rr];
    const report = {
      generatedAt: new Date().toISOString(),
      source: 'src/data/comprehensiveListings.ts (representative catalogue fixtures)',
      stack: `PostgreSQL 17 + pgvector + ollama ${EMBED_MODEL} (${EMBED_DIMS}d)`,
      thresholds: { english: EN_THRESHOLD, telugu: TE_THRESHOLD },
      embeddingModel: EMBED_MODEL,
      catalogue: { listings: catalogue.length, entityTypes: [...new Set(catalogue.map((item) => item.sectionType))], cities: [...new Set(catalogue.map((item) => item.city))] },
      cases: cases.length,
      supportedCases: cases.filter((item) => !item.unsupported).length,
      unsupportedCases: unsupportedTotal,
      categoryRecallAt5: Number(mean(allRecall).toFixed(4)),
      categoryPrecisionAt5: Number(mean(allPrecision).toFixed(4)),
      categoryMrr: Number(mean(allRr).toFixed(4)),
      unsupportedAnsweredWithEvidence: unsupportedWithEvidence,
      unsupportedAnswerRate: Number((unsupportedWithEvidence / Math.max(unsupportedTotal, 1)).toFixed(4)),
      english: summarise('en'),
      telugu: summarise('te'),
      durationMs: Date.now() - startedAt,
      results,
    };
    fs.writeFileSync(OUTPUT, JSON.stringify(report, null, 2));
    console.log('REAL_BENCHMARK_JSON_START');
    console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
    console.log('REAL_BENCHMARK_JSON_END');
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
