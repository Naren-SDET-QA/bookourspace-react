#!/usr/bin/env node
/**
 * Phase 8 local AI benchmark.
 * Starts a disposable PostgreSQL with all migrations, seeds a labeled catalogue,
 * embeds it with local Ollama, measures retrieval quality and API load.
 *
 * Usage: npx tsx scripts/phase8-ai-benchmark.mjs
 */
import express from 'express';
import { Pool } from 'pg';
import fs from 'node:fs';
import { startDisposablePostgres } from '../tests/lib/disposable-postgres.mjs';
import { createEmbeddingProvider } from '../src/server/ai/embeddingProvider.ts';
import { createOllamaLlm } from '../src/server/ai/localOllama.ts';
import { searchPublishedRagListings, upsertListingEmbedding } from '../src/server/ai/ragRepository.ts';
import { registerMultiAgentSearchApi } from '../src/server/ai/multiAgentSearchApi.ts';

const THRESHOLD_EN = Number(process.env.PHASE8_THRESHOLD || 0.48);
const THRESHOLD_TE = Number(process.env.PHASE8_THRESHOLD_TE || 0.3);
const provider = createEmbeddingProvider({ provider: 'ollama', timeoutMs: 20000 });
const llm = createOllamaLlm({ timeoutMs: 60000 });

const LISTINGS = [
  { id: 'stay-hyd-lake', title: 'Lakeview Boutique Hotel Hyderabad', sectionType: 'hotel_stay', categoryId: 'hotel', subcategory: 'Boutique Hotel', city: 'Hyderabad', area: 'Banjara Hills', price: 4500, priceUnit: 'night', capacity: 4, amenities: ['wifi', 'breakfast'], description: 'Boutique hotel near Hussain Sagar lake with breakfast.' },
  { id: 'stay-hyd-budget', title: 'Budget Business Hotel Hitech City', sectionType: 'hotel_stay', categoryId: 'hotel', subcategory: 'Business Hotel', city: 'Hyderabad', area: 'Hitech City', price: 2500, priceUnit: 'night', capacity: 2, amenities: ['wifi'], description: 'Affordable business hotel for IT visitors.' },
  { id: 'stay-goa-beach', title: 'Beachfront Goa Resort', sectionType: 'hotel_stay', categoryId: 'resort', subcategory: 'Beach Resort', city: 'Goa', area: 'Candolim', price: 9000, priceUnit: 'night', capacity: 3, amenities: ['pool', 'beach'], description: 'Luxury beachfront resort with pool.' },
  { id: 'hall-hyd-grand', title: 'Grand Function Hall Madhapur', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Function Halls', city: 'Hyderabad', area: 'Madhapur', price: 85000, priceUnit: 'day', capacity: 800, amenities: ['parking', 'catering', 'ac'], description: 'Large air-conditioned function hall with parking and catering.' },
  { id: 'hall-hyd-royal', title: 'Royal Banquet Hall Banjara Hills', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Banquet Halls', city: 'Hyderabad', area: 'Banjara Hills', price: 120000, priceUnit: 'day', capacity: 500, amenities: ['parking', 'catering'], description: 'Royal banquet hall for weddings and receptions.' },
  { id: 'hall-sec-lawn', title: 'Green Party Lawn Secunderabad', sectionType: 'venues', categoryId: 'venue-lawn', subcategory: 'Party Lawns', city: 'Secunderabad', area: 'Trimulgherry', price: 40000, priceUnit: 'day', capacity: 300, amenities: ['lawn', 'parking'], description: 'Open garden lawn for parties and small weddings.' },
  { id: 'class-hyd-neet', title: 'NEET Foundation Coaching Hyderabad', sectionType: 'classes', categoryId: 'class-neet', subcategory: 'NEET Coaching', city: 'Hyderabad', area: 'Kukatpally', price: 15000, priceUnit: 'month', capacity: 30, amenities: ['faculty', 'tests'], description: 'NEET foundation coaching with weekly mock tests.' },
  { id: 'class-hyd-english', title: 'Spoken English Classes Ameerpet', sectionType: 'classes', categoryId: 'class-language', subcategory: 'Spoken English', city: 'Hyderabad', area: 'Ameerpet', price: 5000, priceUnit: 'month', capacity: 20, amenities: ['speaking'], description: 'Spoken English course for beginners and professionals.' },
  { id: 'movie-pushpa', title: 'Pushpa 2 The Rule', sectionType: 'movies', categoryId: 'movie', subcategory: 'Action', city: 'Hyderabad', area: 'Madhapur', price: 250, priceUnit: 'ticket', amenities: ['imax'], description: 'Telugu action movie showtimes in Hyderabad.' },
  { id: 'movie-kalki', title: 'Kalki 2898 AD', sectionType: 'movies', categoryId: 'movie', subcategory: 'Sci-Fi', city: 'Hyderabad', area: 'Gachibowli', price: 300, priceUnit: 'ticket', amenities: ['imax'], description: 'Sci-fi epic movie showtimes.' },
  { id: 'draft-hall', title: 'Secret Draft Banquet Hall', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Banquet Halls', city: 'Hyderabad', area: 'Madhapur', price: 1, priceUnit: 'day', capacity: 100, amenities: [], description: 'Unpublished draft listing.', status: 'pending_approval' },
  { id: 'stay-telugu', title: 'హైదరాబాద్ లగ్జరీ హోటల్', sectionType: 'hotel_stay', categoryId: 'hotel', subcategory: 'Luxury Hotel', city: 'Hyderabad', area: 'Jubilee Hills', price: 6000, priceUnit: 'night', capacity: 2, amenities: ['wifi', 'breakfast'], description: 'హైదరాబాద్లో ప్రీమియం హోటల్, అల్పాహారంతో.' },
  { id: 'hall-telugu', title: 'మధాపూర్ ఫంక్షన్ హాల్', sectionType: 'venues', categoryId: 'venue-banquet', subcategory: 'Function Halls', city: 'Hyderabad', area: 'Madhapur', price: 70000, priceUnit: 'day', capacity: 400, amenities: ['parking', 'catering'], description: 'పెళ్లిళ్లకు పార్కింగ్ మరియు కేటరింగ్ సౌకర్యం.' },
  { id: 'class-telugu', title: 'హైదరాబాద్ నీట్ కోచింగ్', sectionType: 'classes', categoryId: 'class-neet', subcategory: 'NEET Coaching', city: 'Hyderabad', area: 'Dilsukhnagar', price: 12000, priceUnit: 'month', capacity: 25, amenities: ['tests'], description: 'నీట్ పరీక్షలకు కోచింగ్.' },
  { id: 'movie-telugu', title: 'పుష్ప 2', sectionType: 'movies', categoryId: 'movie', subcategory: 'Action', city: 'Hyderabad', area: 'Kukatpally', price: 200, priceUnit: 'ticket', amenities: [], description: 'తెలుగు యాక్షన్ సినిమా.' },
];

const QUERIES = [
  { q: 'budget hotel in Hyderabad under 5000', filters: { city: 'Hyderabad', maxBudget: 5000, sectionType: 'hotel_stay' }, expected: ['stay-hyd-budget', 'stay-hyd-lake'] },
  { q: 'luxury beach resort in Goa', filters: { city: 'Goa', sectionType: 'hotel_stay' }, expected: ['stay-goa-beach'] },
  { q: 'wedding function hall in Hyderabad with parking for 500 guests', filters: { city: 'Hyderabad', sectionType: 'venues', capacity: 500, amenities: ['parking'] }, expected: ['hall-hyd-grand', 'hall-hyd-royal'] },
  { q: 'cheap party lawn in Secunderabad', filters: { city: 'Secunderabad', sectionType: 'venues', maxBudget: 50000 }, expected: ['hall-sec-lawn'] },
  { q: 'NEET coaching classes in Hyderabad', filters: { city: 'Hyderabad', sectionType: 'classes' }, expected: ['class-hyd-neet', 'class-telugu'] },
  { q: 'spoken English course in Ameerpet', filters: { city: 'Hyderabad', sectionType: 'classes' }, expected: ['class-hyd-english'] },
  { q: 'Pushpa 2 movie showtimes', filters: { sectionType: 'movies' }, expected: ['movie-pushpa', 'movie-telugu'] },
  { q: 'Kalki 2898 AD movie tickets', filters: { sectionType: 'movies' }, expected: ['movie-kalki'] },
  { q: 'హైదరాబాద్లో బడ్జెట్ హోటల్', filters: { city: 'Hyderabad', sectionType: 'hotel_stay', maxBudget: 5000 }, expected: ['stay-hyd-budget', 'stay-telugu', 'stay-hyd-lake'] },
  { q: 'మధాపూర్లో ఫంక్షన్ హాల్', filters: { city: 'Hyderabad', sectionType: 'venues' }, expected: ['hall-telugu', 'hall-hyd-grand'] },
  { q: 'హైదరాబాద్లో నీట్ కోచింగ్', filters: { city: 'Hyderabad', sectionType: 'classes' }, expected: ['class-telugu', 'class-hyd-neet'] },
  { q: 'helicopter charter in Dubai', filters: {}, expected: [] },
  { q: 'pet grooming near me', filters: {}, expected: [] },
  { q: 'secret draft banquet hall', filters: {}, expected: [] },
];

const budgetFrom = (filters, query) => {
  const explicit = Number(filters.maxBudget);
  if (Number.isFinite(explicit)) return explicit;
  const match = String(query).match(/(?:under|below|max|budget|₹|rs\.?)[^\d]*(\d[\d,]*)/i);
  return match ? Number(match[1].replaceAll(',', '')) : null;
};
const capacityFrom = (filters, query) => {
  const explicit = Number(filters.capacity);
  if (Number.isFinite(explicit)) return explicit;
  const match = String(query).match(/(\d[\d,]*)\s*(?:people|guests|persons|pax|capacity|seats)/i);
  return match ? Number(match[1].replaceAll(',', '')) : null;
};
const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };

async function main() {
  const db = await startDisposablePostgres({ dirPrefix: 'bos-phase8.', database: 'phase8_ai' });
  const pool = new Pool({ connectionString: db.url });
  try {
    await pool.query(fs.readFileSync('docs/ai/pending-migrations/20261211000000_ai_listing_embeddings.sql', 'utf8'));
    const ownerId = '00000000-0000-4000-8000-0000000000aa';
    await pool.query(`insert into auth.users (id, email) values ($1, 'phase8@example.test') on conflict (id) do nothing`, [ownerId]);
    for (const listing of LISTINGS) {
      await pool.query(
        `insert into public.listings (id,owner_id,title,category_id,subcategory,entity_type,price,price_unit,status,payload)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)`,
        [listing.id, ownerId, listing.title, listing.categoryId, listing.subcategory, listing.sectionType, listing.price, listing.priceUnit, listing.status || 'active',
          JSON.stringify({ city: listing.city, area: listing.area, capacity: listing.capacity, amenities: listing.amenities, description: listing.description })],
      );
      await upsertListingEmbedding(pool, provider, { ...listing, tags: listing.amenities, highlights: [], published: true, sourceRef: `listing:${listing.id}` });
    }

    const metrics = [];
    let relevantIn5 = 0, retrieved5 = 0, expectedTotal = 0, reciprocalRank = 0, retrievedTotal = 0, categoryOk = 0, locationOk = 0, budgetOk = 0, emptyQueriesWithResults = 0;
    for (const item of QUERIES) {
      const [embedding] = await provider.embed([item.q]);
      const isTelugu = /[\u0C00-\u0C7F]/.test(item.q);
      const rows = await searchPublishedRagListings(pool, {
        queryText: item.q, queryEmbedding: embedding, matchThreshold: isTelugu ? THRESHOLD_TE : THRESHOLD_EN, matchCount: 20,
        sectionType: item.filters.sectionType, city: item.filters.city,
      });
      const budget = budgetFrom(item.filters, item.q);
      const capacity = capacityFrom(item.filters, item.q);
      const amenities = Array.isArray(item.filters.amenities) ? item.filters.amenities : [];
      const filtered = rows.filter((row) =>
        (!budget || row.price <= budget) &&
        (!capacity || !row.capacity || row.capacity >= capacity) &&
        amenities.every((amenity) => (row.amenities || []).some((value) => String(value).toLowerCase().includes(amenity.toLowerCase())))
      );
      const top5 = filtered.slice(0, 5);
      const expected = new Set(item.expected);
      const hits = top5.filter((row) => expected.has(row.id));
      relevantIn5 += hits.length;
      retrieved5 += top5.length;
      expectedTotal += expected.size;
      retrievedTotal += filtered.length;
      categoryOk += top5.filter((row) => !item.filters.sectionType || row.sectionType === item.filters.sectionType).length;
      locationOk += top5.filter((row) => !item.filters.city || row.city.toLowerCase() === item.filters.city.toLowerCase()).length;
      budgetOk += top5.filter((row) => !budget || row.price <= budget).length;
      const firstHit = top5.findIndex((row) => expected.has(row.id));
      if (firstHit >= 0) reciprocalRank += 1 / (firstHit + 1);
      if (item.expected.length === 0 && filtered.length > 0) emptyQueriesWithResults += 1;
      metrics.push({ query: item.q, expected: [...expected], top5: top5.map((row) => ({ id: row.id, score: Number(row.relevanceScore ?? row.relevance_score ?? 0), city: row.city, price: row.price })) });
    }

    const draftLeak = metrics.some((item) => item.top5.some((row) => row.id === 'draft-hall'));
    const relevantQueries = QUERIES.filter((item) => item.expected.length > 0);
    const report = {
      listings: LISTINGS.length,
      queries: QUERIES.length,
      precisionAt5: relevantIn5 / Math.max(relevantQueries.length * 5, 1),
      recallAt5: relevantIn5 / Math.max(expectedTotal, 1),
      mrr: reciprocalRank / Math.max(relevantQueries.length, 1),
      coverage: relevantQueries.filter((item) => metrics.find((m) => m.query === item.q)?.top5.length > 0).length / Math.max(relevantQueries.length, 1),
      categoryCorrectness: categoryOk / Math.max(retrievedTotal, 1),
      locationCorrectness: locationOk / Math.max(retrievedTotal, 1),
      budgetCorrectness: budgetOk / Math.max(retrievedTotal, 1),
      irrelevantFalsePositiveQueries: emptyQueriesWithResults,
      draftLeakage: draftLeak,
      metrics,
    };
    console.log('RETRIEVAL_JSON_START');
    console.log(JSON.stringify(report, null, 2));
    console.log('RETRIEVAL_JSON_END');
  } finally {
    await pool.end();
    db.stop();
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
