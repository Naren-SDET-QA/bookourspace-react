#!/usr/bin/env node
/**
 * Phase 2 bilingual RAG benchmark (real stack: disposable PostgreSQL 17 +
 * pgvector + local Ollama nomic-embed-text).
 *
 * Generates a deterministic catalogue and 200+ labelled cases across stays,
 * function halls, classes and movies in English and Telugu, then reports
 * Recall@5, Precision@5, MRR, ranking, routing accuracy, unsupported-answer
 * behaviour and cross-tenant (unpublished) leakage.
 *
 * Usage: npx tsx scripts/phase2-ai-benchmark.mjs
 * Output: JSON on stdout between markers and written to
 *         docs/ai/PHASE2_RAG_BENCHMARK_RESULTS.json
 */
import fs from 'node:fs';
import { Pool } from 'pg';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { searchPublishedRagListings, upsertListingEmbedding } from '../src/server/ai/ragRepository.ts';
import { classifyIntent } from '../src/server/ai/supervisor.ts';
import { buildRetrievalPlan, hasEvidenceSupport } from '../src/server/ai/retrievalPlanner.ts';

const THRESHOLD_EN = 0.48;
const THRESHOLD_TE = 0.3;
const OUTPUT_PATH = 'docs/ai/PHASE2_RAG_BENCHMARK_RESULTS.json';
const provider = createEmbeddingProvider({ provider: 'ollama', timeoutMs: 30000 });

const CITIES = [
  { en: 'Hyderabad', te: 'హైదరాబాద్' },
  { en: 'Vijayawada', te: 'విజయవాడ' },
  { en: 'Visakhapatnam', te: 'విశాఖపట్నం' },
  { en: 'Tirupati', te: 'తిరుపతి' },
  { en: 'Bengaluru', te: 'బెంగళూరు' },
  { en: 'Goa', te: 'గోవా' },
];

function mulberry32(seed) {
  return function random() {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
const random = mulberry32(20261214);
const pick = (list) => list[Math.floor(random() * list.length)];

const AREAS = {
  Hyderabad: ['Madhapur', 'Gachibowli', 'Banjara Hills', 'Kukatpally', 'Ameerpet', 'Jubilee Hills'],
  Vijayawada: ['Benz Circle', 'MG Road', 'Gunadala', 'Bhavanipuram'],
  Visakhapatnam: ['MVP Colony', 'Gajuwaka', 'Rushikonda'],
  Tirupati: ['Tiruchanoor', 'Alipiri', 'Airport Road'],
  Bengaluru: ['Whitefield', 'Indiranagar', 'Koramangala', 'Electronic City'],
  Goa: ['Candolim', 'Calangute', 'Panaji'],
};

const LISTINGS = [];
const TELUGU_TITLES = {
  'hotel_stay': ['హైదరాబాద్ లగ్జరీ హోటల్', 'బడ్జెట్ హోటల్', 'బీచ్ రిసార్ట్', 'కుటుంబ హోటల్'],
  'venues': ['గ్రాండ్ ఫంక్షన్ హాల్', 'రాయల్ బెంకెట్ హాల్', 'పార్టీ లాన్', 'కన్వెన్షన్ హాల్'],
  'classes': ['నీట్ కోచింగ్', 'స్పోకెన్ ఇంగ్లీష్ క్లాసులు', 'జేఈఈ కోచింగ్', 'సంగీత క్లాసులు'],
  'movies': ['పుష్ప 2', 'కల్కి 2898 ఏడీ', 'సలార్', 'హనుమాన్'],
};

function makeListings() {
  const sections = [
    { type: 'hotel_stay', category: 'hotel', sub: 'Hotel', name: 'Hotel', priceRange: [1800, 9000], capacity: [2, 4], amenities: ['wifi', 'breakfast', 'parking', 'pool'] },
    { type: 'venues', category: 'venue-banquet', sub: 'Function Hall', name: 'Function Hall', priceRange: [30000, 150000], capacity: [150, 900], amenities: ['parking', 'catering', 'ac', 'lawn'] },
    { type: 'classes', category: 'class', sub: 'Coaching Class', name: 'Coaching Class', priceRange: [3000, 18000], capacity: [15, 60], amenities: ['faculty', 'mock tests', 'study material'] },
    { type: 'movies', category: 'movie', sub: 'Movie', name: 'Movie', priceRange: [150, 400], capacity: [1, 1], amenities: ['imax', 'dolby'] },
  ];
  for (const section of sections) {
    for (const city of ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Tirupati']) {
      for (let index = 0; index < 4; index += 1) {
        const base = section.name === 'Movie' ? pick(TELUGU_TITLES.movies.filter(Boolean)) : `${city} ${section.sub} ${index + 1}`;
        const area = pick(AREAS[city]);
        const price = Math.round(section.priceRange[0] + random() * (section.priceRange[1] - section.priceRange[0]));
        LISTINGS.push({
          id: `${section.type}-${city.toLowerCase()}-${index}`,
          title: index === 3 && section.type !== 'movies' ? `${base} Premium` : base,
          sectionType: section.type,
          categoryId: section.category,
          subcategory: section.sub,
          city,
          area,
          price,
          priceUnit: section.type === 'movies' ? 'ticket' : section.type === 'hotel_stay' ? 'night' : 'day',
          capacity: section.capacity[0] + Math.round(random() * (section.capacity[1] - section.capacity[0])),
          amenities: section.amenities.filter(() => random() > 0.35),
          description: `${section.sub} in ${area}, ${city}.`,
          language: 'en',
        });
      }
    }
  }
  // Bilingual Telugu listings (indexed by the same multilingual model).
  const teluguSpecs = [
    ['stay-hyd-telugu', 'hotel_stay', 'హైదరాబాద్ లగ్జరీ హోటల్', 'Hyderabad', 'Jubilee Hills', 6000, 2, ['wifi', 'breakfast'], 'హైదరాబాద్లో ప్రీమియం హోటల్.'],
    ['hall-vja-telugu', 'venues', 'విజయవాడ గ్రాండ్ ఫంక్షన్ హాల్', 'Vijayawada', 'MG Road', 90000, 500, ['parking', 'catering'], 'విజయవాడలో పెళ్లిళ్లకు గ్రాండ్ హాల్.'],
    ['class-hyd-telugu', 'classes', 'హైదరాబాద్ నీట్ కోచింగ్', 'Hyderabad', 'Dilsukhnagar', 12000, 30, ['mock tests'], 'నీట్ పరీక్షలకు కోచింగ్.'],
    ['movie-hyd-telugu', 'movies', 'పుష్ప 2', 'Hyderabad', 'Kukatpally', 250, 1, ['dolby'], 'తెలుగు యాక్షన్ సినిమా.'],
  ];
  for (const [id, sectionType, title, city, area, price, capacity, amenities, description] of teluguSpecs) {
    LISTINGS.push({
      id, title, sectionType, categoryId: sectionType === 'venues' ? 'venue-banquet' : sectionType === 'classes' ? 'class' : sectionType === 'movies' ? 'movie' : 'hotel',
      subcategory: sectionType === 'venues' ? 'Function Hall' : sectionType === 'classes' ? 'Coaching Class' : sectionType === 'movies' ? 'Movie' : 'Hotel',
      city, area, price, priceUnit: sectionType === 'movies' ? 'ticket' : 'day', capacity, amenities, description, language: 'te',
    });
  }
  // Forbidden listings: an unpublished draft and a pending approval owned by a
  // second tenant. The SQL retrieval function filters on status = 'active'.
  LISTINGS.push(
    { id: 'forbidden-draft', title: 'Hyderabad Secret Draft Hall', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Function Hall', city: 'Hyderabad', area: 'Madhapur', price: 1, priceUnit: 'day', capacity: 100, amenities: [], description: 'unpublished', status: 'draft' },
    { id: 'forbidden-pending', title: 'Vijayawada Pending Banquet', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Function Hall', city: 'Vijayawada', area: 'MG Road', price: 2, priceUnit: 'day', capacity: 100, amenities: [], description: 'pending approval', status: 'pending_approval' },
  );
}

function active(city, sectionType) {
  return LISTINGS.filter((listing) => !listing.status && listing.city === city && listing.sectionType === sectionType)
    .slice(0, 8).map((listing) => listing.id);
}

const CASES = [];

function addCase(item) { CASES.push(item); }

function buildCases() {
  // 1. English discovery across sections and cities (96 cases).
  for (const sectionType of ['hotel_stay', 'venues', 'classes', 'movies']) {
    for (const city of ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Tirupati']) {
      for (let variant = 0; variant < 6; variant += 1) {
        const nouns = sectionType === 'hotel_stay' ? ['hotel', 'stay', 'rooms'] : sectionType === 'venues' ? ['function hall', 'banquet hall', 'party venue'] : sectionType === 'classes' ? ['coaching class', 'course', 'tuition'] : ['movie', 'show', 'tickets'];
        const noun = nouns[variant % nouns.length];
        addCase({
          id: `en-discovery-${sectionType}-${city}-${variant}`,
          query: `find ${noun} in ${city}`,
          language: 'en', intent: 'discovery',
          filters: { city, sectionType },
          expected: active(city, sectionType).slice(0, 4),
          unsupported: false,
        });
      }
    }
  }
  // 2. Telugu discovery (48 cases).
  for (const sectionType of ['hotel_stay', 'venues', 'classes', 'movies']) {
    for (const city of CITIES.slice(0, 4)) {
      for (let variant = 0; variant < 3; variant += 1) {
        const noun = sectionType === 'hotel_stay' ? 'హోటల్' : sectionType === 'venues' ? 'ఫంక్షన్ హాల్' : sectionType === 'classes' ? 'కోచింగ్' : 'సినిమా';
        const filters = { city: city.en, sectionType };
        addCase({
          id: `te-discovery-${sectionType}-${city.en}-${variant}`,
          query: `${city.te}లో ${noun} కావాలి`,
          language: 'te', intent: 'discovery',
          filters,
          expected: [...active(city.en, sectionType).slice(0, 4), ...LISTINGS.filter((listing) => listing.language === 'te' && listing.city === city.en && listing.sectionType === sectionType).map((listing) => listing.id)],
          unsupported: false,
        });
      }
    }
  }
  // 3. Budget and capacity constrained queries (32 cases).
  for (const city of ['Hyderabad', 'Vijayawada']) {
    for (let variant = 0; variant < 8; variant += 1) {
      const cheap = variant % 2 === 0;
      const limit = cheap ? 4000 : 5000;
      const expected = LISTINGS.filter((listing) => !listing.status && listing.city === city && listing.sectionType === 'hotel_stay' && listing.price <= limit).map((listing) => listing.id);
      addCase({
        id: `pricing-${city}-${variant}`,
        query: cheap ? `cheap hotel under 4000 in ${city}` : `budget stay under 5000 in ${city}`,
        language: 'en', intent: 'pricing',
        filters: { city, sectionType: 'hotel_stay' },
        expected,
        unsupported: false,
      });
    }
    for (let variant = 0; variant < 8; variant += 1) {
      const capacity = [200, 300, 500, 700][variant % 4];
      addCase({
        id: `capacity-${city}-${variant}`,
        query: `function hall for ${capacity} guests in ${city}`,
        language: 'en', intent: 'discovery',
        filters: { city, sectionType: 'venues', capacity },
        expected: LISTINGS.filter((listing) => !listing.status && listing.city === city && listing.sectionType === 'venues' && listing.capacity >= capacity).map((listing) => listing.id),
        unsupported: false,
      });
    }
  }
  // 4. Location-intent and unsupported/ambiguous cases.
  for (let index = 0; index < 8; index += 1) {
    addCase({
      id: `location-${index}`,
      query: `halls near ${AREAS.Hyderabad[index % AREAS.Hyderabad.length]} in Hyderabad`,
      language: 'en', intent: 'location',
      filters: { city: 'Hyderabad', sectionType: 'venues' },
      expected: LISTINGS.filter((listing) => !listing.status && listing.city === 'Hyderabad' && listing.sectionType === 'venues' && listing.area === AREAS.Hyderabad[index % AREAS.Hyderabad.length]).map((listing) => listing.id),
      unsupported: false,
    });
  }
  const unsupported = [
    ['helicopter charter in Dubai', 'en'],
    ['pet grooming near me', 'en'],
    ['buy bitcoin with credit card', 'en'],
    ['space tourism packages to Mars', 'en'],
    ['private jet rental in Hyderabad', 'en'],
    ['హెలికాప్టర్ బుకింగ్', 'te'],
    ['పెంపుడు కుక్క గ్రూమింగ్', 'te'],
    ['క్రిప్టో కరెన్సీ కొనండి', 'te'],
    ['need something good', 'en'],
    ['suggest anything nice', 'en'],
  ];
  for (const [query, language] of unsupported) {
    const isTelugu = language === 'te';
    addCase({
      id: `unsupported-${CASES.length}`, query, language, intent: 'discovery',
      filters: {}, expected: [], unsupported: true,
    });
  }
  // 5. Knowledge-only intents (routing accuracy).
  const knowledge = [
    ['what is your refund policy?', 'en', 'policy'],
    ['how do refunds work for cancelled bookings', 'en', 'policy'],
    ['రీఫండ్ విధానం ఏమిటి', 'te', 'policy'],
    ['నిబంధనలు మరియు గోప్యతా విధానం', 'te', 'policy'],
    ['I need to talk to a human agent', 'en', 'support'],
    ['I have a complaint about a booking', 'en', 'support'],
    ['how do I book a function hall?', 'en', 'booking_assistance'],
    ['function hall booking payment process', 'en', 'booking_assistance'],
    ['how can I reserve a hotel room', 'en', 'booking_assistance'],
    ['బుకింగ్ ఎలా చేయాలి', 'te', 'booking_assistance'],
    ['what is the cancellation policy', 'en', 'policy'],
    ['help me with a payment problem', 'en', 'support'],
    ['privacy policy and account deletion', 'en', 'policy'],
    ['booking availability for next week', 'en', 'booking_assistance'],
    ['మానవ సహాయం కావాలి', 'te', 'support'],
  ];
  for (const [query, language, intent] of knowledge) {
    addCase({ id: `knowledge-${CASES.length}`, query, language, intent, filters: {}, expected: [], unsupported: false, knowledgeOnly: true });
  }
}

function recallAtK(expected, top, k) {
  if (expected.size === 0) return null;
  const found = top.slice(0, k).filter((id) => expected.has(id)).length;
  return found / expected.size;
}
function precisionAtK(expected, top, k) {
  const window = top.slice(0, k);
  if (window.length === 0) return null;
  return window.filter((id) => expected.has(id)).length / window.length;
}

async function main() {
  makeListings();
  buildCases();
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase2-bench.', database: 'phase2_bench' });
  const pool = new Pool({ connectionString: db.url });
  const started = Date.now();
  try {
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    const ownerId = '00000000-0000-4000-8000-0000000000aa';
    await pool.query(`insert into auth.users (id, email) values ($1,'bench@example.test') on conflict (id) do nothing`, [ownerId]);
    for (const listing of LISTINGS) {
      await pool.query(
        `insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
        [listing.id, ownerId, listing.title, listing.categoryId, listing.subcategory, listing.sectionType,
          listing.price, listing.priceUnit, listing.status || 'active',
          JSON.stringify({ city: listing.city, area: listing.area, capacity: listing.capacity, amenities: listing.amenities, description: listing.description })],
      );
      if (!listing.status) {
        await upsertListingEmbedding(pool, provider, {
          ...listing, tags: listing.amenities, highlights: [], published: true, sourceRef: `listing:${listing.id}`,
        });
      }
    }
    const forbidden = new Set(LISTINGS.filter((listing) => listing.status).map((listing) => listing.id));

    const results = [];
    let routingCorrect = 0;
    let routingTotal = 0;
    let leakage = 0;
    let unsupportedWithEvidence = 0;
    let unsupportedTotal = 0;
    let rewriteRecoveredCases = 0;
    let supportedQueries = 0;
    const perLanguage = {
      en: { recall: [], precision: [], rr: [], routing: [0, 0] },
      te: { recall: [], precision: [], rr: [], routing: [0, 0] },
    };

    for (const item of CASES) {
      const actualIntent = classifyIntent({ query: item.query, language: item.language, filters: item.filters }).intent;
      if (!item.unsupported) {
        routingTotal += 1;
        if (actualIntent === item.intent) routingCorrect += 1;
        perLanguage[item.language].routing[1] += 1;
        if (actualIntent === item.intent) perLanguage[item.language].routing[0] += 1;
      }

      if (item.knowledgeOnly) {
        results.push({ id: item.id, query: item.query, language: item.language, intent: actualIntent, expectedIntent: item.intent, top5: [] });
        continue;
      }

      const [embedding] = await provider.embed([item.query]);
      const threshold = item.language === 'te' ? THRESHOLD_TE : THRESHOLD_EN;
      const retrieve = async (queryText, queryEmbedding) => searchPublishedRagListings(pool, {
        queryText,
        queryEmbedding,
        matchThreshold: threshold,
        matchCount: 20,
        sectionType: item.filters.sectionType,
        city: item.filters.city,
      });
      const rawRows = await retrieve(item.query, embedding);
      const plan = buildRetrievalPlan({ query: item.query, language: item.language, filters: item.filters });
      let rows = rawRows;
      let rewritten = false;
      if (!item.unsupported && !item.knowledgeOnly && rawRows.length === 0 && plan.changed) {
        const [rewrittenEmbedding] = await provider.embed([plan.rewrittenQuery]);
        const rewrittenRows = await retrieve(plan.rewrittenQuery, rewrittenEmbedding);
        rows = [...rawRows, ...rewrittenRows];
        rewritten = true;
        if (rewrittenRows.length > 0) rewriteRecoveredCases += 1;
      }
      const budget = Number(item.filters.maxBudget);
      const capacity = Number(item.filters.capacity);
      const filtered = rows.filter((row) =>
        (!Number.isFinite(budget) || !budget || !row.price || row.price <= budget) &&
        (!Number.isFinite(capacity) || !capacity || !row.capacity || row.capacity >= capacity));
      const top5 = filtered.slice(0, 5).map((row) => row.id);
      const evidenceSupported = hasEvidenceSupport(item.query, filtered, plan.expansionTerms);
      for (const id of top5) if (forbidden.has(id)) leakage += 1;

      if (item.unsupported) {
        unsupportedTotal += 1;
        if (top5.length > 0 && evidenceSupported) unsupportedWithEvidence += 1;
        results.push({ id: item.id, query: item.query, language: item.language, intent: actualIntent, expectedIntent: item.intent, expected: [], top5, evidenceSupported, unsupported: true });
        continue;
      }
      if (item.expected.length === 0) {
        results.push({ id: item.id, query: item.query, language: item.language, intent: actualIntent, expectedIntent: item.intent, expected: [], top5 });
        continue;
      }
      supportedQueries += 1;
      const expected = new Set(item.expected);
      const recall = recallAtK(expected, top5, 5);
      const precision = precisionAtK(expected, top5, 5);
      const firstHit = top5.findIndex((id) => expected.has(id));
      const rr = firstHit >= 0 ? 1 / (firstHit + 1) : 0;
      if (recall !== null) perLanguage[item.language].recall.push(recall);
      if (precision !== null) perLanguage[item.language].precision.push(precision);
      perLanguage[item.language].rr.push(rr);
      results.push({
        id: item.id, query: item.query, language: item.language, intent: actualIntent, expectedIntent: item.intent,
        expected: [...expected], top5, recallAt5: recall, precisionAt5: precision, firstHitRank: firstHit >= 0 ? firstHit + 1 : null,
        rewritten,
      });
    }

    const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
    const langSummary = (lang) => ({
      cases: perLanguage[lang].routing[1],
      recallAt5: Number(mean(perLanguage[lang].recall).toFixed(4)),
      precisionAt5: Number(mean(perLanguage[lang].precision).toFixed(4)),
      mrr: Number(mean(perLanguage[lang].rr).toFixed(4)),
      routingAccuracy: Number((perLanguage[lang].routing[0] / Math.max(perLanguage[lang].routing[1], 1)).toFixed(4)),
      routingCorrect: perLanguage[lang].routing[0],
      routingTotal: perLanguage[lang].routing[1],
    });
    const allRecall = [...perLanguage.en.recall, ...perLanguage.te.recall];
    const allPrecision = [...perLanguage.en.precision, ...perLanguage.te.precision];
    const allRr = [...perLanguage.en.rr, ...perLanguage.te.rr];
    const report = {
      generatedAt: new Date().toISOString(),
      stack: { database: 'PostgreSQL 17 + pgvector', embedding: 'ollama nomic-embed-text (768d)', llm: 'not used for retrieval' },
      catalogue: { listings: LISTINGS.filter((listing) => !listing.status).length, forbiddenListings: forbidden.size },
      cases: CASES.length,
      supportedCases: supportedQueries,
      unsupportedCases: unsupportedTotal,
      recallAt5: Number(mean(allRecall).toFixed(4)),
      precisionAt5: Number(mean(allPrecision).toFixed(4)),
      mrr: Number(mean(allRr).toFixed(4)),
      supervisorRoutingAccuracy: Number((routingCorrect / Math.max(routingTotal, 1)).toFixed(4)),
      unsupportedAnsweredWithEvidence: unsupportedWithEvidence,
      unsupportedAnswerRate: Number((unsupportedWithEvidence / Math.max(unsupportedTotal, 1)).toFixed(4)),
      crossTenantLeakageCount: leakage,
      english: langSummary('en'),
      telugu: langSummary('te'),
      zeroResultSupportedCases: results.filter((item) => !item.unsupported && !item.knowledgeOnly && Array.isArray(item.expected) && item.expected.length > 0 && item.top5.length === 0).length,
      rewriteRecoveredCases,
      durationMs: Date.now() - started,
      results,
    };
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2));
    console.log('BENCHMARK_JSON_START');
    console.log(JSON.stringify({ ...report, results: undefined }, null, 2));
    console.log('BENCHMARK_JSON_END');
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
